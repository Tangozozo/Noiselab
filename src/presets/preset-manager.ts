import {
  ENGINE_VERSION,
  MAX_PRESET_BYTES,
  PRESET_FORMAT_VERSION,
  type FilterMode,
  type MacroParams,
  type ModMatrixSource,
  type ModMatrixTarget,
  type ModulatorMode,
  type PresetSchemaV1,
  type PresetValidationResult,
  type SoundFamilyId,
  type SynthPatch,
} from '../contracts/index.ts';

const STORAGE_KEY = 'noiselab.savedPresets.v1';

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

function isValidModMatrix(val: unknown): boolean {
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

function hasForbiddenKeys(obj: unknown, depth = 0): boolean {
  if (depth > 8 || obj === null || typeof obj !== 'object') return false;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    const val = (obj as Record<string, unknown>)[key];
    if (hasForbiddenKeys(val, depth + 1)) return true;
  }
  return false;
}

function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

export function serializePreset(
  name: string,
  macros: MacroParams,
  patch: SynthPatch,
): string {
  const cleanName = name.trim().slice(0, 64) || 'Untitled Patch';
  const payload: PresetSchemaV1 = {
    formatVersion: PRESET_FORMAT_VERSION,
    name: cleanName,
    createdAt: new Date().toISOString(),
    macros: { ...macros },
    patch: { ...patch, resonatorRatios: [...patch.resonatorRatios] as [number, number, number] },
  };
  return JSON.stringify(payload, null, 2);
}

