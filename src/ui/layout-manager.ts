import { clamp } from '../core/dsp-utils.ts';

const LAYOUT_KEY = 'noiselab.layout.v1';
const DEFAULT_LEFT_W = 300;
const DEFAULT_RIGHT_W = 310;
const DEFAULT_LEFT_ORDER = ['proc', 'presets', 'export', 'telemetry'];
const DEFAULT_RIGHT_ORDER = ['sound', 'granular', 'advanced'];

interface SavedLayout {
  leftW: number;
  rightW: number;
  leftOrder: string[];
  rightOrder: string[];
}

/**
 * Manages resizable cockpit splitters (shrinking/expanding the 3D window)
 * and free Drag & Drop reordering of control modules across both side racks.
 */
export class LayoutManager {
  private readonly cockpit: HTMLElement;
  private readonly rackLeft: HTMLElement;
  private readonly rackRight: HTMLElement;
  private readonly splitterLeft: HTMLElement;
  private readonly splitterRight: HTMLElement;

  private leftW = DEFAULT_LEFT_W;
  private rightW = DEFAULT_RIGHT_W;
  private draggedId: string | null = null;
  private allowDragFromHandle = false;

  constructor(
    cockpit: HTMLElement,
    rackLeft: HTMLElement,
    rackRight: HTMLElement,
    splitterLeft: HTMLElement,
    splitterRight: HTMLElement,
  ) {
    this.cockpit = cockpit;
    this.rackLeft = rackLeft;
    this.rackRight = rackRight;
    this.splitterLeft = splitterLeft;
    this.splitterRight = splitterRight;

    this.restoreLayout();
    this.bindSplitters();
    this.bindModuleDragAndDrop();
  }

  private applyWidths(): void {
    const maxTotal = Math.max(460, this.cockpit.clientWidth - 220);
    if (this.leftW + this.rightW > maxTotal) {
      const ratio = maxTotal / (this.leftW + this.rightW);
      this.leftW = Math.max(220, Math.floor(this.leftW * ratio));
      this.rightW = Math.max(240, Math.floor(this.rightW * ratio));
    }
    this.cockpit.style.setProperty('--left-w', `${this.leftW}px`);
    this.cockpit.style.setProperty('--right-w', `${this.rightW}px`);
  }

  private bindSplitters(): void {
    const attach = (splitter: HTMLElement, side: 'left' | 'right') => {
      let dragging = false;
      let startX = 0;
      let startW = 0;

      splitter.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startW = side === 'left' ? this.leftW : this.rightW;
        splitter.classList.add('active');
        splitter.setPointerCapture(e.pointerId);
      });

