import { DcBlocker, OnePoleLP, clamp } from '../core/dsp-utils.ts';

/**
 * Cassette / Tape degradation stage:
 * - Soft magnetic hysteresis & asymmetric tape saturation
 * - Bandwidth roll-off via 1-pole LP (scales down with wear)
 * - High-passed tape hiss fed by deterministic PRNG noise
 * - Stereo DC blocking, zero dynamic allocations
 */
export class TapeDegradation {
  private magL = 0;
  private magR = 0;
  private hissPrevL = 0;
  private hissPrevR = 0;
  private readonly lpL = new OnePoleLP();
  private readonly lpR = new OnePoleLP();
  private readonly dcL = new DcBlocker(0.995);
  private readonly dcR = new DcBlocker(0.995);

  public outL = 0;
  public outR = 0;

  processSample(
    inL: number,
    inR: number,
    wear: number,
    hiss: number,
    noiseL: number,
    noiseR: number,
  ): void {
    const w = clamp(wear, 0, 1);
    const h = clamp(hiss, 0, 1);

    // Soft magnetic hysteresis state
    this.magL = this.magL * 0.72 + inL * 0.28;
    this.magR = this.magR * 0.72 + inR * 0.28;

    const satDrive = 1 + w * 2.2;
    const satL = Math.tanh(inL * satDrive + this.magL * w * 0.35);
    const satR = Math.tanh(inR * satDrive + this.magR * w * 0.35);

    // Cassette bandwidth roll-off
    const lpCoeff = clamp(0.92 - w * 0.72, 0.16, 0.96);
    const bwL = this.lpL.process(satL, lpCoeff);
    const bwR = this.lpR.process(satR, lpCoeff);

    // High-passed tape hiss
    const hpHissL = (noiseL - this.hissPrevL) * 0.5 * h * 0.08;
    const hpHissR = (noiseR - this.hissPrevR) * 0.5 * h * 0.08;
    this.hissPrevL = noiseL;
    this.hissPrevR = noiseR;

    const mixL = inL * (1 - w * 0.65) + bwL * (w * 0.65) + hpHissL;
    const mixR = inR * (1 - w * 0.65) + bwR * (w * 0.65) + hpHissR;

    this.outL = this.dcL.process(mixL);
    this.outR = this.dcR.process(mixR);
  }

  reset(): void {
    this.magL = 0;
    this.magR = 0;
    this.hissPrevL = 0;
    this.hissPrevR = 0;
    this.lpL.reset();
    this.lpR.reset();
    this.dcL.reset();
    this.dcR.reset();
    this.outL = 0;
    this.outR = 0;
  }
}
