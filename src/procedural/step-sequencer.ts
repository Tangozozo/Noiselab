import { createPRNG } from '../core/prng.ts';
import { clamp } from '../core/dsp-utils.ts';

export type SeqDivision = 0.25 | 0.5 | 1 | 2 | 4;
export type SeqAutoTarget = 'off' | 'tone' | 'grit' | 'chaos' | 'space' | 'morph';

export interface SeqStep {
  active: boolean;
  accent: boolean;
  pitchSemi: number; // [-12..+12]
  autoValue: number; // [0..1]
}

/**
 * Generates an evenly spaced Euclidean rhythm of `pulses` hits over `steps` slots,
 * rotated circularly by `rotation`.
 */
export function generateEuclideanPattern(steps: number, pulses: number, rotation = 0): boolean[] {
  const n = Math.max(1, Math.floor(steps));
  const k = clamp(Math.floor(pulses), 0, n);
  const raw: boolean[] = new Array<boolean>(n).fill(false);

  if (k === 0) return raw;
  if (k === n) return raw.fill(true);

  let bucket = 0;
  for (let i = 0; i < n; i++) {
    bucket += k;
    if (bucket >= n) {
      bucket -= n;
      raw[i] = true;
    }
  }

  const rot = ((Math.floor(rotation) % n) + n) % n;
  if (rot === 0) return raw;

  const rotated: boolean[] = new Array<boolean>(n);
  for (let i = 0; i < n; i++) {
    rotated[(i + rot) % n] = raw[i]!;
  }
  return rotated;
}

export function stepIntervalMs(bpm: number, division: SeqDivision): number {
  const safeBpm = clamp(bpm, 30, 180);
  // 16th note at 4/4 = (60_000 / bpm) / 4 = 15_000 / bpm
  return 15000 / (safeBpm * division);
}

export function stepIntervalSamples(bpm: number, division: SeqDivision, sampleRate: number): number {
  const safeBpm = clamp(bpm, 30, 180);
  const safeDiv = division > 0 ? division : 1;
  return Math.max(64, Math.round((15 / (safeBpm * safeDiv)) * sampleRate));
}

export function applySemitoneOffset(baseFreqHz: number, semitones: number): number {
  return clamp(baseFreqHz * Math.pow(2, clamp(semitones, -12, 12) / 12), 20, 880);
}

export class StepSequencer {
  public bpm = 96;
  public division: SeqDivision = 1;
  public autoTarget: SeqAutoTarget = 'tone';
  public currentStep = -1;
  public readonly steps: SeqStep[];

  constructor() {
    this.steps = Array.from({ length: 16 }, (_, i) => ({
      active: false,
      accent: false,
      pitchSemi: 0,
      autoValue: Number((0.25 + 0.55 * (0.5 + 0.5 * Math.sin(i * 0.55))).toFixed(2)),
    }));
    this.applyEuclidean(5, 0);
  }

  applyEuclidean(pulses: number, rotation = 0): void {
    const pattern = generateEuclideanPattern(this.steps.length, pulses, rotation);
    for (let i = 0; i < this.steps.length; i++) {
      const s = this.steps[i]!;
      s.active = Boolean(pattern[i]);
      s.accent = s.active && (i % 4 === 0);
    }
  }

  randomizeAutomation(seed: string): void {
    const rng = createPRNG(`SEQ:${seed}`);
    for (let i = 0; i < this.steps.length; i++) {
      const s = this.steps[i]!;
      s.autoValue = Number(rng.range(0.08, 0.95).toFixed(2));
      s.pitchSemi = Math.round(rng.range(-7, 7));
    }
  }

  cycleStepState(index: number): void {
    const s = this.steps[index];
    if (!s) return;
    if (!s.active) {
      s.active = true;
      s.accent = false;
    } else if (!s.accent) {
      s.accent = true;
    } else {
      s.active = false;
      s.accent = false;
    }
  }

  advanceStep(): { stepIndex: number; step: SeqStep } {
    this.currentStep = (this.currentStep + 1) % this.steps.length;
    return {
      stepIndex: this.currentStep,
      step: this.steps[this.currentStep]!,
    };
  }

  resetPlayhead(): void {
    this.currentStep = -1;
  }
}
