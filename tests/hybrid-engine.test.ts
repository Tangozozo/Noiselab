import { describe, expect, it } from 'vitest';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { HybridDspEngine, renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/prototypes/dsp-metrics.ts';

describe('HybridDspEngine & 8 familles procédurales (VS1)', () => {
  const procedural = new ProceduralEngine();
  const families = procedural.listFamilies();

  it('expose exactement 8 familles sonores distinctes', () => {
    expect(families).toHaveLength(8);
  });

  it.each(families.map((f) => f.id))(
    'famille %s : stable, sans clic, bornée <= -0.25 dBFS et 100% déterministe',
    (family) => {
      const gen1 = procedural.generate({ family, seed: 'vs1-test' });
      const gen2 = procedural.generate({ family, seed: 'vs1-test' });

      const b1 = renderPatchOffline(gen1.patch, 1.5, 48000);
      const b2 = renderPatchOffline(gen2.patch, 1.5, 48000);

      const m1 = analyzeStereoBuffer(b1.left, b1.right, b1.sampleRate);
      const m2 = analyzeStereoBuffer(b2.left, b2.right, b2.sampleRate);

      expect(m1.nanCount).toBe(0);
      expect(m1.infCount).toBe(0);
      expect(m1.clickCount).toBe(0);
      expect(m1.peakDb).toBeLessThanOrEqual(-0.25);
      expect(m1.rmsDb).toBeGreaterThan(-60);
      expect(m1.audioHash).toBe(m2.audioHash);
    },
  );

  it('lisse un changement brutal de patch en cours de lecture sans aucun clic ni NaN', () => {
    const sr = 48000;
    const p1 = procedural.generate({
      family: 'dystopian-atmospheres',
      seed: 'live-1',
      macros: { baseFreqHz: 35, grit: 0.1, tone: 0.15, space: 0.8 },
    }).patch;
    const p2 = procedural.generate({
      family: 'metallic-resonance',
      seed: 'live-2',
      macros: { baseFreqHz: 140, grit: 0.7, tone: 0.85, space: 0.6 },
    }).patch;

    const engine = new HybridDspEngine(sr, p1);
    engine.setActive(true);

    const total = sr * 2;
    const left = new Float32Array(total);
    const right = new Float32Array(total);
    const blockL = new Float32Array(128);
    const blockR = new Float32Array(128);

    let switched = false;
    for (let offset = 0; offset < total; offset += 128) {
      if (!switched && offset >= sr) {
        engine.setTargetPatch(p2);
        switched = true;
      }
      const len = Math.min(128, total - offset);
      engine.processBlock(blockL.subarray(0, len), blockR.subarray(0, len));
      left.set(blockL.subarray(0, len), offset);
      right.set(blockR.subarray(0, len), offset);
    }

    const m = analyzeStereoBuffer(left, right, sr);
    expect(m.nanCount).toBe(0);
    expect(m.infCount).toBe(0);
    expect(m.clickCount).toBe(0);
    expect(m.peakDb).toBeLessThanOrEqual(-0.25);
  });
});
