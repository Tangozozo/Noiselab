import type { MacroParams, ProceduralEnginePort, SynthPatch } from '../contracts/index.ts';
import { PatchHistory, clonePatch } from '../procedural/patch-history.ts';

/**
 * Separates immutable basePatch from macro-modulated currentPatch so applyMacros()
 * is strictly idempotent (zero recursive drift) while preserving AdvancedPanel edits.
 */
export class PatchController {
  private readonly procedural: ProceduralEnginePort;
  private readonly history: PatchHistory;
  private basePatch: SynthPatch;
  private currentPatch: SynthPatch;

  constructor(procedural: ProceduralEnginePort, initialPatch: SynthPatch, maxHistory = 25) {
    this.procedural = procedural;
    this.basePatch = clonePatch(initialPatch);
    this.currentPatch = clonePatch(initialPatch);
    this.history = new PatchHistory(initialPatch, maxHistory);
  }

  getBasePatch(): SynthPatch {
    return clonePatch(this.basePatch);
  }

  getCurrentPatch(): SynthPatch {
    return clonePatch(this.currentPatch);
  }

  setBasePatch(patch: SynthPatch, pushHistory: boolean): SynthPatch {
    this.basePatch = clonePatch(patch);
    this.currentPatch = clonePatch(patch);
    if (pushHistory) {
      this.history.push(this.currentPatch);
    }
    return this.getCurrentPatch();
  }

  /** Idempotent macro application from immutable basePatch. */
  applyMacrosLive(macros: Partial<MacroParams>): SynthPatch {
    this.currentPatch = this.procedural.applyMacros(this.basePatch, macros);
    return this.getCurrentPatch();
  }

  /** Commits current macro-modulated state to history. */
  commitCurrent(): void {
    this.history.push(this.currentPatch);
  }

  /** Updates both currentPatch and basePatch for fine DSP edits so macros won't clobber them. */
  applyAdvancedEdit(edited: SynthPatch, commitHistory = false): SynthPatch {
    this.basePatch = clonePatch(edited);
    this.currentPatch = clonePatch(edited);
    if (commitHistory) {
      this.history.push(this.currentPatch);
    }
    return this.getCurrentPatch();
  }

  canUndo(): boolean {
    return this.history.canUndo();
  }

  canRedo(): boolean {
    return this.history.canRedo();
  }

  undo(): SynthPatch | null {
    const prev = this.history.undo();
    if (!prev) return null;
    this.basePatch = clonePatch(prev);
    this.currentPatch = clonePatch(prev);
    return this.getCurrentPatch();
  }

  redo(): SynthPatch | null {
    const next = this.history.redo();
    if (!next) return null;
    this.basePatch = clonePatch(next);
    this.currentPatch = clonePatch(next);
    return this.getCurrentPatch();
  }
}
