import type * as THREE from 'three';
import type { AudioFeatureFrame, RenderQualityTier } from '../../contracts/index.ts';

export type VisualPrototypeId = 'proto-a' | 'proto-b' | 'proto-c';

export interface VisualRenderParams {
  materialIntensity: number; // [0.2..2.0]
  glitchIntensity: number;   // [0.0..2.0]
}

export interface VisualPrototype {
  readonly id: VisualPrototypeId;
  readonly label: string;
  mount(scene: THREE.Scene, quality: Exclude<RenderQualityTier, 'off'>): void;
  update(
    frame: AudioFeatureFrame,
    dtSec: number,
    elapsedSec: number,
    familyTint: THREE.Color,
    renderParams?: VisualRenderParams,
  ): void;
  dispose(scene: THREE.Scene): void;
}
