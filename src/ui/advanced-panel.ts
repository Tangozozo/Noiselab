import type { FilterMode, ModulatorMode, SynthPatch } from '../contracts/index.ts';

type NumericPatchKey = {
  [K in keyof SynthPatch]-?: NonNullable<SynthPatch[K]> extends number ? K : never;
}[keyof SynthPatch];

interface RangeSpec {
  key: NumericPatchKey;
  label: string;
  min: number;
  max: number;
  step: number;
  decimals: number;
  unit?: string;
  defaultValue?: number;
}

interface GroupSpec {
  id: string;
  tabLabel: string;
  selects?: {
    key: 'filterMode' | 'modMode';
    label: string;
    options: readonly { value: string; label: string }[];
  }[];
  ranges: readonly RangeSpec[];
}

const GROUPS: readonly GroupSpec[] = [
  {
    id: 'sources',
    tabLabel: 'Sources',
    ranges: [
      { key: 'subMix', label: 'Sub Osc Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'noisePinkMix', label: 'Pink Noise', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'noiseBrownMix', label: 'Brown Noise', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'humMix', label: 'Mains Hum 50/60', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'crackleDensity', label: 'Crackle', min: 0, max: 1, step: 0.01, decimals: 2 },
    ],
  },
  {
    id: 'reso-fm',
    tabLabel: 'Reso / FM',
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
    id: 'filter-mod',
    tabLabel: 'Filter / Mod',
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
    id: 'grit-space',
    tabLabel: 'Grit / Space',
    ranges: [
      { key: 'drive', label: 'Drive', min: 1, max: 18, step: 0.1, decimals: 1, unit: 'x' },
      { key: 'asymmetry', label: 'Asymmetry', min: 0, max: 0.4, step: 0.01, decimals: 2 },
      { key: 'bitGrit', label: 'Bit Grit', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'grainMix', label: 'Granular Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'delayTimeMs', label: 'Delay Time', min: 20, max: 900, step: 5, decimals: 0, unit: 'ms' },
      { key: 'delayFeedback', label: 'Delay Feedback', min: 0, max: 0.88, step: 0.01, decimals: 2 },
      { key: 'delayMix', label: 'Delay Mix', min: 0, max: 1, step: 0.01, decimals: 2 },
      { key: 'reverbMix', label: 'Reverb Mix', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.25 },
      { key: 'reverbDecay', label: 'Reverb Decay', min: 0.2, max: 0.98, step: 0.01, decimals: 2, defaultValue: 0.72 },
      { key: 'reverbDamp', label: 'Reverb Damp', min: 0.05, max: 0.95, step: 0.01, decimals: 2, defaultValue: 0.55 },
    ],
  },
];

export class AdvancedPanel {
  private readonly rangeControls = new Map<
    NumericPatchKey,
    { input: HTMLInputElement; valEl: HTMLSpanElement; spec: RangeSpec }
  >();
  private readonly selectControls = new Map<'filterMode' | 'modMode', HTMLSelectElement>();
  private readonly tabButtons = new Map<string, HTMLButtonElement>();
  private readonly tabPanels = new Map<string, HTMLDivElement>();
  private currentPatch: SynthPatch;

  constructor(
    container: HTMLElement,
    initialPatch: SynthPatch,
    onPatchChange: (next: SynthPatch) => void,
    onPatchCommit?: (committed: SynthPatch) => void,
  ) {
    this.currentPatch = { ...initialPatch };

    const tabBar = document.createElement('div');
    tabBar.className = 'adv-tabs';
    tabBar.setAttribute('role', 'tablist');

    const body = document.createElement('div');
    body.className = 'adv-tab-body';

    for (let idx = 0; idx < GROUPS.length; idx++) {
      const group = GROUPS[idx]!;
      const tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.id = `adv-tab-${group.id}`;
      tabBtn.className = 'adv-tab-btn';
      tabBtn.textContent = group.tabLabel;
      tabBtn.setAttribute('role', 'tab');
      tabBtn.setAttribute('aria-selected', String(idx === 0));
      tabBtn.addEventListener('click', () => this.activateTab(group.id));
      tabBar.appendChild(tabBtn);
      this.tabButtons.set(group.id, tabBtn);

      const panel = document.createElement('div');
      panel.className = 'adv-group';
      panel.setAttribute('role', 'tabpanel');
      panel.hidden = idx !== 0;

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
          panel.appendChild(field);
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
        panel.appendChild(field);
      }

      body.appendChild(panel);
      this.tabPanels.set(group.id, panel);
    }

    container.append(tabBar, body);
    this.activateTab(GROUPS[0]!.id);
    this.syncFromPatch(initialPatch);
  }

  activateTab(tabId: string): void {
    for (const [id, btn] of this.tabButtons) {
      const active = id === tabId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const [id, panel] of this.tabPanels) {
      panel.hidden = id !== tabId;
    }
  }

  syncFromPatch(patch: SynthPatch): void {
    this.currentPatch = { ...patch };

    for (const [key, select] of this.selectControls) {
      select.value = String(patch[key]);
    }
    for (const [key, ctrl] of this.rangeControls) {
      const val = patch[key] ?? ctrl.spec.defaultValue ?? ctrl.spec.min;
      ctrl.input.value = String(val);
      ctrl.valEl.textContent = val.toFixed(ctrl.spec.decimals);
    }
  }
}
