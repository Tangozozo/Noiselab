/// <reference path="./worklet-globals.d.ts" />
import { ENGINE_VERSION, type SynthPatch } from '../contracts/index.ts';
import { stepIntervalSamples, type SeqDivision } from '../procedural/step-sequencer.ts';
import { HybridDspEngine } from '../synthesis/hybrid-dsp.ts';

type WorkletMessage =
  | { type: 'patch'; patch: SynthPatch }
  | { type: 'active'; active: boolean }
  | { type: 'record'; recording: boolean }
  | { type: 'recycle'; left: Float32Array; right: Float32Array }
  | { type: 'grain-sample'; samples: Float32Array }
  | { type: 'grain-clear' }
  | { type: 'trigger'; accent: boolean }
  | { type: 'seq-config'; running: boolean; bpm: number; division: SeqDivision; states?: number[] };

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

const REC_CHUNK_SIZE = 4096;
const REC_POOL_SIZE = 16;

interface RecPair {
  left: Float32Array;
  right: Float32Array;
}

class NoiseLabWorkletProcessor extends AudioWorkletProcessor {
  private engine: HybridDspEngine;
  private readonly recPool: RecPair[] = [];
  private activeRec: RecPair | null = null;
  private recOffset = 0;
  private recording = false;
  private droppedSamples = 0;
  private readonly grainPosMsg: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  private grainPosCounter = 0;
  private seqRunning = false;
  private seqStepSamples = Math.round((15 / 96) * sampleRate);
  private seqSampleCounter = 0;
  private seqStepIndex = -1;
  private readonly seqActive = new Uint8Array(16);

  constructor() {
    super();
    this.engine = new HybridDspEngine(sampleRate, FALLBACK_PATCH);
    for (let i = 0; i < REC_POOL_SIZE; i++) {
      this.recPool.push({
        left: new Float32Array(REC_CHUNK_SIZE),
        right: new Float32Array(REC_CHUNK_SIZE),
      });
    }
    this.activeRec = this.recPool.pop() ?? null;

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
          if (this.droppedSamples > 0) {
            this.port.postMessage({ type: 'record-dropped', droppedSamples: this.droppedSamples });
          }
        }
        this.recording = msg.recording;
        if (msg.recording) {
          this.recOffset = 0;
          this.droppedSamples = 0;
        }
      } else if (msg.type === 'recycle') {
        if (
          msg.left instanceof Float32Array &&
          msg.right instanceof Float32Array &&
          msg.left.length === REC_CHUNK_SIZE &&
          msg.right.length === REC_CHUNK_SIZE &&
          this.recPool.length < REC_POOL_SIZE
        ) {
          this.recPool.push({ left: msg.left, right: msg.right });
          if (!this.activeRec) {
            this.activeRec = this.recPool.pop() ?? null;
          }
        }
      } else if (msg.type === 'grain-sample') {
        if (msg.samples instanceof Float32Array) {
          this.engine.setGrainSample(msg.samples);
        }
      } else if (msg.type === 'grain-clear') {
        this.engine.clearGrainSample();
      } else if (msg.type === 'trigger') {
        this.engine.triggerStrike(Boolean(msg.accent));
      } else if (msg.type === 'seq-config') {
        this.seqStepSamples = stepIntervalSamples(msg.bpm, msg.division, sampleRate);
        if (Array.isArray(msg.states)) {
          const n = Math.min(16, msg.states.length);
          for (let i = 0; i < n; i++) {
            this.seqActive[i] = msg.states[i] ?? 0;
          }
        }
        const nextRunning = Boolean(msg.running);
        if (nextRunning && !this.seqRunning) {
          this.seqStepIndex = -1;
          this.seqSampleCounter = this.seqStepSamples;
        } else if (!nextRunning) {
          this.seqStepIndex = -1;
          this.seqSampleCounter = 0;
        }
        this.seqRunning = nextRunning;
      }
    };
  }

  private flushRecording(): void {
    if (this.recOffset === 0 || !this.activeRec) return;
    const { left, right } = this.activeRec;
    const length = this.recOffset;
    this.recOffset = 0;
    this.activeRec = this.recPool.pop() ?? null;
    this.port.postMessage(
      { type: 'record-chunk', left, right, length, droppedSamples: this.droppedSamples },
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

    if (this.seqRunning) {
      this.seqSampleCounter += outL.length;
      if (this.seqSampleCounter >= this.seqStepSamples) {
        this.seqSampleCounter -= this.seqStepSamples;
        this.seqStepIndex = (this.seqStepIndex + 1) & 15;
        const st = this.seqActive[this.seqStepIndex] ?? 0;
        if (st > 0) {
          this.engine.triggerStrike(st === 2);
        }
        this.port.postMessage({ type: 'seq-tick', stepIndex: this.seqStepIndex });
      }
    }

    this.grainPosCounter += outL.length;
    if (this.grainPosCounter >= 2400) {
      this.grainPosCounter = 0;
      const count = this.engine.fillActiveGrainPositions(this.grainPosMsg);
      if (count > 0) {
        this.port.postMessage({ type: 'grain-pos', count, positions: this.grainPosMsg });
      }
    }

    if (this.recording) {
      const len = outL.length;
      if (!this.activeRec) {
        this.droppedSamples += len;
      } else {
        for (let i = 0; i < len; i++) {
          if (!this.activeRec) {
            this.droppedSamples += len - i;
            break;
          }
          this.activeRec.left[this.recOffset] = outL[i] ?? 0;
          this.activeRec.right[this.recOffset] = outR[i] ?? 0;
          this.recOffset++;
          if (this.recOffset >= REC_CHUNK_SIZE) {
            this.flushRecording();
          }
        }
      }
    }
    return true;
  }
}

registerProcessor('noiselab-hybrid-processor', NoiseLabWorkletProcessor);
