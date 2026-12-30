import type { MacroParams, SoundFamilyId } from '../contracts/index.ts';

export interface SharedUrlState {
  family: SoundFamilyId;
  seed: string;
  macros: MacroParams;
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

function round3(n: number): string {
  return (Math.round(n * 1000) / 1000).toString();
}

export function encodeShareHash(
  family: SoundFamilyId,
  seed: string,
  macros: MacroParams,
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
  return `#${params.toString()}`;
}

function parseBounded(raw: string | null, min: number, max: number): number | null {
  if (raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function decodeShareHash(rawHash: string): SharedUrlState | null {
  if (typeof rawHash !== 'string' || rawHash.length === 0 || rawHash.length > 512) {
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

  return {
    family: familyRaw as SoundFamilyId,
    seed,
    macros: { baseFreqHz, tone, grit, chaos, space, masterGain },
  };
}
