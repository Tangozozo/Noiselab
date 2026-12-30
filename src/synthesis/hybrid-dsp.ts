import type { ModRoute, StereoBuffer, SynthPatch } from '../contracts/index.ts';
import { createPRNG, type PRNG } from '../core/prng.ts';
import {
  DcBlocker,
  OnePoleLP,
  PinkNoiseFilter,
  StateVariableFilter,
  TWO_PI,
  asymmetricSaturate,
  clamp,
  sanitizeSample,
  softLimit,
} from '../core/dsp-utils.ts';
import {
  LfoModulator,
  LorenzModulator,
  SampleAndHoldModulator,
} from '../modulation/modulators.ts';
import { DarkFdnReverb } from './dark-reverb.ts';
import { TapeDegradation } from './tape-degradation.ts';

interface GrainSlot {
  active: boolean;
  pos: number;
  inc: number;
  age: number;
  len: number;
  pan: number;
}

interface ResonatorLine {
  buf: Float32Array;
  idx: number;
  lp: OnePoleLP;
}

const GRAIN_RATES = [0.5, 0.75, 1.0, 1.25] as const;

function polyBlep(t: number, dt: number): number {
  if (dt <= 0) return 0;
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

function readCircularLinear(buf: Float32Array, readPos: number): number {
  const len = buf.length;
  const wrapped = ((readPos % len) + len) % len;
  const idx0 = Math.floor(wrapped);
  const idx1 = (idx0 + 1) % len;
  const frac = wrapped - idx0;
  const s0 = buf[idx0] ?? 0;
  const s1 = buf[idx1] ?? 0;
  return s0 + frac * (s1 - s0);
}

/**
 * Zero-allocation real-time hybrid DSP engine shared between AudioWorklet and offline export.
 * Features ZDF SVF, stereo DC blocking, fractional delay interpolation, and allocation-free reseed().
 */
export class HybridDspEngine {
  private readonly sampleRate: number;
  private readonly rng: PRNG;
  private targetPatch: SynthPatch;

  // Smoothed continuous parameters
  private sBaseFreq = 55;
  private sCutoff = 900;
  private sQ = 3.2;
  private sDrive = 4.0;
  private sAsym = 0.15;
  private sBitGrit = 0.08;
  private sMasterGain = 0.82;
  private sSubMix = 0.35;
  private sNoiseWhite = 0.1;
  private sNoisePink = 0.35;
  private sNoiseBrown = 0.45;
  private sHumMix = 0.1;
  private sResMix = 0.4;
  private sFmMix = 0.25;
  private sRingMix = 0.1;
  private sGrainMix = 0;
  private sDelayMix = 0.35;
  private sDelayFeedback = 0.45;
  private sDelaySamples = 12000;
  private sReverbMix = 0;
  private sReverbDecay = 0.72;
  private sReverbDamp = 0.55;
  private sTapeWear = 0;
  private sTapeHiss = 0;
  private envFollow = 0;

  private active = false;
  private activeEnv = 0;
  private readonly smoothCoeff: number;
  private readonly envCoeff: number;

  // Modulators
  private readonly lorenz: LorenzModulator;
  private readonly sh: SampleAndHoldModulator;
  private readonly lfo: LfoModulator;
  private sModA = 0;
  private sModB = 0;
  private readonly modSmoothCoeff: number;
  private wowPhase = 0;

  // Sub-oscillator phases
  private subPhase1 = 0;
  private subPhase2 = 0;
  private humPhase = 0;

  // Noise states
  private readonly pinkL = new PinkNoiseFilter();
  private readonly pinkR = new PinkNoiseFilter();
  private brownState = 0;

  // 3 pre-allocated Karplus-Strong resonator lines (max 1/18s each)
  private readonly resLines: ResonatorLine[];
  private nextStrikeSample = 0;
  private sampleCounter = 0;
  private strikeEnv = 0;

  // FM 2-op + Ring Mod
  private fmCarPhase = 0;
  private fmModPhase = 0;
  private fmPrevMod = 0;
  private ringPhase = 0;

  // Micro-granular 8 pre-allocated slots + up to 10s sample buffer
  private readonly grainBuf: Float32Array;
  private grainBufValidLen: number;
  private hasCustomGrainSample = false;
  private readonly grains: GrainSlot[];
  private grainSpawnTimer = 0;

  // Filters, DC Blockers & Bit-grit
  private readonly svfL = new StateVariableFilter();
  private readonly svfR = new StateVariableFilter();
  private readonly dcL = new DcBlocker(0.995);
  private readonly dcR = new DcBlocker(0.995);
  private holdCounter = 0;
  private heldL = 0;
  private heldR = 0;

  // Stereo feedback delay (pre-allocated 1 second max)
  private readonly delayBufL: Float32Array;
  private readonly delayBufR: Float32Array;
  private delayWriteIdx = 0;
  private readonly reverb: DarkFdnReverb;
  private readonly tape = new TapeDegradation();

  constructor(sampleRate: number, initialPatch: SynthPatch, maxGrainSec = 10) {
    this.sampleRate = clamp(sampleRate, 8000, 192000);
    this.targetPatch = { ...initialPatch };
    this.rng = createPRNG(`${initialPatch.engineVersion}:${initialPatch.family}:${initialPatch.seed}`);

    this.smoothCoeff = 1 - Math.exp(-1 / (0.02 * this.sampleRate));
    this.envCoeff = 1 - Math.exp(-1 / (0.025 * this.sampleRate));
    this.modSmoothCoeff = 1 - Math.exp(-1 / (0.002 * this.sampleRate));

    this.lorenz = new LorenzModulator(this.rng);
    this.sh = new SampleAndHoldModulator(this.rng);
    this.lfo = new LfoModulator(this.rng);

    const maxResLen = Math.ceil(this.sampleRate / 18) + 4;
    this.resLines = [0, 1, 2].map(() => ({
      buf: new Float32Array(maxResLen),
      idx: 0,
      lp: new OnePoleLP(),
    }));

    this.grainBufValidLen = Math.floor(this.sampleRate);
    this.grainBuf = new Float32Array(Math.floor(this.sampleRate * Math.max(1, maxGrainSec)));
    this.grains = Array.from({ length: 8 }, () => ({
      active: false,
      pos: 0,
      inc: 1,
      age: 0,
      len: Math.floor(this.sampleRate * 0.08),
      pan: 0.5,
    }));

    const maxDelay = Math.floor(this.sampleRate);
    this.delayBufL = new Float32Array(maxDelay);
    this.delayBufR = new Float32Array(maxDelay);
    this.reverb = new DarkFdnReverb(this.sampleRate);

    this.reseed(initialPatch);
  }

  private snapSmoothedTargets(patch: SynthPatch): void {
    this.sBaseFreq = clamp(patch.baseFreqHz, 20, 1600);
    this.sCutoff = clamp(patch.cutoffHz, 25, this.sampleRate * 0.45);
    this.sQ = clamp(patch.resonanceQ, 0.5, 16);
    this.sDrive = clamp(patch.drive, 1, 18);
    this.sAsym = clamp(patch.asymmetry, 0, 0.4);
    this.sBitGrit = clamp(patch.bitGrit, 0, 1);
    this.sMasterGain = clamp(patch.masterGain, 0, 1);
    this.sSubMix = clamp(patch.subMix, 0, 1);
    this.sNoiseWhite = clamp(patch.noiseWhiteMix, 0, 1);
    this.sNoisePink = clamp(patch.noisePinkMix, 0, 1);
    this.sNoiseBrown = clamp(patch.noiseBrownMix, 0, 1);
    this.sHumMix = clamp(patch.humMix, 0, 1);
    this.sResMix = clamp(patch.resonatorMix, 0, 1);
    this.sFmMix = clamp(patch.fmMix, 0, 1);
    this.sRingMix = clamp(patch.ringMix, 0, 1);
    this.sGrainMix = clamp(patch.grainMix, 0, 1);
    this.sDelayMix = clamp(patch.delayMix, 0, 1);
    this.sDelayFeedback = clamp(patch.delayFeedback, 0, 0.88);
    this.sDelaySamples = clamp((patch.delayTimeMs / 1000) * this.sampleRate, 64, this.delayBufL.length - 2);
    this.sReverbMix = clamp(patch.reverbMix ?? 0, 0, 1);
    this.sReverbDecay = clamp(patch.reverbDecay ?? 0.72, 0.2, 0.98);
    this.sReverbDamp = clamp(patch.reverbDamp ?? 0.55, 0.05, 0.95);
    this.sTapeWear = clamp(patch.tapeWear ?? 0, 0, 1);
    this.sTapeHiss = clamp(patch.tapeHiss ?? 0, 0, 1);
  }

  /**
   * Zero-allocation deterministic reseed when seed or family changes.
   * Resets PRNG, modulators, filters, delay buffers and regenerates grainBuf in-place.
   */
  reseed(patch: SynthPatch): void {
    this.targetPatch = { ...patch };
    this.rng.reset(`${patch.engineVersion}:${patch.family}:${patch.seed}`);
    this.lorenz.reset(this.rng);
    this.sh.reset();
    this.lfo.reset(this.rng);

    this.sModA = 0;
    this.sModB = 0;
    this.wowPhase = 0;
    this.subPhase1 = 0;
    this.subPhase2 = 0;
    this.humPhase = 0;
    this.pinkL.reset();
    this.pinkR.reset();
    this.brownState = 0;
    this.nextStrikeSample = 0;
    this.sampleCounter = 0;
    this.strikeEnv = 0;
    this.fmCarPhase = 0;
    this.fmModPhase = 0;
    this.fmPrevMod = 0;
    this.ringPhase = 0;
    this.grainSpawnTimer = 0;
    this.svfL.reset();
    this.svfR.reset();
    this.dcL.reset();
    this.dcR.reset();
    this.holdCounter = 0;
    this.heldL = 0;
    this.heldR = 0;
    this.delayWriteIdx = 0;
    this.delayBufL.fill(0);
    this.delayBufR.fill(0);
    this.reverb.reset();
    this.tape.reset();
    this.envFollow = 0;

    for (let r = 0; r < this.resLines.length; r++) {
      const line = this.resLines[r]!;
      line.buf.fill(0);
      line.idx = 0;
      line.lp.reset();
    }

    for (let g = 0; g < this.grains.length; g++) {
      this.grains[g]!.active = false;
    }

    if (!this.hasCustomGrainSample) {
      this.regenerateSynthGrainTable(patch);
    }

    if (!this.active) {
      this.activeEnv = 0;
      this.snapSmoothedTargets(patch);
    }
  }

  private regenerateSynthGrainTable(patch: SynthPatch): void {
    const grainLen = Math.min(this.grainBuf.length, Math.floor(this.sampleRate));
    this.grainBufValidLen = grainLen;
    const fund = clamp(patch.baseFreqHz, 20, 440);
    const h1 = this.rng.range(1.4, 2.7);
    const h2 = this.rng.range(3.1, 5.9);
    for (let n = 0; n < grainLen; n++) {
      const t = n / this.sampleRate;
      const tone =
        Math.sin(TWO_PI * fund * t) * 0.5 +
        Math.sin(TWO_PI * fund * h1 * t) * 0.3 +
        Math.sin(TWO_PI * fund * h2 * t) * 0.2;
      this.grainBuf[n] = Math.tanh(tone * 1.8) * 0.7 + this.rng.bipolar() * 0.15;
    }
  }

  setGrainSample(samples: Float32Array): void {
    const count = Math.min(samples.length, this.grainBuf.length);
    if (count < 64) return;
    this.grainBuf.set(samples.subarray(0, count), 0);
    this.grainBufValidLen = count;
    this.hasCustomGrainSample = true;
    this.grainSpawnTimer = 0;
    for (let g = 0; g < this.grains.length; g++) {
      this.grains[g]!.active = false;
    }
  }

  clearGrainSample(): void {
    this.hasCustomGrainSample = false;
    this.grainSpawnTimer = 0;
    for (let g = 0; g < this.grains.length; g++) {
      this.grains[g]!.active = false;
    }
    this.regenerateSynthGrainTable(this.targetPatch);
  }

  fillActiveGrainPositions(out: number[]): number {
    const valid = Math.max(1, this.grainBufValidLen);
    let count = 0;
    for (let g = 0; g < this.grains.length && count < out.length; g++) {
      const slot = this.grains[g]!;
      if (!slot.active) continue;
      const norm = (((slot.pos % valid) + valid) % valid) / valid;
      out[count++] = norm;
    }
    return count;
  }

  setActive(active: boolean): void {
    this.active = active;
  }

  triggerStrike(accent = false): void {
    this.strikeEnv = accent ? 1.0 : 0.72;
    this.grainSpawnTimer = 0;
  }

  setTargetPatch(patch: SynthPatch): void {
    const identityChanged =
      patch.seed !== this.targetPatch.seed || patch.family !== this.targetPatch.family;
    if (identityChanged) {
      this.reseed(patch);
    } else {
      this.targetPatch = { ...patch };
    }
  }

  /** Renders a stereo block in-place with zero allocations. */
  processBlock(outL: Float32Array, outR: Float32Array): void {
    const p = this.targetPatch;
    const sr = this.sampleRate;
    const sc = this.smoothCoeff;
    const ec = this.envCoeff;
    const targetEnv = this.active ? 1 : 0;

    const tBaseFreq = clamp(p.baseFreqHz, 20, 1600);
    const tCutoff = clamp(p.cutoffHz, 25, sr * 0.45);
    const tQ = clamp(p.resonanceQ, 0.5, 16);
    const tDrive = clamp(p.drive, 1, 18);
    const tAsym = clamp(p.asymmetry, 0, 0.4);
    const tBitGrit = clamp(p.bitGrit, 0, 1);
    const tMaster = clamp(p.masterGain, 0, 1);
    const tSubMix = clamp(p.subMix, 0, 1);
    const tWhite = clamp(p.noiseWhiteMix, 0, 1);
    const tPink = clamp(p.noisePinkMix, 0, 1);
    const tBrown = clamp(p.noiseBrownMix, 0, 1);
    const tHum = clamp(p.humMix, 0, 1);
    const tRes = clamp(p.resonatorMix, 0, 1);
    const tFm = clamp(p.fmMix, 0, 1);
    const tRing = clamp(p.ringMix, 0, 1);
    const tGrain = clamp(p.grainMix, 0, 1);
    const tDelayMix = clamp(p.delayMix, 0, 1);
    const tDelayFb = clamp(p.delayFeedback, 0, 0.88);
    const tDelaySamples = clamp((p.delayTimeMs / 1000) * sr, 64, this.delayBufL.length - 2);
    const tReverbMix = clamp(p.reverbMix ?? 0, 0, 1);
    const tReverbDecay = clamp(p.reverbDecay ?? 0.72, 0.2, 0.98);
    const tReverbDamp = clamp(p.reverbDamp ?? 0.55, 0.05, 0.95);
    const tReverbFreeze = Boolean(p.reverbFreeze);
    const tTapeWear = clamp(p.tapeWear ?? 0, 0, 1);
    const tTapeHiss = clamp(p.tapeHiss ?? 0, 0, 1);
    const matrix: readonly ModRoute[] | undefined = p.modMatrix;

    const modDepth = clamp(p.modDepth, 0, 1);
    const modRate = clamp(p.modRate, 0.05, 15);
    const wowAmt = clamp(p.wowFlutter, 0, 1);
    const resDecay = clamp(p.resonatorDecay, 0.85, 0.996);
    const resDamp = clamp(p.resonatorDamp, 0.05, 0.9);
    const crackleDens = clamp(p.crackleDensity, 0, 1);
    const strikeRate = clamp(p.strikeRateHz, 0, 12);
    const strikeInt = clamp(p.strikeIntensity, 0, 1);
    const fmRatio = clamp(p.fmRatio, 0.25, 8);
    const fmIdx = clamp(p.fmIndex, 0, 8);
    const fmFb = clamp(p.fmFeedback, 0, 0.85);
    const ringFreq = clamp(p.ringFreqHz, 5, 2000);
    const subDetune = clamp(p.subDetune, 0, 0.1);
    const grainBufLen = Math.max(64, this.grainBufValidLen);
    const grainPos = clamp(p.grainPosition ?? 0.5, 0, 1);
    const grainSpray = clamp(p.grainSpray ?? 0.35, 0, 1);
    const grainDensity = clamp(p.grainDensity ?? 0.5, 0.1, 1);
    const grainPitch = clamp(p.grainPitch ?? 1, 0.25, 2);
    const grainDir = p.grainReverse ? -1 : 1;
    const grainLenSamp = Math.max(128, Math.floor((clamp(p.grainSizeMs, 20, 400) / 1000) * sr));
    const grainSpawnInterval = Math.max(128, Math.floor(sr * (0.24 - grainDensity * 0.21)));

    for (let i = 0; i < outL.length; i++) {
      this.activeEnv += (targetEnv - this.activeEnv) * ec;
      if (this.activeEnv < 1e-5 && !this.active) {
        outL[i] = 0;
        outR[i] = 0;
        continue;
      }

      this.sBaseFreq += (tBaseFreq - this.sBaseFreq) * sc;
      this.sCutoff += (tCutoff - this.sCutoff) * sc;
      this.sQ += (tQ - this.sQ) * sc;
      this.sDrive += (tDrive - this.sDrive) * sc;
      this.sAsym += (tAsym - this.sAsym) * sc;
      this.sBitGrit += (tBitGrit - this.sBitGrit) * sc;
      this.sMasterGain += (tMaster - this.sMasterGain) * sc;
      this.sSubMix += (tSubMix - this.sSubMix) * sc;
      this.sNoiseWhite += (tWhite - this.sNoiseWhite) * sc;
      this.sNoisePink += (tPink - this.sNoisePink) * sc;
      this.sNoiseBrown += (tBrown - this.sNoiseBrown) * sc;
      this.sHumMix += (tHum - this.sHumMix) * sc;
      this.sResMix += (tRes - this.sResMix) * sc;
      this.sFmMix += (tFm - this.sFmMix) * sc;
      this.sRingMix += (tRing - this.sRingMix) * sc;
      this.sGrainMix += (tGrain - this.sGrainMix) * sc;
      this.sDelayMix += (tDelayMix - this.sDelayMix) * sc;
      this.sDelayFeedback += (tDelayFb - this.sDelayFeedback) * sc;
      this.sDelaySamples += (tDelaySamples - this.sDelaySamples) * sc;
      this.sReverbMix += (tReverbMix - this.sReverbMix) * sc;
      this.sReverbDecay += (tReverbDecay - this.sReverbDecay) * sc;
      this.sReverbDamp += (tReverbDamp - this.sReverbDamp) * sc;
      this.sTapeWear += (tTapeWear - this.sTapeWear) * sc;
      this.sTapeHiss += (tTapeHiss - this.sTapeHiss) * sc;

      // 1. Modulation
      let rawModA = 0;
      let rawModB = 0;
      let lorX = 0;
      let lorY = 0;
      let shVal = 0;
      let lfoVal = 0;

      if (p.modMode === 'lorenz') {
        const l = this.lorenz.step(modRate, sr);
        lorX = l.x;
        lorY = l.y;
        rawModA = lorX;
        rawModB = lorY;
      } else if (p.modMode === 'sh') {
        shVal = this.sh.step(modRate, sr);
        rawModA = shVal;
        rawModB = shVal;
      } else {
        lfoVal = this.lfo.step(modRate, sr);
        rawModA = lfoVal;
        rawModB = lfoVal;
      }
      this.sModA += (rawModA - this.sModA) * this.modSmoothCoeff;
      this.sModB += (rawModB - this.sModB) * this.modSmoothCoeff;
      const modA = this.sModA;
      const modB = this.sModB;

      // 1b. 4-slot Modulation Matrix (0-alloc)
      let mPitch = 0;
      let mCutoff = 0;
      let mRes = 0;
      let mFm = 0;
      let mGrainPos = 0;
      let mDrive = 0;
      let mRevMix = 0;
      if (matrix) {
        let lorDone = p.modMode === 'lorenz';
        let shDone = p.modMode === 'sh';
        let lfoDone = p.modMode === 'lfo';
        for (let r = 0; r < matrix.length; r++) {
          const route = matrix[r];
          if (!route || route.source === 'none' || route.target === 'none' || route.amount === 0) {
            continue;
          }
          let srcVal = 0;
          if (route.source === 'lorenzX' || route.source === 'lorenzY') {
            if (!lorDone) {
              const l = this.lorenz.step(modRate, sr);
              lorX = l.x;
              lorY = l.y;
              lorDone = true;
            }
            srcVal = route.source === 'lorenzX' ? lorX : lorY;
          } else if (route.source === 'sh') {
            if (!shDone) {
              shVal = this.sh.step(modRate, sr);
              shDone = true;
            }
            srcVal = shVal;
          } else if (route.source === 'lfo') {
            if (!lfoDone) {
              lfoVal = this.lfo.step(modRate, sr);
              lfoDone = true;
            }
            srcVal = lfoVal;
          } else if (route.source === 'envFollow') {
            srcVal = this.envFollow;
          }
          const delta = srcVal * clamp(route.amount, -1, 1);
          switch (route.target) {
            case 'pitch':
              mPitch += delta;
              break;
            case 'cutoff':
              mCutoff += delta;
              break;
            case 'resonance':
              mRes += delta;
              break;
            case 'fmIndex':
              mFm += delta;
              break;
            case 'grainPos':
              mGrainPos += delta;
              break;
            case 'drive':
              mDrive += delta;
              break;
            case 'reverbMix':
              mRevMix += delta;
              break;
          }
        }
      }

      this.wowPhase += (TWO_PI * 0.42) / sr;
      if (this.wowPhase >= TWO_PI) this.wowPhase -= TWO_PI;
      const wow = Math.sin(this.wowPhase) * wowAmt;

      const pitchFactor = 1 + (modA * modDepth * 0.04 + wow * 0.025 + mPitch * 0.35);
      const effFreq = clamp(this.sBaseFreq * pitchFactor, 18, 2200);
      const effFmIdx = clamp(fmIdx + mFm * 4.0, 0, 8);
      const effGrainPos = clamp(grainPos + mGrainPos * 0.5, 0, 1);
      const effQ = clamp(this.sQ + mRes * 6.0, 0.5, 16);
      const effDrive = clamp(this.sDrive + mDrive * 6.0, 1, 18);
      const effRevMix = clamp(this.sReverbMix + mRevMix * 0.6, 0, 1);

      // 2. Sub-oscillator (PolyBLEP saw + soft sine sub)
      let subL = 0;
      let subR = 0;
      if (this.sSubMix > 0.001) {
        const dt1 = effFreq / sr;
        const dt2 = (effFreq * (1 + subDetune)) / sr;
        this.subPhase1 += dt1;
        if (this.subPhase1 >= 1) this.subPhase1 -= 1;
        this.subPhase2 += dt2;
        if (this.subPhase2 >= 1) this.subPhase2 -= 1;

        const saw = this.subPhase1 * 2 - 1 - polyBlep(this.subPhase1, dt1);
        const sine = Math.sin(this.subPhase2 * TWO_PI);
        subL = (saw * 0.5 + sine * 0.5) * this.sSubMix;
        subR = (saw * 0.45 + sine * 0.55) * this.sSubMix;
      }

      // 3. Noise + Hum + Crackle
      const w1 = this.rng.bipolar();
      const w2 = this.rng.bipolar();
      const pL = this.pinkL.process(w1);
      const pR = this.pinkR.process(w2);
      this.brownState = clamp(this.brownState * 0.994 + w1 * 0.045, -1, 1);

      const humFreq = p.humFreqHz === 60 ? 60 : 50;
      this.humPhase += (TWO_PI * humFreq) / sr;
      if (this.humPhase >= TWO_PI) this.humPhase -= TWO_PI;
      const hum = Math.sin(this.humPhase) * this.sHumMix * 0.35;

      const crackle =
        crackleDens > 0.005 && this.rng.next() < crackleDens * 0.0035
          ? this.rng.bipolar() * (0.35 + crackleDens * 0.55)
          : 0;

      const noiseL =
        w1 * this.sNoiseWhite * 0.45 +
        pL * this.sNoisePink * 0.8 +
        this.brownState * this.sNoiseBrown * 0.85 +
        hum +
        crackle;
      const noiseR =
        w2 * this.sNoiseWhite * 0.45 +
        pR * this.sNoisePink * 0.8 +
        this.brownState * this.sNoiseBrown * 0.85 +
        hum +
        crackle;

      // 4. Mechanical strikes + Karplus-Strong metallic resonators (fractional linear interpolation)
      if (strikeRate > 0.01 && this.sampleCounter >= this.nextStrikeSample) {
        this.strikeEnv = strikeInt * this.rng.range(0.5, 1.0);
        const gapSec = (1 / strikeRate) * this.rng.range(0.45, 1.55);
        this.nextStrikeSample = this.sampleCounter + Math.max(64, Math.floor(gapSec * sr));
      } else {
        this.strikeEnv *= 0.992;
      }
      this.sampleCounter++;

      let resL = 0;
      let resR = 0;
      if (this.sResMix > 0.001) {
        const exciter = (pL * 0.3 + w1 * this.strikeEnv * 0.75 + crackle * 0.5) * 0.5;
        for (let r = 0; r < 3; r++) {
          const line = this.resLines[r]!;
          const ratio = p.resonatorRatios[r] ?? 1;
          const delaySamp = clamp(sr / (effFreq * ratio), 16, line.buf.length - 2);
          const delayed = readCircularLinear(line.buf, line.idx - delaySamp);
          const filtered = line.lp.process(delayed, resDamp) * resDecay;
          line.buf[line.idx] = clamp(filtered + exciter * (r === 0 ? 0.8 : 0.45), -1.5, 1.5);
          line.idx = (line.idx + 1) % line.buf.length;
          if (r % 2 === 0) resL += delayed;
          else resR += delayed;
        }
        resL *= this.sResMix * 0.55;
        resR *= this.sResMix * 0.65;
      }

      // 5. FM 2-op + Ring Mod
      let fmOut = 0;
      if (this.sFmMix > 0.001 || this.sRingMix > 0.001) {
        this.fmModPhase += (TWO_PI * effFreq * fmRatio * (1 + modA * modDepth * 0.08)) / sr;
        if (this.fmModPhase >= TWO_PI) this.fmModPhase -= TWO_PI;
        const modSig = Math.sin(this.fmModPhase + this.fmPrevMod * fmFb);
        this.fmPrevMod = modSig;

        this.fmCarPhase += (TWO_PI * effFreq) / sr;
        if (this.fmCarPhase >= TWO_PI) this.fmCarPhase -= TWO_PI;
        const carSig = Math.sin(this.fmCarPhase + modSig * effFmIdx * (1 + modB * modDepth * 0.45));
        fmOut = carSig * this.sFmMix * 0.65;

        if (this.sRingMix > 0.001) {
          this.ringPhase += (TWO_PI * ringFreq) / sr;
          if (this.ringPhase >= TWO_PI) this.ringPhase -= TWO_PI;
          fmOut += carSig * Math.sin(this.ringPhase) * this.sRingMix * 0.55;
        }
      }

      // 6. Granular 8 slots (sample or synthetic wavetable, only when grainMix > 0.001)
      let grainL = 0;
      let grainR = 0;
      if (this.sGrainMix > 0.001) {
        if (this.grainSpawnTimer <= 0) {
          for (let g = 0; g < this.grains.length; g++) {
            const slot = this.grains[g]!;
            if (!slot.active) {
              slot.active = true;
              const normPos = effGrainPos + this.rng.bipolar() * grainSpray * 0.5;
              const wrappedNorm = ((normPos % 1) + 1) % 1;
              slot.pos = wrappedNorm * grainBufLen;
              slot.inc = this.hasCustomGrainSample
                ? grainPitch * grainDir
                : this.rng.pick(GRAIN_RATES) * (effFreq / 55) * grainPitch * grainDir;
              slot.age = 0;
              slot.len = grainLenSamp;
              slot.pan = this.rng.range(0.15, 0.85);
              break;
            }
          }
          this.grainSpawnTimer = grainSpawnInterval;
        }
        this.grainSpawnTimer--;

        for (let g = 0; g < this.grains.length; g++) {
          const slot = this.grains[g]!;
          if (!slot.active) continue;
          const win = 0.5 * (1 - Math.cos((TWO_PI * slot.age) / slot.len));
          const wrapped = ((slot.pos % grainBufLen) + grainBufLen) % grainBufLen;
          const idx0 = Math.floor(wrapped);
          const idx1 = idx0 + 1 < grainBufLen ? idx0 + 1 : 0;
          const frac = wrapped - idx0;
          const s0 = this.grainBuf[idx0] ?? 0;
          const s1 = this.grainBuf[idx1] ?? 0;
          const sample = (s0 + frac * (s1 - s0)) * win;
          grainL += sample * (1 - slot.pan);
          grainR += sample * slot.pan;
          slot.pos += slot.inc;
          slot.age++;
          if (slot.age >= slot.len) slot.active = false;
        }
        grainL *= this.sGrainMix * 0.42;
        grainR *= this.sGrainMix * 0.42;
      }

      const sumL = (subL + noiseL + resL + fmOut + grainL) * 0.55;
      const sumR = (subR + noiseR + resR + fmOut + grainR) * 0.55;

      // 7. ZDF SVF filter
      const modCutoff = clamp(this.sCutoff * (1 + modB * modDepth * 0.65 + mCutoff * 0.75), 25, sr * 0.44);
      const fL = this.svfL.process(sumL, modCutoff, effQ, sr, p.filterMode);
      const fR = this.svfR.process(sumR, modCutoff * 1.05, effQ, sr, p.filterMode);

      // 8. Bit-grit (sample-rate reduction) + Asymmetric Saturation + DC Blocker
      const holdStep = 1 + Math.floor(this.sBitGrit * 10);
      if (this.holdCounter === 0) {
        this.heldL = fL;
        this.heldR = fR;
      }
      this.holdCounter = (this.holdCounter + 1) % holdStep;

      const gritL = fL * (1 - this.sBitGrit * 0.65) + this.heldL * (this.sBitGrit * 0.65);
      const gritR = fR * (1 - this.sBitGrit * 0.65) + this.heldR * (this.sBitGrit * 0.65);

      const satL = this.dcL.process(asymmetricSaturate(gritL * 0.6, effDrive, this.sAsym));
      const satR = this.dcR.process(asymmetricSaturate(gritR * 0.6, effDrive, this.sAsym));

      // 9. Stereo feedback delay (fractional linear interpolation)
      const dLen = this.delayBufL.length;
      const readPos = this.delayWriteIdx - this.sDelaySamples;
      const delL = readCircularLinear(this.delayBufL, readPos);
      const delR = readCircularLinear(this.delayBufR, readPos);

      this.delayBufL[this.delayWriteIdx] = clamp(satL + delR * this.sDelayFeedback * 0.92, -1.5, 1.5);
      this.delayBufR[this.delayWriteIdx] = clamp(satR + delL * this.sDelayFeedback * 0.92, -1.5, 1.5);
      this.delayWriteIdx = (this.delayWriteIdx + 1) % dLen;

      let wetL = satL * (1 - this.sDelayMix * 0.45) + delL * this.sDelayMix;
      let wetR = satR * (1 - this.sDelayMix * 0.45) + delR * this.sDelayMix;

      // 9b. Dark 4-line FDN Reverb + Freeze
      if (effRevMix > 0.001 || tReverbFreeze) {
        this.reverb.processSample(wetL, wetR, this.sReverbDecay, this.sReverbDamp, tReverbFreeze);
        wetL = wetL * (1 - effRevMix * 0.45) + this.reverb.outL * effRevMix;
        wetR = wetR * (1 - effRevMix * 0.45) + this.reverb.outR * effRevMix;
      }

      // 9c. Tape / Cassette degradation
      if (this.sTapeWear > 0.001 || this.sTapeHiss > 0.001) {
        this.tape.processSample(wetL, wetR, this.sTapeWear, this.sTapeHiss, w1, w2);
        wetL = this.tape.outL;
        wetR = this.tape.outR;
      }

      // 10. Safety ceiling (-0.3 dBFS) + anti-NaN/Inf + envelope follower
      const finalL = softLimit(sanitizeSample(wetL * this.sMasterGain * this.activeEnv));
      const finalR = softLimit(sanitizeSample(wetR * this.sMasterGain * this.activeEnv));
      outL[i] = finalL;
      outR[i] = finalR;
      const absOut = 0.5 * (Math.abs(finalL) + Math.abs(finalR));
      this.envFollow += (absOut - this.envFollow) * (absOut > this.envFollow ? 0.02 : 0.0008);
    }
  }
}

/** Deterministic offline renderer using the exact same HybridDspEngine. */
export function renderPatchOffline(
  patch: SynthPatch,
  durationSec: number,
  sampleRate = 48000,
): StereoBuffer {
  const sr = clamp(sampleRate, 8000, 192000);
  const totalSamples = Math.max(1, Math.floor(clamp(durationSec, 0.1, 120) * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const engine = new HybridDspEngine(sr, patch, 1);
  engine.setActive(true);

  const blockSize = 128;
  const tmpL = new Float32Array(blockSize);
  const tmpR = new Float32Array(blockSize);
  const fadeOutSamples = Math.min(Math.floor(sr * 0.03), Math.floor(totalSamples * 0.1));

  for (let offset = 0; offset < totalSamples; offset += blockSize) {
    if (offset >= totalSamples - fadeOutSamples) {
      engine.setActive(false);
    }
    const len = Math.min(blockSize, totalSamples - offset);
    if (len === blockSize) {
      engine.processBlock(tmpL, tmpR);
      left.set(tmpL, offset);
      right.set(tmpR, offset);
    } else {
      const tailL = tmpL.subarray(0, len);
      const tailR = tmpR.subarray(0, len);
      engine.processBlock(tailL, tailR);
      left.set(tailL, offset);
      right.set(tailR, offset);
    }
  }

  return { left, right, sampleRate: sr };
}
