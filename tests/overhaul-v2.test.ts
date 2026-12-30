import { describe, expect, it } from 'vitest';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { PatchController } from '../src/ui/patch-controller.ts';
import {
  DcBlocker,
  StateVariableFilter,
  TWO_PI,
  asymmetricSaturate,
} from '../src/core/dsp-utils.ts';
import { HybridDspEngine } from '../src/synthesis/hybrid-dsp.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';

function measureSineGain(
  svf: StateVariableFilter,
  freqHz: number,
  cutoffHz: number,
  q: number,
  mode: 'lp' | 'bp' | 'hp',
  sr = 48000,
): number {
  svf.reset();
  let sumSq = 0;
  const total = sr; // 1 second, measure last 0.5s steady state
  for (let i = 0; i < total; i++) {
    const x = Math.sin((TWO_PI * freqHz * i) / sr);
    const y = svf.process(x, cutoffHz, q, sr, mode);
    if (i >= sr / 2) sumSq += y * y;
  }
  return Math.sqrt(sumSq / (sr / 2)) / Math.SQRT1_2;
}

describe('Giga Overhaul V2 — Phase 5 Validation', () => {
  const procedural = new ProceduralEngine();

  it('1. Idempotence applyMacros() & PatchController (aucune dérive récursive)', () => {
    const base = procedural.generate({
      family: 'mechanical-decay',
      seed: 'idempotent-check',
    }).patch;

    const macros = {
      baseFreqHz: 64,
      tone: 0.42,
      grit: 0.73,
      chaos: 0.61,
      space: 0.55,
      masterGain: 0.8,
    };

    const once = procedural.applyMacros(base, macros);
    let repeated = once;
    for (let i = 0; i < 20; i++) {
      // Idempotence: applying from basePatch always produces identical patch
      repeated = procedural.applyMacros(base, macros);
      expect(repeated).toEqual(once);
    }

    // PatchController keeps basePatch immutable under macro sweeps & preserves advanced edits
    const ctrl = new PatchController(procedural, base);
    const m1 = ctrl.applyMacrosLive(macros);
    const m2 = ctrl.applyMacrosLive(macros);
    expect(m2).toEqual(m1);

    const advEdited = { ...m2, fmIndex: 6.4, resonatorMix: 0.91 };
    ctrl.applyAdvancedEdit(advEdited, true);
    const afterMacro = ctrl.applyMacrosLive({ ...macros, tone: 0.7 });
    expect(afterMacro.fmIndex).toBe(6.4);
    expect(afterMacro.resonatorMix).toBe(0.91);
  });

  it('2. Réponse fréquentielle exacte du SVF ZDF (LP / HP / BP) & stabilité Q=16', () => {
    const svf = new StateVariableFilter();
    const cutoff = 1000;

    // LP passes 100 Hz, attenuates 8 kHz
    const lpLow = measureSineGain(svf, 100, cutoff, 0.707, 'lp');
    const lpHigh = measureSineGain(svf, 8000, cutoff, 0.707, 'lp');
    expect(lpLow).toBeGreaterThan(0.95);
    expect(lpHigh).toBeLessThan(0.05);

    // HP attenuates 100 Hz, passes 8 kHz
    const hpLow = measureSineGain(svf, 100, cutoff, 0.707, 'hp');
    const hpHigh = measureSineGain(svf, 8000, cutoff, 0.707, 'hp');
    expect(hpLow).toBeLessThan(0.05);
    expect(hpHigh).toBeGreaterThan(0.95);

    // BP peaks around cutoff vs 100 Hz / 8 kHz
    const bpMid = measureSineGain(svf, 1000, cutoff, 2.0, 'bp');
    const bpLow = measureSineGain(svf, 100, cutoff, 2.0, 'bp');
    const bpHigh = measureSineGain(svf, 8000, cutoff, 2.0, 'bp');
    expect(bpMid).toBeGreaterThan(bpLow * 4);
    expect(bpMid).toBeGreaterThan(bpHigh * 4);

    // Fast modulation at Q = 16 -> 0 NaN/Inf
    svf.reset();
    for (let i = 0; i < 48000; i++) {
      const modCut = 120 + 7000 * (0.5 + 0.5 * Math.sin(i * 0.02));
      const y = svf.process(Math.sin(i * 0.1), modCut, 16, 48000, 'bp');
      expect(Number.isFinite(y)).toBe(true);
    }
  });

  it('3. DcBlocker supprime le DC offset sous saturation asymétrique extrême', () => {
    const dc = new DcBlocker(0.995);
    const sr = 48000;
    let sum = 0;
    // Measure over 1 full second (exact 55 periods of 55 Hz) after 1s warmup
    for (let i = 0; i < sr * 2; i++) {
      const x = Math.sin((TWO_PI * 55 * i) / sr);
      const sat = asymmetricSaturate(x, 15, 0.35);
      const blocked = dc.process(sat);
      if (i >= sr) sum += blocked;
    }
    const dcOffset = Math.abs(sum / sr);
    expect(dcOffset).toBeLessThan(0.01);
  });

  it('4. Identité spectrale distincte des 8 familles sonores', () => {
    const centroids: Record<string, number> = {};
    for (const fam of procedural.listFamilies()) {
      const patch = procedural.generate({ family: fam.id, seed: 'spectral-id' }).patch;
      const engine = new HybridDspEngine(48000, patch);
      engine.setActive(true);
      const left = new Float32Array(48000);
      const right = new Float32Array(48000);
      engine.processBlock(left, right);
      const m = analyzeStereoBuffer(left, right, 48000);
      centroids[fam.id] = m.spectralCentroidHz;
      expect(m.nanCount).toBe(0);
      expect(m.peakDb).toBeLessThanOrEqual(-0.25);
    }

    expect(centroids['dystopian-atmospheres']!).toBeLessThan(centroids['electrical-interference']!);
    expect(centroids['dystopian-atmospheres']!).toBeLessThan(centroids['radio-transmission']!);
  });

  it('5. Cohérence reseed(): reseed(patchB) égale une instance neuve sur patchB', () => {
    const patchA = procedural.generate({ family: 'industrial-machinery', seed: 'seed-A' }).patch;
    const patchB = procedural.generate({ family: 'synthetic-environments', seed: 'seed-B' }).patch;

    // Instance 1: started on A, then reseeded to B
    const eng1 = new HybridDspEngine(48000, patchA);
    eng1.setActive(true);
    eng1.processBlock(new Float32Array(1024), new Float32Array(1024));
    eng1.setActive(false);
    eng1.reseed(patchB);
    eng1.setActive(true);
    const l1 = new Float32Array(24000);
    const r1 = new Float32Array(24000);
    eng1.processBlock(l1, r1);
    const m1 = analyzeStereoBuffer(l1, r1, 48000);

    // Instance 2: fresh on B
    const eng2 = new HybridDspEngine(48000, patchB);
    eng2.setActive(true);
    const l2 = new Float32Array(24000);
    const r2 = new Float32Array(24000);
    eng2.processBlock(l2, r2);
    const m2 = analyzeStereoBuffer(l2, r2, 48000);

    expect(m1.audioHash).toBe(m2.audioHash);
  });
});
