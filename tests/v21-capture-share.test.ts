import { describe, expect, it, vi } from 'vitest';
import type { MacroParams, SoundFamilyId } from '../src/contracts/index.ts';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { encodeWavFloat32Channels, exportPatchToWav } from '../src/export/wav-exporter.ts';
import { LiveAudioRecorder } from '../src/export/live-recorder.ts';
import { decodeShareHash, encodeShareHash } from '../src/presets/url-share.ts';
import { renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  return String.fromCharCode(...bytes.slice(start, start + len));
}

describe('V2.1 — WAV 32-bit Float (NL-014)', () => {
  it('encodes IEEE 32-bit Float WAV headers and finite samples (stereo & mono)', () => {
    const left = new Float32Array([0, 0.5, -0.5, 1.5, -2.0]);
    const right = new Float32Array([0.25, -0.25, 0.75, -0.75, 0.1]);

    const stereo = encodeWavFloat32Channels(left, right, 48000);
    const dv = new DataView(stereo.buffer);
    expect(readAscii(stereo, 0, 4)).toBe('RIFF');
    expect(readAscii(stereo, 8, 4)).toBe('WAVE');
    expect(dv.getUint16(20, true)).toBe(3); // WAVE_FORMAT_IEEE_FLOAT
    expect(dv.getUint16(22, true)).toBe(2);
    expect(dv.getUint32(24, true)).toBe(48000);
    expect(dv.getUint16(32, true)).toBe(8);
    expect(dv.getUint16(34, true)).toBe(32);
    expect(stereo.length).toBe(44 + 5 * 8);
    // Clamped samples
    expect(dv.getFloat32(44 + 3 * 8, true)).toBeCloseTo(1.0, 5);
    expect(dv.getFloat32(44 + 4 * 8, true)).toBeCloseTo(-1.0, 5);

    const mono = encodeWavFloat32Channels(left, null, 44100);
    const dvMono = new DataView(mono.buffer);
    expect(dvMono.getUint16(20, true)).toBe(3);
    expect(dvMono.getUint16(22, true)).toBe(1);
    expect(dvMono.getUint16(32, true)).toBe(4);
    expect(mono.length).toBe(44 + 5 * 4);
  });

  it('exportPatchToWav supports float32 format', () => {
    const proc = new ProceduralEngine();
    const { patch } = proc.generate({ family: 'industrial-machinery', seed: 'f32-test' });
    const res = exportPatchToWav({
      patch,
      durationSec: 0.5,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: false,
      format: 'float32',
    });

    const dv = new DataView(res.wavBytes.buffer);
    expect(res.format).toBe('float32');
    expect(dv.getUint16(20, true)).toBe(3);
    expect(dv.getUint16(34, true)).toBe(32);
    expect(res.wavBytes.length).toBe(44 + 24000 * 8);
  });
});

describe('V2.1 — LiveAudioRecorder', () => {
  it('captures multi-chunks and encodes both pcm16 and float32', () => {
    const rec = new LiveAudioRecorder(10);
    rec.start(48000);
    expect(rec.isRecording()).toBe(true);

    const c1L = new Float32Array(2400).fill(0.25);
    const c1R = new Float32Array(2400).fill(-0.25);
    const c2L = new Float32Array(2400).fill(0.5);
    const c2R = new Float32Array(2400).fill(-0.5);

    rec.pushChunk(c1L, c1R);
    rec.pushChunk(c2L, c2R);
    expect(rec.getElapsedSec()).toBeCloseTo(0.1, 4);

    const res32 = rec.stop('float32');
    expect(res32.sampleCount).toBe(4800);
    expect(res32.durationSec).toBeCloseTo(0.1, 4);
    expect(res32.format).toBe('float32');
    expect(res32.wavBytes.length).toBe(44 + 4800 * 8);
    expect(rec.isRecording()).toBe(false);

    rec.start(48000);
    rec.pushChunk(c1L, c1R);
    const res16 = rec.stop('pcm16');
    expect(res16.wavBytes.length).toBe(44 + 2400 * 4);
    expect(new DataView(res16.wavBytes.buffer).getUint16(20, true)).toBe(1);
  });

  it('enforces maxDurationSec ceiling and triggers onLimitReached', () => {
    const onLimit = vi.fn();
    const rec = new LiveAudioRecorder(0.05, onLimit); // 2400 samples @ 48kHz
    rec.start(48000);
    rec.pushChunk(new Float32Array(4000).fill(0.1), new Float32Array(4000).fill(0.1));

    expect(onLimit).toHaveBeenCalledTimes(1);
    expect(rec.isRecording()).toBe(false);
    const res = rec.stop('pcm16');
    expect(res.sampleCount).toBe(2400);
  });

  it('tracks droppedSamples and resets on next start()', () => {
    const rec = new LiveAudioRecorder(10);
    rec.start(48000);
    rec.pushChunk(new Float32Array(1200), new Float32Array(1200));
    rec.setDroppedSamples(8192);
    expect(rec.getDroppedSamples()).toBe(8192);

    const res = rec.stop('pcm16');
    expect(res.droppedSamples).toBe(8192);

    rec.start(48000);
    expect(rec.getDroppedSamples()).toBe(0);
  });
});

