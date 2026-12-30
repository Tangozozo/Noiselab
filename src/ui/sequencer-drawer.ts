import {
  StepSequencer,
  stepIntervalMs,
  type SeqAutoTarget,
  type SeqDivision,
  type SeqStep,
} from '../procedural/step-sequencer.ts';

export interface SequencerDrawerDeps {
  ensureAudioRunning: () => Promise<boolean>;
  onStart: () => void;
  onStop: () => void;
  onStep: (stepIndex: number, step: SeqStep, autoTarget: SeqAutoTarget) => void;
}

type LaneEditMode = 'auto' | 'pitch';

export class SequencerDrawer {
  private readonly seq = new StepSequencer();
  private editMode: LaneEditMode = 'auto';
  private running = false;
  private timerId: number | null = null;
  private lastTickMs = 0;
  private accumulatorMs = 0;
  private randCounter = 0;

  private readonly drawer = document.getElementById('seq-drawer') as HTMLDivElement;
  private readonly btnToggleDrawer = document.getElementById('btn-seq-drawer') as HTMLButtonElement;

  private btnRun!: HTMLButtonElement;
  private bpmInput!: HTMLInputElement;
  private bpmVal!: HTMLSpanElement;
  private divSelect!: HTMLSelectElement;
  private pulsesInput!: HTMLInputElement;
  private rotInput!: HTMLInputElement;
  private btnEuclid!: HTMLButtonElement;
  private autoTargetSelect!: HTMLSelectElement;
  private editModeSelect!: HTMLSelectElement;
  private btnRandAuto!: HTMLButtonElement;

  private readonly stepCols: HTMLDivElement[] = [];
  private readonly stepPads: HTMLButtonElement[] = [];
  private readonly stepSliders: HTMLInputElement[] = [];
  private readonly stepValLabels: HTMLSpanElement[] = [];

  constructor(private readonly deps: SequencerDrawerDeps) {
    this.buildDom();
    this.bindEvents();
    this.renderSteps();
  }

  private buildDom(): void {
    this.drawer.innerHTML = `
      <div class="seq-toolbar">
        <button id="btn-seq-run" class="btn primary" type="button" aria-pressed="false">RUN SEQ</button>
        <label class="seq-ctrl">BPM <span id="seq-bpm-val">96</span>
          <input id="seq-bpm" type="range" min="30" max="180" step="1" value="96" />
        </label>
        <label class="seq-ctrl">Div
          <select id="seq-div">
            <option value="0.25">/4</option>
            <option value="0.5">/2</option>
            <option value="1" selected>×1</option>
            <option value="2">×2</option>
            <option value="4">×4</option>
          </select>
        </label>
        <label class="seq-ctrl">Pulses
          <input id="seq-pulses" type="number" min="0" max="16" value="5" />
        </label>
        <label class="seq-ctrl">Rot
          <input id="seq-rot" type="number" min="0" max="15" value="0" />
        </label>
        <button id="btn-seq-euclid" class="btn" type="button">Euclid</button>
        <label class="seq-ctrl">Auto
          <select id="seq-auto-target">
            <option value="off">Off</option>
            <option value="tone" selected>Tone</option>
            <option value="grit">Grit</option>
            <option value="chaos">Chaos</option>
            <option value="space">Space</option>
            <option value="morph">Morph A↔B</option>
          </select>
        </label>
        <label class="seq-ctrl">Lane
          <select id="seq-edit-mode">
            <option value="auto" selected>Auto</option>
            <option value="pitch">Pitch (st)</option>
          </select>
        </label>
        <button id="btn-seq-rand-auto" class="btn" type="button">Rand Lane</button>
      </div>
      <div id="seq-grid" class="seq-grid"></div>
    `;

    this.btnRun = this.drawer.querySelector('#btn-seq-run') as HTMLButtonElement;
    this.bpmInput = this.drawer.querySelector('#seq-bpm') as HTMLInputElement;
    this.bpmVal = this.drawer.querySelector('#seq-bpm-val') as HTMLSpanElement;
    this.divSelect = this.drawer.querySelector('#seq-div') as HTMLSelectElement;
    this.pulsesInput = this.drawer.querySelector('#seq-pulses') as HTMLInputElement;
    this.rotInput = this.drawer.querySelector('#seq-rot') as HTMLInputElement;
    this.btnEuclid = this.drawer.querySelector('#btn-seq-euclid') as HTMLButtonElement;
    this.autoTargetSelect = this.drawer.querySelector('#seq-auto-target') as HTMLSelectElement;
    this.editModeSelect = this.drawer.querySelector('#seq-edit-mode') as HTMLSelectElement;
    this.btnRandAuto = this.drawer.querySelector('#btn-seq-rand-auto') as HTMLButtonElement;

    const grid = this.drawer.querySelector('#seq-grid') as HTMLDivElement;
    for (let i = 0; i < 16; i++) {
      const col = document.createElement('div');
      col.className = 'seq-col';

      const idxLabel = document.createElement('span');
      idxLabel.className = 'seq-idx';
      idxLabel.textContent = String(i + 1).padStart(2, '0');

      const pad = document.createElement('button');
      pad.type = 'button';
      pad.className = 'seq-pad';
      pad.setAttribute('aria-label', `Pas ${i + 1}`);
      pad.addEventListener('click', () => {
        this.seq.cycleStepState(i);
        this.renderSteps();
      });

      const slider = document.createElement('input');
      slider.type = 'range';
      slider.className = 'seq-slider';
      slider.addEventListener('input', () => {
        const step = this.seq.steps[i]!;
        if (this.editMode === 'auto') {
          step.autoValue = Number(slider.value);
          valLabel.textContent = step.autoValue.toFixed(2);
        } else {
          step.pitchSemi = Number(slider.value);
          valLabel.textContent = `${step.pitchSemi > 0 ? '+' : ''}${step.pitchSemi}`;
        }
      });

      const valLabel = document.createElement('span');
      valLabel.className = 'seq-val';

      col.append(idxLabel, pad, slider, valLabel);
      grid.appendChild(col);

      this.stepCols.push(col);
      this.stepPads.push(pad);
      this.stepSliders.push(slider);
      this.stepValLabels.push(valLabel);
    }
  }

