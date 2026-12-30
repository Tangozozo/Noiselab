/**
 * Core DSP safety primitives, filters and non-linearities.
 * Designed for zero dynamic allocation inside sample loops.
 */

export const MAX_OUTPUT_AMPLITUDE = 0.966; // ~ -0.3 dBFS ceiling
export const TWO_PI = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return value < min ? min : value > max ? max : value;
}

export function sanitizeSample(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return x;
}

/** Soft limiter guaranteeing output strictly within [-MAX_OUTPUT_AMPLITUDE, MAX_OUTPUT_AMPLITUDE]. */
export function softLimit(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.tanh(x) * MAX_OUTPUT_AMPLITUDE;
}

/** Asymmetric waveshaper producing even + odd harmonics for dirty/tape character. */
export function asymmetricSaturate(x: number, drive: number, bias = 0.12): number {
  const d = clamp(drive, 0.1, 24);
  const driven = sanitizeSample(x) * d + bias;
  return Math.tanh(driven) - Math.tanh(bias);
}

/**
 * Chamberlin State Variable Filter (with frequency & Q clamping for stability).
 * Uses 2x oversampling internally when cutoff approaches Nyquist/4.
 */
export class StateVariableFilter {
  private low = 0;
  private band = 0;
  private high = 0;

  reset(): void {
    this.low = 0;
    this.band = 0;
    this.high = 0;
  }

  process(
    input: number,
    cutoffHz: number,
    q: number,
    sampleRate: number,
    mode: 'lp' | 'bp' | 'hp' = 'lp',
  ): number {
    const safeIn = sanitizeSample(input);
    const maxFreq = sampleRate * 0.42;
    const freq = clamp(cutoffHz, 18, maxFreq);
    const damp = 1 / clamp(q, 0.5, 18);
    // Chamberlin stability bound: f < 2 * sin(pi * freq / sr) <= 1.8
    const f = clamp(2 * Math.sin((Math.PI * freq) / (sampleRate * 2)), 0.0005, 0.95);

    // 2x oversampled step for high-Q stability
    for (let step = 0; step < 2; step++) {
      this.high = safeIn - this.low - damp * this.band;
      this.band += f * this.high;
      this.low += f * this.band;
    }

    if (!Number.isFinite(this.low) || !Number.isFinite(this.band)) {
      this.reset();
      return 0;
    }

    if (mode === 'bp') return this.band;
    if (mode === 'hp') return this.high;
    return this.low;
  }
}

export class OnePoleLP {
  private z1 = 0;

  reset(): void {
    this.z1 = 0;
  }

  process(input: number, coeff: number): number {
    const a = clamp(coeff, 0.0001, 0.9999);
    const x = sanitizeSample(input);
    this.z1 = x * a + this.z1 * (1 - a);
    if (!Number.isFinite(this.z1)) {
      this.z1 = 0;
    }
    return this.z1;
  }
}

/** Paul Kellet's refined pink noise filter state. */
export class PinkNoiseFilter {
  private b0 = 0;
  private b1 = 0;
  private b2 = 0;
  private b3 = 0;
  private b4 = 0;
  private b5 = 0;
  private b6 = 0;

  process(white: number): number {
    const w = sanitizeSample(white);
    this.b0 = 0.99886 * this.b0 + w * 0.0555179;
    this.b1 = 0.99332 * this.b1 + w * 0.0750759;
    this.b2 = 0.96900 * this.b2 + w * 0.1538520;
    this.b3 = 0.86650 * this.b3 + w * 0.3104856;
    this.b4 = 0.55000 * this.b4 + w * 0.5329522;
    this.b5 = -0.7616 * this.b5 - w * 0.0168980;
    const pink = this.b0 + this.b1 + this.b2 + this.b3 + this.b4 + this.b5 + this.b6 + w * 0.5362;
    this.b6 = w * 0.115926;
    return pink * 0.11;
  }
}
