import type { PRNG } from '../core/prng.ts';
import { TWO_PI, clamp } from '../core/dsp-utils.ts';

/** Bounded discretized Lorenz chaotic attractor [-1, 1] per axis (zero allocation). */
export class LorenzModulator {
  private x = 0.1;
  private y = 0;
  private z = 25;
  readonly out = { x: 0, y: 0, z: 0 };

  constructor(rng: PRNG) {
    this.reset(rng);
  }

  reset(rng: PRNG): void {
    this.x = 0.1 + rng.bipolar() * 0.05;
    this.y = 0;
    this.z = 25;
    this.out.x = 0;
    this.out.y = 0;
    this.out.z = 0;
  }

  step(rateHz: number, sampleRate: number): { x: number; y: number; z: number } {
    const dt = clamp(rateHz, 0.05, 15) * (0.00045 * (48000 / sampleRate));
    const dx = 10 * (this.y - this.x);
    const dy = this.x * (28 - this.z) - this.y;
    const dz = this.x * this.y - (8 / 3) * this.z;

    this.x = clamp(this.x + dx * dt, -30, 30);
    this.y = clamp(this.y + dy * dt, -30, 30);
    this.z = clamp(this.z + dz * dt, 0, 60);

    this.out.x = clamp(this.x / 20, -1, 1);
    this.out.y = clamp(this.y / 25, -1, 1);
    this.out.z = clamp((this.z - 25) / 20, -1, 1);
    return this.out;
  }
}

/** Deterministic Sample & Hold modulator for stepped glitches & interference. */
export class SampleAndHoldModulator {
  private counter = 0;
  private current = 0;
  private readonly rng: PRNG;

  constructor(rng: PRNG) {
    this.rng = rng;
    this.reset();
  }

  reset(): void {
    this.counter = 0;
    this.current = this.rng.bipolar();
  }

  step(rateHz: number, sampleRate: number): number {
    if (this.counter <= 0) {
      this.current = this.rng.bipolar();
      const periodSamples = Math.max(16, Math.floor(sampleRate / clamp(rateHz, 0.1, 30)));
      this.counter = periodSamples;
    }
    this.counter--;
    return this.current;
  }
}

/** Continuous sine LFO modulator. */
export class LfoModulator {
  private phase = 0;

  constructor(rng: PRNG) {
    this.reset(rng);
  }

  reset(rng: PRNG): void {
    this.phase = rng.next() * TWO_PI;
  }

  step(rateHz: number, sampleRate: number): number {
    const val = Math.sin(this.phase);
    this.phase += (TWO_PI * clamp(rateHz, 0.02, 30)) / sampleRate;
    if (this.phase >= TWO_PI) this.phase -= TWO_PI;
    return val;
  }
}
