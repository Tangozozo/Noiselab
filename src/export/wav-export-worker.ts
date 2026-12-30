import type { ExportOptions, ExportResult } from '../contracts/index.ts';
import { exportPatchToWav } from './wav-exporter.ts';

interface WorkerRequest {
  id: number;
  options: ExportOptions;
}

type WorkerResponse =
  | { id: number; ok: true; result: ExportResult }
  | { id: number; ok: false; error: string };

const workerSelf = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

workerSelf.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { id, options } = event.data;
  try {
    const result = exportPatchToWav(options);
    const response: WorkerResponse = { id, ok: true, result };
    workerSelf.postMessage(response, [result.wavBytes.buffer as ArrayBuffer]);
  } catch (err) {
    const response: WorkerResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    workerSelf.postMessage(response);
  }
};
