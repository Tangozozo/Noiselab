import type {
  FilterMode,
  MacroParams,
  ModMatrixSource,
  ModMatrixTarget,
  ModulatorMode,
  SoundFamilyId,
  SynthPatch,
} from '../contracts/index.ts';

export interface SharedUrlState {
  family: SoundFamilyId;
  seed: string;
  macros: MacroParams;
  overrides?: Partial<SynthPatch>;
}

const VALID_FAMILIES = new Set<SoundFamilyId>([
  'industrial-machinery',
  'electrical-interference',
  'mechanical-decay',
  'radio-transmission',
  'digital-corruption',
  'dystopian-atmospheres',
  'metallic-resonance',
  'synthetic-environments',
]);

const VALID_FILTERS = new Set<FilterMode>(['lp', 'bp', 'hp']);
const VALID_MODS = new Set<ModulatorMode>(['lorenz', 'sh', 'lfo']);
const VALID_MOD_SOURCES = new Set<ModMatrixSource>(['none', 'lorenzX', 'lorenzY', 'sh', 'lfo', 'envFollow']);
const VALID_MOD_TARGETS = new Set<ModMatrixTarget>([
  'none',
  'cutoff',
  'resonance',
  'pitch',
  'fmIndex',
  'grainPos',
  'drive',
  'reverbMix',
]);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const NUMERIC_BOUNDS: Record<string, readonly [number, number]> = {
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

function round3(n: number): string {
  return (Math.round(n * 1000) / 1000).toString();
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]!);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string | null {
  try {
    const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function computePatchOverrides(actual: SynthPatch, baseline: SynthPatch): Partial<SynthPatch> {
  const diff: Record<string, unknown> = {};

  for (const key of Object.keys(NUMERIC_BOUNDS)) {
    const a = (actual as unknown as Record<string, unknown>)[key];
    const b = (baseline as unknown as Record<string, unknown>)[key];
    if (typeof a === 'number' && typeof b === 'number') {
      if (a !== b) {
        diff[key] = a;
      }
    } else if (typeof a === 'number' && b === undefined) {
      diff[key] = a;
    }
  }

  if (
    actual.resonatorRatios[0] !== baseline.resonatorRatios[0] ||
    actual.resonatorRatios[1] !== baseline.resonatorRatios[1] ||
    actual.resonatorRatios[2] !== baseline.resonatorRatios[2]
  ) {
    diff.resonatorRatios = [
      actual.resonatorRatios[0],
      actual.resonatorRatios[1],
      actual.resonatorRatios[2],
    ];
  }

  if (actual.filterMode !== baseline.filterMode) diff.filterMode = actual.filterMode;
  if (actual.modMode !== baseline.modMode) diff.modMode = actual.modMode;
  if (actual.humFreqHz !== baseline.humFreqHz) diff.humFreqHz = actual.humFreqHz;
  if (Boolean(actual.reverbFreeze) !== Boolean(baseline.reverbFreeze)) {
    diff.reverbFreeze = Boolean(actual.reverbFreeze);
  }
  if (Boolean(actual.grainReverse) !== Boolean(baseline.grainReverse)) {
    diff.grainReverse = Boolean(actual.grainReverse);
  }
  if (actual.modMatrix && JSON.stringify(actual.modMatrix) !== JSON.stringify(baseline.modMatrix)) {
    diff.modMatrix = actual.modMatrix;
  }

  return diff as Partial<SynthPatch>;
}

export function encodeShareHash(
  family: SoundFamilyId,
  seed: string,
  macros: MacroParams,
  actualPatch?: SynthPatch,
  baselinePatch?: SynthPatch,
): string {
  const params = new URLSearchParams();
  params.set('v', '1');
  params.set('f', family);
  params.set('s', seed.trim().slice(0, 80) || 'noiselab-01');
  params.set('hz', (Math.round(macros.baseFreqHz * 10) / 10).toString());
  params.set('t', round3(macros.tone));
  params.set('g', round3(macros.grit));
  params.set('c', round3(macros.chaos));
  params.set('sp', round3(macros.space));
  params.set('m', round3(macros.masterGain));

  if (actualPatch && baselinePatch) {
    const overrides = computePatchOverrides(actualPatch, baselinePatch);
    if (Object.keys(overrides).length > 0) {
      params.set('d', toBase64Url(JSON.stringify(overrides)));
    }
  }

  return `#${params.toString()}`;
}

function parseBounded(raw: string | null, min: number, max: number): number | null {
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function validateOverrides(rawDiff: string): Partial<SynthPatch> | null {
  const jsonText = fromBase64Url(rawDiff);
  if (!jsonText || jsonText.length > 1600) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const out: Record<string, unknown> = {};
  for (const key of Object.keys(parsed)) {
    if (FORBIDDEN_KEYS.has(key)) return null;
    const val = (parsed as Record<string, unknown>)[key];

    if (key in NUMERIC_BOUNDS) {
      const [min, max] = NUMERIC_BOUNDS[key]!;
      if (typeof val !== 'number' || !Number.isFinite(val) || val < min || val > max) {
        return null;
      }
      out[key] = val;
    } else if (key === 'resonatorRatios') {
      if (
        !Array.isArray(val) ||
        val.length !== 3 ||
        val.some((r) => typeof r !== 'number' || !Number.isFinite(r) || r < 0.2 || r > 8)
      ) {
        return null;
      }
      out[key] = [val[0], val[1], val[2]];
    } else if (key === 'filterMode') {
      if (typeof val !== 'string' || !VALID_FILTERS.has(val as FilterMode)) return null;
      out[key] = val;
    } else if (key === 'modMode') {
      if (typeof val !== 'string' || !VALID_MODS.has(val as ModulatorMode)) return null;
      out[key] = val;
    } else if (key === 'humFreqHz') {
      if (val !== 50 && val !== 60) return null;
      out[key] = val;
    } else if (key === 'reverbFreeze' || key === 'grainReverse') {
      if (typeof val !== 'boolean') return null;
      out[key] = val;
    } else if (key === 'modMatrix') {
      if (!Array.isArray(val) || val.length !== 4) return null;
      for (const route of val) {
        if (
          route === null ||
          typeof route !== 'object' ||
          Array.isArray(route) ||
          typeof (route as Record<string, unknown>).source !== 'string' ||
          !VALID_MOD_SOURCES.has((route as Record<string, unknown>).source as ModMatrixSource) ||
          typeof (route as Record<string, unknown>).target !== 'string' ||
          !VALID_MOD_TARGETS.has((route as Record<string, unknown>).target as ModMatrixTarget) ||
          typeof (route as Record<string, unknown>).amount !== 'number' ||
          !Number.isFinite((route as Record<string, unknown>).amount as number) ||
          ((route as Record<string, unknown>).amount as number) < -1 ||
          ((route as Record<string, unknown>).amount as number) > 1
        ) {
          return null;
        }
      }
      out[key] = val;
    } else {
      return null;
    }
  }

  return out as Partial<SynthPatch>;
}

export function decodeShareHash(rawHash: string): SharedUrlState | null {
  if (typeof rawHash !== 'string' || rawHash.length === 0 || rawHash.length > 2048) {
    return null;
  }
  const query = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (!query) return null;

  const params = new URLSearchParams(query);
  if (params.get('v') !== '1') return null;

  const familyRaw = params.get('f');
  if (!familyRaw || !VALID_FAMILIES.has(familyRaw as SoundFamilyId)) return null;

  const seed = params.get('s');
  if (!seed || seed.length < 1 || seed.length > 80 || /[\x00-\x1f\x7f]/.test(seed)) {
    return null;
  }

  const baseFreqHz = parseBounded(params.get('hz'), 20, 880);
  const tone = parseBounded(params.get('t'), 0, 1);
  const grit = parseBounded(params.get('g'), 0, 1);
  const chaos = parseBounded(params.get('c'), 0, 1);
  const space = parseBounded(params.get('sp'), 0, 1);
  const masterGain = parseBounded(params.get('m'), 0, 1);

  if (
    baseFreqHz === null ||
    tone === null ||
    grit === null ||
    chaos === null ||
    space === null ||
    masterGain === null
  ) {
    return null;
  }

  const rawDiff = params.get('d');
  let overrides: Partial<SynthPatch> | undefined;
  if (rawDiff !== null) {
    const validated = validateOverrides(rawDiff);
    if (!validated) return null;
    overrides = validated;
  }

  return {
    family: familyRaw as SoundFamilyId,
    seed,
    macros: { baseFreqHz, tone, grit, chaos, space, masterGain },
    ...(overrides ? { overrides } : {}),
  };
}
