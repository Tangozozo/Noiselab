import { describe, expect, it } from 'vitest';
import { DarkFdnReverb } from '../src/synthesis/dark-reverb.ts';
import { HybridDspEngine, renderPatchOffline } from '../src/synthesis/hybrid-dsp.ts';
import { ProceduralEngine } from '../src/procedural/procedural-engine.ts';
import { morphPatches } from '../src/procedural/patch-morph.ts';
import {
  DEFAULT_CC_TO_MACRO,
  codeToMidiNote,
  midiNoteName,
  midiNoteToHz,
  parseMidiMessage,
} from '../src/ui/midi-keyboard.ts';
import { serializePreset, validatePresetJson } from '../src/presets/preset-manager.ts';
import { analyzeStereoBuffer } from '../src/core/dsp-metrics.ts';

describe('V2.2 — DarkFdnReverb & Freeze', () => {
  it('produces a decaying finite impulse tail and holds energy stably in Freeze mode', () => {
    const rev = new DarkFdnReverb(48000);
    let maxAbs = 0;

    // Feed 200ms burst
    for (let i = 0; i < 9600; i++) {
      const inp = i < 480 ? Math.sin(i * 0.08) * 0.6 : 0;
      rev.processSample(inp, -inp * 0.8, 0.88, 0.55, false);
      expect(Number.isFinite(rev.outL)).toBe(true);
      expect(Number.isFinite(rev.outR)).toBe(true);
      maxAbs = Math.max(maxAbs, Math.abs(rev.outL), Math.abs(rev.outR));
    }
    expect(maxAbs).toBeGreaterThan(0.05);
    expect(maxAbs).toBeLessThanOrEqual(1.2);

    // Measure tail energy after silence
    let tailEarly = 0;
    for (let i = 0; i < 4800; i++) {
      rev.processSample(0, 0, 0.88, 0.55, false);
      tailEarly += rev.outL * rev.outL + rev.outR * rev.outR;
    }
    expect(tailEarly).toBeGreaterThan(0.01);

    // Engage Freeze for 2 seconds with zero input: energy must stay alive and bounded
    let freezeFirstSec = 0;
    let freezeSecondSec = 0;
    let freezePeak = 0;
    for (let i = 0; i < 48000; i++) {
      rev.processSample(0, 0, 0.5, 0.5, true);
      freezePeak = Math.max(freezePeak, Math.abs(rev.outL), Math.abs(rev.outR));
      freezeFirstSec += rev.outL * rev.outL;
    }
    for (let i = 0; i < 48000; i++) {
      rev.processSample(0, 0, 0.5, 0.5, true);
      freezePeak = Math.max(freezePeak, Math.abs(rev.outL), Math.abs(rev.outR));
      freezeSecondSec += rev.outL * rev.outL;
    }

    expect(freezePeak).toBeLessThanOrEqual(1.1);
    expect(freezeSecondSec).toBeGreaterThan(0.01);
    // Ratio should remain close to 1 (no runaway, no rapid collapse)
    expect(freezeSecondSec / freezeFirstSec).toBeGreaterThan(0.6);
    expect(freezeSecondSec / freezeFirstSec).toBeLessThan(1.3);
  });

  it('integrates into HybridDspEngine deterministically and within -0.25 dBFS ceiling', () => {
    const proc = new ProceduralEngine();
    const { patch } = proc.generate({ family: 'dystopian-atmospheres', seed: 'reverb-test' });
    const boosted = { ...patch, reverbMix: 0.75, reverbDecay: 0.92, reverbFreeze: true };

    const buf1 = renderPatchOffline(boosted, 1.0, 48000);
    const buf2 = renderPatchOffline(boosted, 1.0, 48000);
    const m1 = analyzeStereoBuffer(buf1.left, buf1.right, 48000);
    const m2 = analyzeStereoBuffer(buf2.left, buf2.right, 48000);

    expect(m1.nanCount).toBe(0);
    expect(m1.infCount).toBe(0);
    expect(m1.peakDb).toBeLessThanOrEqual(-0.25);
    expect(m1.audioHash).toBe(m2.audioHash);
    expect(m1.rmsDb).toBeGreaterThan(-45);
  });

  it('maintains stability over 5s @ 48kHz (2s active + 3s Freeze) and hydrates V1 presets without reverb fields', () => {
    const proc = new ProceduralEngine();
    const { patch, macros } = proc.generate({ family: 'metallic-resonance', seed: 'v1-compat' });

    const eng = new HybridDspEngine(48000, { ...patch, reverbMix: 0.7, reverbDecay: 0.9, reverbFreeze: false });
    eng.setActive(true);
    const outL = new Float32Array(128);
    const outR = new Float32Array(128);
    let maxPeak = 0;

    // 2s normal + 3s Freeze = 5s @ 48kHz (1875 blocks of 128)
    for (let b = 0; b < 1875; b++) {
      if (b === 750) {
        eng.setTargetPatch({ ...patch, reverbMix: 0.7, reverbDecay: 0.9, reverbFreeze: true });
      }
      eng.processBlock(outL, outR);
      for (let i = 0; i < 128; i++) {
        const l = outL[i]!;
        const r = outR[i]!;
        expect(Number.isFinite(l)).toBe(true);
        expect(Number.isFinite(r)).toBe(true);
        maxPeak = Math.max(maxPeak, Math.abs(l), Math.abs(r));
      }
    }
    expect(20 * Math.log10(Math.max(1e-6, maxPeak))).toBeLessThanOrEqual(-0.25);

    // Strip reverb* fields to simulate a V1 preset
    const v1Raw = JSON.parse(serializePreset('Legacy V1', macros, patch)) as {
      patch: Record<string, unknown>;
    };
    delete v1Raw.patch.reverbMix;
    delete v1Raw.patch.reverbDecay;
    delete v1Raw.patch.reverbDamp;
    delete v1Raw.patch.reverbFreeze;

    const validated = validatePresetJson(JSON.stringify(v1Raw));
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.preset.patch.reverbMix).toBe(0.25);
      expect(validated.preset.patch.reverbDecay).toBe(0.65);
      expect(validated.preset.patch.reverbDamp).toBe(0.45);
      expect(validated.preset.patch.reverbFreeze).toBe(false);
    }
  }, 15000);
});

