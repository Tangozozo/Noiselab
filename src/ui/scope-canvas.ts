/**
 * Lightweight 2D oscilloscope drawing real time-domain waveform from AnalyserNode.
 * Zero allocations in draw().
 */
export class ScopeCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly buf = new Float32Array(512);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.drawIdle();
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
  }

  drawFromAnalyser(analyser: AnalyserNode | null, isPlaying: boolean): void {
    if (!analyser || !isPlaying) {
      this.drawIdle();
      return;
    }
    const ctx = this.ctx;
    if (!ctx) return;

    analyser.getFloatTimeDomainData(this.buf);
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#07080a';
    ctx.fillRect(0, 0, w, h);

    // Subtle center reticle
    ctx.strokeStyle = '#1b2029';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();

    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const step = w / (this.buf.length - 1);
    for (let i = 0; i < this.buf.length; i++) {
      const s = this.buf[i] ?? 0;
      const x = i * step;
      const y = (0.5 - s * 0.44) * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
