import type { SynthPatch } from '../contracts/index.ts';
import type { AudioEngine } from '../audio/audio-engine.ts';
import { MicSampleCapturer } from '../audio/mic-recorder.ts';
import { clamp } from '../core/dsp-utils.ts';

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MiB

export interface GranularPanelDeps {
  audioEngine: AudioEngine;
  initialPatch: SynthPatch;
  onPatchLive: (next: SynthPatch) => void;
  onPatchCommit: (committed: SynthPatch) => void;
}

export class GranularPanel {
  private currentPatch: SynthPatch;
  private readonly mic = new MicSampleCapturer();
  private micTimerId: number | null = null;

  private readonly sampleLabel: HTMLSpanElement;
  private readonly btnMic: HTMLButtonElement;
  private readonly btnClear: HTMLButtonElement;
  private readonly fileInput: HTMLInputElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;

  private readonly peaksMin = new Float32Array(140);
  private readonly peaksMax = new Float32Array(140);
  private hasCustomPeaks = false;
  private activePositions: number[] = [];
  private activeCount = 0;

  private readonly mixInput: HTMLInputElement;
  private readonly posInput: HTMLInputElement;
  private readonly sprayInput: HTMLInputElement;
  private readonly densityInput: HTMLInputElement;
  private readonly sizeInput: HTMLInputElement;
  private readonly pitchInput: HTMLInputElement;
  private readonly revBtn: HTMLButtonElement;

  private readonly mixVal: HTMLSpanElement;
  private readonly posVal: HTMLSpanElement;
  private readonly sprayVal: HTMLSpanElement;
  private readonly densityVal: HTMLSpanElement;
  private readonly sizeVal: HTMLSpanElement;
  private readonly pitchVal: HTMLSpanElement;

  constructor(container: HTMLElement, private readonly deps: GranularPanelDeps) {
    this.currentPatch = { ...deps.initialPatch };

    container.innerHTML = `
      <div class="grain-toolbar">
        <label class="btn file-btn">
          Import Audio
          <input id="grain-import-file" type="file" accept="audio/*,.wav,.mp3,.ogg" hidden />
        </label>
        <button id="btn-grain-mic" class="btn" type="button" title="Capturer jusqu'à 10s au micro">● Micro</button>
        <button id="btn-grain-clear" class="btn" type="button" title="Revenir à la wavetable synthétique">Clear</button>
      </div>
      <div class="grain-sample-row">
        <span id="grain-sample-name" class="grain-sample-name">Wavetable synthétique (1.0 s)</span>
      </div>
      <canvas id="grain-waveform" class="grain-waveform" width="280" height="56" aria-label="Waveform granulaire interactive (glisser pour déplacer Position)"></canvas>
      <div class="grain-grid">
        <label class="field"><span>Mix : <span id="grain-mix-val">0.00</span></span><input id="grain-mix" type="range" min="0" max="1" step="0.01" /></label>
        <label class="field"><span>Position : <span id="grain-pos-val">0.50</span></span><input id="grain-pos" type="range" min="0" max="1" step="0.01" /></label>
        <label class="field"><span>Spray : <span id="grain-spray-val">0.35</span></span><input id="grain-spray" type="range" min="0" max="1" step="0.01" /></label>
        <label class="field"><span>Density : <span id="grain-density-val">0.50</span></span><input id="grain-density" type="range" min="0.1" max="1" step="0.01" /></label>
        <label class="field"><span>Size : <span id="grain-size-val">100</span> ms</span><input id="grain-size" type="range" min="20" max="400" step="5" /></label>
        <label class="field"><span>Pitch : <span id="grain-pitch-val">1.00</span>x</span><input id="grain-pitch" type="range" min="0.25" max="2" step="0.01" /></label>
      </div>
      <div class="grain-footer">
        <button id="btn-grain-rev" class="btn" type="button" aria-pressed="false">REV : OFF</button>
      </div>
    `;

    this.sampleLabel = container.querySelector('#grain-sample-name') as HTMLSpanElement;
    this.btnMic = container.querySelector('#btn-grain-mic') as HTMLButtonElement;
    this.btnClear = container.querySelector('#btn-grain-clear') as HTMLButtonElement;
    this.fileInput = container.querySelector('#grain-import-file') as HTMLInputElement;
    this.canvas = container.querySelector('#grain-waveform') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');

    this.mixInput = container.querySelector('#grain-mix') as HTMLInputElement;
    this.posInput = container.querySelector('#grain-pos') as HTMLInputElement;
    this.sprayInput = container.querySelector('#grain-spray') as HTMLInputElement;
    this.densityInput = container.querySelector('#grain-density') as HTMLInputElement;
    this.sizeInput = container.querySelector('#grain-size') as HTMLInputElement;
    this.pitchInput = container.querySelector('#grain-pitch') as HTMLInputElement;
    this.revBtn = container.querySelector('#btn-grain-rev') as HTMLButtonElement;

    this.mixVal = container.querySelector('#grain-mix-val') as HTMLSpanElement;
    this.posVal = container.querySelector('#grain-pos-val') as HTMLSpanElement;
    this.sprayVal = container.querySelector('#grain-spray-val') as HTMLSpanElement;
    this.densityVal = container.querySelector('#grain-density-val') as HTMLSpanElement;
    this.sizeVal = container.querySelector('#grain-size-val') as HTMLSpanElement;
    this.pitchVal = container.querySelector('#grain-pitch-val') as HTMLSpanElement;

    this.bindEvents();
    this.syncFromPatch(deps.initialPatch);
    this.drawWaveform();
  }

