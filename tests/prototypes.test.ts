import { describe, expect, it } from 'vitest';
import { createPRNG } from '../src/prototypes/prng.ts';
import { analyzeStereoBuffer } from '../src/prototypes/dsp-metrics.ts';
import { encodeWavPcm16 } from '../src/prototypes/wav-encoder.ts';
import { renderPrototypeA } from '../src/prototypes/proto-a-subtractive.ts';
import { renderPrototypeB } from '../src/prototypes/proto-b-industrial.ts';
import { renderPrototypeC } from '../src/prototypes/proto-c-experimental.ts';
import { runChaosVsRandomExperiment } from '../src/prototypes/exp-chaos-vs-random.ts';
import { DEFAULT_PROTO_PARAMS, type PrototypeParams } from '../src/prototypes/types.ts';

const PROTOTYPES = [
  { name: 'Prototype A (Soustractif)', render: renderPrototypeA },
  { name: 'Prototype B (Industriel)', render: renderPrototypeB },
  { name: 'Prototype C (Expérimental)', render: renderPrototypeC },
] as const;

describe('PRNG déterministe', () => {
  it('produit une séquence identique pour une même seed', () => {
    const a = createPRNG('dark-drone-42');
    const b = createPRNG('dark-drone-42');
    const seqA = Array.from({ length: 16 }, () => a.next());
    const seqB = Array.from({ length: 16 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produit des séquences distinctes pour deux seeds différentes', () => {
    const a = createPRNG('seed-alpha');
    const b = createPRNG('seed-beta');
    expect(a.next()).not.toEqual(b.next());
  });
});

describe.each(PROTOTYPES)('$name — stabilité, sécurité et reproductibilité', ({ render }) => {
  it('est stable, non silencieux et borné <= -0.25 dBFS sur paramètres nominaux', () => {
    const buf = render({ ...DEFAULT_PROTO_PARAMS, durationSec: 2 });
    const m = analyzeStereoBuffer(buf.left, buf.right, buf.sampleRate);

    expect(m.nanCount).toBe(0);
    expect(m.infCount).toBe(0);
    expect(m.clickCount).toBe(0);
    expect(m.peakDb).toBeLessThanOrEqual(-0.25);
    expect(m.rmsDb).toBeGreaterThan(-60);
    expect(Math.abs(m.dcOffset)).toBeLessThan(0.15);
  });

  it('résiste aux paramètres extrêmes sans NaN, Inf ni dépassement du limiteur', () => {
    const extremeConfigs: PrototypeParams[] = [
      { seed: 'ext-min', durationSec: 1, sampleRate: 48000, baseFreqHz: 20, grit: 0, modulation: 0, cutoffNorm: 0 },
      { seed: 'ext-max', durationSec: 1, sampleRate: 48000, baseFreqHz: 1500, grit: 1, modulation: 1, cutoffNorm: 1 },
      { seed: 'ext-nan', durationSec: 1, sampleRate: 48000, baseFreqHz: Number.NaN, grit: 99, modulation: -5, cutoffNorm: Number.POSITIVE_INFINITY },
    ];

    for (const cfg of extremeConfigs) {
      const buf = render(cfg);
      const m = analyzeStereoBuffer(buf.left, buf.right, buf.sampleRate);
      expect(m.nanCount).toBe(0);
      expect(m.infCount).toBe(0);
      expect(m.peakDb).toBeLessThanOrEqual(-0.25);
    }
  });

  it('est strictement reproductible par seed et sensible au changement de seed', () => {
    const run1 = render({ ...DEFAULT_PROTO_PARAMS, seed: 'rust-factory-99', durationSec: 1.5 });
    const run2 = render({ ...DEFAULT_PROTO_PARAMS, seed: 'rust-factory-99', durationSec: 1.5 });
    const runDiff = render({ ...DEFAULT_PROTO_PARAMS, seed: 'rust-factory-100', durationSec: 1.5 });

    const m1 = analyzeStereoBuffer(run1.left, run1.right, run1.sampleRate);
    const m2 = analyzeStereoBuffer(run2.left, run2.right, run2.sampleRate);
    const mDiff = analyzeStereoBuffer(runDiff.left, runDiff.right, runDiff.sampleRate);

    expect(m1.audioHash).toBe(m2.audioHash);
    expect(m1.audioHash).not.toBe(mDiff.audioHash);
  });
});

describe('Encodeur WAV PCM 16-bit', () => {
  it('produit un en-tête RIFF/WAVE valide et une taille exacte', () => {
    const buf = renderPrototypeB({ ...DEFAULT_PROTO_PARAMS, durationSec: 0.5 });
    const wav = encodeWavPcm16(buf.left, buf.right, buf.sampleRate);

    const ascii = (start: number, len: number) =>
      String.fromCharCode(...wav.slice(start, start + len));

    expect(ascii(0, 4)).toBe('RIFF');
    expect(ascii(8, 4)).toBe('WAVE');
    expect(ascii(12, 4)).toBe('fmt ');
    expect(ascii(36, 4)).toBe('data');
    expect(wav.byteLength).toBe(44 + buf.left.length * 4);
  });
});

describe('Expérience Chaos (Lorenz) vs Randomisation (Sample & Hold)', () => {
  it('les deux modes sont stables, sans NaN/Inf et 100% déterministes', () => {
    const res = runChaosVsRandomExperiment();
    expect(res.chaos.totalNanInf).toBe(0);
    expect(res.random.totalNanInf).toBe(0);
    expect(res.chaos.deterministicVerified).toBe(true);
    expect(res.random.deterministicVerified).toBe(true);
  });
});
