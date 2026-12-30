import {
  PRESET_FORMAT_VERSION,
  type MacroParams,
  type PresetSchemaV1,
  type SoundFamilyId,
} from '../contracts/index.ts';
import { ProceduralEngine } from '../procedural/procedural-engine.ts';

interface FactorySpec {
  name: string;
  family: SoundFamilyId;
  seed: string;
  macros: MacroParams;
}

const FACTORY_SPECS: readonly FactorySpec[] = [
  {
    name: 'Iron Silo',
    family: 'industrial-machinery',
    seed: 'factory-iron-silo',
    macros: { baseFreqHz: 46, tone: 0.42, grit: 0.68, chaos: 0.45, space: 0.48, masterGain: 0.82 },
  },
  {
    name: 'Subway Arc 50Hz',
    family: 'electrical-interference',
    seed: 'factory-subway-arc',
    macros: { baseFreqHz: 100, tone: 0.52, grit: 0.62, chaos: 0.68, space: 0.25, masterGain: 0.8 },
  },
  {
    name: 'Corroded Tape Reel',
    family: 'mechanical-decay',
    seed: 'factory-tape-reel',
    macros: { baseFreqHz: 62, tone: 0.36, grit: 0.58, chaos: 0.76, space: 0.52, masterGain: 0.82 },
  },
  {
    name: 'Numbers Station 4.8k',
    family: 'radio-transmission',
    seed: 'factory-numbers-48k',
    macros: { baseFreqHz: 220, tone: 0.68, grit: 0.55, chaos: 0.82, space: 0.35, masterGain: 0.8 },
  },
  {
    name: 'Bitrot Frame',
    family: 'digital-corruption',
    seed: 'factory-bitrot',
    macros: { baseFreqHz: 85, tone: 0.35, grit: 0.3, chaos: 0.62, space: 0.25, masterGain: 0.8 },
  },
  {
    name: 'Abyssal Sub-Vault',
    family: 'dystopian-atmospheres',
    seed: 'factory-sub-vault',
    macros: { baseFreqHz: 36, tone: 0.24, grit: 0.38, chaos: 0.48, space: 0.85, masterGain: 0.84 },
  },
  {
    name: 'Cold Steel Tank',
    family: 'metallic-resonance',
    seed: 'factory-steel-tank',
    macros: { baseFreqHz: 95, tone: 0.58, grit: 0.42, chaos: 0.38, space: 0.74, masterGain: 0.82 },
  },
  {
    name: 'Synthetic Fauna',
    family: 'synthetic-environments',
    seed: 'factory-synth-fauna',
    macros: { baseFreqHz: 74, tone: 0.55, grit: 0.48, chaos: 0.64, space: 0.66, masterGain: 0.82 },
  },
  {
    name: 'Foundry Piston',
    family: 'industrial-machinery',
    seed: 'factory-foundry-piston',
    macros: { baseFreqHz: 54, tone: 0.45, grit: 0.6, chaos: 0.35, space: 0.34, masterGain: 0.82 },
  },
  {
    name: 'Cryo Chamber',
    family: 'dystopian-atmospheres',
    seed: 'factory-cryo-chamber',
    macros: { baseFreqHz: 42, tone: 0.3, grit: 0.28, chaos: 0.56, space: 0.9, masterGain: 0.82 },
  },
  {
    name: 'Signal Rupture',
    family: 'digital-corruption',
    seed: 'factory-signal-rupture',
    macros: { baseFreqHz: 112, tone: 0.38, grit: 0.34, chaos: 0.74, space: 0.32, masterGain: 0.78 },
  },
  {
    name: 'Bell Reactor',
    family: 'metallic-resonance',
    seed: 'factory-bell-reactor',
    macros: { baseFreqHz: 130, tone: 0.66, grit: 0.34, chaos: 0.44, space: 0.78, masterGain: 0.82 },
  },
];

const engine = new ProceduralEngine();

export const FACTORY_PRESETS: readonly PresetSchemaV1[] = FACTORY_SPECS.map((spec) => {
  const generated = engine.generate({
    family: spec.family,
    seed: spec.seed,
    macros: spec.macros,
  });
  return {
    formatVersion: PRESET_FORMAT_VERSION,
    name: spec.name,
    createdAt: '2026-12-30T00:00:00.000Z',
    macros: generated.macros,
    patch: generated.patch,
  };
});

export function getFactoryPreset(name: string): PresetSchemaV1 | undefined {
  return FACTORY_PRESETS.find((p) => p.name === name);
}

export function isFactoryPresetName(name: string): boolean {
  return FACTORY_PRESETS.some((p) => p.name === name);
}