  syncFromPatch(patch: SynthPatch): void {
    this.currentPatch = { ...patch };
    const mix = clamp(patch.grainMix, 0, 1);
    const pos = clamp(patch.grainPosition ?? 0.5, 0, 1);
    const spray = clamp(patch.grainSpray ?? 0.35, 0, 1);
    const density = clamp(patch.grainDensity ?? 0.5, 0.1, 1);
    const size = clamp(patch.grainSizeMs, 20, 400);
    const pitch = clamp(patch.grainPitch ?? 1, 0.25, 2);
    const rev = Boolean(patch.grainReverse);

    this.mixInput.value = String(mix);
    this.posInput.value = String(pos);
    this.sprayInput.value = String(spray);
    this.densityInput.value = String(density);
    this.sizeInput.value = String(size);
    this.pitchInput.value = String(pitch);

    this.mixVal.textContent = mix.toFixed(2);
    this.posVal.textContent = pos.toFixed(2);
    this.sprayVal.textContent = spray.toFixed(2);
    this.densityVal.textContent = density.toFixed(2);
    this.sizeVal.textContent = size.toFixed(0);
    this.pitchVal.textContent = pitch.toFixed(2);

    this.revBtn.classList.toggle('accent', rev);
    this.revBtn.setAttribute('aria-pressed', String(rev));
    this.revBtn.textContent = rev ? 'REV : ON' : 'REV : OFF';
    this.drawWaveform();
  }

  setActiveGrains(positions: readonly number[], count: number): void {
    this.activeCount = Math.min(8, Math.max(0, count));
    for (let i = 0; i < this.activeCount; i++) {
      this.activePositions[i] = positions[i] ?? 0;
    }
    this.drawWaveform();
  }

  private computePeaks(samples: Float32Array): void {
    const cols = this.peaksMin.length;
    const step = Math.max(1, Math.floor(samples.length / cols));
    for (let c = 0; c < cols; c++) {
      const start = c * step;
      const end = Math.min(samples.length, start + step);
      let min = 0;
      let max = 0;
      for (let i = start; i < end; i++) {
        const s = samples[i] ?? 0;
        if (s < min) min = s;
        if (s > max) max = s;
      }
      this.peaksMin[c] = min;
      this.peaksMax[c] = max;
    }
    this.hasCustomPeaks = true;
    this.drawWaveform();
  }

  private applyDecodedSample(samples: Float32Array, label: string): void {
    this.deps.audioEngine.loadGrainSample(samples);
    this.computePeaks(samples);
    const dur = (samples.length / (this.deps.audioEngine.getState().sampleRate || 48000)).toFixed(1);
    this.sampleLabel.textContent = `${label} (${dur} s)`;
    if (this.currentPatch.grainMix < 0.2) {
      this.currentPatch = { ...this.currentPatch, grainMix: 0.65 };
      this.syncFromPatch(this.currentPatch);
      this.deps.onPatchLive({ ...this.currentPatch });
      this.deps.onPatchCommit({ ...this.currentPatch });
    }
  }

