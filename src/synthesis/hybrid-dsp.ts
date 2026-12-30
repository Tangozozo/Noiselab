import type { SynthPatch } from '../contracts/index.ts';
import type { StereoBuffer } from '../prototypes/types.ts';
import { createPRNG, type PRNG } from '../prototypes/prng.ts';
import {
  OnePoleLP,
  PinkNoiseFilter,
  StateVariableFilter,
  TWO_PI,
  asymmetricSaturate,
  clamp,
  sanitizeSample,
  softLimit,
} from '../prototypes/dsp-utils.ts';
import {
  LfoModulator,
  LorenzModulator,
  SampleAndHoldModulator,
} from '../modulation/modulators.ts';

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

/**
 * Zero-allocation real-time hybrid DSP engine shared between AudioWorklet and offline export.
 * All continuous parameters are smoothed per sample to prevent clicks during live control.
 */
export class HybridDspEngine {
  private readonly sampleRate: number;
  private readonly rng: PRNG;
  private targetPatch: SynthPatch;

  // Smoothed continuous parameters
  private sBaseFreq: number;
  private sCutoff: number;
  private sQ: number;
  private sDrive: number;
  private sAsym: number;
  private sBitGrit: number;
  private sMasterGain: number;
  private sSubMix: number;
  private sNoiseWhite: number;
  private sNoisePink: number;
  private sNoiseBrown: number;
  private sHumMix: number;
  private sResMix: number;
  private sFmMix: number;
  private sRingMix: number;
  private sGrainMix: number;
  private sDelayMix: number;
  private sDelayFeedback: number;
  private sDelaySamples: number;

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

  // Micro-granular 4 pre-allocated slots + 1s wavetable
  private readonly grainBuf: Float32Array;
  private readonly grains: GrainSlot[];
  private grainSpawnTimer = 0;

  // Filters & Bit-grit
  private readonly svfL = new StateVariableFilter();
  private readonly svfR = new StateVariableFilter();
  private holdCounter = 0;
  private heldL = 0;
  private heldR = 0;

  // Stereo feedback delay (pre-allocated 1 second max)
  private readonly delayBufL: Float32Array;
  private readonly delayBufR: Float32Array;
  private delayWriteIdx = 0;

