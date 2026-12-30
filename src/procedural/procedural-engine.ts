import {
  ENGINE_VERSION,
  type FamilyDescriptor,
  type GeneratedPatch,
  type GenerationRequest,
  type MacroParams,
  type ProceduralEnginePort,
  type SoundFamilyId,
  type SynthPatch,
} from '../contracts/index.ts';
import { createPRNG, hashSeed } from '../prototypes/prng.ts';
import { clamp } from '../prototypes/dsp-utils.ts';

const FAMILIES: readonly FamilyDescriptor[] = [
  {
    id: 'industrial-machinery',
    label: 'Industrial Machinery',
    shortDescription: 'Impulsions lourdes, résonateurs graves et saturation asymétrique.',
    defaultBaseFreqHz: 48,
  },
  {
    id: 'electrical-interference',
    label: 'Electrical Interference',
    shortDescription: 'Ronflement 50/60 Hz, arcs électriques, S&H rapide et ring modulation.',
    defaultBaseFreqHz: 110,
  },
  {
    id: 'mechanical-decay',
    label: 'Mechanical Decay',
    shortDescription: 'Usure magnétique, wow/flutter, bruit rose/brun et résonance amortie.',
    defaultBaseFreqHz: 62,
  },
  {
    id: 'radio-transmission',
    label: 'Radio Transmission',
    shortDescription: 'Ondes courtes, porteuses FM instables, filtre bande étroit et S&H.',
    defaultBaseFreqHz: 220,
  },
  {
    id: 'digital-corruption',
    label: 'Digital Corruption',
    shortDescription: 'Bit-grit agressif, aliasing sale, FM feedback dur et glitches.',
    defaultBaseFreqHz: 85,
  },
  {
    id: 'dystopian-atmospheres',
    label: 'Dystopian Atmospheres',
    shortDescription: 'Drones sub-graves, nuages granulaires sombres et Lorenz lent.',
    defaultBaseFreqHz: 38,
  },
  {
    id: 'metallic-resonance',
    label: 'Metallic Resonance',
    shortDescription: 'Banc Karplus-Strong inharmonique à Q élevé et échos froids.',
    defaultBaseFreqHz: 95,
  },
  {
    id: 'synthetic-environments',
    label: 'Synthetic Environments',
    shortDescription: 'Textures abstraites FM + RingMod + granulaire évolutif.',
    defaultBaseFreqHz: 74,
  },
] as const;

const DEFAULT_MACROS: MacroParams = {
  baseFreqHz: 55,
  tone: 0.45,
  grit: 0.55,
  chaos: 0.45,
  space: 0.45,
  masterGain: 0.82,
};

function sanitizeMacros(base: MacroParams, partial?: Partial<MacroParams>): MacroParams {
  return {
    baseFreqHz: clamp(partial?.baseFreqHz ?? base.baseFreqHz, 20, 880),
    tone: clamp(partial?.tone ?? base.tone, 0, 1),
    grit: clamp(partial?.grit ?? base.grit, 0, 1),
    chaos: clamp(partial?.chaos ?? base.chaos, 0, 1),
    space: clamp(partial?.space ?? base.space, 0, 1),
    masterGain: clamp(partial?.masterGain ?? base.masterGain, 0, 1),
  };
}

export class ProceduralEngine implements ProceduralEnginePort {
  listFamilies(): readonly FamilyDescriptor[] {
    return FAMILIES;
  }

  generate(request: GenerationRequest): GeneratedPatch {
    const familyDesc = FAMILIES.find((f) => f.id === request.family) ?? FAMILIES[0]!;
    const seedStr = `${request.seed}${request.variationIndex ? `#v${request.variationIndex}` : ''}`;
    const rng = createPRNG(`${ENGINE_VERSION}:${request.family}:${seedStr}`);
    const seedHashHex = hashSeed(`${request.family}:${seedStr}`, ENGINE_VERSION)
      .toString(16)
      .padStart(8, '0');

    const macros = sanitizeMacros(
      { ...DEFAULT_MACROS, baseFreqHz: familyDesc.defaultBaseFreqHz },
      request.macros,
    );

    const basePatch = this.buildFamilyTemplate(request.family, seedStr, rng);
    const patch = this.applyMacros(basePatch, macros);

    return { patch, macros, seedHashHex };
  }

