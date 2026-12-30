import { clamp } from '../core/dsp-utils.ts';

export interface RotaryKnobOptions {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  defaultValue: number;
  decimals: number;
  unit?: string;
  onInput: (value: number) => void;
  onCommit?: (value: number) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const START_ANGLE = -135;
const SWEEP_ANGLE = 270;
const RADIUS = 20;
const CX = 26;
const CY = 26;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function describeArc(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const [sx, sy] = polarToCartesian(cx, cy, r, startAngle);
  const [ex, ey] = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = Math.abs(endAngle - startAngle) > 180 ? 1 : 0;
  return `M ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${ex.toFixed(2)} ${ey.toFixed(2)}`;
}

/**
 * Machined VST-style SVG rotary encoder with vertical drag, wheel, double-click reset, and keyboard/ARIA support.
 */
export class RotaryKnob {
  readonly element: HTMLDivElement;
  private readonly dial: HTMLDivElement;
  private readonly labelEl: HTMLSpanElement;
  private readonly valueEl: HTMLSpanElement;
  private readonly arcFill: SVGPathElement;
  private readonly pointerLine: SVGLineElement;
  private readonly opts: RotaryKnobOptions;
  private value: number;
  private dragging = false;
  private dragStartY = 0;
  private dragStartVal = 0;

  constructor(opts: RotaryKnobOptions) {
    this.opts = opts;
    this.value = clamp(opts.value, opts.min, opts.max);

    this.element = document.createElement('div');
    this.element.className = 'knob-cell';

    this.labelEl = document.createElement('span');
    this.labelEl.className = 'knob-label';
    this.labelEl.textContent = opts.label;

    this.dial = document.createElement('div');
    this.dial.id = opts.id;
    this.dial.className = 'knob-dial';
    this.dial.tabIndex = 0;
    this.dial.setAttribute('role', 'slider');
    this.dial.setAttribute('aria-label', opts.label);
    this.dial.setAttribute('aria-valuemin', String(opts.min));
    this.dial.setAttribute('aria-valuemax', String(opts.max));

    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 52 52');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('knob-svg');

    const track = document.createElementNS(SVG_NS, 'path');
    track.setAttribute('d', describeArc(CX, CY, RADIUS, START_ANGLE, START_ANGLE + SWEEP_ANGLE));
    track.setAttribute('class', 'knob-track');

    this.arcFill = document.createElementNS(SVG_NS, 'path');
    this.arcFill.setAttribute('class', 'knob-arc');

    const cap = document.createElementNS(SVG_NS, 'circle');
    cap.setAttribute('cx', String(CX));
    cap.setAttribute('cy', String(CY));
    cap.setAttribute('r', '14');
    cap.setAttribute('class', 'knob-cap');

    this.pointerLine = document.createElementNS(SVG_NS, 'line');
    this.pointerLine.setAttribute('class', 'knob-pointer');

    svg.append(track, this.arcFill, cap, this.pointerLine);
    this.dial.appendChild(svg);

    this.valueEl = document.createElement('span');
    this.valueEl.className = 'knob-value';

    this.element.append(this.labelEl, this.dial, this.valueEl);
    this.bindEvents();
    this.renderVisuals();
  }

  private bindEvents(): void {
    this.dial.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.dial.focus();
      this.dragging = true;
      this.dragStartY = e.clientY;
      this.dragStartVal = this.value;
      this.dial.setPointerCapture(e.pointerId);
    });

    this.dial.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dy = this.dragStartY - e.clientY;
      const span = this.opts.max - this.opts.min;
      const next = this.dragStartVal + (dy / 140) * span;
      this.applyUserValue(next, false);
    });

    const endDrag = () => {
      if (!this.dragging) return;
      this.dragging = false;
      this.opts.onCommit?.(this.value);
    };
    this.dial.addEventListener('pointerup', endDrag);
    this.dial.addEventListener('pointercancel', endDrag);

    this.dial.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const dir = e.deltaY < 0 ? 1 : -1;
        const mult = e.shiftKey ? 5 : 1;
        this.applyUserValue(this.value + dir * this.opts.step * mult, true);
      },
      { passive: false },
    );

    this.dial.addEventListener('dblclick', () => {
      this.applyUserValue(this.opts.defaultValue, true);
    });

    this.dial.addEventListener('keydown', (e) => {
      const mult = e.shiftKey ? 10 : 1;
      let next: number | null = null;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') next = this.value + this.opts.step * mult;
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') next = this.value - this.opts.step * mult;
      else if (e.key === 'Home') next = this.opts.min;
      else if (e.key === 'End') next = this.opts.max;
      if (next !== null) {
        e.preventDefault();
        this.applyUserValue(next, true);
      }
    });
  }

  private quantize(raw: number): number {
    const clamped = clamp(raw, this.opts.min, this.opts.max);
    const steps = Math.round((clamped - this.opts.min) / this.opts.step);
    return clamp(this.opts.min + steps * this.opts.step, this.opts.min, this.opts.max);
  }

  private applyUserValue(raw: number, commit: boolean): void {
    const q = this.quantize(raw);
    if (q !== this.value) {
      this.value = q;
      this.renderVisuals();
      this.opts.onInput(this.value);
    }
    if (commit) {
      this.opts.onCommit?.(this.value);
    }
  }

  setValue(val: number): void {
    this.value = clamp(val, this.opts.min, this.opts.max);
    this.renderVisuals();
  }

  getValue(): number {
    return this.value;
  }

  setLabel(label: string): void {
    this.labelEl.textContent = label;
    this.dial.setAttribute('aria-label', label);
  }

  private renderVisuals(): void {
    const norm = (this.value - this.opts.min) / Math.max(1e-6, this.opts.max - this.opts.min);
    const angle = START_ANGLE + norm * SWEEP_ANGLE;
    if (norm <= 0.002) {
      this.arcFill.setAttribute('d', '');
    } else {
      this.arcFill.setAttribute('d', describeArc(CX, CY, RADIUS, START_ANGLE, angle));
    }

    const [px1, py1] = polarToCartesian(CX, CY, 4, angle);
    const [px2, py2] = polarToCartesian(CX, CY, 13, angle);
    this.pointerLine.setAttribute('x1', px1.toFixed(2));
    this.pointerLine.setAttribute('y1', py1.toFixed(2));
    this.pointerLine.setAttribute('x2', px2.toFixed(2));
    this.pointerLine.setAttribute('y2', py2.toFixed(2));

    const formatted = this.value.toFixed(this.opts.decimals);
    this.valueEl.textContent = this.opts.unit ? `${formatted} ${this.opts.unit}` : formatted;
    this.dial.setAttribute('aria-valuenow', formatted);
  }
}
