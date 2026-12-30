import { describe, expect, it } from 'vitest';
import { TapeDegradation } from '../src/synthesis/tape-degradation.ts';
import { renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';
import { serializePreset, validatePresetJson } from '../src/presets/preset-manager.ts';
import { decodeShareHash, encodeShareHash } from '../src/presets/url-share.ts';
import { createPRNG } from '../src/core/prng.ts';

describe('V3.3 — TapeDegradation & 4-Slot Modulation Matrix', () => {
  it('TapeDegradation rolls off highs, generates hiss on silence, and resets cleanly', () => {
    const tape = new TapeDegradation();
    const rng = createPRNG('tape-test');

    // Silent input + hiss > 0 must produce low-level finite hiss
    let hissEnergy = 0;
    for (let i = 0; i < 2000; i++) {
      tape.processSample(0, 0, 0.2, 0.8, rng.bipolar(), rng.bipolar());
      expect(Number.isFinite(tape.outL)).toBe(true);
      expect(Number.isFinite(tape.outR)).toBe(true);
      hissEnergy += tape.outL * tape.outL;
    }
    expect(hissEnergy).toBeGreaterThan(1e-4);

    // High-frequency sine attenuated more at high wear
    tape.reset();
    let hfDry = 0;
    let hfWet = 0;
    for (let i = 0; i < 4000; i++) {
      const s = Math.sin((2 * Math.PI * 10000 * i) / 48000) * 0.5;
      hfDry += s * s;
      tape.processSample(s, s, 0.95, 0, 0, 0);
      hfWet += tape.outL * tape.outL;
    }
    expect(hfWet).toBeLessThan(hfDry * 0.5);

    tape.reset();
    expect(tape.outL).toBe(0);
    expect(tape.outR).toBe(0);
  });

  it('applies 4-slot modMatrix and tapeWear/tapeHiss deterministically within -0.25 dBFS', () => {
    const proc = new ProceduralEngine();
    const { patch } = proc.generate({ family: 'industrial-machinery', seed: 'v33-matrix' });
    const baseMetrics = analyzeStereoBuffer(
      ...(() => {
        const b = renderPatchOffline(patch, 0.6, 48000);
        return [b.left, b.right, 48000] as const;
      })(),
    );

    const modulated = {
      ...patch,
      tapeWear: 0.65,
      tapeHiss: 0.3,
      modMatrix: [
        { source: 'lfo' as const, target: 'cutoff' as const, amount: 0.8 },
        { source: 'envFollow' as const, target: 'reverbMix' as const, amount: 0.7 },
        { source: 'lorenzX' as const, target: 'pitch' as const, amount: 0.25 },
        { source: 'sh' as const, target: 'drive' as const, amount: 0.5 },
      ] as [
        { source: 'lfo'; target: 'cutoff'; amount: number },
        { source: 'envFollow'; target: 'reverbMix'; amount: number },
        { source: 'lorenzX'; target: 'pitch'; amount: number },
        { source: 'sh'; target: 'drive'; amount: number },
      ],
    };

    const b1 = renderPatchOffline(modulated, 0.6, 48000);
    const b2 = renderPatchOffline(modulated, 0.6, 48000);
    const m1 = analyzeStereoBuffer(b1.left, b1.right, 48000);
    const m2 = analyzeStereoBuffer(b2.left, b2.right, 48000);

    expect(m1.nanCount).toBe(0);
    expect(m1.infCount).toBe(0);
    expect(m1.peakDb).toBeLessThanOrEqual(-0.25);
    expect(m1.audioHash).toBe(m2.audioHash);
    expect(m1.audioHash).not.toBe(baseMetrics.audioHash);
  });

  it('validates modMatrix and tape fields in PresetSchemaV1 & URL share', () => {
    const proc = new ProceduralEngine();
    const { patch, macros } = proc.generate({ family: 'metallic-resonance', seed: 'v33-url' });
    const edited = {
      ...patch,
      tapeWear: 0.5,
      tapeHiss: 0.25,
      modMatrix: [
        { source: 'lfo' as const, target: 'cutoff' as const, amount: 0.6 },
        { source: 'none' as const, target: 'none' as const, amount: 0 },
        { source: 'none' as const, target: 'none' as const, amount: 0 },
        { source: 'none' as const, target: 'none' as const, amount: 0 },
      ] as [
        { source: 'lfo'; target: 'cutoff'; amount: number },
        { source: 'none'; target: 'none'; amount: number },
        { source: 'none'; target: 'none'; amount: number },
        { source: 'none'; target: 'none'; amount: number },
      ],
    };

    const okPreset = validatePresetJson(serializePreset('V33 Preset', macros, edited));
    expect(okPreset.ok).toBe(true);

    // Invalid amount out of [-1..1] must be rejected
    const badRaw = JSON.parse(serializePreset('Bad Matrix', macros, edited)) as {
      patch: { modMatrix: { source: string; target: string; amount: number }[] };
    };
    badRaw.patch.modMatrix[0]!.amount = 2.5;
    expect(validatePresetJson(JSON.stringify(badRaw)).ok).toBe(false);

    const hash = encodeShareHash(edited.family, edited.seed, macros, edited, patch);
    const decoded = decodeShareHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.overrides?.tapeWear).toBe(0.5);
    expect(decoded?.overrides?.modMatrix?.[0]).toEqual({
      source: 'lfo',
      target: 'cutoff',
      amount: 0.6,
    });
  });
});
