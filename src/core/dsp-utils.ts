/**
 * Core DSP safety primitives, ZDF SVF, DC Blocker and non-linearities.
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
 * 1st-order DC blocking high-pass filter: y[n] = x[n] - x[n-1] + R * y[n-1] (R = 0.995).
 */
export class DcBlocker {
  private x1 = 0;
  private y1 = 0;
  private readonly r: number;

  constructor(r = 0.995) {
    this.r = clamp(r, 0.9, 0.9995);
  }

  reset(): void {
    this.x1 = 0;
    this.y1 = 0;
  }

  process(input: number): number {
    const x = sanitizeSample(input);
    const y = x - this.x1 + this.r * this.y1;
    this.x1 = x;
    this.y1 = Number.isFinite(y) ? y : 0;
    return this.y1;
  }
}

/**
 * Cytomic / Andrew Simper Zero-Delay Feedback (ZDF) State Variable Filter.
 * Unconditionally stable up to Nyquist with exact LP/BP/HP response even at high Q & fast modulation.
 */
export class StateVariableFilter {
  private ic1eq = 0;
  private ic2eq = 0;

  reset(): void {
    this.ic1eq = 0;
    this.ic2eq = 0;
  }

  process(
    input: number,
    cutoffHz: number,
    q: number,
    sampleRate: number,
    mode: 'lp' | 'bp' | 'hp' = 'lp',
  ): number {
    const safeIn = sanitizeSample(input);
    const sr = clamp(sampleRate, 8000, 192000);
    const freq = clamp(cutoffHz, 18, sr * 0.45);
    const k = 1 / clamp(q, 0.5, 18);

    const g = Math.tan((Math.PI * freq) / sr);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;

    const v3 = safeIn - this.ic2eq;
    const v1 = a1 * this.ic1eq + a2 * v3;
    const v2 = this.ic2eq + a2 * this.ic1eq + a3 * v3;

    this.ic1eq = 2 * v1 - this.ic1eq;
    this.ic2eq = 2 * v2 - this.ic2eq;

    if (!Number.isFinite(this.ic1eq) || !Number.isFinite(this.ic2eq)) {
      this.reset();
      return 0;
    }

    if (mode === 'bp') return v1;
    if (mode === 'hp') return safeIn - k * v1 - v2;
    return v2;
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

  reset(): void {
    this.b0 = 0;
    this.b1 = 0;
    this.b2 = 0;
    this.b3 = 0;
    this.b4 = 0;
    this.b5 = 0;
    this.b6 = 0;
  }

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
