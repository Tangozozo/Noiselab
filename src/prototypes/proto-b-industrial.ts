import { createPRNG } from './prng.ts';
import {
  PinkNoiseFilter,
  StateVariableFilter,
  OnePoleLP,
  TWO_PI,
  asymmetricSaturate,
  clamp,
  softLimit,
} from './dsp-utils.ts';
import type { PrototypeParams, StereoBuffer } from './types.ts';

/**
 * Prototype B — Noise & Industrial Synthesis
 * Combines pink/brown noise, 3 metallic Karplus-Strong / resonant delay lines,
 * irregular mechanical impulses, tape wow/flutter, electrical crackle, and asymmetric bit-grit.
 */
export function renderPrototypeB(params: PrototypeParams): StereoBuffer {
  const sr = clamp(params.sampleRate, 8000, 192000);
  const totalSamples = Math.max(1, Math.floor(clamp(params.durationSec, 0.1, 120) * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const rng = createPRNG(`B:${params.seed}`);
  const baseFreq = clamp(params.baseFreqHz, 24, 1200);
  const grit = clamp(params.grit, 0, 1);
  const mod = clamp(params.modulation, 0, 1);
  const cutoffNorm = clamp(params.cutoffNorm, 0, 1);

  // Pre-allocated metallic delay lines (inharmonic ratios for industrial girders/plates)
  const ratios = [1, 1.414, 2.31];
  const delayLines = ratios.map((r) => {
    const len = clamp(Math.round(sr / (baseFreq * r)), 16, Math.floor(sr * 0.25));
    return {
      buf: new Float32Array(len),
      idx: 0,
      lp: new OnePoleLP(),
      decay: 0.965 + cutoffNorm * 0.031, // up to 0.996
    };
  });

  const pinkL = new PinkNoiseFilter();
  const pinkR = new PinkNoiseFilter();
  const svfL = new StateVariableFilter();
  const svfR = new StateVariableFilter();

  let brownState = 0;
  let wowPhase = rng.next() * TWO_PI;
  const wowFreq = rng.range(0.15, 0.65);

  // Irregular mechanical impulse scheduler
  let nextStrike = Math.floor(sr * rng.range(0.02, 0.18));
  let strikeEnv = 0;

  // Sample-rate reduction (lo-fi / digital corruption edge)
  const holdStep = 1 + Math.floor(grit * 5);
  let holdCounter = 0;
  let heldL = 0;
  let heldR = 0;

  const fadeSamples = Math.min(Math.floor(sr * 0.03), Math.floor(totalSamples * 0.1));
  const humFreq = rng.pick([50, 60]);
  let humPhase = 0;

  for (let i = 0; i < totalSamples; i++) {
    let env = 1;
    if (i < fadeSamples) env = i / fadeSamples;
    else if (i > totalSamples - fadeSamples) env = (totalSamples - i) / fadeSamples;

    const w1 = rng.bipolar();
    const w2 = rng.bipolar();

    // Brown noise (leaky integrator)
    brownState = clamp(brownState * 0.994 + w1 * 0.045, -1, 1);

    const pL = pinkL.process(w1);
    const pR = pinkR.process(w2);

    // Irregular mechanical strike burst
    if (i >= nextStrike) {
      strikeEnv = rng.range(0.45, 1.0);
      const minGap = Math.floor(sr * (0.06 + (1 - mod) * 0.35));
      const maxGap = Math.floor(sr * (0.25 + (1 - mod) * 0.75));
      nextStrike = i + Math.floor(rng.range(minGap, maxGap));
    } else {
      strikeEnv *= 0.992;
    }

    // Electrical crackle (sparse micro-impulses)
    const crackle = rng.next() < 0.0008 + grit * 0.003 ? rng.bipolar() * (0.35 + grit * 0.5) : 0;

    // 50/60 Hz mains hum
    humPhase += (TWO_PI * humFreq) / sr;
    if (humPhase >= TWO_PI) humPhase -= TWO_PI;
    const hum = Math.sin(humPhase) * (0.05 + grit * 0.08);

    // Tape wow/flutter
    wowPhase += (TWO_PI * wowFreq) / sr;
    if (wowPhase >= TWO_PI) wowPhase -= TWO_PI;
    const wow = Math.sin(wowPhase) * mod;

    const exciter = (pL * 0.35 + w1 * strikeEnv * 0.7 + crackle) * 0.5;

    // Metallic resonator bank
    let resSumL = 0;
    let resSumR = 0;
    for (let d = 0; d < delayLines.length; d++) {
      const line = delayLines[d]!;
      const delayed = line.buf[line.idx] ?? 0;
      const dampCoeff = clamp(0.25 + cutoffNorm * 0.55 - grit * 0.1, 0.1, 0.85);
      const filtered = line.lp.process(delayed, dampCoeff) * line.decay;
      line.buf[line.idx] = clamp(filtered + exciter * (d === 0 ? 0.8 : 0.45), -1.5, 1.5);
      line.idx = (line.idx + 1) % line.buf.length;

      if (d % 2 === 0) resSumL += delayed;
      else resSumR += delayed;
    }

    const mixL = brownState * 0.55 + pL * 0.45 + resSumL * 0.45 + hum + crackle * 0.4;
    const mixR = brownState * 0.55 + pR * 0.45 + resSumR * 0.55 + hum + crackle * 0.4;

    const bpCutoff = clamp(120 + cutoffNorm * 2200 + wow * 320, 45, sr * 0.38);
    const fL = svfL.process(mixL, bpCutoff, 1.6 + cutoffNorm * 4.5, sr, 'lp');
    const fR = svfR.process(mixR, bpCutoff * 1.08, 1.6 + cutoffNorm * 4.5, sr, 'lp');

    // Sample-and-hold grit (subtle unless grit is high)
    if (holdCounter === 0) {
      heldL = fL;
      heldR = fR;
    }
    holdCounter = (holdCounter + 1) % holdStep;

    const dirtyL = fL * (1 - grit * 0.4) + heldL * (grit * 0.4);
    const dirtyR = fR * (1 - grit * 0.4) + heldR * (grit * 0.4);

    const satL = asymmetricSaturate(dirtyL, 1.5 + grit * 8.5, 0.16 * grit);
    const satR = asymmetricSaturate(dirtyR, 1.5 + grit * 8.5, 0.16 * grit);

    left[i] = softLimit(satL * env * 0.8);
    right[i] = softLimit(satR * env * 0.8);
  }

  return { left, right, sampleRate: sr };
}
