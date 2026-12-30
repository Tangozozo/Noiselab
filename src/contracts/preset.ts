import type { MacroParams, SynthPatch } from './audio.ts';

export const MAX_PRESET_BYTES = 65_536; // 64 KiB security ceiling
export const PRESET_FORMAT_VERSION = 1;

export type WavSampleFormat = 'pcm16' | 'float32';

export interface PresetSchemaV1 {
  formatVersion: 1;
  name: string;
  createdAt: string;
  macros: MacroParams;
  patch: SynthPatch;
}

export type PresetValidationResult =
  | { ok: true; preset: PresetSchemaV1 }
  | { ok: false; error: string };

export interface ExportOptions {
  patch: SynthPatch;
  durationSec: number;   // [0.5..120]
  sampleRate: 44100 | 48000;
  channels: 1 | 2;
  loopSeamless: boolean;
  crossfadeMs?: number;  // [10..500]
  format?: WavSampleFormat;
}

export interface ExportResult {
  wavBytes: Uint8Array;
  durationSec: number;
  sampleRate: number;
  channels: 1 | 2;
  peakDb: number;
  audioHash: string;
  format?: WavSampleFormat;
}