  applyMacros(patch: SynthPatch, macrosInput: Partial<MacroParams>): SynthPatch {
    const m = sanitizeMacros(
      {
        baseFreqHz: patch.baseFreqHz,
        tone: 0.45,
        grit: 0.55,
        chaos: 0.45,
        space: 0.45,
        masterGain: patch.masterGain,
      },
      macrosInput,
    );

    const toneCutoff =
      patch.family === 'radio-transmission' || patch.family === 'electrical-interference'
        ? 220 + m.tone * 3600
        : 90 + m.tone * 4200;

    return {
      ...patch,
      baseFreqHz: m.baseFreqHz,
      cutoffHz: clamp(toneCutoff, 35, 14000),
      resonanceQ: clamp(1.0 + m.tone * 7.5, 0.5, 14),
      resonatorDamp: clamp(0.15 + m.tone * 0.6, 0.05, 0.9),
      drive: clamp(1.2 + m.grit * 11.5, 1, 18),
      asymmetry: clamp(0.04 + m.grit * 0.28, 0, 0.4),
      crackleDensity: clamp(patch.crackleDensity * (0.3 + m.grit * 1.4), 0, 1),
      bitGrit:
        patch.family === 'digital-corruption'
          ? clamp(0.25 + m.grit * 0.72, 0, 1)
          : clamp(patch.bitGrit * (0.2 + m.grit * 1.2), 0, 1),
      modDepth: clamp(0.1 + m.chaos * 0.85, 0, 1),
      modRate: clamp(patch.modRate * (0.4 + m.chaos * 1.4), 0.05, 15),
      wowFlutter: clamp(patch.wowFlutter * (0.3 + m.chaos * 1.2), 0, 1),
      delayMix: clamp(0.1 + m.space * 0.65, 0, 1),
      delayFeedback: clamp(0.15 + m.space * 0.68, 0, 0.88),
      grainMix:
        patch.family === 'dystopian-atmospheres' || patch.family === 'synthetic-environments'
          ? clamp(0.15 + m.space * 0.6, 0, 1)
          : patch.grainMix,
      masterGain: m.masterGain,
    };
  }

  createVariation(patch: SynthPatch, amount: number, variationSeed: string): GeneratedPatch {
    const amt = clamp(amount, 0.05, 1);
    const rng = createPRNG(`VAR:${variationSeed}:${patch.seed}`);
    const varied: SynthPatch = {
      ...patch,
      seed: variationSeed,
      baseFreqHz: clamp(patch.baseFreqHz * (1 + rng.bipolar() * 0.25 * amt), 20, 880),
      cutoffHz: clamp(patch.cutoffHz * (1 + rng.bipolar() * 0.35 * amt), 35, 14000),
      resonanceQ: clamp(patch.resonanceQ + rng.bipolar() * 2.5 * amt, 0.5, 14),
      resonatorDecay: clamp(patch.resonatorDecay + rng.bipolar() * 0.03 * amt, 0.85, 0.996),
      fmRatio: clamp(patch.fmRatio * (1 + rng.bipolar() * 0.35 * amt), 0.25, 8),
      fmIndex: clamp(patch.fmIndex * (1 + rng.bipolar() * 0.4 * amt), 0, 8),
      delayTimeMs: clamp(patch.delayTimeMs * (1 + rng.bipolar() * 0.4 * amt), 20, 900),
      drive: clamp(patch.drive * (1 + rng.bipolar() * 0.3 * amt), 1, 18),
    };
    const macros: MacroParams = {
      baseFreqHz: varied.baseFreqHz,
      tone: clamp((varied.cutoffHz - 90) / 4200, 0, 1),
      grit: clamp((varied.drive - 1.2) / 11.5, 0, 1),
      chaos: clamp((varied.modDepth - 0.1) / 0.85, 0, 1),
      space: clamp((varied.delayMix - 0.1) / 0.65, 0, 1),
      masterGain: varied.masterGain,
    };
    return {
      patch: varied,
      macros,
      seedHashHex: hashSeed(variationSeed, ENGINE_VERSION).toString(16).padStart(8, '0'),
    };
  }

