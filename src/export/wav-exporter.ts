import type { ExportOptions, ExportResult, WavSampleFormat } from '../contracts/index.ts';
import { HybridDspEngine, renderPatchOffline } from '../synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../core/dsp-metrics.ts';
import { clamp } from '../core/dsp-utils.ts';

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function clampSample(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return x < -1 ? -1 : x > 1 ? 1 : x;
}

/** Encodes Mono (1ch) or Stereo (2ch) PCM 16-bit WAV with exact RIFF/WAVE headers. */
export function encodeWavPcm16Channels(
  left: Float32Array,
  right: Float32Array | null,
  sampleRate: number,
): Uint8Array {
  const numChannels = right ? 2 : 1;
  const numSamples = right ? Math.min(left.length, right.length) : left.length;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = numSamples * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (right) {
    for (let i = 0; i < numSamples; i++) {
      const l = clampSample(left[i] ?? 0);
      const r = clampSample(right[i] ?? 0);
      view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
      offset += 4;
    }
  } else {
    for (let i = 0; i < numSamples; i++) {
      const m = clampSample(left[i] ?? 0);
      view.setInt16(offset, m < 0 ? m * 0x8000 : m * 0x7fff, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/** Encodes Mono (1ch) or Stereo (2ch) IEEE 32-bit Float WAV (format tag 3). */
export function encodeWavFloat32Channels(
  left: Float32Array,
  right: Float32Array | null,
  sampleRate: number,
): Uint8Array {
  const numChannels = right ? 2 : 1;
  const numSamples = right ? Math.min(left.length, right.length) : left.length;
  const bitsPerSample = 32;
  const blockAlign = numChannels * 4;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 3, true); // WAVE_FORMAT_IEEE_FLOAT
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (right) {
    for (let i = 0; i < numSamples; i++) {
      view.setFloat32(offset, clampSample(left[i] ?? 0), true);
      view.setFloat32(offset + 4, clampSample(right[i] ?? 0), true);
      offset += 8;
    }
  } else {
    for (let i = 0; i < numSamples; i++) {
      view.setFloat32(offset, clampSample(left[i] ?? 0), true);
      offset += 4;
    }
  }

  return new Uint8Array(buffer);
}

export function encodeWavChannels(
  left: Float32Array,
  right: Float32Array | null,
  sampleRate: number,
  format: WavSampleFormat = 'pcm16',
): Uint8Array {
  return format === 'float32'
    ? encodeWavFloat32Channels(left, right, sampleRate)
    : encodeWavPcm16Channels(left, right, sampleRate);
}

/**
 * Exports a SynthPatch to WAV PCM 16-bit (Mono or Stereo),
 * with optional equal-power cosine crossfade for click-free seamless looping.
 */
export function exportPatchToWav(options: ExportOptions): ExportResult {
  const sr = options.sampleRate;
  const durationSec = clamp(options.durationSec, 0.5, 120);
  const totalSamples = Math.max(1, Math.floor(durationSec * sr));

  let left: Float32Array;
  let right: Float32Array;

  if (options.loopSeamless) {
    const cfMs = clamp(options.crossfadeMs ?? 150, 10, 500);
    const cfSamples = Math.min(Math.floor((cfMs / 1000) * sr), Math.floor(totalSamples * 0.4));
    const renderLen = totalSamples + cfSamples;

    const fullL = new Float32Array(renderLen);
    const fullR = new Float32Array(renderLen);
    const engine = new HybridDspEngine(sr, options.patch, 1);
    engine.setActive(true);

    const blockSize = 128;
    const tmpL = new Float32Array(blockSize);
    const tmpR = new Float32Array(blockSize);
    for (let offset = 0; offset < renderLen; offset += blockSize) {
      const len = Math.min(blockSize, renderLen - offset);
      const bL = tmpL.subarray(0, len);
      const bR = tmpR.subarray(0, len);
      engine.processBlock(bL, bR);
      fullL.set(bL, offset);
      fullR.set(bR, offset);
    }

    left = fullL.subarray(0, totalSamples).slice();
    right = fullR.subarray(0, totalSamples).slice();

    // Equal-power cosine crossfade of tail onto head for seamless loop wrap
    for (let k = 0; k < cfSamples; k++) {
      const t = k / cfSamples;
      const fadeIn = Math.sin(t * (Math.PI * 0.5));
      const fadeOut = Math.cos(t * (Math.PI * 0.5));
      left[k] = (left[k] ?? 0) * fadeIn + (fullL[totalSamples + k] ?? 0) * fadeOut;
      right[k] = (right[k] ?? 0) * fadeIn + (fullR[totalSamples + k] ?? 0) * fadeOut;
    }
  } else {
    const buf = renderPatchOffline(options.patch, durationSec, sr);
    left = buf.left;
    right = buf.right;
  }

  const metrics = analyzeStereoBuffer(left, right, sr);
  const format: WavSampleFormat = options.format ?? 'pcm16';

  let wavBytes: Uint8Array;
  if (options.channels === 1) {
    const mono = new Float32Array(left.length);
    for (let i = 0; i < mono.length; i++) {
      mono[i] = ((left[i] ?? 0) + (right[i] ?? 0)) * 0.5;
    }
    wavBytes = encodeWavChannels(mono, null, sr, format);
  } else {
    wavBytes = encodeWavChannels(left, right, sr, format);
  }

  return {
    wavBytes,
    durationSec,
    sampleRate: sr,
    channels: options.channels,
    peakDb: metrics.peakDb,
    audioHash: metrics.audioHash,
    format,
  };
}
