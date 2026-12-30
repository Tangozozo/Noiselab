/**
 * Objective audio analysis metrics for prototype evaluation & automated tests.
 */

export interface AudioMetrics {
  sampleRate: number;
  lengthSamples: number;
  durationSec: number;
  rmsDb: number;
  peakDb: number;
  crestFactorDb: number;
  nanCount: number;
  infCount: number;
  dcOffset: number;
  zeroCrossingRate: number;
  clickCount: number;
  spectralCentroidHz: number;
  spectralFlatness: number;
  windowRmsVarianceDb: number;
  audioHash: string;
}

const MIN_DB = -120;

function ampToDb(amp: number): number {
  if (amp <= 1e-6) return MIN_DB;
  return 20 * Math.log10(amp);
}

/** Computes spectral centroid and flatness on a Hann-windowed 1024-sample frame via radix-2 FFT/DFT. */
function computeSpectrumFeatures(
  mono: Float32Array,
  sampleRate: number,
): { centroidHz: number; flatness: number } {
  const N = 512;
  if (mono.length < N) return { centroidHz: 0, flatness: 0 };

  const start = Math.floor((mono.length - N) / 2);
  const half = N / 2;
  let weightedSum = 0;
  let magSum = 0;
  let logSum = 0;
  const eps = 1e-12;

  for (let k = 1; k < half; k++) {
    let re = 0;
    let im = 0;
    const angleStep = (-2 * Math.PI * k) / N;
    for (let n = 0; n < N; n++) {
      const hann = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
      const s = (mono[start + n] ?? 0) * hann;
      const angle = angleStep * n;
      re += s * Math.cos(angle);
      im += s * Math.sin(angle);
    }
    const mag = Math.sqrt(re * re + im * im) + eps;
    const freq = (k * sampleRate) / N;
    weightedSum += freq * mag;
    magSum += mag;
    logSum += Math.log(mag);
  }

  const bins = half - 1;
  const centroidHz = magSum > 0 ? weightedSum / magSum : 0;
  const geomMean = Math.exp(logSum / bins);
  const arithMean = magSum / bins;
  const flatness = arithMean > 0 ? geomMean / arithMean : 0;

  return { centroidHz, flatness };
}

export function analyzeStereoBuffer(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
): AudioMetrics {
  const len = Math.min(left.length, right.length);
  const mono = new Float32Array(len);

  let sumSq = 0;
  let peak = 0;
  let sumDc = 0;
  let nanCount = 0;
  let infCount = 0;
  let zcrCount = 0;
  let clickCount = 0;
  let prevMono = 0;

  // FNV-1a 32-bit hash over quantized 16-bit stereo samples for deterministic proof
  let hash = 0x811c9dc5;

  for (let i = 0; i < len; i++) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;

    if (Number.isNaN(l)) nanCount++;
    else if (!Number.isFinite(l)) infCount++;
    if (Number.isNaN(r)) nanCount++;
    else if (!Number.isFinite(r)) infCount++;

    const safeL = Number.isFinite(l) ? l : 0;
    const safeR = Number.isFinite(r) ? r : 0;

    const absL = Math.abs(safeL);
    const absR = Math.abs(safeR);
    if (absL > peak) peak = absL;
    if (absR > peak) peak = absR;

    sumSq += (safeL * safeL + safeR * safeR) * 0.5;
    const m = (safeL + safeR) * 0.5;
    mono[i] = m;
    sumDc += m;

    if (i > 0) {
      if ((prevMono >= 0 && m < 0) || (prevMono < 0 && m >= 0)) {
        zcrCount++;
      }
      if (Math.abs(m - prevMono) > 0.65) {
        clickCount++;
      }
    }
    prevMono = m;

    const qL = Math.round(Math.max(-1, Math.min(1, safeL)) * 32767) & 0xffff;
    const qR = Math.round(Math.max(-1, Math.min(1, safeR)) * 32767) & 0xffff;
    hash ^= qL;
    hash = Math.imul(hash, 0x01000193);
    hash ^= qR;
    hash = Math.imul(hash, 0x01000193);
  }

  const rms = len > 0 ? Math.sqrt(sumSq / len) : 0;
  const rmsDb = ampToDb(rms);
  const peakDb = ampToDb(peak);
  const crestFactorDb = peakDb - rmsDb;
  const dcOffset = len > 0 ? sumDc / len : 0;
  const zeroCrossingRate = len > 1 ? zcrCount / (len - 1) : 0;

  // Compute RMS variance across 100ms windows to measure temporal evolution
  const winSize = Math.max(1, Math.floor(sampleRate * 0.1));
  const winDbs: number[] = [];
  for (let start = 0; start + winSize <= len; start += winSize) {
    let wSq = 0;
    for (let j = 0; j < winSize; j++) {
      const s = mono[start + j] ?? 0;
      wSq += s * s;
    }
    winDbs.push(ampToDb(Math.sqrt(wSq / winSize)));
  }

  let windowRmsVarianceDb = 0;
  if (winDbs.length > 1) {
    const mean = winDbs.reduce((a, b) => a + b, 0) / winDbs.length;
    const varSum = winDbs.reduce((acc, v) => acc + (v - mean) * (v - mean), 0);
    windowRmsVarianceDb = varSum / winDbs.length;
  }

  const { centroidHz, flatness } = computeSpectrumFeatures(mono, sampleRate);

  return {
    sampleRate,
    lengthSamples: len,
    durationSec: len / sampleRate,
    rmsDb,
    peakDb,
    crestFactorDb,
    nanCount,
    infCount,
    dcOffset,
    zeroCrossingRate,
    clickCount,
    spectralCentroidHz: centroidHz,
    spectralFlatness: flatness,
    windowRmsVarianceDb,
    audioHash: (hash >>> 0).toString(16).padStart(8, '0'),
  };
}
