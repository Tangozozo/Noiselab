import type { AudioEnginePort, AudioEngineState, SynthPatch } from '../contracts/index.ts';
import type { SeqDivision } from '../procedural/step-sequencer.ts';
import workletUrl from './noiselab-worklet.ts?worker&url';

export function mixAndNormalizeMono(channels: readonly Float32Array[], maxLen: number): Float32Array {
  const mono = new Float32Array(maxLen);
  const chCount = Math.max(1, channels.length);
  for (let c = 0; c < channels.length; c++) {
    const chData = channels[c]!;
    const len = Math.min(maxLen, chData.length);
    for (let i = 0; i < len; i++) {
      mono[i] = (mono[i] ?? 0) + (chData[i] ?? 0) / chCount;
    }
  }
  let peak = 0;
  for (let i = 0; i < mono.length; i++) {
    const a = Math.abs(mono[i] ?? 0);
    if (a > peak) peak = a;
  }
  if (peak > 1e-4) {
    const norm = 0.92 / peak;
    for (let i = 0; i < mono.length; i++) {
      mono[i] = (mono[i] ?? 0) * norm;
    }
  }
  return mono;
}

export class AudioEngine implements AudioEnginePort {
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private onRecordChunk: ((left: Float32Array, right: Float32Array) => void) | null = null;
  private onRecordDropped: ((droppedSamples: number) => void) | null = null;
  private onGrainPositions: ((positions: readonly number[], count: number) => void) | null = null;
  private onSeqTick: ((stepIndex: number) => void) | null = null;
  private loadedGrainSample: Float32Array | null = null;
  private status: AudioEngineState['status'] = 'idle';
  private errorMessage: string | undefined;
  private opId = 0;

