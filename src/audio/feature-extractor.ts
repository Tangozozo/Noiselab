import type { AudioFeatureFrame } from '../contracts/index.ts';
import { clamp } from '../prototypes/dsp-utils.ts';

/**
 * Pure feature computation from time-domain & frequency-domain analyser arrays.
 * Zero allocations; safe against NaN and empty buffers.
 */
export function computeFeaturesFromArrays(
  timeData: Float32Array,
  freqData: Uint8Array,
  sampleRate: number,
  prevEnergy: number,
  isPlaying: boolean,
  timestampMs: number,
): AudioFeatureFrame {
  if (!isPlaying || timeData.length === 0 || freqData.length === 0) {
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
  const binHz = nyquist / freqData.length;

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

  for (let k = 1; k < freqData.length; k++) {
    const mag = (freqData[k] ?? 0) / 255;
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

  const subBass = subCnt > 0 ? clamp(subSum / subCnt, 0, 1) : 0;
  const lowMid = lowCnt > 0 ? clamp(lowSum / lowCnt, 0, 1) : 0;
  const highMid = highCnt > 0 ? clamp(highSum / highCnt, 0, 1) : 0;
  const air = airCnt > 0 ? clamp(airSum / airCnt, 0, 1) : 0;

  const centroidHz = magTotal > 1e-5 ? weightedFreq / magTotal : 0;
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

/** Pre-allocated real-time audio feature extractor. */
export class AudioFeatureExtractor {
  private timeData = new Float32Array(1024);
  private freqData = new Uint8Array(512);
  private prevEnergy = 0;

  extract(
    analyser: AnalyserNode | null,
    isPlaying: boolean,
    sampleRate: number,
  ): AudioFeatureFrame {
    const now = performance.now();
    if (!analyser || !isPlaying) {
      this.prevEnergy *= 0.85;
      return computeFeaturesFromArrays(
        this.timeData,
        this.freqData,
        sampleRate,
        this.prevEnergy,
        false,
        now,
      );
    }

    if (this.timeData.length !== analyser.fftSize) {
      this.timeData = new Float32Array(analyser.fftSize);
    }
    if (this.freqData.length !== analyser.frequencyBinCount) {
      this.freqData = new Uint8Array(analyser.frequencyBinCount);
    }

    analyser.getFloatTimeDomainData(this.timeData);
    analyser.getByteFrequencyData(this.freqData);

    const frame = computeFeaturesFromArrays(
      this.timeData,
      this.freqData,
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