      splitter.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        if (side === 'left') {
          const maxLeft = Math.max(220, this.cockpit.clientWidth - this.rightW - 212);
          this.leftW = Math.round(clamp(startW + dx, 220, Math.min(580, maxLeft)));
        } else {
          const maxRight = Math.max(240, this.cockpit.clientWidth - this.leftW - 212);
          this.rightW = Math.round(clamp(startW - dx, 240, Math.min(600, maxRight)));
        }
        this.applyWidths();
      });

      const end = () => {
        if (!dragging) return;
        dragging = false;
        splitter.classList.remove('active');
        this.saveLayout();
      };
      splitter.addEventListener('pointerup', end);
      splitter.addEventListener('pointercancel', end);

      splitter.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 40 : 16;
        let handled = true;
        if (e.key === 'ArrowLeft') {
          if (side === 'left') {
            this.leftW = clamp(this.leftW - step, 220, 580);
          } else {
            const maxRight = Math.max(240, this.cockpit.clientWidth - this.leftW - 212);
            this.rightW = clamp(this.rightW + step, 240, Math.min(600, maxRight));
          }
        } else if (e.key === 'ArrowRight') {
          if (side === 'left') {
            const maxLeft = Math.max(220, this.cockpit.clientWidth - this.rightW - 212);
            this.leftW = clamp(this.leftW + step, 220, Math.min(580, maxLeft));
          } else {
            this.rightW = clamp(this.rightW - step, 240, 600);
          }
        } else if (e.key === 'Home') {
          if (side === 'left') this.leftW = DEFAULT_LEFT_W;
          else this.rightW = DEFAULT_RIGHT_W;
        } else {
          handled = false;
        }
        if (handled) {
          e.preventDefault();
          this.applyWidths();
          this.saveLayout();
        }
      });
    };

    attach(this.splitterLeft, 'left');
    attach(this.splitterRight, 'right');
  }

  private getModuleElements(): HTMLElement[] {
    return Array.from(this.cockpit.querySelectorAll<HTMLElement>('.module[data-module-id]'));
  }

  private bindModuleDragAndDrop(): void {
    for (const mod of this.getModuleElements()) {
      mod.draggable = true;

      const handle = mod.querySelector<HTMLElement>('.drag-handle');
      handle?.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
        const parentRack = mod.parentElement;
        if (!parentRack) return;
        e.preventDefault();
        if (e.key === 'ArrowUp' && mod.previousElementSibling) {
          parentRack.insertBefore(mod, mod.previousElementSibling);
        } else if (e.key === 'ArrowDown' && mod.nextElementSibling) {
          parentRack.insertBefore(mod.nextElementSibling, mod);
        }
        handle.focus();
        this.saveLayout();
      });

      mod.addEventListener('pointerdown', (e) => {
        const target = e.target as HTMLElement | null;
        this.allowDragFromHandle = Boolean(target?.closest('.drag-handle'));
      });

      mod.addEventListener('dragstart', (e) => {
        if (!this.allowDragFromHandle) {
          e.preventDefault();
          return;
        }
        this.draggedId = mod.dataset.moduleId ?? null;
        mod.classList.add('dragging');
        if (e.dataTransfer && this.draggedId) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', this.draggedId);
        }
      });

      mod.addEventListener('dragend', () => {
        this.draggedId = null;
        this.allowDragFromHandle = false;
        mod.classList.remove('dragging');
        for (const el of this.getModuleElements()) {
          el.classList.remove('drop-target');
        }
      });

      mod.addEventListener('dragover', (e) => {
        if (!this.draggedId || this.draggedId === mod.dataset.moduleId) return;
        e.preventDefault();
        mod.classList.add('drop-target');
      });

      mod.addEventListener('dragleave', () => {
        mod.classList.remove('drop-target');
      });

      mod.addEventListener('drop', (e) => {
        e.preventDefault();
        mod.classList.remove('drop-target');
        const id = this.draggedId;
        if (!id || id === mod.dataset.moduleId) return;
        const draggedEl = this.getModuleElements().find((el) => el.dataset.moduleId === id);
        const parentRack = mod.parentElement;
        if (!draggedEl || !parentRack) return;

        const rect = mod.getBoundingClientRect();
        const insertAfter = e.clientY > rect.top + rect.height * 0.5;
        parentRack.insertBefore(draggedEl, insertAfter ? mod.nextSibling : mod);
        this.saveLayout();
      });
    }

    for (const rack of [this.rackLeft, this.rackRight]) {
      rack.addEventListener('dragover', (e) => {
        if (this.draggedId) e.preventDefault();
      });
      rack.addEventListener('drop', (e) => {
        if (!this.draggedId) return;
        const target = e.target as HTMLElement | null;
        if (target && target.closest('.module[data-module-id]')) return;
        e.preventDefault();
        const draggedEl = this.getModuleElements().find((el) => el.dataset.moduleId === this.draggedId);
        if (draggedEl) {
          rack.appendChild(draggedEl);
          this.saveLayout();
        }
      });
    }
  }

  private collectIds(rack: HTMLElement): string[] {
    return Array.from(rack.querySelectorAll<HTMLElement>(':scope > .module[data-module-id]'))
      .map((el) => el.dataset.moduleId ?? '')
      .filter(Boolean);
  }

  private saveLayout(): void {
    try {
      const payload: SavedLayout = {
        leftW: this.leftW,
        rightW: this.rightW,
        leftOrder: this.collectIds(this.rackLeft),
        rightOrder: this.collectIds(this.rackRight),
      };
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }

  private applyOrder(leftOrder: string[], rightOrder: string[]): void {
    const byId = new Map<string, HTMLElement>();
    for (const mod of this.getModuleElements()) {
      const id = mod.dataset.moduleId;
      if (id) byId.set(id, mod);
    }

    for (const id of leftOrder) {
      const el = byId.get(id);
      if (el) {
        this.rackLeft.appendChild(el);
        byId.delete(id);
      }
    }
    for (const id of rightOrder) {
      const el = byId.get(id);
      if (el) {
        this.rackRight.appendChild(el);
        byId.delete(id);
      }
    }
    // Append any remaining modules to their default rack
    for (const [id, el] of byId) {
      if (DEFAULT_RIGHT_ORDER.includes(id)) {
        this.rackRight.appendChild(el);
      } else {
        this.rackLeft.appendChild(el);
      }
    }
  }

  private restoreLayout(): void {
    try {
      const raw = localStorage.getItem(LAYOUT_KEY);
      if (!raw) {
        this.applyWidths();
        return;
      }
      const parsed = JSON.parse(raw) as Partial<SavedLayout>;
      if (typeof parsed.leftW === 'number' && Number.isFinite(parsed.leftW)) {
        this.leftW = clamp(parsed.leftW, 220, 580);
      }
      if (typeof parsed.rightW === 'number' && Number.isFinite(parsed.rightW)) {
        this.rightW = clamp(parsed.rightW, 240, 600);
      }
      if (Array.isArray(parsed.leftOrder) && Array.isArray(parsed.rightOrder)) {
        this.applyOrder(parsed.leftOrder, parsed.rightOrder);
      }
    } catch {
      // fallback to defaults
    }
    this.applyWidths();
  }

  resetLayout(): void {
    this.leftW = DEFAULT_LEFT_W;
    this.rightW = DEFAULT_RIGHT_W;
    this.applyOrder(DEFAULT_LEFT_ORDER, DEFAULT_RIGHT_ORDER);
    this.applyWidths();
    try {
      localStorage.removeItem(LAYOUT_KEY);
    } catch {
      // ignore
    }
  }
}
