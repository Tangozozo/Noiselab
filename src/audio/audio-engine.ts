import type { AudioEnginePort, AudioEngineState, SynthPatch } from '../contracts/index.ts';
import workletUrl from './noiselab-worklet.ts?worker&url';

export class AudioEngine implements AudioEnginePort {
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private analyser: AnalyserNode | null = null;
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

        this.workletNode.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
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

  async dispose(): Promise<void> {
    this.workletNode?.disconnect();
    this.analyser?.disconnect();
    if (this.ctx) {
      await this.ctx.close();
    }
    this.workletNode = null;
    this.analyser = null;
    this.ctx = null;
    this.status = 'idle';
  }
}
