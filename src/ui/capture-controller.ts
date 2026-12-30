import type { RenderQualityTier, SynthPatch, WavSampleFormat } from '../contracts/index.ts';
import type { AudioEngine } from '../audio/audio-engine.ts';
import { exportPatchAsync } from '../export/export-client.ts';
import { LiveAudioRecorder } from '../export/live-recorder.ts';
import { LiveVideoRecorder } from '../export/video-recorder.ts';

export interface CaptureControllerDeps {
  audioEngine: AudioEngine;
  getCurrentPatch: () => SynthPatch;
  ensureAudioRunning: () => Promise<void>;
  getCanvas: () => HTMLCanvasElement | null;
  getVisualQuality: () => RenderQualityTier;
  onError: (msg: string) => void;
}

function formatRecTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export class CaptureController {
  private readonly btnExport = document.getElementById('btn-export') as HTMLButtonElement;
  private readonly btnRecWav = document.getElementById('btn-rec-wav') as HTMLButtonElement;
  private readonly btnRecWebm = document.getElementById('btn-rec-webm') as HTMLButtonElement;
  private readonly durationSel = document.getElementById('export-duration') as HTMLSelectElement;
  private readonly srSel = document.getElementById('export-sr') as HTMLSelectElement;
  private readonly chSel = document.getElementById('export-ch') as HTMLSelectElement;
  private readonly formatSel = document.getElementById('export-format') as HTMLSelectElement;
  private readonly loopCheck = document.getElementById('export-loop') as HTMLInputElement;

  private readonly liveAudioRecorder = new LiveAudioRecorder(300, () => {
    void this.stopLiveWavAndDownload();
  });
  private readonly liveVideoRecorder = new LiveVideoRecorder();

  constructor(private readonly deps: CaptureControllerDeps) {
    deps.audioEngine.setRecordChunkListener((left, right) => {
      this.liveAudioRecorder.pushChunk(left, right);
    });
    deps.audioEngine.setRecordDroppedListener((count) => {
      this.liveAudioRecorder.setDroppedSamples(count);
    });

    this.btnExport.addEventListener('click', () => void this.runOfflineExport());
    this.btnRecWav.addEventListener('click', () => void this.toggleRecWav());
    this.btnRecWebm.addEventListener('click', () => void this.toggleRecWebm());
  }

  updateTimers(): void {
    if (this.liveAudioRecorder.isRecording()) {
      this.btnRecWav.textContent = `■ ${formatRecTime(this.liveAudioRecorder.getElapsedSec())} WAV`;
    }
    if (this.liveVideoRecorder.isRecording()) {
      this.btnRecWebm.textContent = `■ ${formatRecTime(this.liveVideoRecorder.getElapsedSec())} WEBM`;
    }
  }

  async stopAllRecordings(): Promise<void> {
    await this.stopLiveWavAndDownload();
    await this.stopLiveWebmAndDownload();
  }

  private async runOfflineExport(): Promise<void> {
    const isLab = document.body.classList.contains('mode-lab');
    this.btnExport.disabled = true;
    this.btnExport.setAttribute('aria-busy', 'true');
    this.btnExport.textContent = 'Export...';
    try {
      const currentPatch = this.deps.getCurrentPatch();
      const format: WavSampleFormat = isLab ? (this.formatSel.value as WavSampleFormat) : 'pcm16';
      const res = await exportPatchAsync({
        patch: currentPatch,
        durationSec: isLab ? Number(this.durationSel.value) : 5,
        sampleRate: isLab ? (Number(this.srSel.value) as 44100 | 48000) : 48000,
        channels: isLab ? (Number(this.chSel.value) as 1 | 2) : 2,
        loopSeamless: isLab ? this.loopCheck.checked : true,
        crossfadeMs: 150,
        format,
      });
      const suffix = format === 'float32' ? '-32f' : '';
      downloadBlob(
        new Blob([res.wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }),
        `noiselab-${currentPatch.family}-${currentPatch.seed}-${res.audioHash}${suffix}.wav`,
      );
    } catch (err) {
      this.deps.onError(err instanceof Error ? err.message : String(err));
    } finally {
      this.btnExport.disabled = false;
      this.btnExport.setAttribute('aria-busy', 'false');
      this.btnExport.textContent = 'Export WAV';
    }
  }

  private async toggleRecWav(): Promise<void> {
    if (this.liveAudioRecorder.isRecording()) {
      await this.stopLiveWavAndDownload();
      return;
    }
    await this.deps.ensureAudioRunning();
    if (this.deps.audioEngine.getState().status !== 'running') return;
    this.liveAudioRecorder.start(this.deps.audioEngine.getState().sampleRate);
    this.deps.audioEngine.setRecording(true);
    this.btnRecWav.classList.add('recording');
    this.btnRecWav.textContent = '■ 00:00 WAV';
  }

  private async toggleRecWebm(): Promise<void> {
    if (this.liveVideoRecorder.isRecording()) {
      await this.stopLiveWebmAndDownload();
      return;
    }
    await this.deps.ensureAudioRunning();
    if (this.deps.audioEngine.getState().status !== 'running') return;
    const canvas = this.deps.getCanvas();
    const audioStream = this.deps.audioEngine.getAudioStream();
    if (!canvas || this.deps.getVisualQuality() === 'off' || !audioStream) {
      this.deps.onError('Capture WebM impossible : activez la visualisation 3D (Qualité != Off).');
      return;
    }
    try {
      this.liveVideoRecorder.start(canvas, audioStream, 30);
      this.btnRecWebm.classList.add('recording');
      this.btnRecWebm.textContent = '■ 00:00 WEBM';
    } catch (err) {
      this.deps.onError(err instanceof Error ? err.message : String(err));
    }
  }

  private async stopLiveWavAndDownload(): Promise<void> {
    if (!this.liveAudioRecorder.isRecording()) return;
    this.deps.audioEngine.setRecording(false);
    await new Promise((resolve) => setTimeout(resolve, 35));
    const isLab = document.body.classList.contains('mode-lab');
    const format: WavSampleFormat = isLab ? (this.formatSel.value as WavSampleFormat) : 'pcm16';
    const res = this.liveAudioRecorder.stop(format);
    this.btnRecWav.classList.remove('recording');
    this.btnRecWav.textContent = '● REC WAV';
    if (res.sampleCount > 0) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const suffix = res.format === 'float32' ? '-32f' : '';
      downloadBlob(
        new Blob([res.wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }),
        `noiselab-live-${stamp}${suffix}.wav`,
      );
    }
    if (res.droppedSamples > 0) {
      const lostSec = (res.droppedSamples / res.sampleRate).toFixed(2);
      this.deps.onError(
        `Attention : ${res.droppedSamples} échantillons perdus (~${lostSec}s) pendant REC WAV (thread principal saturé).`,
      );
    }
  }

  private async stopLiveWebmAndDownload(): Promise<void> {
    if (!this.liveVideoRecorder.isRecording()) return;
    const res = await this.liveVideoRecorder.stop();
    this.btnRecWebm.classList.remove('recording');
    this.btnRecWebm.textContent = '● REC WEBM';
    if (res.blob.size > 0) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      downloadBlob(res.blob, `noiselab-av-${stamp}.webm`);
    }
  }
}
