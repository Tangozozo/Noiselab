import { describe, expect, it } from 'vitest';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { PatchHistory } from '../src/procedural/patch-history.ts';
import { renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/prototypes/dsp-metrics.ts';

describe('Phase 6 — PatchHistory (Undo / Redo A/B)', () => {
  const procedural = new ProceduralEngine();
  const p0 = procedural.generate({ family: 'industrial-machinery', seed: 'h0' }).patch;
  const p1 = procedural.generate({ family: 'mechanical-decay', seed: 'h1' }).patch;
  const p2 = procedural.generate({ family: 'metallic-resonance', seed: 'h2' }).patch;

  it('gère push, undo, redo et tronque le futur lors d’une nouvelle branche', () => {
    const history = new PatchHistory(p0, 10);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);

    history.push(p1);
    history.push(p2);
    expect(history.canUndo()).toBe(true);
    expect(history.current().seed).toBe('h2');

    const back1 = history.undo();
    expect(back1?.seed).toBe('h1');
    expect(history.canRedo()).toBe(true);

    // Branching erases p2
    const p3 = procedural.generate({ family: 'dystopian-atmospheres', seed: 'h3' }).patch;
    history.push(p3);
    expect(history.canRedo()).toBe(false);
    expect(history.undo()?.seed).toBe('h1');
    expect(history.redo()?.seed).toBe('h3');
  });

  it('respecte la capacité maximale', () => {
    const history = new PatchHistory(p0, 3);
    history.push(p1);
    history.push(p2);
    history.push(p0);
    expect(history.undo()?.seed).toBe('h2');
    expect(history.undo()?.seed).toBe('h1');
    expect(history.canUndo()).toBe(false);
  });
});

describe('Phase 6 — Variations contrôlées & bornes DSP', () => {
  const procedural = new ProceduralEngine();

  it('createVariation est déterministe, audiblement distinct et sans NaN/Inf', () => {
    const base = procedural.generate({ family: 'mechanical-decay', seed: 'var-base' }).patch;
    const v1a = procedural.createVariation(base, 0.4, 'var-base~v1');
    const v1b = procedural.createVariation(base, 0.4, 'var-base~v1');

    expect(v1a.patch).toEqual(v1b.patch);
    expect(v1a.patch.family).toBe(base.family);

    const bufBase = renderPatchOffline(base, 1.0, 48000);
    const bufVar = renderPatchOffline(v1a.patch, 1.0, 48000);

    const mBase = analyzeStereoBuffer(bufBase.left, bufBase.right, 48000);
    const mVar = analyzeStereoBuffer(bufVar.left, bufVar.right, 48000);

    expect(mVar.nanCount).toBe(0);
    expect(mVar.infCount).toBe(0);
    expect(mVar.peakDb).toBeLessThanOrEqual(-0.25);
    expect(mVar.audioHash).not.toBe(mBase.audioHash);
  });

  it('applyMacros borne strictement les valeurs extrêmes ou non-finies', () => {
    const base = procedural.generate({ family: 'dystopian-atmospheres', seed: 'bounds' }).patch;
    const clamped = procedural.applyMacros(base, {
      baseFreqHz: Number.NaN,
      tone: 99,
      grit: -5,
      chaos: Number.POSITIVE_INFINITY,
      space: 42,
      masterGain: -1,
    });

    expect(Number.isFinite(clamped.baseFreqHz)).toBe(true);
    expect(clamped.baseFreqHz).toBeGreaterThanOrEqual(20);
    expect(clamped.cutoffHz).toBeLessThanOrEqual(14000);
    expect(clamped.drive).toBeGreaterThanOrEqual(1);
    expect(clamped.delayFeedback).toBeLessThanOrEqual(0.88);
    expect(clamped.masterGain).toBe(0);
  });
});
