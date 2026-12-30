/**
 * Dual-mode 2D telemetry display (WAVE time-domain oscilloscope / SPEC log-frequency 20 Hz - 16 kHz).
 * Buffers align dynamically with AnalyserNode.fftSize / frequencyBinCount (zero per-frame allocation).
 */
export type ScopeMode = 'wave' | 'spec';

export class ScopeCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private timeBuf = new Float32Array(2048);
  private freqDb = new Float32Array(1024);
  private mode: ScopeMode = 'wave';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.canvas.style.cursor = 'pointer';
    this.canvas.title = 'Cliquer pour basculer WAVE / SPEC (20 Hz – 16 kHz)';
    this.canvas.addEventListener('click', () => this.toggleMode());
    this.canvas.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.toggleMode();
      }
    });
    this.drawIdle();
  }

  toggleMode(): void {
    this.mode = this.mode === 'wave' ? 'spec' : 'wave';
    this.canvas.setAttribute('aria-pressed', String(this.mode === 'spec'));
  }

  getMode(): ScopeMode {
    return this.mode;
  }

  drawIdle(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.fillStyle = '#07080a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#1d222b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    this.drawModeBadge(ctx);
  }

  private drawModeBadge(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = '#8e98a8';
    ctx.font = '9px monospace';
    ctx.fillText(this.mode === 'spec' ? 'SPEC LOG ⇄' : 'WAVE ⇄', 4, 10);
  }

  drawFromAnalyser(analyser: AnalyserNode | null, isPlaying: boolean): void {
    if (!analyser || !isPlaying) {
      this.drawIdle();
      return;
    }
    const ctx = this.ctx;
    if (!ctx) return;

    if (this.timeBuf.length !== analyser.fftSize) {
      this.timeBuf = new Float32Array(analyser.fftSize);
    }
    if (this.freqDb.length !== analyser.frequencyBinCount) {
      this.freqDb = new Float32Array(analyser.frequencyBinCount);
    }

    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#07080a';
    ctx.fillRect(0, 0, w, h);

    if (this.mode === 'wave') {
      analyser.getFloatTimeDomainData(this.timeBuf);
      ctx.strokeStyle = '#1b2029';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.5);
      ctx.lineTo(w, h * 0.5);
      ctx.stroke();

      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      // Downsample cleanly to canvas pixel width
      const stride = Math.max(1, Math.floor(this.timeBuf.length / w));
      const count = Math.floor(this.timeBuf.length / stride);
      const stepX = w / Math.max(1, count - 1);
      for (let i = 0; i < count; i++) {
        const s = this.timeBuf[i * stride] ?? 0;
        const x = i * stepX;
        const y = (0.5 - s * 0.44) * h;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    } else {
      analyser.getFloatFrequencyData(this.freqDb);
      const sr = analyser.context.sampleRate || 48000;
      const nyquist = sr * 0.5;
      const binHz = nyquist / this.freqDb.length;
      const bars = 64;
      const barW = w / bars;
      const fMin = 20;
      const fMax = Math.min(16000, nyquist);
      const logRatio = Math.log(fMax / fMin);

      ctx.fillStyle = '#f97316';
      for (let b = 0; b < bars; b++) {
        const f0 = fMin * Math.exp((b / bars) * logRatio);
        const f1 = fMin * Math.exp(((b + 1) / bars) * logRatio);
        const k0 = Math.max(1, Math.floor(f0 / binHz));
        const k1 = Math.min(this.freqDb.length - 1, Math.max(k0, Math.ceil(f1 / binHz)));

        let peakDb = -100;
        for (let k = k0; k <= k1; k++) {
          const db = this.freqDb[k] ?? -100;
          if (Number.isFinite(db) && db > peakDb) peakDb = db;
        }
        const norm = Math.max(0, Math.min(1, (peakDb + 90) / 84));
        const barH = Math.max(1, norm * (h - 4));
        ctx.fillRect(b * barW, h - barH, Math.max(1, barW - 1), barH);
      }
    }

    this.drawModeBadge(ctx);
  }
}
