export interface VideoRecordResult {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

export function pickSupportedWebmMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

export class LiveVideoRecorder {
  private recorder: MediaRecorder | null = null;
  private videoStream: MediaStream | null = null;
  private chunks: Blob[] = [];
  private mimeType = 'video/webm';
  private startedAtMs = 0;
  private recording = false;

  start(canvas: HTMLCanvasElement, audioStream: MediaStream, fps = 30): void {
    if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
      throw new Error('Capture vidéo WebM non supportée par ce navigateur.');
    }

    const mime = pickSupportedWebmMimeType();
    if (!mime) {
      throw new Error('Aucun codec WebM (VP9/VP8 + Opus) disponible sur ce navigateur.');
    }

    this.mimeType = mime;
    this.chunks = [];
    this.videoStream = canvas.captureStream(fps);
    const combined = new MediaStream([
      ...this.videoStream.getVideoTracks(),
      ...audioStream.getAudioTracks(),
    ]);

    this.recorder = new MediaRecorder(combined, {
      mimeType: mime,
      videoBitsPerSecond: 6_000_000,
      audioBitsPerSecond: 192_000,
    });

    this.recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.startedAtMs = performance.now();
    this.recording = true;
    this.recorder.start(250);
  }

  stop(): Promise<VideoRecordResult> {
    return new Promise((resolve) => {
      const rec = this.recorder;
      const elapsedSec = this.getElapsedSec();
      this.recording = false;

      if (!rec || rec.state === 'inactive') {
        this.stopVideoTracks();
        const blob = new Blob(this.chunks, { type: this.mimeType });
        this.chunks = [];
        this.recorder = null;
        resolve({ blob, mimeType: this.mimeType, durationSec: elapsedSec });
        return;
      }

      rec.onstop = () => {
        this.stopVideoTracks();
        const blob = new Blob(this.chunks, { type: this.mimeType });
        this.chunks = [];
        this.recorder = null;
        resolve({ blob, mimeType: this.mimeType, durationSec: elapsedSec });
      };
      rec.stop();
    });
  }

  private stopVideoTracks(): void {
    if (!this.videoStream) return;
    for (const track of this.videoStream.getVideoTracks()) {
      track.stop();
    }
    this.videoStream = null;
  }

  isRecording(): boolean {
    return this.recording;
  }

  getElapsedSec(): number {
    if (!this.recording || this.startedAtMs === 0) return 0;
    return Math.max(0, (performance.now() - this.startedAtMs) / 1000);
  }
}
