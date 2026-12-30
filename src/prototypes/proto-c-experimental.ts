import { createPRNG } from './prng.ts';
import {
  TWO_PI,
  StateVariableFilter,
  asymmetricSaturate,
  clamp,
  softLimit,
} from './dsp-utils.ts';
import type { PrototypeParams, StereoBuffer } from './types.ts';

interface GrainSlot {
  active: boolean;
  pos: number;
  inc: number;
  age: number;
  len: number;
  pan: number;
}

/**
 * Prototype C — Experimental Synthesis
 * Combines 2-op FM with feedback, Ring Modulation, bounded Lorenz chaotic modulation,
 * and a zero-allocation 4-grain micro-granular engine over a procedural source buffer.
 */
export function renderPrototypeC(params: PrototypeParams): StereoBuffer {
  const sr = clamp(params.sampleRate, 8000, 192000);
  const totalSamples = Math.max(1, Math.floor(clamp(params.durationSec, 0.1, 120) * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const rng = createPRNG(`C:${params.seed}`);
  const baseFreq = clamp(params.baseFreqHz, 20, 1600);
  const grit = clamp(params.grit, 0, 1);
  const mod = clamp(params.modulation, 0, 1);
  const cutoffNorm = clamp(params.cutoffNorm, 0, 1);

  // Pre-generated 1-second procedural wavetable for granular cloud (outside sample loop)
  const grainBufLen = Math.floor(sr);
  const grainSource = new Float32Array(grainBufLen);
  const h1 = rng.range(1.4, 2.7);
  const h2 = rng.range(3.1, 5.9);
  for (let n = 0; n < grainBufLen; n++) {
    const t = n / sr;
    const harmonic =
      Math.sin(TWO_PI * baseFreq * t) * 0.5 +
      Math.sin(TWO_PI * baseFreq * h1 * t) * 0.3 +
      Math.sin(TWO_PI * baseFreq * h2 * t) * 0.2;
    grainSource[n] = Math.tanh(harmonic * (1 + grit * 2)) * 0.7 + rng.bipolar() * 0.15;
  }

  // Pre-allocated 4 grain slots (zero allocation in loop)
  const grains: GrainSlot[] = Array.from({ length: 4 }, () => ({
    active: false,
    pos: 0,
    inc: 1,
    age: 0,
    len: Math.floor(sr * 0.08),
    pan: 0.5,
  }));
  let grainSpawnTimer = 0;
  const grainSpawnInterval = Math.max(128, Math.floor(sr * 0.045));

  // Lorenz attractor state (discretized, normalized)
  let lx = 0.1 + rng.bipolar() * 0.05;
  let ly = 0.0;
  let lz = 25.0;
  const sigma = 10;
  const rho = 28;
  const beta = 8 / 3;
  const dt = 0.00045 * (0.4 + mod * 1.6);

  // FM 2-op + Ring Mod phases
  let carPhase = rng.next() * TWO_PI;
  let modPhase = rng.next() * TWO_PI;
  let ringPhase = rng.next() * TWO_PI;
  let prevModOut = 0;

  const modRatio = rng.pick([0.5, 1.414, 1.732, 2.618]);
  const ringFreq = baseFreq * rng.range(0.31, 0.89);

  const svfL = new StateVariableFilter();
  const svfR = new StateVariableFilter();
  const fadeSamples = Math.min(Math.floor(sr * 0.03), Math.floor(totalSamples * 0.1));

  for (let i = 0; i < totalSamples; i++) {
    let env = 1;
    if (i < fadeSamples) env = i / fadeSamples;
    else if (i > totalSamples - fadeSamples) env = (totalSamples - i) / fadeSamples;

    // Step Lorenz attractor every sample (cheap 6 ops)
    const dx = sigma * (ly - lx);
    const dy = lx * (rho - lz) - ly;
    const dz = lx * ly - beta * lz;
    lx = clamp(lx + dx * dt, -30, 30);
    ly = clamp(ly + dy * dt, -30, 30);
    lz = clamp(lz + dz * dt, 0, 60);

    const chaosX = clamp(lx / 20, -1, 1);
    const chaosY = clamp(ly / 25, -1, 1);
    const chaosZ = clamp((lz - 25) / 20, -1, 1);

    // 2-op FM with self-feedback
    const fmIndex = (0.4 + grit * 3.8) * (1 + chaosY * mod * 0.6);
    const fbAmount = 0.15 + grit * 0.55;
    modPhase += (TWO_PI * baseFreq * modRatio * (1 + chaosX * mod * 0.08)) / sr;
    if (modPhase >= TWO_PI) modPhase -= TWO_PI;
    const modOut = Math.sin(modPhase + prevModOut * fbAmount);
    prevModOut = modOut;

    carPhase += (TWO_PI * baseFreq * (1 + chaosZ * mod * 0.04)) / sr;
    if (carPhase >= TWO_PI) carPhase -= TWO_PI;
    const fmSample = Math.sin(carPhase + modOut * fmIndex);

    // Ring modulation
    ringPhase += (TWO_PI * ringFreq) / sr;
    if (ringPhase >= TWO_PI) ringPhase -= TWO_PI;
    const ringSample = fmSample * Math.sin(ringPhase);

    // Micro-granular cloud
    if (grainSpawnTimer <= 0) {
      for (let g = 0; g < grains.length; g++) {
        const slot = grains[g]!;
        if (!slot.active) {
          slot.active = true;
          slot.pos = Math.floor(rng.next() * grainBufLen);
          slot.inc = rng.pick([0.5, 0.75, 1.0, 1.25]) * (1 + chaosX * 0.08);
          slot.age = 0;
          slot.len = Math.floor(sr * rng.range(0.05, 0.16));
          slot.pan = rng.range(0.15, 0.85);
          break;
        }
      }
      grainSpawnTimer = grainSpawnInterval;
    }
    grainSpawnTimer--;

    let grainL = 0;
    let grainR = 0;
    for (let g = 0; g < grains.length; g++) {
      const slot = grains[g]!;
      if (!slot.active) continue;
      const win = 0.5 * (1 - Math.cos((TWO_PI * slot.age) / slot.len));
      const idx = Math.floor(slot.pos) % grainBufLen;
      const sample = (grainSource[idx < 0 ? idx + grainBufLen : idx] ?? 0) * win;
      grainL += sample * (1 - slot.pan);
      grainR += sample * slot.pan;
      slot.pos += slot.inc;
      slot.age++;
      if (slot.age >= slot.len) slot.active = false;
    }

    const dryMix = fmSample * 0.45 + ringSample * (0.2 + grit * 0.35);
    const rawL = dryMix + grainL * 0.55;
    const rawR = dryMix + grainR * 0.55;

    const cutoff = clamp(140 + cutoffNorm * 2600 + chaosY * mod * 750, 40, sr * 0.38);
    const q = 1.4 + cutoffNorm * 5.2;
    const fL = svfL.process(rawL, cutoff, q, sr, 'lp');
    const fR = svfR.process(rawR, cutoff * 1.06, q, sr, 'lp');

    const satL = asymmetricSaturate(fL, 1.2 + grit * 6.5, 0.1 * grit);
    const satR = asymmetricSaturate(fR, 1.2 + grit * 6.5, 0.1 * grit);

    left[i] = softLimit(satL * env * 0.75);
    right[i] = softLimit(satR * env * 0.75);
  }

  return { left, right, sampleRate: sr };
}
