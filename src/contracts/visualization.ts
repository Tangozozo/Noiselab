/**
 * Audio-to-Visual synchronization contract.
 * Keeps Three.js / GLSL decoupled from Web Audio internals.
 */

export type RenderQualityTier = 'ultra' | 'high' | 'medium' | 'low' | 'off';

export interface AudioFeatureFrame {
  timestampMs: number;
  rms: number;          // [0..1]
  peak: number;         // [0..1]
  subBass: number;      // [0..1] ~20-120 Hz
  lowMid: number;       // [0..1] ~120-500 Hz
  highMid: number;      // [0..1] ~500-3000 Hz
  air: number;          // [0..1] ~3000-14000 Hz
  centroidNorm: number; // [0..1]
  transient: number;    // [0..1] positive energy delta
  isPlaying: boolean;
}

export interface VisualizationStats {
  fps: number;
  frameTimeMs: number;
  quality: RenderQualityTier;
  drawCalls: number;
  triangles: number;
}

export interface VisualizationEnginePort {
  mount(container: HTMLElement): void;
  updateFeatures(frame: AudioFeatureFrame): void;
  setQuality(tier: RenderQualityTier): void;
  getStats(): VisualizationStats;
  dispose(): void;
}
