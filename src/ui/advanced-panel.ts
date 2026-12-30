import type { FilterMode, ModulatorMode, SynthPatch } from '../contracts/index.ts';

type NumericPatchKey = {
  [K in keyof SynthPatch]: SynthPatch[K] extends number ? K : never;
}[keyof SynthPatch];

interface RangeSpec {
  key: NumericPatchKey;
  label: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
  unit?: string;
}

interface GroupSpec {
  title: string;
  selects?: {
    key: 'filterMode' | 'modMode';
    label: string;
    options: readonly { value: string; label: string }[];
  }[];
  ranges: readonly RangeSpec[];
}

const GROUPS: readonly GroupSpec[] = [
  {
    title: 'Sources',
    ranges: [
      { key: 'subMix', label: 'Sub Osc Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'noisePinkMix', label: 'Pink Noise', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'noiseBrownMix', label: 'Brown Noise', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'humMix', label: 'Mains Hum 50/60', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'crackleDensity', label: 'Crackle', min: 0, max: 1, step: 0.01, decimals: 2 },
    ],
  },
  {
    title: 'Résonance & FM',
    ranges: [
      { key: 'resonatorMix', label: 'Karplus Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'resonatorDecay', label: 'Karplus Decay', min: 0.85, max: 0.996, step: 0.002, decimals: 3 },
      { key: 'strikeRateHz', label: 'Strike Rate', min: 0, max: 12, step: 0.1, decimals: 1, unit: 'Hz' },
      { key: 'fmMix', label: 'FM Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'fmIndex', label: 'FM Index', min: 0, max: 8, step: 0.1, decimals: 1 },
      { key: 'fmFeedback', label: 'FM Feedback', min: 0, max: 0.85, step: 0.01, decimals: 2 },
      { key: 'ringMix', label: 'Ring Mod', min: 0, max: 1, step: 0.01, decimals: 2 },
    ],
  },
  {
    title: 'Filtre & Modulation',
    selects: [
      {
        key: 'filterMode',
        label: 'Filter Mode',
        options: [
          { value: 'lp', label: 'Low-Pass (LP)' },
          { value: 'bp', label: 'Band-Pass (BP)' },
          { value: 'hp', label: 'High-Pass (HP)' },
        ],
      },
      {
        key: 'modMode',
        label: 'Modulator',
        options: [
          { value: 'lorenz', label: 'Lorenz Chaos' },
          { value: 'sh', label: 'Sample & Hold' },
          { value: 'lfo', label: 'Sine LFO' },
        ],
      },
    ],
    ranges: [
      { key: 'cutoffHz', label: 'Cutoff', min: 35, max: 12000, step: 5, decimals: 0, unit: 'Hz' },
      { key: 'resonanceQ', label: 'Resonance Q', min: 0.5, max: 14, step: 0.1, decimals: 1 },
      { key: 'modRate', label: 'Mod Rate', min: 0.05, max: 15, step: 0.05, decimals: 2, unit: 'Hz' },
      { key: 'wowFlutter', label: 'Wow / Flutter', min: 0, max: 1, step: 0.01, decimals: 2 },
    ],
  },
  {
    title: 'Gritty & Space',
    ranges: [
      { key: 'drive', label: 'Drive', min: 1, max: 18, step: 0.1, decimals: 1, unit: 'x' },
      { key: 'asymmetry', label: 'Asymmetry', min: 0, max: 0.4, step: 0.01, decimals: 2 },
      { key: 'bitGrit', label: 'Bit Grit', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'grainMix', label: 'Granular Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'delayTimeMs', label: 'Delay Time', min: 20, max: 900, step: 5, decimals: 0, unit: 'ms' },
      { key: 'delayFeedback', label: 'Delay Feedback', min: 0, max: 0.88, step: 0.01, decimals: 2 },
      { key: 'delayMix', label: 'Delay Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
    ],
  },
];

export class AdvancedPanel {
  private readonly rangeControls = new Map<
    NumericPatchKey,
    { input: HTMLInputElement; valEl: HTMLSpanElement; spec: RangeSpec }
  >();
  private readonly selectControls = new Map<'filterMode' | 'modMode', HTMLSelectElement>();
  private currentPatch: SynthPatch;

  constructor(
    container: HTMLElement,
    initialPatch: SynthPatch,
    onPatchChange: (next: SynthPatch) => void,
    onPatchCommit?: (committed: SynthPatch) => void,
  ) {
    this.currentPatch = { ...initialPatch };

    for (const group of GROUPS) {
      const col = document.createElement('div');
      col.className = 'adv-group';

      const heading = document.createElement('h3');
      heading.textContent = group.title;
      col.appendChild(heading);

      if (group.selects) {
        for (const selSpec of group.selects) {
          const field = document.createElement('div');
          field.className = 'field';
          const id = `adv-${selSpec.key}`;

          const label = document.createElement('label');
          label.htmlFor = id;
          label.textContent = selSpec.label;

          const select = document.createElement('select');
          select.id = id;
          for (const optSpec of selSpec.options) {
            const opt = document.createElement('option');
            opt.value = optSpec.value;
            opt.textContent = optSpec.label;
            select.appendChild(opt);
          }

          select.addEventListener('change', () => {
            if (selSpec.key === 'filterMode') {
              this.currentPatch = { ...this.currentPatch, filterMode: select.value as FilterMode };
            } else {
              this.currentPatch = { ...this.currentPatch, modMode: select.value as ModulatorMode };
            }
            onPatchChange({ ...this.currentPatch });
            onPatchCommit?.({ ...this.currentPatch });
          });

          this.selectControls.set(selSpec.key, select);
          field.append(label, select);
          col.appendChild(field);
        }
      }

      for (const spec of group.ranges) {
        const field = document.createElement('div');
        field.className = 'field';
        const id = `adv-${spec.key}`;

        const label = document.createElement('label');
        label.htmlFor = id;
        const labelText = document.createTextNode(`${spec.label} : `);
        const valEl = document.createElement('span');
        const unitText = spec.unit ? document.createTextNode(` ${spec.unit}`) : null;
        label.append(labelText, valEl);
        if (unitText) label.appendChild(unitText);

        const input = document.createElement('input');
        input.id = id;
        input.type = 'range';
        input.min = String(spec.min);
        input.max = String(spec.max);
        input.step = String(spec.step);

        input.addEventListener('input', () => {
          const val = Number(input.value);
          valEl.textContent = val.toFixed(spec.decimals);
          this.currentPatch = { ...this.currentPatch, [spec.key]: val };
          onPatchChange({ ...this.currentPatch });
        });
        input.addEventListener('change', () => {
          onPatchCommit?.({ ...this.currentPatch });
        });

        this.rangeControls.set(spec.key, { input, valEl, spec });
        field.append(label, input);
        col.appendChild(field);
      }

      container.appendChild(col);
    }

    this.syncFromPatch(initialPatch);
  }

  syncFromPatch(patch: SynthPatch): void {
    this.currentPatch = { ...patch };

    for (const [key, select] of this.selectControls) {
      select.value = String(patch[key]);
    }
    for (const [key, ctrl] of this.rangeControls) {
      const val = patch[key];
      ctrl.input.value = String(val);
      ctrl.valEl.textContent = val.toFixed(ctrl.spec.decimals);
    }
  }
}
