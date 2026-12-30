import { describe, expect, it } from 'vitest';
import {
  StepSequencer,
  applySemitoneOffset,
  generateEuclideanPattern,
  stepIntervalMs,
  stepIntervalSamples,
} from '../src/procedural/step-sequencer.ts';
import { HybridDspEngine } from '../src/synthesis/hybrid-dsp.ts';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';

describe('V3.2 — Euclidean Step Sequencer & Trigger DSP', () => {
  it('generates exact Euclidean pulse counts and circular rotations', () => {
    const p5 = generateEuclideanPattern(16, 5, 0);
    expect(p5).toHaveLength(16);
    expect(p5.filter(Boolean)).toHaveLength(5);

    const p0 = generateEuclideanPattern(16, 0, 0);
    expect(p0.every((v) => !v)).toBe(true);

    const p16 = generateEuclideanPattern(16, 16, 0);
    expect(p16.every(Boolean)).toBe(true);

    const rot = generateEuclideanPattern(16, 5, 2);
    expect(rot.filter(Boolean)).toHaveLength(5);
    expect(rot[2]).toBe(p5[0]);
  });

  it('computes BPM intervals and semitone pitch offsets within [20..880]', () => {
    expect(stepIntervalMs(120, 1)).toBeCloseTo(125, 5);
    expect(stepIntervalMs(120, 2)).toBeCloseTo(62.5, 5);
    expect(stepIntervalMs(120, 0.5)).toBeCloseTo(250, 5);
    expect(stepIntervalSamples(120, 1, 48000)).toBe(6000);
    expect(stepIntervalSamples(120, 2, 48000)).toBe(3000);
    expect(stepIntervalSamples(96, 1, 48000)).toBe(7500);

    expect(applySemitoneOffset(55, 12)).toBeCloseTo(110, 4);
    expect(applySemitoneOffset(110, -12)).toBeCloseTo(55, 4);
    expect(applySemitoneOffset(440, 12)).toBe(880);
    expect(applySemitoneOffset(25, -12)).toBe(20);
  });

  it('cycles step states, advances playhead, and randomizes automation deterministically', () => {
    const seqA = new StepSequencer();
    const seqB = new StepSequencer();
    seqA.randomizeAutomation('seed-seq');
    seqB.randomizeAutomation('seed-seq');
    expect(seqA.steps).toEqual(seqB.steps);

    // Cycle step 1: OFF -> ON -> ACCENT -> OFF (note step 0 is active+accent initially)
    const idx = seqA.steps.findIndex((s) => !s.active);
    expect(idx).toBeGreaterThan(-1);
    seqA.cycleStepState(idx);
    expect(seqA.steps[idx]?.active).toBe(true);
    expect(seqA.steps[idx]?.accent).toBe(false);
    seqA.cycleStepState(idx);
    expect(seqA.steps[idx]?.accent).toBe(true);
    seqA.cycleStepState(idx);
    expect(seqA.steps[idx]?.active).toBe(false);

    const first = seqA.advanceStep();
    expect(first.stepIndex).toBe(0);
    seqA.resetPlayhead();
    expect(seqA.currentStep).toBe(-1);
  });

  it('triggers HybridDspEngine.triggerStrike() cleanly without NaN/Inf or clipping', () => {
    const proc = new ProceduralEngine();
    const { patch } = proc.generate({ family: 'industrial-machinery', seed: 'v32-trig' });
    const eng = new HybridDspEngine(48000, patch);
    eng.setActive(true);

    const total = 12000;
    const fullL = new Float32Array(total);
    const fullR = new Float32Array(total);
    const tmpL = new Float32Array(128);
    const tmpR = new Float32Array(128);

    for (let off = 0; off < total; off += 128) {
      if (off === 0 || off === 6400) eng.triggerStrike(off === 0);
      const len = Math.min(128, total - off);
      const bL = tmpL.subarray(0, len);
      const bR = tmpR.subarray(0, len);
      eng.processBlock(bL, bR);
      fullL.set(bL, off);
      fullR.set(bR, off);
    }

    const metrics = analyzeStereoBuffer(fullL, fullR, 48000);
    expect(metrics.nanCount).toBe(0);
    expect(metrics.infCount).toBe(0);
    expect(metrics.peakDb).toBeLessThanOrEqual(-0.25);
    expect(metrics.rmsDb).toBeGreaterThan(-45);
  });
});
