import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { computeFeaturesFromFloatArrays } from '../src/audio/feature-extractor.ts';
import { IndustrialResonancePrototype } from '../src/visualization/prototypes/proto-a-industrial-resonance.ts';
import { DigitalCorruptionPrototype } from '../src/visualization/prototypes/proto-b-digital-corruption.ts';
import { SonicMatterPrototype } from '../src/visualization/prototypes/proto-c-sonic-matter.ts';
import {
  applyVisualRouting,
  DEFAULT_VISUAL_ROUTING,
} from '../src/visualization/three-visualizer.ts';

describe('Phase 2 V2 — AudioFeatureExtractor (magnitude linéaire dBFS)', () => {
  const sr = 48000;
  const fftSize = 2048;
  const binCount = 1024;

  it('retourne des features nulles et sans NaN lorsque le moteur est arrêté', () => {
    const time = new Float32Array(fftSize);
    const freqDb = new Float32Array(binCount).fill(-100);
    const f = computeFeaturesFromFloatArrays(time, freqDb, sr, 0, false, 100);

    expect(f.rms).toBe(0);
    expect(f.peak).toBe(0);
    expect(f.subBass).toBe(0);
    expect(f.air).toBe(0);
    expect(f.centroidNorm).toBe(0);
    expect(f.transient).toBe(0);
  });

  it('distingue un spectre sub-bass dominant d’un spectre haute fréquence (air)', () => {
    const time = new Float32Array(fftSize).fill(0.25);

    // Sub-bass dominant (~45–90 Hz -> bins 2..4 at 48kHz/2048 ~ 23.4 Hz/bin)
    const freqSub = new Float32Array(binCount).fill(-100);
    freqSub[2] = -2;
    freqSub[3] = -2;
    freqSub[4] = -4;
    const fSub = computeFeaturesFromFloatArrays(time, freqSub, sr, 0, true, 100);

    expect(fSub.subBass).toBeGreaterThan(0.5);
    expect(fSub.air).toBeLessThan(0.02);
    expect(fSub.centroidNorm).toBeLessThan(0.05);

    // High-frequency dominant (~6 kHz -> bins 200..440)
    const freqAir = new Float32Array(binCount).fill(-100);
    for (let k = 200; k < 440; k++) freqAir[k] = -6;
    const fAir = computeFeaturesFromFloatArrays(time, freqAir, sr, 0, true, 100);

    expect(fAir.air).toBeGreaterThan(fAir.subBass);
    expect(fAir.centroidNorm).toBeGreaterThan(0.5);
  });

  it('détecte un transitoire positif lors d’une montée brusque d’énergie', () => {
    const time = new Float32Array(fftSize).fill(0.8);
    const freqDb = new Float32Array(binCount).fill(-12);
    const f = computeFeaturesFromFloatArrays(time, freqDb, sr, 0.05, true, 200);

    expect(f.transient).toBeGreaterThan(0.2);
    expect(f.transient).toBeLessThanOrEqual(1);
  });
});

describe('Phase 3 V2 — Prototypes 3D A, B, C (paliers high et ultra)', () => {
  it('monte, met à jour et libère proprement chaque prototype en high et ultra', () => {
    const protos = [
      new IndustrialResonancePrototype(),
      new DigitalCorruptionPrototype(),
      new SonicMatterPrototype(),
    ];
    const scene = new THREE.Scene();
    const tint = new THREE.Color(0xf97316);
    const frame = {
      timestampMs: 100,
      rms: 0.45,
      peak: 0.8,
      subBass: 0.7,
      lowMid: 0.5,
      highMid: 0.4,
      air: 0.3,
      centroidNorm: 0.35,
      transient: 0.6,
      isPlaying: true,
    };

    for (const tier of ['high', 'ultra'] as const) {
      for (const p of protos) {
        p.mount(scene, tier);
        expect(scene.children.length).toBeGreaterThan(0);
        p.update(frame, 0.016, 1.5, tint, { materialIntensity: 1.4, glitchIntensity: 0.8 });
        p.dispose(scene);
        expect(scene.children.length).toBe(0);
      }
    }
  });
});

describe('Routage personnalisable Audio -> Zones 3D', () => {
  const sampleFrame = {
    timestampMs: 50,
    rms: 0.5,
    peak: 0.85,
    subBass: 0.9,
    lowMid: 0.4,
    highMid: 0.3,
    air: 0.2,
    centroidNorm: 0.45,
    transient: 0.7,
    isPlaying: true,
  };

  it('préserve les bandes avec le routage par défaut', () => {
    const out = applyVisualRouting(sampleFrame, DEFAULT_VISUAL_ROUTING, 1.0, 1.0);
    expect(out.subBass).toBeCloseTo(0.9, 4);
    expect(out.lowMid).toBeCloseTo(0.4, 4);
    expect(out.transient).toBeCloseTo(0.7, 4);
    expect(out.air).toBeCloseTo(0.2, 4);
  });

  it('remappe librement les bandes et met à zéro une zone assignée à off', () => {
    const out = applyVisualRouting(
      sampleFrame,
      {
        coreSource: 'air',
        structureSource: 'rms',
        glowSource: 'subBass',
        detailSource: 'off',
      },
      1.0,
      1.0,
    );
    expect(out.subBass).toBeCloseTo(0.2, 4);
    expect(out.lowMid).toBeCloseTo(0.5, 4);
    expect(out.transient).toBeCloseTo(0.9, 4);
    expect(out.air).toBe(0);
    expect(out.highMid).toBe(0);
  });
});