describe('V2.2 — Morph A ↔ B', () => {
  it('interpolates continuous DSP parameters smoothly while keeping A identity', () => {
    const proc = new ProceduralEngine();
    const patchA = proc.generate({
      family: 'industrial-machinery',
      seed: 'slot-a',
      macros: { baseFreqHz: 40, tone: 0.2, grit: 0.3, chaos: 0.2, space: 0.2, masterGain: 0.8 },
    }).patch;
    const patchB = proc.generate({
      family: 'metallic-resonance',
      seed: 'slot-b',
      macros: { baseFreqHz: 160, tone: 0.8, grit: 0.9, chaos: 0.7, space: 0.8, masterGain: 0.6 },
    }).patch;

    const m0 = morphPatches(patchA, patchB, 0);
    expect(m0.baseFreqHz).toBeCloseTo(patchA.baseFreqHz, 4);
    expect(m0.drive).toBeCloseTo(patchA.drive, 4);
    expect(m0.family).toBe('industrial-machinery');
    expect(m0.seed).toBe('slot-a');

    const m1 = morphPatches(patchA, patchB, 1);
    expect(m1.baseFreqHz).toBeCloseTo(patchB.baseFreqHz, 4);
    expect(m1.drive).toBeCloseTo(patchB.drive, 4);
    // Identity stays patchA to avoid reseed() click in AudioWorklet
    expect(m1.family).toBe('industrial-machinery');
    expect(m1.seed).toBe('slot-a');
    expect(m1.filterMode).toBe(patchB.filterMode);

    const mMid = morphPatches(patchA, patchB, 0.5);
    // Geometric mean for frequencies
    expect(mMid.baseFreqHz).toBeCloseTo(80, 3);
    expect(mMid.ringFreqHz).toBeCloseTo(Math.sqrt(patchA.ringFreqHz * patchB.ringFreqHz), 3);
    // Linear mean for mixes
    expect(mMid.reverbMix).toBeCloseTo(((patchA.reverbMix ?? 0.25) + (patchB.reverbMix ?? 0.25)) / 2, 4);

    // Ensure HybridDspEngine processes continuous sweep with 0 NaN
    const eng = new HybridDspEngine(48000, patchA);
    eng.setActive(true);
    const outL = new Float32Array(128);
    const outR = new Float32Array(128);
    for (let step = 0; step <= 10; step++) {
      eng.setTargetPatch(morphPatches(patchA, patchB, step / 10));
      eng.processBlock(outL, outR);
      for (let i = 0; i < 128; i++) {
        expect(Number.isFinite(outL[i])).toBe(true);
        expect(Number.isFinite(outR[i])).toBe(true);
      }
    }
  });
});

describe('V2.2 — Web MIDI & PC Keyboard mapping', () => {
  it('converts MIDI notes, physical key codes, and raw MIDI messages accurately', () => {
    expect(midiNoteToHz(69)).toBeCloseTo(440, 5);
    expect(midiNoteToHz(33)).toBeCloseTo(55, 5);
    expect(midiNoteToHz(36)).toBeCloseTo(65.406, 2);
    expect(DEFAULT_CC_TO_MACRO[1]).toBe('chaos');
    expect(midiNoteName(60)).toBe('C4');
    expect(midiNoteName(69)).toBe('A4');

    expect(codeToMidiNote('KeyZ', 0)).toBe(36);
    expect(codeToMidiNote('KeyQ', 0)).toBe(48);
    expect(codeToMidiNote('KeyZ', 1)).toBe(48);
    expect(codeToMidiNote('Space', 0)).toBeNull();

    expect(parseMidiMessage(new Uint8Array([0x90, 60, 100]))).toEqual({
      type: 'note-on',
      note: 60,
      velocity: 100,
    });
    expect(parseMidiMessage(new Uint8Array([0x90, 60, 0]))).toEqual({
      type: 'note-off',
      note: 60,
    });
    const cc = parseMidiMessage(new Uint8Array([0xb0, 74, 127]));
    expect(cc).toEqual({ type: 'cc', cc: 74, valueNorm: 1 });
  });
});
