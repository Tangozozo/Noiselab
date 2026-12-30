import type { ExportOptions, ExportResult } from '../contracts/index.ts';
import { exportPatchToWav } from './wav-exporter.ts';
import WavExportWorker from './wav-export-worker.ts?worker';

type WorkerResponse =
  | { id: number; ok: true; result: ExportResult }
  | { id: number; ok: false; error: string };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<
  number,
  { resolve: (res: ExportResult) => void; reject: (err: Error) => void }
>();

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!worker) {
    worker = new WavExportWorker();
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.ok) entry.resolve(msg.result);
      else entry.reject(new Error(msg.error));
    };
    worker.onerror = (err) => {
      const error = new Error(err.message || 'WAV export worker error');
      for (const [, entry] of pending) {
        entry.reject(error);
      }
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

/**
 * Exports a SynthPatch to WAV asynchronously in a Web Worker when available,
 * keeping the UI thread and 3D render loop completely responsive.
 */
export function exportPatchAsync(options: ExportOptions): Promise<ExportResult> {
  const w = getWorker();
  if (!w) {
    return Promise.resolve(exportPatchToWav(options));
  }

  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, options });
  });
}

export function disposeExportWorker(): void {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  pending.clear();
}