  private bindEvents(): void {
    this.btnToggleDrawer.addEventListener('click', () => {
      const nextHidden = !this.drawer.hidden;
      this.drawer.hidden = nextHidden;
      this.btnToggleDrawer.classList.toggle('accent', !nextHidden);
      this.btnToggleDrawer.setAttribute('aria-expanded', String(!nextHidden));
    });

    this.btnRun.addEventListener('click', () => {
      if (this.running) {
        this.stop();
      } else {
        void this.start();
      }
    });

    this.bpmInput.addEventListener('input', () => {
      this.seq.bpm = Number(this.bpmInput.value);
      this.bpmVal.textContent = String(this.seq.bpm);
    });

    this.divSelect.addEventListener('change', () => {
      this.seq.division = Number(this.divSelect.value) as SeqDivision;
    });

    this.btnEuclid.addEventListener('click', () => {
      const pulses = Number(this.pulsesInput.value);
      const rot = Number(this.rotInput.value);
      this.seq.applyEuclidean(pulses, rot);
      this.renderSteps();
    });

    this.autoTargetSelect.addEventListener('change', () => {
      this.seq.autoTarget = this.autoTargetSelect.value as SeqAutoTarget;
    });

    this.editModeSelect.addEventListener('change', () => {
      this.editMode = this.editModeSelect.value as LaneEditMode;
      this.renderSteps();
    });

    this.btnRandAuto.addEventListener('click', () => {
      this.randCounter++;
      this.seq.randomizeAutomation(`ui-${this.randCounter}-${this.seq.bpm}`);
      this.renderSteps();
    });
  }

  private renderSteps(): void {
    for (let i = 0; i < 16; i++) {
      const s = this.seq.steps[i]!;
      const col = this.stepCols[i]!;
      const pad = this.stepPads[i]!;
      const slider = this.stepSliders[i]!;
      const valLabel = this.stepValLabels[i]!;

      col.classList.toggle('playing', i === this.seq.currentStep);
      pad.classList.toggle('active', s.active);
      pad.classList.toggle('accent', s.accent);
      pad.textContent = s.accent ? 'ACC' : s.active ? 'ON' : '—';

      if (this.editMode === 'auto') {
        slider.min = '0';
        slider.max = '1';
        slider.step = '0.02';
        slider.value = String(s.autoValue);
        valLabel.textContent = s.autoValue.toFixed(2);
      } else {
        slider.min = '-12';
        slider.max = '12';
        slider.step = '1';
        slider.value = String(s.pitchSemi);
        valLabel.textContent = `${s.pitchSemi > 0 ? '+' : ''}${s.pitchSemi}`;
      }
    }
  }

  async start(): Promise<void> {
    if (this.running) return;
    const ok = await this.deps.ensureAudioRunning();
    if (!ok) return;
    this.deps.onStart();
    this.running = true;
    this.seq.resetPlayhead();
    this.accumulatorMs = 0;
    this.lastTickMs = performance.now();

    this.btnRun.classList.add('accent');
    this.btnRun.setAttribute('aria-pressed', 'true');
    this.btnRun.textContent = 'STOP SEQ';

    // Fire step 0 immediately
    this.fireNextStep();

    this.timerId = window.setInterval(() => {
      if (!this.running) return;
      const now = performance.now();
      const dt = Math.min(200, Math.max(0, now - this.lastTickMs));
      this.lastTickMs = now;
      this.accumulatorMs += dt;
      const interval = stepIntervalMs(this.seq.bpm, this.seq.division);
      if (this.accumulatorMs >= interval) {
        this.accumulatorMs -= interval;
        this.fireNextStep();
      }
    }, 15);
  }

  private fireNextStep(): void {
    const { stepIndex, step } = this.seq.advanceStep();
    this.renderSteps();
    this.deps.onStep(stepIndex, step, this.seq.autoTarget);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.seq.resetPlayhead();
    this.renderSteps();
    this.btnRun.classList.remove('accent');
    this.btnRun.setAttribute('aria-pressed', 'false');
    this.btnRun.textContent = 'RUN SEQ';
    this.deps.onStop();
  }

  isRunning(): boolean {
    return this.running;
  }
}
