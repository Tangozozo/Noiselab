import { describe, expect, it } from 'vitest';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { PatchController } from '../src/ui/patch-controller.ts';
import { mixAndNormalizeMono } from '../src/audio/audio-engine.ts';
import { HybridDspEngine } from '../src/synthesis/hybrid-dsp.ts';

describe('Audit Fixes — Deep Clone, Mono Norm & Offline Granular Budget', () => {
  it('PatchController deep-clones resonatorRatios & modMatrix so mutations never corrupt Undo', () => {
    const proc = new ProceduralEngine();
    const initial = proc.generate({ family: 'metallic-resonance', seed: 'clone-test' }).patch;
    const ctrl = new PatchController(proc, initial, 10);

    const mutated = ctrl.getCurrentPatch();
    mutated.resonatorRatios[0] = 3.5;
    mutated.modMatrix = [
      { source: 'lfo', target: 'cutoff', amount: 0.9 },
      { source: 'none', target: 'none', amount: 0 },
      { source: 'none', target: 'none', amount: 0 },
      { source: 'none', target: 'none', amount: 0 },
    ];
    ctrl.applyAdvancedEdit(mutated, true);

    // Mutate returned copy externally
    const snapshot = ctrl.getCurrentPatch();
    snapshot.resonatorRatios[0] = 7.77;
    snapshot.modMatrix![0]!.amount = -0.9;

    // Undo to initial: initial must be untouched
    const undone = ctrl.undo();
    expect(undone).not.toBeNull();
    expect(undone!.resonatorRatios[0]).toBe(initial.resonatorRatios[0]);
    expect(undone!.modMatrix).toBeUndefined();
  });

  it('mixAndNormalizeMono mixes stereo to mono and normalizes peak to 0.92', () => {
    const chL = new Float32Array([0.5, -1.0, 0.2]);
    const chR = new Float32Array([0.5, 0.0, -0.2]);
    const mono = mixAndNormalizeMono([chL, chR], 3);
    // Average before norm: [0.5, -0.5, 0] -> peak 0.5 -> norm factor 0.92 / 0.5 = 1.84
    expect(mono[0]).toBeCloseTo(0.92, 4);
    expect(mono[1]).toBeCloseTo(-0.92, 4);
    expect(mono[2]).toBeCloseTo(0, 4);
  });

  it('HybridDspEngine supports maxGrainSec=1 for lightweight offline rendering', () => {
    const proc = new ProceduralEngine();
    const { patch } = proc.generate({ family: 'dystopian-atmospheres', seed: 'offline-1s' });
    const eng = new HybridDspEngine(48000, patch, 1);
    eng.setActive(true);
    const outL = new Float32Array(128);
    const outR = new Float32Array(128);
    eng.processBlock(outL, outR);
    for (let i = 0; i < 128; i++) {
      expect(Number.isFinite(outL[i])).toBe(true);
      expect(Number.isFinite(outR[i])).toBe(true);
    }
  });
});