  private bindEvents(): void {
    const wireRange = (
      input: HTMLInputElement,
      valEl: HTMLSpanElement,
      decimals: number,
      key: 'grainMix' | 'grainPosition' | 'grainSpray' | 'grainDensity' | 'grainSizeMs' | 'grainPitch',
    ) => {
      input.addEventListener('input', () => {
        const v = Number(input.value);
        valEl.textContent = v.toFixed(decimals);
        this.currentPatch = { ...this.currentPatch, [key]: v };
        this.deps.onPatchLive({ ...this.currentPatch });
        if (key === 'grainPosition' || key === 'grainSpray') this.drawWaveform();
      });
      input.addEventListener('change', () => {
        this.deps.onPatchCommit({ ...this.currentPatch });
      });
    };

    wireRange(this.mixInput, this.mixVal, 2, 'grainMix');
    wireRange(this.posInput, this.posVal, 2, 'grainPosition');
    wireRange(this.sprayInput, this.sprayVal, 2, 'grainSpray');
    wireRange(this.densityInput, this.densityVal, 2, 'grainDensity');
    wireRange(this.sizeInput, this.sizeVal, 0, 'grainSizeMs');
    wireRange(this.pitchInput, this.pitchVal, 2, 'grainPitch');

    this.revBtn.addEventListener('click', () => {
      const next = !this.currentPatch.grainReverse;
      this.currentPatch = { ...this.currentPatch, grainReverse: next };
      this.syncFromPatch(this.currentPatch);
      this.deps.onPatchLive({ ...this.currentPatch });
      this.deps.onPatchCommit({ ...this.currentPatch });
    });

    this.fileInput.addEventListener('change', async () => {
      const file = this.fileInput.files?.[0];
      this.fileInput.value = '';
      if (!file) return;
      if (file.size > MAX_AUDIO_BYTES) {
        this.sampleLabel.textContent = 'Fichier refusé (> 25 Mo).';
        return;
      }
      try {
        this.sampleLabel.textContent = 'Décodage audio...';
        const mono = await this.deps.audioEngine.decodeAudioToMono(await file.arrayBuffer(), 10);
        this.applyDecodedSample(mono, file.name.slice(0, 26));
      } catch {
        this.sampleLabel.textContent = 'Format audio non supporté.';
      }
    });

    const stopMic = async () => {
      if (this.micTimerId !== null) {
        window.clearInterval(this.micTimerId);
        this.micTimerId = null;
      }
      this.btnMic.classList.remove('recording');
      this.btnMic.textContent = '● Micro';
      try {
        const buf = await this.mic.stop();
        if (buf.byteLength > 0) {
          this.sampleLabel.textContent = 'Décodage micro...';
          const mono = await this.deps.audioEngine.decodeAudioToMono(buf, 10);
          this.applyDecodedSample(mono, 'Capture Micro');
        }
      } catch {
        this.sampleLabel.textContent = 'Échec décodage micro.';
      }
    };

    this.btnMic.addEventListener('click', async () => {
      if (this.mic.isRecording()) {
        await stopMic();
        return;
      }
      try {
        await this.mic.start(10, () => void stopMic());
        this.btnMic.classList.add('recording');
        this.btnMic.textContent = '■ 0s Micro';
        this.micTimerId = window.setInterval(() => {
          if (this.mic.isRecording()) {
            this.btnMic.textContent = `■ ${Math.floor(this.mic.getElapsedSec())}s Micro`;
          }
        }, 250);
      } catch (err) {
        this.sampleLabel.textContent = err instanceof Error ? err.message : 'Micro refusé.';
      }
    });

    this.btnClear.addEventListener('click', () => {
      this.deps.audioEngine.clearGrainSample();
      this.hasCustomPeaks = false;
      this.activeCount = 0;
      this.sampleLabel.textContent = 'Wavetable synthétique (1.0 s)';
      this.drawWaveform();
    });

    // Interactive waveform scrubbing for Position
    let scrubbing = false;
    const updatePosFromPointer = (ev: PointerEvent, commit: boolean) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const norm = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      this.posInput.value = norm.toFixed(2);
      this.posVal.textContent = norm.toFixed(2);
      this.currentPatch = { ...this.currentPatch, grainPosition: norm };
      this.deps.onPatchLive({ ...this.currentPatch });
      if (commit) this.deps.onPatchCommit({ ...this.currentPatch });
      this.drawWaveform();
    };

    this.canvas.addEventListener('pointerdown', (ev) => {
      scrubbing = true;
      this.canvas.setPointerCapture(ev.pointerId);
      updatePosFromPointer(ev, false);
    });
    this.canvas.addEventListener('pointermove', (ev) => {
      if (scrubbing) updatePosFromPointer(ev, false);
    });
    this.canvas.addEventListener('pointerup', (ev) => {
      if (!scrubbing) return;
      scrubbing = false;
      updatePosFromPointer(ev, true);
    });
  }

  private drawWaveform(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const midY = h * 0.5;

    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, w, h);

    // Center line
    ctx.strokeStyle = '#1f242e';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Waveform envelope (custom sample or subtle synth placeholder)
    const cols = this.peaksMin.length;
    const colW = w / cols;
    ctx.fillStyle = this.hasCustomPeaks ? '#8e98a8' : '#3a4456';
    for (let c = 0; c < cols; c++) {
      const minV = this.hasCustomPeaks ? this.peaksMin[c]! : -0.35 * Math.abs(Math.sin(c * 0.18));
      const maxV = this.hasCustomPeaks ? this.peaksMax[c]! : 0.35 * Math.abs(Math.sin(c * 0.18));
      const top = midY - maxV * (h * 0.44);
      const bottom = midY - minV * (h * 0.44);
      ctx.fillRect(c * colW, top, Math.max(1, colW - 0.5), Math.max(1, bottom - top));
    }

    // Spray zone around Position
    const pos = clamp(this.currentPatch.grainPosition ?? 0.5, 0, 1);
    const spray = clamp(this.currentPatch.grainSpray ?? 0.35, 0, 1);
    const halfSprayW = spray * 0.5 * w;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.14)';
    ctx.fillRect(pos * w - halfSprayW, 0, halfSprayW * 2, h);

    // Active grains in orange
    ctx.fillStyle = '#f97316';
    for (let i = 0; i < this.activeCount; i++) {
      const gx = clamp(this.activePositions[i] ?? 0, 0, 1) * w;
      ctx.fillRect(gx - 1, 4, 2, h - 8);
    }

    // Playhead Position line
    ctx.strokeStyle = '#edf1f7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pos * w, 0);
    ctx.lineTo(pos * w, h);
    ctx.stroke();
  }
}
