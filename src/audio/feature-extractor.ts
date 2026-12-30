import type { AudioFeatureFrame } from '../contracts/index.ts';
import { clamp } from '../core/dsp-utils.ts';

/**
 * Pure feature computation from time-domain float samples and dBFS FFT frequency bins.
 *
 * Normalization & Units:
 * - Each FFT bin (dBFS, clamped to [-100, 0]) is converted to linear magnitude: `10^(db / 20)`.
 * - Band energies (`subBass`: 20-120 Hz, `lowMid`: 120-500 Hz, `highMid`: 500-3000 Hz, `air`: 3000-14000 Hz)
 *   compute the mean linear magnitude per band, mapped to [0..1] via `sqrt(meanLin)` for perceptual scaling.
 * - `centroidNorm` is the linear-magnitude-weighted spectral centroid normalized by 6000 Hz into [0..1].
 * - `transient` is the positive delta against `prevEnergy` scaled by 4.5 into [0..1].
 * Zero allocations; safe against NaN and empty buffers.
 */
export function computeFeaturesFromFloatArrays(
  timeData: Float32Array,
  freqDb: Float32Array,
  sampleRate: number,
  prevEnergy: number,
  isPlaying: boolean,
  timestampMs: number,
): AudioFeatureFrame {
  if (!isPlaying || timeData.length === 0 || freqDb.length === 0) {
    return {
      timestampMs,
      rms: 0,
      peak: 0,
      subBass: 0,
      lowMid: 0,
      highMid: 0,
      air: 0,
      centroidNorm: 0,
      transient: 0,
      isPlaying,
    };
  }

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < timeData.length; i++) {
    const raw = timeData[i] ?? 0;
    const s = Number.isFinite(raw) ? raw : 0;
    sumSq += s * s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
  }
  const rms = clamp(Math.sqrt(sumSq / timeData.length), 0, 1);
  peak = clamp(peak, 0, 1);

  const nyquist = Math.max(1000, sampleRate * 0.5);
  const binHz = nyquist / freqDb.length;

  let subSum = 0;
  let subCnt = 0;
  let lowSum = 0;
  let lowCnt = 0;
  let highSum = 0;
  let highCnt = 0;
  let airSum = 0;
  let airCnt = 0;
  let weightedFreq = 0;
  let magTotal = 0;

  for (let k = 1; k < freqDb.length; k++) {
    const db = freqDb[k] ?? -100;
    const safeDb = Number.isFinite(db) ? clamp(db, -100, 0) : -100;
    const mag = Math.pow(10, safeDb / 20);
    const freq = k * binHz;

    weightedFreq += freq * mag;
    magTotal += mag;

    if (freq >= 20 && freq < 120) {
      subSum += mag;
      subCnt++;
    } else if (freq >= 120 && freq < 500) {
      lowSum += mag;
      lowCnt++;
    } else if (freq >= 500 && freq < 3000) {
      highSum += mag;
      highCnt++;
    } else if (freq >= 3000 && freq <= 14000) {
      airSum += mag;
      airCnt++;
    }
  }

  const subBass = subCnt > 0 ? clamp(Math.sqrt(subSum / subCnt), 0, 1) : 0;
  const lowMid = lowCnt > 0 ? clamp(Math.sqrt(lowSum / lowCnt), 0, 1) : 0;
  const highMid = highCnt > 0 ? clamp(Math.sqrt(highSum / highCnt), 0, 1) : 0;
  const air = airCnt > 0 ? clamp(Math.sqrt(airSum / airCnt), 0, 1) : 0;

  const centroidHz = magTotal > 1e-6 ? weightedFreq / magTotal : 0;
  const centroidNorm = clamp(centroidHz / 6000, 0, 1);

  const instantEnergy = rms * 0.65 + (subBass + highMid) * 0.175;
  const transient = clamp((instantEnergy - prevEnergy) * 4.5, 0, 1);

  return {
    timestampMs,
    rms,
    peak,
    subBass,
    lowMid,
    highMid,
    air,
    centroidNorm,
    transient,
    isPlaying,
  };
}

/** Pre-allocated real-time audio feature extractor using linear magnitude FFT bins. */
export class AudioFeatureExtractor {
  private timeData = new Float32Array(2048);
  private freqDb = new Float32Array(1024);
  private prevEnergy = 0;

  extract(
    analyser: AnalyserNode | null,
    isPlaying: boolean,
    sampleRate: number,
  ): AudioFeatureFrame {
    const now = performance.now();
    if (!analyser || !isPlaying) {
      this.prevEnergy *= 0.85;
      return computeFeaturesFromFloatArrays(
        this.timeData,
        this.freqDb,
        sampleRate,
        this.prevEnergy,
        false,
        now,
      );
    }

    if (this.timeData.length !== analyser.fftSize) {
      this.timeData = new Float32Array(analyser.fftSize);
    }
    if (this.freqDb.length !== analyser.frequencyBinCount) {
      this.freqDb = new Float32Array(analyser.frequencyBinCount);
    }

    analyser.getFloatTimeDomainData(this.timeData);
    analyser.getFloatFrequencyData(this.freqDb);

    const frame = computeFeaturesFromFloatArrays(
      this.timeData,
      this.freqDb,
      sampleRate,
      this.prevEnergy,
      true,
      now,
    );

    const instantEnergy = frame.rms * 0.65 + (frame.subBass + frame.highMid) * 0.175;
    this.prevEnergy = this.prevEnergy * 0.72 + instantEnergy * 0.28;
    return frame;
  }
}
