import { describe, expect, it } from 'vitest';
import { HybridDspEngine } from '../src/synthesis/hybrid-dsp.ts';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';
import { serializePreset, validatePresetJson } from '../src/presets/preset-manager.ts';
import { decodeShareHash, encodeShareHash } from '../src/presets/url-share.ts';

describe('V3.1 — Granular 8-grain Sample Engine', () => {
  it('loads a custom sample, preserves it across reseed(), and resets on clearGrainSample()', () => {
    const proc = new ProceduralEngine();
    const { patch } = proc.generate({ family: 'dystopian-atmospheres', seed: 'v31-grain' });
    const grainPatch = {
      ...patch,
      subMix: 0,
      noiseWhiteMix: 0,
      noisePinkMix: 0,
      noiseBrownMix: 0,
      humMix: 0,
      crackleDensity: 0,
      resonatorMix: 0,
      fmMix: 0,
      ringMix: 0,
      grainMix: 0.9,
      grainPosition: 0.4,
      grainSpray: 0.3,
      grainDensity: 0.85,
      grainSizeMs: 320,
      grainPitch: 1.25,
      grainReverse: true,
    };

    const eng = new HybridDspEngine(48000, grainPatch);
    eng.setActive(true);

    // 2s custom sine-chord sample
    const customSample = new Float32Array(96000);
    for (let i = 0; i < customSample.length; i++) {
      customSample[i] = Math.sin((2 * Math.PI * 220 * i) / 48000) * 0.7;
    }
    eng.setGrainSample(customSample);

    // Reseed with another family: custom sample must stay loaded
    eng.reseed({ ...grainPatch, family: 'metallic-resonance', seed: 'v31-reseed' });

    const total = 24000; // 0.5s
    const fullL = new Float32Array(total);
    const fullR = new Float32Array(total);
    const tmpL = new Float32Array(128);
    const tmpR = new Float32Array(128);
    const posOut = new Array<number>(8).fill(0);
    let maxActive = 0;

    for (let off = 0; off < total; off += 128) {
      const len = Math.min(128, total - off);
      const bL = tmpL.subarray(0, len);
      const bR = tmpR.subarray(0, len);
      eng.processBlock(bL, bR);
      fullL.set(bL, off);
      fullR.set(bR, off);

      const count = eng.fillActiveGrainPositions(posOut);
      if (count > maxActive) maxActive = count;
      for (let k = 0; k < count; k++) {
        expect(posOut[k]).toBeGreaterThanOrEqual(0);
        expect(posOut[k]).toBeLessThanOrEqual(1);
      }
    }

    const metrics = analyzeStereoBuffer(fullL, fullR, 48000);
    expect(metrics.nanCount).toBe(0);
    expect(metrics.infCount).toBe(0);
    expect(metrics.peakDb).toBeLessThanOrEqual(-0.25);
    expect(metrics.rmsDb).toBeGreaterThan(-40);
    expect(maxActive).toBeGreaterThan(1);
    expect(maxActive).toBeLessThanOrEqual(8);

    eng.clearGrainSample();
    eng.processBlock(tmpL, tmpR);
    for (let i = 0; i < 128; i++) {
      expect(Number.isFinite(tmpL[i])).toBe(true);
    }
  });

  it('validates grain* parameters in PresetSchemaV1 and Share URL diff', () => {
    const proc = new ProceduralEngine();
    const { patch, macros } = proc.generate({ family: 'synthetic-environments', seed: 'v31-url' });
    const edited = {
      ...patch,
      grainMix: 0.8,
      grainPosition: 0.25,
      grainSpray: 0.6,
      grainDensity: 0.9,
      grainSizeMs: 380,
      grainPitch: 0.5,
      grainReverse: true,
    };

    const presetCheck = validatePresetJson(serializePreset('Granular Test', macros, edited));
    expect(presetCheck.ok).toBe(true);

    const hash = encodeShareHash(edited.family, edited.seed, macros, edited, patch);
    const decoded = decodeShareHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.overrides?.grainPosition).toBe(0.25);
    expect(decoded?.overrides?.grainReverse).toBe(true);
    expect(decoded?.overrides?.grainSizeMs).toBe(380);
  });
});
