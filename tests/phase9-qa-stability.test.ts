import { describe, expect, it } from 'vitest';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { HybridDspEngine } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/prototypes/dsp-metrics.ts';
import { exportPatchToWav } from '../src/export/wav-exporter.ts';

describe('Phase 9 — QA Stabilité, Stress & Contraintes Extrêmes', () => {
  const procedural = new ProceduralEngine();
  const families = procedural.listFamilies().map((f) => f.id);

  it('génère 50 patchs + 20 mutations en chaîne sans erreur ni dérive hors-borne', () => {
    let patch = procedural.generate({ family: families[0]!, seed: 'stress-0' }).patch;
    for (let i = 0; i < 50; i++) {
      const fam = families[i % families.length]!;
      patch = procedural.generate({ family: fam, seed: `stress-${i}` }).patch;
      expect(patch.delayFeedback).toBeLessThanOrEqual(0.88);
      expect(patch.drive).toBeGreaterThanOrEqual(1);
      expect(patch.drive).toBeLessThanOrEqual(18);
    }

    for (let m = 1; m <= 20; m++) {
      patch = procedural.createVariation(patch, 0.75, `mut-${m}`).patch;
      expect(Number.isFinite(patch.baseFreqHz)).toBe(true);
      expect(Number.isFinite(patch.cutoffHz)).toBe(true);
      expect(patch.cutoffHz).toBeGreaterThanOrEqual(35);
      expect(patch.cutoffHz).toBeLessThanOrEqual(14000);
    }
  });

  it('résiste aux paramètres extrêmes (min, max, NaN, Infinity) dans HybridDspEngine', () => {
    const base = procedural.generate({ family: 'metallic-resonance', seed: 'extreme' }).patch;
    const corruptPatch = {
      ...base,
      baseFreqHz: Number.NaN,
      cutoffHz: Number.POSITIVE_INFINITY,
      resonanceQ: 999,
      drive: 999,
      delayFeedback: 5.0,
      masterGain: 10,
    };

    const sr = 48000;
    const engine = new HybridDspEngine(sr, corruptPatch);
    engine.setActive(true);
    const outL = new Float32Array(sr);
    const outR = new Float32Array(sr);
    engine.processBlock(outL, outR);

    const metrics = analyzeStereoBuffer(outL, outR, sr);
    expect(metrics.nanCount).toBe(0);
    expect(metrics.infCount).toBe(0);
    expect(metrics.peakDb).toBeLessThanOrEqual(-0.25);
  });

  it('exporte un WAV long (10 s @ 48 kHz stéréo boucle) avec taille et header exacts', () => {
    const patch = procedural.generate({ family: 'dystopian-atmospheres', seed: 'long-10s' }).patch;
    const res = exportPatchToWav({
      patch,
      durationSec: 10,
      sampleRate: 48000,
      channels: 2,
      loopSeamless: true,
      crossfadeMs: 150,
    });
    expect(res.wavBytes.byteLength).toBe(44 + 48000 * 10 * 4);
    expect(res.peakDb).toBeLessThanOrEqual(-0.25);
  });
});
