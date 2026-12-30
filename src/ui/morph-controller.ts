import type { SynthPatch } from '../contracts/index.ts';
import { morphPatches } from '../procedural/patch-morph.ts';

export interface MorphControllerDeps {
  initialPatch: SynthPatch;
  initialSlotB: SynthPatch;
  getCurrentPatch: () => SynthPatch;
  onMorphedLive: (morphed: SynthPatch) => void;
  onCommit: () => void;
  onStatus: (text: string) => void;
}

export class MorphController {
  private slotA: SynthPatch;
  private slotB: SynthPatch;
  private readonly btnA = document.getElementById('btn-morph-a') as HTMLButtonElement;
  private readonly btnB = document.getElementById('btn-morph-b') as HTMLButtonElement;
  private readonly slider = document.getElementById('morph-slider') as HTMLInputElement;
  private readonly valEl = document.getElementById('morph-val') as HTMLSpanElement;
  private readonly slotsEl = document.getElementById('morph-slots') as HTMLDivElement | null;

  constructor(private readonly deps: MorphControllerDeps) {
    this.slotA = { ...deps.initialPatch };
    this.slotB = { ...deps.initialSlotB };
    this.renderSlots();

    this.btnA.addEventListener('click', () => {
      this.slotA = { ...deps.getCurrentPatch() };
      this.btnA.classList.add('accent');
      this.renderSlots();
      deps.onStatus(`Slot A capturé (${this.slotA.family}).`);
    });

    this.btnB.addEventListener('click', () => {
      this.slotB = { ...deps.getCurrentPatch() };
      this.btnB.classList.add('accent');
      this.renderSlots();
      deps.onStatus(`Slot B capturé (${this.slotB.family}).`);
    });

    this.slider.addEventListener('input', () => {
      const t = Number(this.slider.value) / 100;
      const pctB = Math.round(t * 100);
      const pctA = 100 - pctB;
      this.valEl.textContent = pctB === 0 ? 'A 100%' : pctA === 0 ? 'B 100%' : `A${pctA}/B${pctB}`;
      deps.onMorphedLive(morphPatches(this.slotA, this.slotB, t));
    });

    this.slider.addEventListener('change', () => deps.onCommit());
  }

  setMorphNormalized(t: number): void {
    const clamped = Math.min(1, Math.max(0, t));
    this.slider.value = String(Math.round(clamped * 100));
    const pctB = Math.round(clamped * 100);
    const pctA = 100 - pctB;
    this.valEl.textContent = pctB === 0 ? 'A 100%' : pctA === 0 ? 'B 100%' : `A${pctA}/B${pctB}`;
    this.deps.onMorphedLive(morphPatches(this.slotA, this.slotB, clamped));
  }

  private renderSlots(): void {
    if (!this.slotsEl) return;
    this.slotsEl.textContent = `A: ${this.slotA.family} · B: ${this.slotB.family}`;
  }
}