  constructor(sampleRate: number, initialPatch: SynthPatch) {
    this.sampleRate = clamp(sampleRate, 8000, 192000);
    this.targetPatch = { ...initialPatch };
    this.rng = createPRNG(`${initialPatch.engineVersion}:${initialPatch.family}:${initialPatch.seed}`);

    // ~20ms parameter smoothing, ~25ms start/stop envelope, ~2ms S&H anti-click smoothing
    this.smoothCoeff = 1 - Math.exp(-1 / (0.02 * this.sampleRate));
    this.envCoeff = 1 - Math.exp(-1 / (0.025 * this.sampleRate));
    this.modSmoothCoeff = 1 - Math.exp(-1 / (0.002 * this.sampleRate));

    // Initialize smoothed values directly to avoid startup sweep
    this.sBaseFreq = clamp(initialPatch.baseFreqHz, 20, 1600);
    this.sCutoff = clamp(initialPatch.cutoffHz, 25, this.sampleRate * 0.42);
    this.sQ = clamp(initialPatch.resonanceQ, 0.5, 16);
    this.sDrive = clamp(initialPatch.drive, 1, 18);
    this.sAsym = clamp(initialPatch.asymmetry, 0, 0.4);
    this.sBitGrit = clamp(initialPatch.bitGrit, 0, 1);
    this.sMasterGain = clamp(initialPatch.masterGain, 0, 1);
    this.sSubMix = clamp(initialPatch.subMix, 0, 1);
    this.sNoiseWhite = clamp(initialPatch.noiseWhiteMix, 0, 1);
    this.sNoisePink = clamp(initialPatch.noisePinkMix, 0, 1);
    this.sNoiseBrown = clamp(initialPatch.noiseBrownMix, 0, 1);
    this.sHumMix = clamp(initialPatch.humMix, 0, 1);
    this.sResMix = clamp(initialPatch.resonatorMix, 0, 1);
    this.sFmMix = clamp(initialPatch.fmMix, 0, 1);
    this.sRingMix = clamp(initialPatch.ringMix, 0, 1);
    this.sGrainMix = clamp(initialPatch.grainMix, 0, 1);
    this.sDelayMix = clamp(initialPatch.delayMix, 0, 1);
    this.sDelayFeedback = clamp(initialPatch.delayFeedback, 0, 0.88);
    this.sDelaySamples = clamp((initialPatch.delayTimeMs / 1000) * this.sampleRate, 64, this.sampleRate - 2);

    this.lorenz = new LorenzModulator(this.rng);
    this.sh = new SampleAndHoldModulator(this.rng);
    this.lfo = new LfoModulator(this.rng);

    const maxResLen = Math.ceil(this.sampleRate / 18);
    this.resLines = [0, 1, 2].map(() => ({
      buf: new Float32Array(maxResLen),
      idx: 0,
      lp: new OnePoleLP(),
    }));

    // Pre-generate 1s harmonic/noisy wavetable for granular cloud
    const grainLen = Math.floor(this.sampleRate);
    this.grainBuf = new Float32Array(grainLen);
    const h1 = this.rng.range(1.4, 2.7);
    const h2 = this.rng.range(3.1, 5.9);
    for (let n = 0; n < grainLen; n++) {
      const t = n / this.sampleRate;
      const tone =
        Math.sin(TWO_PI * 55 * t) * 0.5 +
        Math.sin(TWO_PI * 55 * h1 * t) * 0.3 +
        Math.sin(TWO_PI * 55 * h2 * t) * 0.2;
      this.grainBuf[n] = Math.tanh(tone * 1.8) * 0.7 + this.rng.bipolar() * 0.15;
    }

    this.grains = Array.from({ length: 4 }, () => ({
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
  }

  setActive(active: boolean): void {
    this.active = active;
  }

  setTargetPatch(patch: SynthPatch): void {
    this.targetPatch = { ...patch };
  }

  /** Renders a stereo block in-place with zero allocations. */
  processBlock(outL: Float32Array, outR: Float32Array): void {
    const p = this.targetPatch;
    const sr = this.sampleRate;
    const sc = this.smoothCoeff;
    const ec = this.envCoeff;
    const targetEnv = this.active ? 1 : 0;

    const tBaseFreq = clamp(p.baseFreqHz, 20, 1600);
    const tCutoff = clamp(p.cutoffHz, 25, sr * 0.42);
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
    const grainBufLen = this.grainBuf.length;

    for (let i = 0; i < outL.length; i++) {
      // Smooth continuous targets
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

      // 1. Modulation
      let rawModA = 0;
      let rawModB = 0;
      if (p.modMode === 'lorenz') {
        const l = this.lorenz.step(modRate, sr);
        rawModA = l.x;
        rawModB = l.y;
      } else if (p.modMode === 'sh') {
        rawModA = this.sh.step(modRate, sr);
        rawModB = rawModA;
      } else {
        rawModA = this.lfo.step(modRate, sr);
        rawModB = rawModA;
      }
      this.sModA += (rawModA - this.sModA) * this.modSmoothCoeff;
      this.sModB += (rawModB - this.sModB) * this.modSmoothCoeff;
      const modA = this.sModA;
      const modB = this.sModB;

      this.wowPhase += (TWO_PI * 0.42) / sr;
      if (this.wowPhase >= TWO_PI) this.wowPhase -= TWO_PI;
      const wow = Math.sin(this.wowPhase) * wowAmt;

      const pitchFactor = 1 + (modA * modDepth * 0.04 + wow * 0.025);
      const effFreq = clamp(this.sBaseFreq * pitchFactor, 18, 2200);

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

      // 4. Mechanical strikes + Karplus-Strong metallic resonators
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
          const targetLen = clamp(Math.round(sr / (effFreq * ratio)), 16, line.buf.length - 1);
          const readIdx = line.idx % targetLen;
          const delayed = line.buf[readIdx] ?? 0;
          const filtered = line.lp.process(delayed, resDamp) * resDecay;
          line.buf[readIdx] = clamp(filtered + exciter * (r === 0 ? 0.8 : 0.45), -1.5, 1.5);
          line.idx = (readIdx + 1) % targetLen;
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
        const carSig = Math.sin(this.fmCarPhase + modSig * fmIdx * (1 + modB * modDepth * 0.45));
        fmOut = carSig * this.sFmMix * 0.65;

        if (this.sRingMix > 0.001) {
          this.ringPhase += (TWO_PI * ringFreq) / sr;
          if (this.ringPhase >= TWO_PI) this.ringPhase -= TWO_PI;
          fmOut += carSig * Math.sin(this.ringPhase) * this.sRingMix * 0.55;
        }
      }

      // 6. Micro-granular 4 slots (only when grainMix > 0.001)
      let grainL = 0;
      let grainR = 0;
      if (this.sGrainMix > 0.001) {
        if (this.grainSpawnTimer <= 0) {
          for (let g = 0; g < this.grains.length; g++) {
            const slot = this.grains[g]!;
            if (!slot.active) {
              slot.active = true;
              slot.pos = Math.floor(this.rng.next() * grainBufLen);
              slot.inc = this.rng.pick(GRAIN_RATES) * (effFreq / 55);
              slot.age = 0;
              slot.len = Math.max(128, Math.floor((clamp(p.grainSizeMs, 25, 250) / 1000) * sr));
              slot.pan = this.rng.range(0.15, 0.85);
              break;
            }
          }
          this.grainSpawnTimer = Math.max(128, Math.floor(sr * 0.045));
        }
        this.grainSpawnTimer--;

        for (let g = 0; g < this.grains.length; g++) {
          const slot = this.grains[g]!;
          if (!slot.active) continue;
          const win = 0.5 * (1 - Math.cos((TWO_PI * slot.age) / slot.len));
          const idx = Math.floor(slot.pos) % grainBufLen;
          const sample = (this.grainBuf[idx < 0 ? idx + grainBufLen : idx] ?? 0) * win;
          grainL += sample * (1 - slot.pan);
          grainR += sample * slot.pan;
          slot.pos += slot.inc;
          slot.age++;
          if (slot.age >= slot.len) slot.active = false;
        }
        grainL *= this.sGrainMix * 0.55;
        grainR *= this.sGrainMix * 0.55;
      }

      // Sum dry sources with headroom scaling
      const sumL = (subL + noiseL + resL + fmOut + grainL) * 0.55;
      const sumR = (subR + noiseR + resR + fmOut + grainR) * 0.55;

      // 7. SVF 2x oversampled filter
      const modCutoff = clamp(this.sCutoff * (1 + modB * modDepth * 0.65), 25, sr * 0.4);
      const fL = this.svfL.process(sumL, modCutoff, this.sQ, sr, p.filterMode);
      const fR = this.svfR.process(sumR, modCutoff * 1.05, this.sQ, sr, p.filterMode);

      // 8. Bit-grit (sample-rate reduction) + Asymmetric Saturation
      const holdStep = 1 + Math.floor(this.sBitGrit * 10);
      if (this.holdCounter === 0) {
        this.heldL = fL;
        this.heldR = fR;
      }
      this.holdCounter = (this.holdCounter + 1) % holdStep;

      const gritL = fL * (1 - this.sBitGrit * 0.65) + this.heldL * (this.sBitGrit * 0.65);
      const gritR = fR * (1 - this.sBitGrit * 0.65) + this.heldR * (this.sBitGrit * 0.65);

      const satL = asymmetricSaturate(gritL * 0.6, this.sDrive, this.sAsym);
      const satR = asymmetricSaturate(gritR * 0.6, this.sDrive, this.sAsym);

      // 9. Stereo feedback delay (ping-pong cross-bleed)
      const dLen = this.delayBufL.length;
      const readIdx = (this.delayWriteIdx - Math.floor(this.sDelaySamples) + dLen) % dLen;
      const delL = this.delayBufL[readIdx] ?? 0;
      const delR = this.delayBufR[readIdx] ?? 0;

      this.delayBufL[this.delayWriteIdx] = clamp(satL + delR * this.sDelayFeedback * 0.92, -1.5, 1.5);
      this.delayBufR[this.delayWriteIdx] = clamp(satR + delL * this.sDelayFeedback * 0.92, -1.5, 1.5);
      this.delayWriteIdx = (this.delayWriteIdx + 1) % dLen;

      const wetL = satL * (1 - this.sDelayMix * 0.45) + delL * this.sDelayMix;
      const wetR = satR * (1 - this.sDelayMix * 0.45) + delR * this.sDelayMix;

      // 10. Safety ceiling (-0.3 dBFS) + anti-NaN/Inf
      outL[i] = softLimit(sanitizeSample(wetL * this.sMasterGain * this.activeEnv));
      outR[i] = softLimit(sanitizeSample(wetR * this.sMasterGain * this.activeEnv));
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

  const engine = new HybridDspEngine(sr, patch);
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