  private buildFamilyTemplate(
    family: SoundFamilyId,
    seed: string,
    rng: ReturnType<typeof createPRNG>,
  ): SynthPatch {
    const base: SynthPatch = {
      engineVersion: ENGINE_VERSION,
      family,
      seed,
      baseFreqHz: 55,
      subMix: 0.35,
      subDetune: rng.range(0.004, 0.022),
      noiseWhiteMix: 0.1,
      noisePinkMix: 0.35,
      noiseBrownMix: 0.45,
      humMix: 0.1,
      humFreqHz: rng.pick([50, 60]),
      crackleDensity: 0.2,
      resonatorMix: 0.4,
      resonatorDecay: 0.975,
      resonatorDamp: 0.45,
      resonatorRatios: [1, rng.range(1.35, 1.52), rng.range(2.15, 2.75)],
      strikeRateHz: 1.5,
      strikeIntensity: 0.45,
      fmMix: 0.25,
      fmRatio: rng.pick([0.5, 1.414, 1.732, 2.618]),
      fmIndex: 1.8,
      fmFeedback: 0.35,
      ringMix: 0.1,
      ringFreqHz: rng.range(35, 180),
      grainMix: 0,
      grainSizeMs: rng.range(60, 160),
      modMode: 'lorenz',
      modRate: rng.range(0.6, 2.2),
      modDepth: 0.45,
      wowFlutter: 0.25,
      filterMode: 'lp',
      cutoffHz: 950,
      resonanceQ: 3.2,
      drive: 4.0,
      asymmetry: 0.15,
      bitGrit: 0.08,
      delayTimeMs: rng.range(140, 480),
      delayFeedback: 0.45,
      delayMix: 0.35,
      masterGain: 0.82,
    };

    switch (family) {
      case 'industrial-machinery':
        return {
          ...base,
          baseFreqHz: 48,
          subMix: 0.6,
          noiseBrownMix: 0.65,
          resonatorMix: 0.6,
          strikeRateHz: rng.range(2.0, 5.5),
          strikeIntensity: 0.85,
          fmMix: 0.25,
          modMode: 'lorenz',
          modRate: rng.range(0.8, 2.4),
          filterMode: 'lp',
        };
      case 'electrical-interference':
        return {
          ...base,
          baseFreqHz: 110,
          subMix: 0.15,
          noiseWhiteMix: 0.45,
          noisePinkMix: 0.4,
          humMix: 0.75,
          crackleDensity: 0.8,
          resonatorMix: 0.2,
          strikeRateHz: 0,
          fmMix: 0.35,
          ringMix: 0.65,
          ringFreqHz: rng.range(110, 540),
          modMode: 'sh',
          modRate: rng.range(4.5, 12),
          filterMode: 'bp',
        };
      case 'mechanical-decay':
        return {
          ...base,
          baseFreqHz: 62,
          subMix: 0.3,
          noisePinkMix: 0.65,
          noiseBrownMix: 0.55,
          crackleDensity: 0.45,
          resonatorMix: 0.55,
          resonatorDecay: 0.96,
          strikeRateHz: rng.range(0.6, 1.8),
          strikeIntensity: 0.45,
          wowFlutter: 0.85,
          modMode: 'lorenz',
          modRate: rng.range(0.3, 1.1),
          filterMode: 'lp',
        };
      case 'radio-transmission':
        return {
          ...base,
          baseFreqHz: 220,
          subMix: 0.1,
          noiseWhiteMix: 0.55,
          noisePinkMix: 0.5,
          crackleDensity: 0.55,
          resonatorMix: 0.15,
          strikeRateHz: 0,
          fmMix: 0.45,
          fmRatio: rng.range(1.2, 3.2),
          fmIndex: 2.2,
          ringMix: 0.35,
          modMode: 'sh',
          modRate: rng.range(2.5, 8.5),
          filterMode: 'bp',
        };
      case 'digital-corruption':
        return {
          ...base,
          baseFreqHz: 85,
          subMix: 0.25,
          noiseWhiteMix: 0.35,
          crackleDensity: 0.6,
          resonatorMix: 0.25,
          fmMix: 0.75,
          fmIndex: 4.8,
          fmFeedback: 0.7,
          ringMix: 0.5,
          bitGrit: 0.75,
          modMode: 'sh',
          modRate: rng.range(5, 14),
          filterMode: 'lp',
        };
      case 'dystopian-atmospheres':
        return {
          ...base,
          baseFreqHz: 38,
          subMix: 0.7,
          noisePinkMix: 0.4,
          noiseBrownMix: 0.75,
          crackleDensity: 0.12,
          resonatorMix: 0.35,
          resonatorDecay: 0.988,
          strikeRateHz: 0.3,
          strikeIntensity: 0.25,
          fmMix: 0.4,
          fmFeedback: 0.45,
          grainMix: 0.55,
          modMode: 'lorenz',
          modRate: rng.range(0.25, 0.9),
          wowFlutter: 0.4,
          filterMode: 'lp',
        };
      case 'metallic-resonance':
        return {
          ...base,
          baseFreqHz: 95,
          subMix: 0.15,
          noisePinkMix: 0.3,
          resonatorMix: 0.9,
          resonatorDecay: 0.993,
          resonatorRatios: [1, rng.range(1.41, 1.73), rng.range(2.31, 3.14)],
          strikeRateHz: rng.range(1.2, 3.5),
          strikeIntensity: 0.9,
          fmMix: 0.3,
          ringMix: 0.35,
          modMode: 'lorenz',
          filterMode: 'bp',
        };
      case 'synthetic-environments':
        return {
          ...base,
          baseFreqHz: 74,
          subMix: 0.3,
          noisePinkMix: 0.35,
          resonatorMix: 0.45,
          fmMix: 0.65,
          fmIndex: 2.8,
          ringMix: 0.45,
          grainMix: 0.5,
          modMode: 'lorenz',
          modRate: rng.range(0.7, 2.5),
          filterMode: 'lp',
        };
    }
  }
}
