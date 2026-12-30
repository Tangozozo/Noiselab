import { DcBlocker, OnePoleLP, clamp } from '../core/dsp-utils.ts';

const BASE_DELAYS_48K = [1499, 1993, 2503, 3167] as const;

/**
 * 4-line Hadamard Feedback Delay Network (FDN) dark algorithmic reverb
 * with per-line low-pass damping, stereo DC blocking, and Freeze mode.
 * Zero dynamic allocations in processSample() and reset().
 */
export class DarkFdnReverb {
  private readonly lines: [Float32Array, Float32Array, Float32Array, Float32Array];
  private readonly indices = new Int32Array(4);
  private readonly filters: [OnePoleLP, OnePoleLP, OnePoleLP, OnePoleLP];
  private readonly dcL = new DcBlocker(0.995);
  private readonly dcR = new DcBlocker(0.995);

  public outL = 0;
  public outR = 0;

  constructor(sampleRate: number) {
    const scale = clamp(sampleRate, 8000, 192000) / 48000;
    this.lines = [
      new Float32Array(Math.max(64, Math.round(BASE_DELAYS_48K[0] * scale))),
      new Float32Array(Math.max(64, Math.round(BASE_DELAYS_48K[1] * scale))),
      new Float32Array(Math.max(64, Math.round(BASE_DELAYS_48K[2] * scale))),
      new Float32Array(Math.max(64, Math.round(BASE_DELAYS_48K[3] * scale))),
    ];
    this.filters = [new OnePoleLP(), new OnePoleLP(), new OnePoleLP(), new OnePoleLP()];
  }

  processSample(inL: number, inR: number, decay: number, damp: number, freeze: boolean): void {
    const l0 = this.lines[0];
    const l1 = this.lines[1];
    const l2 = this.lines[2];
    const l3 = this.lines[3];

    const i0 = this.indices[0]!;
    const i1 = this.indices[1]!;
    const i2 = this.indices[2]!;
    const i3 = this.indices[3]!;

    const d0 = l0[i0] ?? 0;
    const d1 = l1[i1] ?? 0;
    const d2 = l2[i2] ?? 0;
    const d3 = l3[i3] ?? 0;

    // Higher damp = darker tail (lower LP coeff); Freeze bypasses damping to hold spectrum
    const lpCoeff = clamp(0.82 - damp * 0.68, 0.08, 0.85);
    const f0 = freeze ? d0 : this.filters[0].process(d0, lpCoeff);
    const f1 = freeze ? d1 : this.filters[1].process(d1, lpCoeff);
    const f2 = freeze ? d2 : this.filters[2].process(d2, lpCoeff);
    const f3 = freeze ? d3 : this.filters[3].process(d3, lpCoeff);

    // Normalized 4x4 Hadamard orthogonal mixing matrix
    const h0 = 0.5 * (f0 + f1 + f2 + f3);
    const h1 = 0.5 * (f0 - f1 + f2 - f3);
    const h2 = 0.5 * (f0 + f1 - f2 - f3);
    const h3 = 0.5 * (f0 - f1 - f2 + f3);

    const inGain = freeze ? 0 : 0.5;
    const fb = freeze ? 0.9998 : clamp(decay, 0.2, 0.96);

    l0[i0] = Math.tanh(inGain * inL + fb * h0);
    l1[i1] = Math.tanh(inGain * inR + fb * h1);
    l2[i2] = Math.tanh(inGain * inL + fb * h2);
    l3[i3] = Math.tanh(inGain * inR + fb * h3);

    this.indices[0] = (i0 + 1) % l0.length;
    this.indices[1] = (i1 + 1) % l1.length;
    this.indices[2] = (i2 + 1) % l2.length;
    this.indices[3] = (i3 + 1) % l3.length;

    this.outL = this.dcL.process((d0 + d2) * 0.55);
    this.outR = this.dcR.process((d1 + d3) * 0.55);
  }

  reset(): void {
    for (let k = 0; k < 4; k++) {
      this.lines[k]!.fill(0);
      this.indices[k] = 0;
      this.filters[k]!.reset();
    }
    this.dcL.reset();
    this.dcR.reset();
    this.outL = 0;
    this.outR = 0;
  }
}