describe('V2.1 — Share URL Hash (NL-015)', () => {
  const macros: MacroParams = {
    baseFreqHz: 62.5,
    tone: 0.42,
    grit: 0.78,
    chaos: 0.55,
    space: 0.31,
    masterGain: 0.8,
  };

  it('round-trips all 8 sound families deterministically', () => {
    const families: SoundFamilyId[] = [
      'industrial-machinery',
      'electrical-interference',
      'mechanical-decay',
      'radio-transmission',
      'digital-corruption',
      'dystopian-atmospheres',
      'metallic-resonance',
      'synthetic-environments',
    ];
    for (const fam of families) {
      const hash = encodeShareHash(fam, 'test-seed_99', macros);
      const decoded = decodeShareHash(hash);
      expect(decoded).not.toBeNull();
      expect(decoded?.family).toBe(fam);
      expect(decoded?.seed).toBe('test-seed_99');
      expect(decoded?.macros).toEqual(macros);
    }
  });

  it('rejects oversized, malformed, unknown-family, control-char, or out-of-range hashes', () => {
    expect(decodeShareHash('')).toBeNull();
    expect(decodeShareHash('#' + 'a'.repeat(520))).toBeNull();
    expect(decodeShareHash('#v=2&f=industrial-machinery&s=abc&hz=50&t=0.5&g=0.5&c=0.5&sp=0.5&m=0.8')).toBeNull();
    expect(decodeShareHash('#v=1&f=unknown-fam&s=abc&hz=50&t=0.5&g=0.5&c=0.5&sp=0.5&m=0.8')).toBeNull();
    expect(decodeShareHash('#v=1&f=industrial-machinery&s=bad\nseed&hz=50&t=0.5&g=0.5&c=0.5&sp=0.5&m=0.8')).toBeNull();
    expect(decodeShareHash('#v=1&f=industrial-machinery&s=abc&hz=9999&t=0.5&g=0.5&c=0.5&sp=0.5&m=0.8')).toBeNull();
    expect(decodeShareHash('#v=1&f=industrial-machinery&s=abc&hz=50&t=NaN&g=0.5&c=0.5&sp=0.5&m=0.8')).toBeNull();
  });

  it('preserves Mutate, AdvancedPanel and FREEZE overrides bit-for-bit via diff parameter d', () => {
    const proc = new ProceduralEngine();
    const baseline = proc.generate({ family: 'metallic-resonance', seed: 'share-diff', macros }).patch;
    const mutated = proc.createVariation(baseline, 0.7, 'share-diff~v1').patch;
    const edited = { ...mutated, fmIndex: 5.2, reverbFreeze: true, filterMode: 'hp' as const };
    const editedBaseline = proc.generate({ family: edited.family, seed: edited.seed, macros }).patch;

    const hash = encodeShareHash(edited.family, edited.seed, macros, edited, editedBaseline);
    expect(hash).toContain('&d=');

    const decoded = decodeShareHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.overrides).toBeDefined();

    const restoredBase = proc.generate({
      family: decoded!.family,
      seed: decoded!.seed,
      macros: decoded!.macros,
    }).patch;
    const restored = { ...restoredBase, ...decoded!.overrides };

    const b1 = renderPatchOffline(edited, 0.5, 48000);
    const b2 = renderPatchOffline(restored, 0.5, 48000);
    const m1 = analyzeStereoBuffer(b1.left, b1.right, 48000);
    const m2 = analyzeStereoBuffer(b2.left, b2.right, 48000);
    expect(m1.audioHash).toBe(m2.audioHash);
  });
});
