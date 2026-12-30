import { describe, expect, it } from 'vitest';
import { computeFeaturesFromArrays } from '../src/audio/feature-extractor.ts';

describe('Phase 7 — AudioFeatureExtractor (computeFeaturesFromArrays)', () => {
  const sr = 48000;
  const fftSize = 1024;
  const binCount = 512;

  it('retourne des features nulles et sans NaN lorsque le moteur est arrêté ou silencieux', () => {
    const time = new Float32Array(fftSize);
    const freq = new Uint8Array(binCount);
    const f = computeFeaturesFromArrays(time, freq, sr, 0, false, 100);

    expect(f.rms).toBe(0);
    expect(f.peak).toBe(0);
    expect(f.subBass).toBe(0);
    expect(f.air).toBe(0);
    expect(f.centroidNorm).toBe(0);
    expect(f.transient).toBe(0);
  });

  it('distingue un spectre sub-bass dominant d’un spectre haute fréquence (air)', () => {
    const time = new Float32Array(fftSize).fill(0.25);

    // Sub-bass dominant (~45–90 Hz -> bins 1..2 at 48kHz/1024 ~ 46.8 Hz/bin)
    const freqSub = new Uint8Array(binCount);
    freqSub[1] = 240;
    freqSub[2] = 200;
    const fSub = computeFeaturesFromArrays(time, freqSub, sr, 0, true, 100);

    expect(fSub.subBass).toBeGreaterThan(0.5);
    expect(fSub.air).toBe(0);
    expect(fSub.centroidNorm).toBeLessThan(0.05);

    // High-frequency dominant (~6 kHz -> bin ~128)
    const freqAir = new Uint8Array(binCount);
    for (let k = 100; k < 220; k++) freqAir[k] = 220;
    const fAir = computeFeaturesFromArrays(time, freqAir, sr, 0, true, 100);

    expect(fAir.air).toBeGreaterThan(fAir.subBass);
    expect(fAir.centroidNorm).toBeGreaterThan(0.5);
  });

  it('détecte un transitoire positif lors d’une montée brusque d’énergie', () => {
    const time = new Float32Array(fftSize).fill(0.8);
    const freq = new Uint8Array(binCount).fill(180);
    const f = computeFeaturesFromArrays(time, freq, sr, 0.05, true, 200);

    expect(f.transient).toBeGreaterThan(0.2);
    expect(f.transient).toBeLessThanOrEqual(1);
  });
});

import * as THREE from 'three';
import { IndustrialResonancePrototype } from '../src/visualization/prototypes/proto-a-industrial-resonance.ts';
import { DigitalCorruptionPrototype } from '../src/visualization/prototypes/proto-b-digital-corruption.ts';
import { SonicMatterPrototype } from '../src/visualization/prototypes/proto-c-sonic-matter.ts';

describe('Phase 7/8 — Prototypes 3D A, B, C (cycle mount / update / dispose)', () => {
  it('monte, met à jour et libère proprement chaque prototype sans erreur', () => {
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

    for (const p of protos) {
      p.mount(scene, 'high');
      expect(scene.children.length).toBeGreaterThan(0);
      p.update(frame, 0.016, 1.5, tint);
      p.dispose(scene);
      expect(scene.children.length).toBe(0);
    }
  });
});

import {
  applyVisualRouting,
  DEFAULT_VISUAL_ROUTING,
} from '../src/visualization/three-visualizer.ts';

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
