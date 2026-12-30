import type { ModRoute, SynthPatch } from '../contracts/index.ts';

export function clonePatch(patch: SynthPatch): SynthPatch {
  return {
    ...patch,
    resonatorRatios: [
      patch.resonatorRatios[0],
      patch.resonatorRatios[1],
      patch.resonatorRatios[2],
    ],
    ...(patch.modMatrix
      ? {
          modMatrix: patch.modMatrix.map((r) => ({ ...r })) as [
            ModRoute,
            ModRoute,
            ModRoute,
            ModRoute,
          ],
        }
      : {}),
  };
}

/**
 * Bounded Undo/Redo history for SynthPatch exploration and A/B comparison.
 */
export class PatchHistory {
  private readonly maxEntries: number;
  private entries: SynthPatch[] = [];
  private cursor = -1;

  constructor(initialPatch: SynthPatch, maxEntries = 20) {
    this.maxEntries = Math.max(2, maxEntries);
    this.entries.push(clonePatch(initialPatch));
    this.cursor = 0;
  }

  push(patch: SynthPatch): void {
    // Drop redo branch when pushing after an undo
    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1);
    }
    this.entries.push(clonePatch(patch));
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }
    this.cursor = this.entries.length - 1;
  }

  canUndo(): boolean {
    return this.cursor > 0;
  }

  canRedo(): boolean {
    return this.cursor >= 0 && this.cursor < this.entries.length - 1;
  }

  undo(): SynthPatch | null {
    if (!this.canUndo()) return null;
    this.cursor--;
    const entry = this.entries[this.cursor];
    return entry ? clonePatch(entry) : null;
  }

  redo(): SynthPatch | null {
    if (!this.canRedo()) return null;
    this.cursor++;
    const entry = this.entries[this.cursor];
    return entry ? clonePatch(entry) : null;
  }

  current(): SynthPatch {
    const entry = this.entries[this.cursor];
    if (!entry) {
      throw new Error('PatchHistory is empty');
    }
    return clonePatch(entry);
  }
}