  async start(patch: SynthPatch): Promise<void> {
    const myOp = ++this.opId;
    try {
      this.status = 'starting';
      this.errorMessage = undefined;

      if (!this.ctx) {
        this.ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
        await this.ctx.audioWorklet.addModule(workletUrl);

        this.workletNode = new AudioWorkletNode(this.ctx, 'noiselab-hybrid-processor', {
          numberOfInputs: 0,
          numberOfOutputs: 1,
          outputChannelCount: [2],
        });

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0.75;

        this.mediaDest = this.ctx.createMediaStreamDestination();

        this.workletNode.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.analyser.connect(this.mediaDest);

        this.workletNode.port.onmessage = (event: MessageEvent) => {
          const data = event.data as {
            type?: string;
            left?: Float32Array;
            right?: Float32Array;
            length?: number;
            droppedSamples?: number;
            count?: number;
            positions?: number[];
            stepIndex?: number;
          } | null;
          if (data?.type === 'record-chunk' && data.left && data.right) {
            const count = data.length ?? data.left.length;
            if (this.onRecordChunk && count > 0) {
              this.onRecordChunk(data.left.slice(0, count), data.right.slice(0, count));
            }
            if (typeof data.droppedSamples === 'number' && data.droppedSamples > 0) {
              this.onRecordDropped?.(data.droppedSamples);
            }
            this.workletNode?.port.postMessage(
              { type: 'recycle', left: data.left, right: data.right },
              [data.left.buffer as ArrayBuffer, data.right.buffer as ArrayBuffer],
            );
          } else if (data?.type === 'record-dropped' && typeof data.droppedSamples === 'number' && data.droppedSamples > 0) {
            this.onRecordDropped?.(data.droppedSamples);
          } else if (data?.type === 'grain-pos' && Array.isArray(data.positions) && typeof data.count === 'number') {
            this.onGrainPositions?.(data.positions, data.count);
          } else if (data?.type === 'seq-tick' && typeof data.stepIndex === 'number') {
            this.onSeqTick?.(data.stepIndex);
          }
        };
      }

      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }

      if (myOp !== this.opId) return;
      if (this.loadedGrainSample) {
        const copy = this.loadedGrainSample.slice();
        this.workletNode?.port.postMessage({ type: 'grain-sample', samples: copy }, [copy.buffer as ArrayBuffer]);
      }
      this.workletNode?.port.postMessage({ type: 'patch', patch });
      this.workletNode?.port.postMessage({ type: 'active', active: true });
      this.status = 'running';
    } catch (err) {
      this.status = 'error';
      this.errorMessage = err instanceof Error ? err.message : String(err);
      throw err;
    }
  }

  updatePatch(patch: SynthPatch): void {
    if (!this.workletNode) return;
    this.workletNode.port.postMessage({ type: 'patch', patch });
  }

  triggerStrike(accent = false): void {
    this.workletNode?.port.postMessage({ type: 'trigger', accent });
  }

  async stop(): Promise<void> {
    const myOp = ++this.opId;
    if (!this.ctx || !this.workletNode) {
      this.status = 'stopped';
      return;
    }
    this.workletNode.port.postMessage({ type: 'active', active: false });
    // Let the 25ms fade-out complete cleanly before suspending
    await new Promise((resolve) => setTimeout(resolve, 45));
    if (myOp !== this.opId) return;
    if (this.ctx.state === 'running') {
      await this.ctx.suspend();
    }
    this.status = 'stopped';
  }

  getState(): AudioEngineState {
    return {
      status: this.status,
      sampleRate: this.ctx?.sampleRate ?? 48000,
      errorMessage: this.errorMessage,
    };
  }

  getAnalyserNode(): AnalyserNode | null {
    return this.analyser;
  }

  setRecording(active: boolean): void {
    this.workletNode?.port.postMessage({ type: 'record', recording: active });
  }

  setRecordChunkListener(cb: ((left: Float32Array, right: Float32Array) => void) | null): void {
    this.onRecordChunk = cb;
  }

  setRecordDroppedListener(cb: ((droppedSamples: number) => void) | null): void {
    this.onRecordDropped = cb;
  }

  setGrainPositionsListener(cb: ((positions: readonly number[], count: number) => void) | null): void {
    this.onGrainPositions = cb;
  }

  setSeqTickListener(cb: ((stepIndex: number) => void) | null): void {
    this.onSeqTick = cb;
  }

  setSequencerConfig(config: {
    running: boolean;
    bpm: number;
    division: SeqDivision;
    states?: number[];
  }): void {
    this.workletNode?.port.postMessage({ type: 'seq-config', ...config });
  }

  loadGrainSample(samples: Float32Array): void {
    this.loadedGrainSample = samples;
    if (this.workletNode) {
      const copy = samples.slice();
      this.workletNode.port.postMessage({ type: 'grain-sample', samples: copy }, [copy.buffer as ArrayBuffer]);
    }
  }

  clearGrainSample(): void {
    this.loadedGrainSample = null;
    this.workletNode?.port.postMessage({ type: 'grain-clear' });
  }

  async decodeAudioToMono(arrayBuffer: ArrayBuffer, maxSec = 10): Promise<Float32Array> {
    const targetSr = this.ctx?.sampleRate ?? 48000;
    const decodeCtx = this.ctx ?? new AudioContext({ sampleRate: targetSr });
    const shouldClose = !this.ctx;
    try {
      const decoded = await decodeCtx.decodeAudioData(arrayBuffer.slice(0));
      const maxLen = Math.min(decoded.length, Math.floor(maxSec * decoded.sampleRate));
      let mono: Float32Array;

      if (decoded.sampleRate !== targetSr) {
        const outLen = Math.max(64, Math.floor((maxLen / decoded.sampleRate) * targetSr));
        const off = new OfflineAudioContext(1, outLen, targetSr);
        const src = off.createBufferSource();
        src.buffer = decoded;
        src.connect(off.destination);
        src.start(0, 0, maxLen / decoded.sampleRate);
        const rendered = await off.startRendering();
        mono = rendered.getChannelData(0).slice();
      } else {
        const channels: Float32Array[] = [];
        for (let c = 0; c < decoded.numberOfChannels; c++) {
          channels.push(decoded.getChannelData(c));
        }
        mono = mixAndNormalizeMono(channels, maxLen);
      }
      return mono;
    } finally {
      if (shouldClose) await decodeCtx.close();
    }
  }

  getAudioStream(): MediaStream | null {
    return this.mediaDest?.stream ?? null;
  }

  async dispose(): Promise<void> {
    this.workletNode?.disconnect();
    this.analyser?.disconnect();
    this.mediaDest?.disconnect();
    if (this.ctx) {
      await this.ctx.close();
    }
    this.workletNode = null;
    this.analyser = null;
    this.mediaDest = null;
    this.onRecordChunk = null;
    this.onRecordDropped = null;
    this.onGrainPositions = null;
    this.onSeqTick = null;
    this.ctx = null;
    this.status = 'idle';
  }
}
