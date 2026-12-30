export class MicSampleCapturer {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAtMs = 0;
  private autoStopTimer: number | null = null;
  private recording = false;

  async start(maxSec = 10, onAutoStop?: () => void): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Capture microphone non supportée par ce navigateur.');
    }

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = (ev: BlobEvent) => {
      if (ev.data && ev.data.size > 0) this.chunks.push(ev.data);
    };
    this.startedAtMs = performance.now();
    this.recording = true;
    this.recorder.start(150);

    this.autoStopTimer = window.setTimeout(() => {
      if (this.recording) onAutoStop?.();
    }, maxSec * 1000);
  }

  stop(): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      if (this.autoStopTimer !== null) {
        window.clearTimeout(this.autoStopTimer);
        this.autoStopTimer = null;
      }
      const rec = this.recorder;
      this.recording = false;

      const cleanup = () => {
        if (this.stream) {
          for (const t of this.stream.getTracks()) t.stop();
          this.stream = null;
        }
        this.recorder = null;
      };

      if (!rec || rec.state === 'inactive') {
        const blob = new Blob(this.chunks);
        this.chunks = [];
        cleanup();
        blob.arrayBuffer().then(resolve, reject);
        return;
      }

      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: rec.mimeType || 'audio/webm' });
        this.chunks = [];
        cleanup();
        blob.arrayBuffer().then(resolve, reject);
      };
      rec.stop();
    });
  }

  isRecording(): boolean {
    return this.recording;
  }

  getElapsedSec(): number {
    if (!this.recording || this.startedAtMs === 0) return 0;
    return Math.max(0, (performance.now() - this.startedAtMs) / 1000);
  }
}
