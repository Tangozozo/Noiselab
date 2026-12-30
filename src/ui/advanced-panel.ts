import type {
  FilterMode,
  ModMatrixSource,
  ModMatrixTarget,
  ModRoute,
  ModulatorMode,
  SynthPatch,
} from '../contracts/index.ts';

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
      { key: 'tapeWear', label: 'Tape Wear', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'tapeHiss', label: 'Tape Hiss', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
    ],
  },
];

const MOD_SOURCES: readonly { value: ModMatrixSource; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'lorenzX', label: 'Lorenz X' },
  { value: 'lorenzY', label: 'Lorenz Y' },
  { value: 'sh', label: 'S & H' },
  { value: 'lfo', label: 'Sine LFO' },
  { value: 'envFollow', label: 'Env Follow' },
];

const MOD_TARGETS: readonly { value: ModMatrixTarget; label: string }[] = [
  { value: 'none', label: 'Off' },
  { value: 'cutoff', label: 'Cutoff' },
  { value: 'resonance', label: 'Resonance' },
  { value: 'pitch', label: 'Pitch' },
  { value: 'fmIndex', label: 'FM Index' },
  { value: 'grainPos', label: 'Grain Pos' },
  { value: 'drive', label: 'Drive' },
  { value: 'reverbMix', label: 'Reverb Mix' },
];

function emptyModMatrix(): [ModRoute, ModRoute, ModRoute, ModRoute] {
  return [
    { source: 'none', target: 'none', amount: 0 },
    { source: 'none', target: 'none', amount: 0 },
    { source: 'none', target: 'none', amount: 0 },
    { source: 'none', target: 'none', amount: 0 },
  ];
}

export class AdvancedPanel {
  private readonly rangeControls = new Map<
    NumericPatchKey,
    { input: HTMLInputElement; valEl: HTMLSpanElement; spec: RangeSpec }
  >();
  private readonly selectControls = new Map<'filterMode' | 'modMode', HTMLSelectElement>();
  private readonly tabButtons = new Map<string, HTMLButtonElement>();
  private readonly tabPanels = new Map<string, HTMLDivElement>();
  private readonly matrixControls: {
    src: HTMLSelectElement;
    dst: HTMLSelectElement;
    amt: HTMLInputElement;
    valEl: HTMLSpanElement;
  }[] = [];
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

    // 5th tab: 4-slot Modulation Matrix
    const modTabBtn = document.createElement('button');
    modTabBtn.type = 'button';
    modTabBtn.id = 'adv-tab-mod-matrix';
    modTabBtn.className = 'adv-tab-btn';
    modTabBtn.textContent = 'Mod Matrix';
    modTabBtn.setAttribute('role', 'tab');
    modTabBtn.setAttribute('aria-selected', 'false');
    modTabBtn.addEventListener('click', () => this.activateTab('mod-matrix'));
    tabBar.appendChild(modTabBtn);
    this.tabButtons.set('mod-matrix', modTabBtn);

    const modPanel = document.createElement('div');
    modPanel.className = 'adv-group mod-matrix-list';
    modPanel.setAttribute('role', 'tabpanel');
    modPanel.hidden = true;

    for (let slot = 0; slot < 4; slot++) {
      const row = document.createElement('div');
      row.className = 'mod-row';

      const src = document.createElement('select');
      src.id = `mod-src-${slot}`;
      for (const opt of MOD_SOURCES) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        src.appendChild(o);
      }

      const dst = document.createElement('select');
      dst.id = `mod-dst-${slot}`;
      for (const opt of MOD_TARGETS) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        dst.appendChild(o);
      }

      const amt = document.createElement('input');
      amt.id = `mod-amt-${slot}`;
      amt.type = 'range';
      amt.min = '-1';
      amt.max = '1';
      amt.step = '0.05';
      amt.value = '0';

      const valEl = document.createElement('span');
      valEl.id = `mod-amt-val-${slot}`;
      valEl.className = 'mod-amt-val';
      valEl.textContent = '0.00';

      const pushMatrix = (commit: boolean) => {
        const nextMat = (this.currentPatch.modMatrix ?? emptyModMatrix()).map((r) => ({ ...r })) as [
          ModRoute,
          ModRoute,
          ModRoute,
          ModRoute,
        ];
        nextMat[slot] = {
          source: src.value as ModMatrixSource,
          target: dst.value as ModMatrixTarget,
          amount: Number(amt.value),
        };
        valEl.textContent = Number(amt.value).toFixed(2);
        this.currentPatch = { ...this.currentPatch, modMatrix: nextMat };
        onPatchChange({ ...this.currentPatch });
        if (commit) onPatchCommit?.({ ...this.currentPatch });
      };

      src.addEventListener('change', () => pushMatrix(true));
      dst.addEventListener('change', () => pushMatrix(true));
      amt.addEventListener('input', () => pushMatrix(false));
      amt.addEventListener('change', () => onPatchCommit?.({ ...this.currentPatch }));

      row.append(src, dst, amt, valEl);
      modPanel.appendChild(row);
      this.matrixControls.push({ src, dst, amt, valEl });
    }

    body.appendChild(modPanel);
    this.tabPanels.set('mod-matrix', modPanel);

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
    const matrix = patch.modMatrix ?? emptyModMatrix();
    for (let i = 0; i < this.matrixControls.length; i++) {
      const ctrl = this.matrixControls[i]!;
      const route = matrix[i] ?? { source: 'none', target: 'none', amount: 0 };
      ctrl.src.value = route.source;
      ctrl.dst.value = route.target;
      ctrl.amt.value = String(route.amount);
      ctrl.valEl.textContent = route.amount.toFixed(2);
    }
  }
}
