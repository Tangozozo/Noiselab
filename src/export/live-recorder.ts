import type { WavSampleFormat } from '../contracts/index.ts';
import { encodeWavChannels } from './wav-exporter.ts';

export interface LiveAudioRecordResult {
  wavBytes: Uint8Array;
  durationSec: number;
  sampleRate: number;
  format: WavSampleFormat;
  sampleCount: number;
  droppedSamples: number;
}

export class LiveAudioRecorder {
  private chunksL: Float32Array[] = [];
  private chunksR: Float32Array[] = [];
  private totalSamples = 0;
  private droppedSamples = 0;
  private sampleRate = 48000;
  private recording = false;
  private readonly maxDurationSec: number;
  private readonly onLimitReached?: () => void;

  constructor(maxDurationSec = 300, onLimitReached?: () => void) {
    this.maxDurationSec = maxDurationSec;
    this.onLimitReached = onLimitReached;
  }

  start(sampleRate: number): void {
    this.chunksL = [];
    this.chunksR = [];
    this.totalSamples = 0;
    this.droppedSamples = 0;
    this.sampleRate = sampleRate;
    this.recording = true;
  }

  setDroppedSamples(count: number): void {
    if (count > this.droppedSamples) {
      this.droppedSamples = count;
    }
  }

  getDroppedSamples(): number {
    return this.droppedSamples;
  }

  pushChunk(left: Float32Array, right: Float32Array): void {
    if (!this.recording) return;
    const len = Math.min(left.length, right.length);
    if (len === 0) return;

    const maxSamples = Math.floor(this.maxDurationSec * this.sampleRate);
    const remaining = maxSamples - this.totalSamples;
    if (remaining <= 0) return;

    if (len > remaining) {
      this.chunksL.push(left.slice(0, remaining));
      this.chunksR.push(right.slice(0, remaining));
      this.totalSamples += remaining;
      this.recording = false;
      this.onLimitReached?.();
      return;
    }

    this.chunksL.push(left);
    this.chunksR.push(right);
    this.totalSamples += len;
    if (this.totalSamples >= maxSamples) {
      this.recording = false;
      this.onLimitReached?.();
    }
  }

  stop(format: WavSampleFormat = 'pcm16'): LiveAudioRecordResult {
    this.recording = false;
    const fullL = new Float32Array(this.totalSamples);
    const fullR = new Float32Array(this.totalSamples);
    let offset = 0;
    for (let i = 0; i < this.chunksL.length; i++) {
      const cL = this.chunksL[i]!;
      const cR = this.chunksR[i]!;
      fullL.set(cL, offset);
      fullR.set(cR, offset);
      offset += cL.length;
    }
    this.chunksL = [];
    this.chunksR = [];

    const wavBytes = encodeWavChannels(fullL, fullR, this.sampleRate, format);
    const sampleCount = this.totalSamples;
    const droppedSamples = this.droppedSamples;
    const durationSec = this.sampleRate > 0 ? sampleCount / this.sampleRate : 0;
    this.totalSamples = 0;
    this.droppedSamples = 0;

    return {
      wavBytes,
      durationSec,
      sampleRate: this.sampleRate,
      format,
      sampleCount,
      droppedSamples,
    };
  }

  isRecording(): boolean {
    return this.recording;
  }

  getElapsedSec(): number {
    return this.sampleRate > 0 ? this.totalSamples / this.sampleRate : 0;
  }
}
