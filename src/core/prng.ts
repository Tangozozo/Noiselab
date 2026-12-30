/**
 * Deterministic PRNG utilities (FNV-1a 32-bit hash + Mulberry32).
 * Never uses Math.random() so identical (seed, version) yields identical output.
 */

export const PRNG_VERSION = 1;

export interface PRNG {
  next(): number;
  bipolar(): number;
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  reset(seed: string | number, version?: number): void;
}

/** Hashes a string or number seed into an unsigned 32-bit integer (FNV-1a). */
export function hashSeed(seed: string | number, version = PRNG_VERSION): number {
  const input = `${version}:${String(seed)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Creates a deterministic Mulberry32 PRNG instance with zero-allocation reset(). */
export function createPRNG(seed: string | number, version = PRNG_VERSION): PRNG {
  let state = hashSeed(seed, version) || 1;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    bipolar: () => next() * 2 - 1,
    range: (min: number, max: number) => min + next() * (max - min),
    pick: <T>(items: readonly T[]): T => {
      if (items.length === 0) {
        throw new Error('Cannot pick from empty array');
      }
      const idx = Math.floor(next() * items.length);
      return items[idx] as T;
    },
    reset: (newSeed: string | number, newVersion = PRNG_VERSION): void => {
      state = hashSeed(newSeed, newVersion) || 1;
    },
  };
}
