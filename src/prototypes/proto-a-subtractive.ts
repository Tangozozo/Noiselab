import { createPRNG } from './prng.ts';
import {
  TWO_PI,
  StateVariableFilter,
  asymmetricSaturate,
  clamp,
  softLimit,
} from './dsp-utils.ts';
import type { PrototypeParams, StereoBuffer } from './types.ts';

/** PolyBLEP anti-aliasing correction for phase discontinuities. */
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
 * Prototype A — Subtractive Synthesis
 * Dual detuned oscillators (PolyBLEP saw + pulse) -> SVF resonant filter -> LFO -> asymmetric saturation.
 * Slow drone envelope with anti-click fade-in/out.
 */
export function renderPrototypeA(params: PrototypeParams): StereoBuffer {
  const sr = clamp(params.sampleRate, 8000, 192000);
  const totalSamples = Math.max(1, Math.floor(clamp(params.durationSec, 0.1, 120) * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const rng = createPRNG(`A:${params.seed}`);
  const baseFreq = clamp(params.baseFreqHz, 20, 2000);
  const grit = clamp(params.grit, 0, 1);
  const mod = clamp(params.modulation, 0, 1);
  const cutoffNorm = clamp(params.cutoffNorm, 0, 1);

  const detuneRatio = 1 + rng.range(0.004, 0.018);
  const lfoFreq = rng.range(0.08, 0.45) * (0.4 + mod * 1.6);
  const baseCutoff = 90 + cutoffNorm * 2800;
  const q = 1.2 + cutoffNorm * 6.5;
  const drive = 1 + grit * 7.5;
  const pulseWidth = rng.range(0.22, 0.48);

  const svfL = new StateVariableFilter();
  const svfR = new StateVariableFilter();

  let phase1 = rng.next();
  let phase2 = rng.next();
  let lfoPhase = rng.next() * TWO_PI;

  const fadeSamples = Math.min(Math.floor(sr * 0.03), Math.floor(totalSamples * 0.1));

  for (let i = 0; i < totalSamples; i++) {
    // Slow drone ADSR-like contour (attack, sustain, release)
    let env = 1;
    if (i < fadeSamples) env = i / fadeSamples;
    else if (i > totalSamples - fadeSamples) env = (totalSamples - i) / fadeSamples;

    const lfo = Math.sin(lfoPhase);
    lfoPhase += (TWO_PI * lfoFreq) / sr;
    if (lfoPhase >= TWO_PI) lfoPhase -= TWO_PI;

    const pitchMod = 1 + lfo * mod * 0.025;
    const f1 = baseFreq * pitchMod;
    const f2 = baseFreq * detuneRatio * (1 - lfo * mod * 0.015);

    const dt1 = f1 / sr;
    const dt2 = f2 / sr;

    phase1 += dt1;
    if (phase1 >= 1) phase1 -= 1;

    phase2 += dt2;
    if (phase2 >= 1) phase2 -= 1;

    // Anti-aliased PolyBLEP sawtooth + pulse sub-oscillator
    const saw = phase1 * 2 - 1 - polyBlep(phase1, dt1);
    const pulseRaw = phase2 < pulseWidth ? 0.75 : -0.75;
    const pulseOffset = (phase2 - pulseWidth + 1) % 1;
    const pulse = pulseRaw + 0.75 * (polyBlep(phase2, dt2) - polyBlep(pulseOffset, dt2));

    const rawL = saw * 0.6 + pulse * 0.4;
    const rawR = saw * 0.45 + pulse * 0.55;

    const cutoff = clamp(baseCutoff * (1 + lfo * mod * 0.65), 40, sr * 0.38);
    const filtL = svfL.process(rawL, cutoff, q, sr, 'lp');
    const filtR = svfR.process(rawR, cutoff * 1.03, q, sr, 'lp');

    const satL = asymmetricSaturate(filtL * 0.55, drive, 0.08 * grit);
    const satR = asymmetricSaturate(filtR * 0.55, drive, 0.08 * grit);

    left[i] = softLimit(satL * env * 0.75);
    right[i] = softLimit(satR * env * 0.75);
  }

  return { left, right, sampleRate: sr };
}
