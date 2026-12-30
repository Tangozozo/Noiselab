/**
 * Core audio engine and synthesis patch contracts.
 * Zero implementation dependencies.
 */

export const ENGINE_VERSION = 1;

export interface StereoBuffer {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export type SoundFamilyId =
  | 'industrial-machinery'
  | 'electrical-interference'
  | 'mechanical-decay'
  | 'radio-transmission'
  | 'digital-corruption'
  | 'dystopian-atmospheres'
  | 'metallic-resonance'
  | 'synthetic-environments';

export type FilterMode = 'lp' | 'bp' | 'hp';
export type ModulatorMode = 'lorenz' | 'sh' | 'lfo';

export type ModMatrixSource = 'none' | 'lorenzX' | 'lorenzY' | 'sh' | 'lfo' | 'envFollow';
export type ModMatrixTarget =
  | 'none'
  | 'cutoff'
  | 'resonance'
  | 'pitch'
  | 'fmIndex'
  | 'grainPos'
  | 'drive'
  | 'reverbMix';

export interface ModRoute {
  source: ModMatrixSource;
  target: ModMatrixTarget;
  amount: number; // [-1..1]
}

/** High-level musical macros exposed to the user. */
export interface MacroParams {
  /** Base pitch / fundamental frequency in Hz [20..880]. */
  baseFreqHz: number;
  /** Spectral opening / brightness [0..1]. */
  tone: number;
  /** Saturation, crackle, bit-grit [0..1]. */
  grit: number;
  /** Lorenz / S&H / wow-flutter modulation depth [0..1]. */
  chaos: number;
  /** Delay feedback & granular cloud density [0..1]. */
  space: number;
  /** Master output gain [0..1]. */
  masterGain: number;
}

/** Complete bounded DSP patch consumed by the hybrid synthesis engine & AudioWorklet. */
export interface SynthPatch {
  engineVersion: number;
  family: SoundFamilyId;
  seed: string;

  // Sources
  baseFreqHz: number;
  subMix: number;         // [0..1]
  subDetune: number;      // [0..0.1]
  noiseWhiteMix: number;  // [0..1]
  noisePinkMix: number;   // [0..1]
  noiseBrownMix: number;  // [0..1]
  humMix: number;         // [0..1] 50/60Hz mains hum
  humFreqHz: 50 | 60;
  crackleDensity: number; // [0..1]

  // Resonators & Mechanical Impulses
  resonatorMix: number;     // [0..1]
  resonatorDecay: number;   // [0.85..0.996]
  resonatorDamp: number;    // [0.05..0.9]
  resonatorRatios: [number, number, number];
  strikeRateHz: number;     // [0..12]
  strikeIntensity: number;  // [0..1]

  // FM & Ring Mod
  fmMix: number;        // [0..1]
  fmRatio: number;      // [0.25..8]
  fmIndex: number;      // [0..8]
  fmFeedback: number;   // [0..0.85]
  ringMix: number;      // [0..1]
  ringFreqHz: number;   // [5..2000]

  // Micro-granular (optional per family, 8 pre-allocated slots, up to 10s sample)
  grainMix: number;       // [0..1]
  grainSizeMs: number;    // [20..400]
  grainPosition?: number; // [0..1]
  grainSpray?: number;    // [0..1]
  grainDensity?: number;  // [0.1..1]
  grainPitch?: number;    // [0.25..2]
  grainReverse?: boolean;

  // Modulation
  modMode: ModulatorMode;
  modRate: number;      // [0.05..15]
  modDepth: number;     // [0..1]
  wowFlutter: number;   // [0..1]
  modMatrix?: [ModRoute, ModRoute, ModRoute, ModRoute];

  // Filter & Non-linearities
  filterMode: FilterMode;
  cutoffHz: number;     // [25..16000]
  resonanceQ: number;   // [0.5..16]
  drive: number;        // [1..18]
  asymmetry: number;    // [0..0.4]
  bitGrit: number;      // [0..1] (sample-rate reduction blend)

  // Space & Output
  delayTimeMs: number;  // [20..900]
  delayFeedback: number;// [0..0.88]
  delayMix: number;     // [0..1]
  reverbMix?: number;   // [0..1]
  reverbDecay?: number; // [0.2..0.98]
  reverbDamp?: number;  // [0.05..0.95]
  reverbFreeze?: boolean;
  tapeWear?: number;    // [0..1]
  tapeHiss?: number;    // [0..1]
  masterGain: number;   // [0..1]
}

export type AudioPlaybackStatus = 'idle' | 'starting' | 'running' | 'stopped' | 'error';

export interface AudioEngineState {
  status: AudioPlaybackStatus;
  sampleRate: number;
  errorMessage?: string;
}

export interface AudioEnginePort {
  start(patch: SynthPatch): Promise<void>;
  stop(): Promise<void>;
  updatePatch(patch: SynthPatch): void;
  getState(): AudioEngineState;
  getAnalyserNode(): AnalyserNode | null;
  dispose(): Promise<void>;
}
