import { describe, expect, it } from 'vitest';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { serializePreset, validatePresetJson } from '../src/presets/preset-manager.ts';
import { exportPatchToWav } from '../src/export/wav-exporter.ts';
import { exportPatchAsync } from '../src/export/export-client.ts';
import { MAX_PRESET_BYTES } from '../src/contracts/index.ts';

describe('Phase 8 — Sécurité & Validation Presets', () => {
  const procedural = new ProceduralEngine();
  const generated = procedural.generate({
    family: 'dystopian-atmospheres',
    seed: 'silo-99',
  });

  it('effectue un roundtrip valide serializePreset -> validatePresetJson', () => {
    const json = serializePreset('Dark Silo', generated.macros, generated.patch);
    const res = validatePresetJson(json);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.preset.name).toBe('Dark Silo');
      expect(res.preset.patch.family).toBe('dystopian-atmospheres');
    }
  });

  it('rejette les payloads malformés, surdimensionnés ou dangereux', () => {
    expect(validatePresetJson('{bad json').ok).toBe(false);
    expect(validatePresetJson('x'.repeat(MAX_PRESET_BYTES + 1)).ok).toBe(false);

    const validObj = JSON.parse(serializePreset('Test', generated.macros, generated.patch));

    // Mauvaise version
    expect(validatePresetJson(JSON.stringify({ ...validObj, formatVersion: 2 })).ok).toBe(false);

    // Famille inconnue
    expect(
      validatePresetJson(
        JSON.stringify({ ...validObj, patch: { ...validObj.patch, family: 'unknown-fam' } }),
      ).ok,
    ).toBe(false);

    // Paramètre hors borne (delayFeedback > 0.88)
    expect(
      validatePresetJson(
        JSON.stringify({ ...validObj, patch: { ...validObj.patch, delayFeedback: 0.99 } }),
      ).ok,
    ).toBe(false);

    // Prototype pollution (__proto__)
    const protoPayload = `{"__proto__": {"admin": true}, "formatVersion": 1}`;
    expect(validatePresetJson(protoPayload).ok).toBe(false);
  });
});

describe('Phase 8 — Export WAV avancé & Boucle sans clic', () => {
  const procedural = new ProceduralEngine();
  const patch = procedural.generate({
    family: 'industrial-machinery',
    seed: 'loop-check',
  }).patch;

  it('encode un WAV stéréo 48 kHz et mono 44.1 kHz avec headers exacts', () => {
    const stereo = exportPatchToWav({
      patch,
      durationSec: 1,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: false,
    });
    const viewS = new DataView(stereo.wavBytes.buffer);
    expect(viewS.getUint16(22, true)).toBe(2);
    expect(viewS.getUint32(24, true)).toBe(48000);
    expect(stereo.wavBytes.byteLength).toBe(44 + 48000 * 4);
    expect(stereo.peakDb).toBeLessThanOrEqual(-0.25);

    const mono = exportPatchToWav({
      patch,
      durationSec: 1,
      sampleRate: 44100,
      channels: 1,
      loopSeamless: false,
    });
    const viewM = new DataView(mono.wavBytes.buffer);
    expect(viewM.getUint16(22, true)).toBe(1);
    expect(viewM.getUint32(24, true)).toBe(44100);
    expect(mono.wavBytes.byteLength).toBe(44 + 44100 * 2);
  });

  it('produit une boucle sans clic (continuité des bords) et déterministe', () => {
    const r1 = exportPatchToWav({
      patch,
      durationSec: 2,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: true,
      crossfadeMs: 150,
    });
    const r2 = exportPatchToWav({
      patch,
      durationSec: 2,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: true,
      crossfadeMs: 150,
    });

    expect(r1.audioHash).toBe(r2.audioHash);
    expect(r1.peakDb).toBeLessThanOrEqual(-0.25);

    // Vérifie continuité entre le dernier échantillon et le premier échantillon
    const view = new DataView(r1.wavBytes.buffer);
    const firstL = view.getInt16(44, true) / 32768;
    const lastL = view.getInt16(r1.wavBytes.byteLength - 4, true) / 32768;
    expect(Math.abs(lastL - firstL)).toBeLessThan(0.15);
  });

  it('exportPatchAsync retourne un résultat identique via fallback/worker', async () => {
    const syncRes = exportPatchToWav({
      patch,
      durationSec: 2,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: true,
    });
    const asyncRes = await exportPatchAsync({
      patch,
      durationSec: 2,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: true,
    });
    expect(asyncRes.audioHash).toBe(syncRes.audioHash);
    expect(asyncRes.wavBytes.byteLength).toBe(syncRes.wavBytes.byteLength);
  });
});
