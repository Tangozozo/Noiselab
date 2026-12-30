/// <reference path="./worklet-globals.d.ts" />
import { ENGINE_VERSION, type SynthPatch } from '../contracts/index.ts';
import { HybridDspEngine } from '../synthesis/hybrid-dsp.ts';

type WorkletMessage =
  | { type: 'patch'; patch: SynthPatch }
  | { type: 'active'; active: boolean }
  | { type: 'record'; recording: boolean };

const FALLBACK_PATCH: SynthPatch = {
  engineVersion: ENGINE_VERSION,
  family: 'industrial-machinery',
  seed: 'init',
  baseFreqHz: 48,
  subMix: 0.5,
  subDetune: 0.01,
  noiseWhiteMix: 0.1,
  noisePinkMix: 0.35,
  noiseBrownMix: 0.5,
  humMix: 0.1,
  humFreqHz: 50,
  crackleDensity: 0.2,
  resonatorMix: 0.5,
  resonatorDecay: 0.975,
  resonatorDamp: 0.45,
  resonatorRatios: [1, 1.414, 2.31],
  strikeRateHz: 2.0,
  strikeIntensity: 0.6,
  fmMix: 0.25,
  fmRatio: 1.414,
  fmIndex: 1.8,
  fmFeedback: 0.35,
  ringMix: 0.1,
  ringFreqHz: 75,
  grainMix: 0,
  grainSizeMs: 100,
  modMode: 'lorenz',
  modRate: 1.2,
  modDepth: 0.45,
  wowFlutter: 0.25,
  filterMode: 'lp',
  cutoffHz: 900,
  resonanceQ: 3.2,
  drive: 4.5,
  asymmetry: 0.15,
  bitGrit: 0.1,
  delayTimeMs: 260,
  delayFeedback: 0.45,
  delayMix: 0.35,
  reverbMix: 0.28,
  reverbDecay: 0.75,
  reverbDamp: 0.55,
  reverbFreeze: false,
  masterGain: 0.8,
};

class NoiseLabWorkletProcessor extends AudioWorkletProcessor {
  private engine: HybridDspEngine;
  private recBufL = new Float32Array(4096);
  private recBufR = new Float32Array(4096);
  private recOffset = 0;
  private recording = false;

  constructor() {
    super();
    this.engine = new HybridDspEngine(sampleRate, FALLBACK_PATCH);
    this.port.onmessage = (event: MessageEvent<WorkletMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'patch') {
        this.engine.setTargetPatch(msg.patch);
      } else if (msg.type === 'active') {
        this.engine.setActive(msg.active);
      } else if (msg.type === 'record') {
        if (!msg.recording && this.recording) {
          this.flushRecording();
        }
        this.recording = msg.recording;
        if (msg.recording) {
          this.recOffset = 0;
        }
      }
    };
  }

  private flushRecording(): void {
    if (this.recOffset === 0) return;
    const left = this.recBufL.slice(0, this.recOffset);
    const right = this.recBufR.slice(0, this.recOffset);
    this.recOffset = 0;
    this.port.postMessage(
      { type: 'record-chunk', left, right },
      [left.buffer as ArrayBuffer, right.buffer as ArrayBuffer],
    );
  }

  override process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const outL = out[0];
    const outR = out[1] ?? out[0];
    if (!outL || !outR) return true;

    this.engine.processBlock(outL, outR);

    if (this.recording) {
      const len = outL.length;
      for (let i = 0; i < len; i++) {
        this.recBufL[this.recOffset] = outL[i] ?? 0;
        this.recBufR[this.recOffset] = outR[i] ?? 0;
        this.recOffset++;
        if (this.recOffset >= this.recBufL.length) {
          this.flushRecording();
        }
      }
    }
    return true;
  }
}

registerProcessor('noiselab-hybrid-processor', NoiseLabWorkletProcessor);
