import type * as THREE from 'three';
import type { AudioFeatureFrame, RenderQualityTier } from '../../contracts/index.ts';

export type VisualPrototypeId = 'proto-a' | 'proto-b' | 'proto-c';

export interface VisualPrototype {
  readonly id: VisualPrototypeId;
  readonly label: string;
  mount(scene: THREE.Scene, quality: Exclude<RenderQualityTier, 'off'>): void;
  update(
    frame: AudioFeatureFrame,
    dtSec: number,
    elapsedSec: number,
    familyTint: THREE.Color,
  ): void;
  dispose(scene: THREE.Scene): void;
}
