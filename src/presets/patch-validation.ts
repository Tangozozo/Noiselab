import type {
  FilterMode,
  ModMatrixSource,
  ModMatrixTarget,
  ModulatorMode,
  SoundFamilyId,
} from '../contracts/index.ts';

export const VALID_FAMILIES = new Set<SoundFamilyId>([
  'industrial-machinery',
  'electrical-interference',
  'mechanical-decay',
  'radio-transmission',
  'digital-corruption',
  'dystopian-atmospheres',
  'metallic-resonance',
  'synthetic-environments',
]);

export const VALID_FILTERS = new Set<FilterMode>(['lp', 'bp', 'hp']);
export const VALID_MODS = new Set<ModulatorMode>(['lorenz', 'sh', 'lfo']);
export const VALID_MOD_SOURCES = new Set<ModMatrixSource>([
  'none',
  'lorenzX',
  'lorenzY',
  'sh',
  'lfo',
  'envFollow',
]);
export const VALID_MOD_TARGETS = new Set<ModMatrixTarget>([
  'none',
  'cutoff',
  'resonance',
  'pitch',
  'fmIndex',
  'grainPos',
  'drive',
  'reverbMix',
]);
export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const PATCH_NUMERIC_BOUNDS: Record<string, readonly [number, number]> = {
  baseFreqHz: [20, 1600],
  subMix: [0, 1],
  subDetune: [0, 0.1],
  noiseWhiteMix: [0, 1],
  noisePinkMix: [0, 1],
  noiseBrownMix: [0, 1],
  humMix: [0, 1],
  crackleDensity: [0, 1],
  resonatorMix: [0, 1],
  resonatorDecay: [0.85, 0.996],
  resonatorDamp: [0.05, 0.9],
  strikeRateHz: [0, 12],
  strikeIntensity: [0, 1],
  fmMix: [0, 1],
  fmRatio: [0.25, 8],
  fmIndex: [0, 8],
  fmFeedback: [0, 0.85],
  ringMix: [0, 1],
  ringFreqHz: [5, 2000],
  grainMix: [0, 1],
  grainSizeMs: [20, 400],
  grainPosition: [0, 1],
  grainSpray: [0, 1],
  grainDensity: [0.1, 1],
  grainPitch: [0.25, 2],
  modRate: [0.05, 15],
  modDepth: [0, 1],
  wowFlutter: [0, 1],
  cutoffHz: [25, 16000],
  resonanceQ: [0.5, 16],
  drive: [1, 18],
  asymmetry: [0, 0.4],
  bitGrit: [0, 1],
  delayTimeMs: [20, 900],
  delayFeedback: [0, 0.88],
  delayMix: [0, 1],
  reverbMix: [0, 1],
  reverbDecay: [0.2, 0.98],
  reverbDamp: [0.05, 0.95],
  tapeWear: [0, 1],
  tapeHiss: [0, 1],
  masterGain: [0, 1],
};

export function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

export function isRecord(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

export function isValidModMatrix(val: unknown): boolean {
  if (!Array.isArray(val) || val.length !== 4) return false;
  for (const item of val) {
    if (!isRecord(item)) return false;
    if (
      typeof item.source !== 'string' ||
      !VALID_MOD_SOURCES.has(item.source as ModMatrixSource) ||
      typeof item.target !== 'string' ||
      !VALID_MOD_TARGETS.has(item.target as ModMatrixTarget) ||
      !isFiniteInRange(item.amount, -1, 1)
    ) {
      return false;
    }
  }
  return true;
}
