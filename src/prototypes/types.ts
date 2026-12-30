export interface PrototypeParams {
  seed: string | number;
  durationSec: number;
  sampleRate: number;
  baseFreqHz: number;
  grit: number;       // 0..1
  modulation: number; // 0..1
  cutoffNorm: number; // 0..1
}

export interface StereoBuffer {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export type PrototypeId = 'proto-a' | 'proto-b' | 'proto-c';

export const DEFAULT_PROTO_PARAMS: PrototypeParams = {
  seed: 'noiselab-01',
  durationSec: 5,
  sampleRate: 48000,
  baseFreqHz: 55,
  grit: 0.55,
  modulation: 0.45,
  cutoffNorm: 0.45,
};
