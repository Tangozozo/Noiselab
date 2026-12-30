import type { AudioEnginePort, AudioEngineState, SynthPatch } from '../contracts/index.ts';
import workletUrl from './noiselab-worklet.ts?worker&url';

export class AudioEngine implements AudioEnginePort {
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private onRecordChunk: ((left: Float32Array, right: Float32Array) => void) | null = null;
  private onRecordDropped: ((droppedSamples: number) => void) | null = null;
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
          }
        };
      }

      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }

      if (myOp !== this.opId) return;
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
    this.ctx = null;
    this.status = 'idle';
  }
}