export function validatePresetJson(rawText: string): PresetValidationResult {
  if (typeof rawText !== 'string') {
    return { ok: false, error: 'Contenu invalide.' };
  }
  if (rawText.length === 0 || rawText.length > MAX_PRESET_BYTES) {
    return { ok: false, error: `Taille invalide (max ${MAX_PRESET_BYTES} octets).` };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'JSON malformé.' };
  }

  if (!isRecord(parsed) || hasForbiddenKeys(parsed)) {
    return { ok: false, error: 'Structure JSON non autorisée ou corrompue.' };
  }

  if (parsed.formatVersion !== PRESET_FORMAT_VERSION) {
    return { ok: false, error: `Version de preset non supportée (${String(parsed.formatVersion)}).` };
  }

  if (typeof parsed.name !== 'string' || parsed.name.trim().length === 0 || parsed.name.length > 64) {
    return { ok: false, error: 'Nom de preset invalide (1..64 caractères).' };
  }

  if (typeof parsed.createdAt !== 'string' || parsed.createdAt.length > 40) {
    return { ok: false, error: 'Champ createdAt invalide.' };
  }

  const m = parsed.macros;
  if (!isRecord(m)) return { ok: false, error: 'Objet macros manquant.' };
  if (
    !isFiniteInRange(m.baseFreqHz, 20, 880) ||
    !isFiniteInRange(m.tone, 0, 1) ||
    !isFiniteInRange(m.grit, 0, 1) ||
    !isFiniteInRange(m.chaos, 0, 1) ||
    !isFiniteInRange(m.space, 0, 1) ||
    !isFiniteInRange(m.masterGain, 0, 1)
  ) {
    return { ok: false, error: 'Paramètres macros hors bornes.' };
  }

  const p = parsed.patch;
  if (!isRecord(p)) return { ok: false, error: 'Objet patch manquant.' };

  if (
    p.engineVersion !== ENGINE_VERSION ||
    typeof p.family !== 'string' ||
    !VALID_FAMILIES.has(p.family as SoundFamilyId) ||
    typeof p.seed !== 'string' ||
    p.seed.length === 0 ||
    p.seed.length > 80 ||
    typeof p.filterMode !== 'string' ||
    !VALID_FILTERS.has(p.filterMode as FilterMode) ||
    typeof p.modMode !== 'string' ||
    !VALID_MODS.has(p.modMode as ModulatorMode) ||
    (p.humFreqHz !== 50 && p.humFreqHz !== 60)
  ) {
    return { ok: false, error: 'Métadonnées ou modes DSP du patch invalides.' };
  }

  if (
    !Array.isArray(p.resonatorRatios) ||
    p.resonatorRatios.length !== 3 ||
    !isFiniteInRange(p.resonatorRatios[0], 0.2, 8) ||
    !isFiniteInRange(p.resonatorRatios[1], 0.2, 8) ||
    !isFiniteInRange(p.resonatorRatios[2], 0.2, 8)
  ) {
    return { ok: false, error: 'Ratios de résonateurs invalides.' };
  }

  const numericChecks: boolean[] = [
    isFiniteInRange(p.baseFreqHz, 20, 1600),
    isFiniteInRange(p.subMix, 0, 1),
    isFiniteInRange(p.subDetune, 0, 0.1),
    isFiniteInRange(p.noiseWhiteMix, 0, 1),
    isFiniteInRange(p.noisePinkMix, 0, 1),
    isFiniteInRange(p.noiseBrownMix, 0, 1),
    isFiniteInRange(p.humMix, 0, 1),
    isFiniteInRange(p.crackleDensity, 0, 1),
    isFiniteInRange(p.resonatorMix, 0, 1),
    isFiniteInRange(p.resonatorDecay, 0.85, 0.996),
    isFiniteInRange(p.resonatorDamp, 0.05, 0.9),
    isFiniteInRange(p.strikeRateHz, 0, 12),
    isFiniteInRange(p.strikeIntensity, 0, 1),
    isFiniteInRange(p.fmMix, 0, 1),
    isFiniteInRange(p.fmRatio, 0.25, 8),
    isFiniteInRange(p.fmIndex, 0, 8),
    isFiniteInRange(p.fmFeedback, 0, 0.85),
    isFiniteInRange(p.ringMix, 0, 1),
    isFiniteInRange(p.ringFreqHz, 5, 2000),
    isFiniteInRange(p.grainMix, 0, 1),
    isFiniteInRange(p.grainSizeMs, 20, 400),
    p.grainPosition === undefined || isFiniteInRange(p.grainPosition, 0, 1),
    p.grainSpray === undefined || isFiniteInRange(p.grainSpray, 0, 1),
    p.grainDensity === undefined || isFiniteInRange(p.grainDensity, 0.1, 1),
    p.grainPitch === undefined || isFiniteInRange(p.grainPitch, 0.25, 2),
    p.grainReverse === undefined || typeof p.grainReverse === 'boolean',
    isFiniteInRange(p.modRate, 0.05, 15),
    isFiniteInRange(p.modDepth, 0, 1),
    isFiniteInRange(p.wowFlutter, 0, 1),
    isFiniteInRange(p.cutoffHz, 25, 16000),
    isFiniteInRange(p.resonanceQ, 0.5, 16),
    isFiniteInRange(p.drive, 1, 18),
    isFiniteInRange(p.asymmetry, 0, 0.4),
    isFiniteInRange(p.bitGrit, 0, 1),
    isFiniteInRange(p.delayTimeMs, 20, 900),
    isFiniteInRange(p.delayFeedback, 0, 0.88),
    isFiniteInRange(p.delayMix, 0, 1),
    p.reverbMix === undefined || isFiniteInRange(p.reverbMix, 0, 1),
    p.reverbDecay === undefined || isFiniteInRange(p.reverbDecay, 0.2, 0.98),
    p.reverbDamp === undefined || isFiniteInRange(p.reverbDamp, 0.05, 0.95),
    p.reverbFreeze === undefined || typeof p.reverbFreeze === 'boolean',
    p.tapeWear === undefined || isFiniteInRange(p.tapeWear, 0, 1),
    p.tapeHiss === undefined || isFiniteInRange(p.tapeHiss, 0, 1),
    p.modMatrix === undefined || isValidModMatrix(p.modMatrix),
    isFiniteInRange(p.masterGain, 0, 1),
  ];

  if (numericChecks.some((ok) => !ok)) {
    return { ok: false, error: 'Un ou plusieurs paramètres DSP sont hors bornes.' };
  }

  const preset = parsed as unknown as PresetSchemaV1;
  preset.patch = {
    ...preset.patch,
    reverbMix: preset.patch.reverbMix ?? 0.25,
    reverbDecay: preset.patch.reverbDecay ?? 0.65,
    reverbDamp: preset.patch.reverbDamp ?? 0.45,
    reverbFreeze: preset.patch.reverbFreeze ?? false,
  };

  return {
    ok: true,
    preset,
  };
}

export function loadSavedPresets(): PresetSchemaV1[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    const valid: PresetSchemaV1[] = [];
    for (const item of arr) {
      const check = validatePresetJson(JSON.stringify(item));
      if (check.ok) valid.push(check.preset);
    }
    return valid;
  } catch {
    return [];
  }
}

export function savePresetToStorage(preset: PresetSchemaV1): boolean {
  try {
    const existing = loadSavedPresets().filter((p) => p.name !== preset.name);
    existing.unshift(preset);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(existing.slice(0, 40)));
    return true;
  } catch {
    return false;
  }
}

export function deletePresetFromStorage(name: string): void {
  try {
    const filtered = loadSavedPresets().filter((p) => p.name !== name);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch {
    // ignore storage errors
  }
}
