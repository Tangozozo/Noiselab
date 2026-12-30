import { describe, expect, it } from 'vitest';
import type { SoundFamilyId } from '../src/contracts/index.ts';
import { FACTORY_PRESETS, isFactoryPresetName } from '../src/presets/factory-presets.ts';
import { serializePreset, validatePresetJson } from '../src/presets/preset-manager.ts';
import { renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';

const ALL_FAMILIES: readonly SoundFamilyId[] = [
  'industrial-machinery',
  'electrical-interference',
  'mechanical-decay',
  'radio-transmission',
  'digital-corruption',
  'dystopian-atmospheres',
  'metallic-resonance',
  'synthetic-environments',
];

describe('V2.3 — Factory Presets (12)', () => {
  it('contains 12 curated presets covering all 8 sound families and passing validatePresetJson', () => {
    expect(FACTORY_PRESETS).toHaveLength(12);
    const covered = new Set<SoundFamilyId>();

    for (const preset of FACTORY_PRESETS) {
      expect(isFactoryPresetName(preset.name)).toBe(true);
      covered.add(preset.patch.family);
      const raw = serializePreset(preset.name, preset.macros, preset.patch);
      const res = validatePresetJson(raw);
      expect(res.ok).toBe(true);
    }

    for (const fam of ALL_FAMILIES) {
      expect(covered.has(fam)).toBe(true);
    }
  });

  it('renders every factory preset cleanly offline (0 NaN/Inf, 0 clicks, bounded <= -0.25 dBFS)', () => {
    for (const preset of FACTORY_PRESETS) {
      const buf = renderPatchOffline(preset.patch, 0.5, 48000);
      const metrics = analyzeStereoBuffer(buf.left, buf.right, 48000);
      expect(metrics.nanCount, preset.name).toBe(0);
      expect(metrics.infCount, preset.name).toBe(0);
      expect(metrics.clickCount, preset.name).toBe(0);
      expect(metrics.peakDb, preset.name).toBeLessThanOrEqual(-0.25);
      expect(metrics.rmsDb, preset.name).toBeGreaterThan(-60);
    }
  }, 15000);
});
