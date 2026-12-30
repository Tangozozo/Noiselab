import { createPRNG } from './prng.ts';
import { PinkNoiseFilter, StateVariableFilter, clamp, softLimit, TWO_PI } from './dsp-utils.ts';
import { analyzeStereoBuffer } from './dsp-metrics.ts';

export interface ChaosVsRandomResult {
  mode: 'chaos-lorenz' | 'random-sh';
  avgWindowRmsVarianceDb: number;
  avgSpectralCentroidHz: number;
  avgLag1Autocorr: number;
  avgClickCount: number;
  totalNanInf: number;
  avgRenderMs: number;
  deterministicVerified: boolean;
}

/**
 * Controlled experiment: Lorenz chaotic modulation vs Sample & Hold random modulation
 * driving the exact same pink-noise + resonant SVF substrate across 10 fixed seeds.
 */
function renderSubstrate(seed: string, mode: 'chaos-lorenz' | 'random-sh'): {
  left: Float32Array;
  right: Float32Array;
  lag1Autocorr: number;
  renderMs: number;
} {
  const sr = 48000;
  const totalSamples = sr * 3; // 3 seconds per seed
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const rng = createPRNG(`EXP:${mode}:${seed}`);
  const pink = new PinkNoiseFilter();
  const svf = new StateVariableFilter();

  // Lorenz state
  let lx = 0.1 + rng.bipolar() * 0.05;
  let ly = 0;
  let lz = 25;
  const dt = 0.00055;

  // Sample & Hold state (updates every ~120ms)
  const shInterval = Math.floor(sr * 0.12);
  let shCounter = 0;
  let shVal = rng.bipolar();

  // Track modulation trajectory autocorrelation (lag = 10ms)
  const modStep = Math.floor(sr * 0.01);
  const modTrace: number[] = [];

  const t0 = performance.now();
  let phase = 0;

  for (let i = 0; i < totalSamples; i++) {
    let modSignal = 0;
    if (mode === 'chaos-lorenz') {
      const dx = 10 * (ly - lx);
      const dy = lx * (28 - lz) - ly;
      const dz = lx * ly - (8 / 3) * lz;
      lx = clamp(lx + dx * dt, -30, 30);
      ly = clamp(ly + dy * dt, -30, 30);
      lz = clamp(lz + dz * dt, 0, 60);
      modSignal = clamp(lx / 20, -1, 1);
    } else {
      if (shCounter <= 0) {
        shVal = rng.bipolar();
        shCounter = shInterval;
      }
      shCounter--;
      modSignal = shVal;
    }

    if (i % modStep === 0) modTrace.push(modSignal);

    phase += (TWO_PI * 55) / sr;
    if (phase >= TWO_PI) phase -= TWO_PI;

    const src = Math.sin(phase) * 0.4 + pink.process(rng.bipolar()) * 0.7;
    const cutoff = clamp(420 + modSignal * 340, 60, 4000);
    const out = softLimit(svf.process(src, cutoff, 4.5, sr, 'bp') * 1.3);
    left[i] = out;
    right[i] = out;
  }

  const renderMs = performance.now() - t0;

  // Compute lag-1 autocorrelation of modulation trajectory (continuity indicator)
  let num = 0;
  let den = 0;
  const mean = modTrace.reduce((a, b) => a + b, 0) / Math.max(1, modTrace.length);
  for (let k = 0; k < modTrace.length - 1; k++) {
    const a = (modTrace[k] ?? 0) - mean;
    const b = (modTrace[k + 1] ?? 0) - mean;
    num += a * b;
    den += a * a;
  }
  const lag1Autocorr = den > 1e-9 ? num / den : 0;

  return { left, right, lag1Autocorr, renderMs };
}

export function runChaosVsRandomExperiment(): {
  chaos: ChaosVsRandomResult;
  random: ChaosVsRandomResult;
} {
  const seeds = Array.from({ length: 10 }, (_, idx) => `seed-${idx + 1}`);

  const runMode = (mode: 'chaos-lorenz' | 'random-sh'): ChaosVsRandomResult => {
    let varSum = 0;
    let centSum = 0;
    let acSum = 0;
    let clickSum = 0;
    let nanInf = 0;
    let msSum = 0;
    let detOk = true;

    for (const s of seeds) {
      const r1 = renderSubstrate(s, mode);
      const r2 = renderSubstrate(s, mode);
      const m1 = analyzeStereoBuffer(r1.left, r1.right, 48000);
      const m2 = analyzeStereoBuffer(r2.left, r2.right, 48000);
      if (m1.audioHash !== m2.audioHash) detOk = false;

      varSum += m1.windowRmsVarianceDb;
      centSum += m1.spectralCentroidHz;
      acSum += r1.lag1Autocorr;
      clickSum += m1.clickCount;
      nanInf += m1.nanCount + m1.infCount;
      msSum += r1.renderMs;
    }

    const n = seeds.length;
    return {
      mode,
      avgWindowRmsVarianceDb: varSum / n,
      avgSpectralCentroidHz: centSum / n,
      avgLag1Autocorr: acSum / n,
      avgClickCount: clickSum / n,
      totalNanInf: nanInf,
      avgRenderMs: msSum / n,
      deterministicVerified: detOk,
    };
  };

  return {
    chaos: runMode('chaos-lorenz'),
    random: runMode('random-sh'),
  };
}
