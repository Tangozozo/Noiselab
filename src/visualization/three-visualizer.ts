import * as THREE from 'three';
import type {
  AudioFeatureFrame,
  RenderQualityTier,
  SoundFamilyId,
  VisualizationEnginePort,
  VisualizationStats,
} from '../contracts/index.ts';
import type {
  VisualPrototype,
  VisualPrototypeId,
  VisualRenderParams,
} from './prototypes/visual-prototype.ts';
import { IndustrialResonancePrototype } from './prototypes/proto-a-industrial-resonance.ts';
import { DigitalCorruptionPrototype } from './prototypes/proto-b-digital-corruption.ts';
import { SonicMatterPrototype } from './prototypes/proto-c-sonic-matter.ts';
import { clamp } from '../core/dsp-utils.ts';

export type VisualBehaviorMode = 'auto' | VisualPrototypeId;
export type AudioSourceBand = 'subBass' | 'lowMid' | 'highMid' | 'air' | 'transient' | 'rms' | 'off';

export interface VisualRouting {
  coreSource: AudioSourceBand;      // Drives vertex displacement / main wave (subBass slot)
  structureSource: AudioSourceBand; // Drives rings / shear / secondary wave (lowMid slot)
  glowSource: AudioSourceBand;      // Drives transient bursts / glitch triggers (transient slot)
  detailSource: AudioSourceBand;    // Drives chrome edges / micro-vibrations / particles (air & highMid)
}

export interface CameraFraming {
  panX: number; // [-2..2]
  panY: number; // [-2..2]
  zoom: number; // [1.8..8.0]
}

export interface VisualEngineConfig {
  mode: VisualBehaviorMode;
  sensitivity: number;       // [0.2..2.5]
  displacement: number;      // [0.2..2.0]
  materialIntensity: number; // [0.2..2.0]
  glitchIntensity: number;   // [0.0..2.0]
  autoOrbit: boolean;
}

export const DEFAULT_VISUAL_ROUTING: VisualRouting = {
  coreSource: 'subBass',
  structureSource: 'lowMid',
  glowSource: 'transient',
  detailSource: 'air',
};

function pickBand(frame: AudioFeatureFrame, source: AudioSourceBand): number {
  switch (source) {
    case 'subBass':
      return frame.subBass;
    case 'lowMid':
      return frame.lowMid;
    case 'highMid':
      return frame.highMid;
    case 'air':
      return frame.air;
    case 'transient':
      return frame.transient;
    case 'rms':
      return frame.rms;
    case 'off':
      return 0;
  }
}

/**
 * Remaps AudioFeatureFrame bands into shader slots according to user routing,
 * sensitivity, and displacement scaling (zero allocations when target is provided).
 */
export function applyVisualRouting(
  frame: AudioFeatureFrame,
  routing: VisualRouting,
  sensitivity: number,
  displacement: number,
  target: AudioFeatureFrame = { ...frame },
): AudioFeatureFrame {
  const sens = clamp(sensitivity, 0.2, 2.5);
  const disp = clamp(displacement, 0.2, 2.0);
  const detailVal = clamp(pickBand(frame, routing.detailSource) * sens, 0, 1.5);

  target.timestampMs = frame.timestampMs;
  target.rms = clamp(frame.rms * sens, 0, 1.5);
  target.peak = frame.peak;
  target.subBass = clamp(pickBand(frame, routing.coreSource) * sens * disp, 0, 1.6);
  target.lowMid = clamp(pickBand(frame, routing.structureSource) * sens * disp, 0, 1.6);
  target.transient = clamp(pickBand(frame, routing.glowSource) * sens * disp, 0, 1.5);
  target.highMid = detailVal;
  target.air = detailVal;
  target.centroidNorm = frame.centroidNorm;
  target.isPlaying = frame.isPlaying;
  return target;
}

const TIER_DPR: Record<Exclude<RenderQualityTier, 'off'>, number> = {
  ultra: 2,
  high: 1.5,
  medium: 1.25,
  low: 1,
};

const FAMILY_TINTS: Record<SoundFamilyId, number> = {
  'industrial-machinery': 0xf97316,
  'electrical-interference': 0x38bdf8,
  'mechanical-decay': 0xd97706,
  'radio-transmission': 0xa3e635,
  'digital-corruption': 0xf43f5e,
  'dystopian-atmospheres': 0x94a3b8,
  'metallic-resonance': 0xcbd5e1,
  'synthetic-environments': 0x2dd4bf,
};

const FAMILY_TO_PROTO: Record<SoundFamilyId, VisualPrototypeId> = {
  'industrial-machinery': 'proto-a',
  'metallic-resonance': 'proto-a',
  'mechanical-decay': 'proto-a',
  'digital-corruption': 'proto-b',
  'electrical-interference': 'proto-b',
  'radio-transmission': 'proto-b',
  'dystopian-atmospheres': 'proto-c',
  'synthetic-environments': 'proto-c',
};

function createPrototype(id: VisualPrototypeId): VisualPrototype {
  switch (id) {
    case 'proto-a':
      return new IndustrialResonancePrototype();
    case 'proto-b':
      return new DigitalCorruptionPrototype();
    case 'proto-c':
      return new SonicMatterPrototype();
  }
}

export class ThreeVisualizer implements VisualizationEnginePort {
  private container: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private activeProtoId: VisualPrototypeId = 'proto-a';
  private activeProto: VisualPrototype | null = null;
  private currentFamily: SoundFamilyId = 'industrial-machinery';
  private familyTint = new THREE.Color(0xf97316);

  private config: VisualEngineConfig = {
    mode: 'auto',
    sensitivity: 1.0,
    displacement: 1.0,
    materialIntensity: 1.0,
    glitchIntensity: 0.5,
    autoOrbit: true,
  };
  private readonly renderParams: VisualRenderParams = {
    materialIntensity: 1.0,
    glitchIntensity: 0.5,
  };
  private routing: VisualRouting = { ...DEFAULT_VISUAL_ROUTING };

  // Interactive orbit + pan camera state
  private camAzimuth = 0;
  private camElevation = 0.08;
  private camDistance = 3.6;
  private camTargetX = 0;
  private camTargetY = 0;
  private camTargetZ = 0;
  private primaryDragMode: 'orbit' | 'pan' = 'orbit';
  private dragMode: 'none' | 'orbit' | 'pan' = 'none';
  private lastPointerX = 0;
  private lastPointerY = 0;
  private onFramingChange?: (framing: CameraFraming) => void;

  private quality: RenderQualityTier = 'high';
  private onQualityAutoDowngrade?: (next: RenderQualityTier) => void;
  private webglFailed = false;

  private smoothedFrame: AudioFeatureFrame = {
    timestampMs: 0,
    rms: 0,
    peak: 0,
    subBass: 0,
    lowMid: 0,
    highMid: 0,
    air: 0,
    centroidNorm: 0,
    transient: 0,
    isPlaying: false,
  };
  private scaledFrame: AudioFeatureFrame = { ...this.smoothedFrame };
  private latestFrame: AudioFeatureFrame = { ...this.smoothedFrame };

  private lastTickMs = 0;
  private fps = 0;
  private frameTimeMs = 0;
  private drawCalls = 0;
  private triangles = 0;
  private warmupFrames = 30;
  private slowFrameAcc = 0;
  private slowFrameCount = 0;
  private elapsedSec = 0;

  constructor(
    onQualityAutoDowngrade?: (next: RenderQualityTier) => void,
    onFramingChange?: (framing: CameraFraming) => void,
  ) {
    this.onQualityAutoDowngrade = onQualityAutoDowngrade;
    this.onFramingChange = onFramingChange;
  }

  mount(container: HTMLElement): void {
    this.container = container;
    try {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;

      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIER_DPR.high));
      renderer.setSize(w, h);
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x07080a);

      const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 50);
      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.applyCameraTransform();

      this.bindCameraControls(renderer.domElement);
      this.mountActivePrototype();

      this.resizeObserver = new ResizeObserver(() => {
        if (!this.container || !this.renderer || !this.camera) return;
        const cw = Math.max(1, this.container.clientWidth);
        const ch = Math.max(1, this.container.clientHeight);
        this.camera.aspect = cw / ch;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(cw, ch);
      });
      this.resizeObserver.observe(container);

      this.warmupFrames = 30;
      this.lastTickMs = performance.now();
      this.renderer.setAnimationLoop(this.renderFrame);
    } catch {
      this.webglFailed = true;
      container.innerHTML =
        '<div class="vis-fallback">WebGL indisponible — moteur audio actif sans rendu 3D.</div>';
    }
  }

  private bindCameraControls(el: HTMLElement): void {
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      this.dragMode =
        e.button === 2 || e.shiftKey || this.primaryDragMode === 'pan' ? 'pan' : 'orbit';
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      el.setPointerCapture(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (this.dragMode === 'none') return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (this.dragMode === 'pan') {
        const panScale = 0.0022 * this.camDistance;
        const rightX = Math.cos(this.camAzimuth);
        const rightZ = -Math.sin(this.camAzimuth);
        this.camTargetX = clamp(this.camTargetX - dx * panScale * rightX, -2.0, 2.0);
        this.camTargetZ = clamp(this.camTargetZ - dx * panScale * rightZ, -2.0, 2.0);
        this.camTargetY = clamp(this.camTargetY + dy * panScale, -2.0, 2.0);
        this.onFramingChange?.(this.getCameraFraming());
      } else {
        this.camAzimuth -= dx * 0.0075;
        this.camElevation = clamp(this.camElevation + dy * 0.0075, -1.25, 1.25);
      }
      this.applyCameraTransform();
    });

    const endDrag = () => {
      this.dragMode = 'none';
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener('dblclick', () => {
      this.resetCamera();
    });

    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.camDistance = clamp(this.camDistance + e.deltaY * 0.0025, 1.8, 8.0);
        this.applyCameraTransform();
        this.onFramingChange?.(this.getCameraFraming());
      },
      { passive: false },
    );
  }

  private applyCameraTransform(): void {
    if (!this.camera) return;
    const cosEl = Math.cos(this.camElevation);
    this.camera.position.set(
      this.camTargetX + Math.sin(this.camAzimuth) * cosEl * this.camDistance,
      this.camTargetY + Math.sin(this.camElevation) * this.camDistance,
      this.camTargetZ + Math.cos(this.camAzimuth) * cosEl * this.camDistance,
    );
    this.camera.lookAt(this.camTargetX, this.camTargetY, this.camTargetZ);
  }

  setPrimaryDragMode(mode: 'orbit' | 'pan'): void {
    this.primaryDragMode = mode;
  }

  setCameraFraming(partial: Partial<CameraFraming>): void {
    if (partial.panX !== undefined) this.camTargetX = clamp(partial.panX, -2.0, 2.0);
    if (partial.panY !== undefined) this.camTargetY = clamp(partial.panY, -2.0, 2.0);
    if (partial.zoom !== undefined) this.camDistance = clamp(partial.zoom, 1.8, 8.0);
    this.applyCameraTransform();
  }

  getCameraFraming(): CameraFraming {
    return {
      panX: Number(this.camTargetX.toFixed(2)),
      panY: Number(this.camTargetY.toFixed(2)),
      zoom: Number(this.camDistance.toFixed(2)),
    };
  }

  resetCamera(): void {
    this.camAzimuth = 0;
    this.camElevation = 0.08;
    this.camDistance = 3.6;
    this.camTargetX = 0;
    this.camTargetY = 0;
    this.camTargetZ = 0;
    this.applyCameraTransform();
    this.onFramingChange?.(this.getCameraFraming());
  }

  setRouting(partial: Partial<VisualRouting>): void {
    this.routing = { ...this.routing, ...partial };
  }

  getRouting(): VisualRouting {
    return { ...this.routing };
  }

  private mountActivePrototype(): void {
    if (!this.scene || this.quality === 'off') return;
    if (this.activeProto) {
      this.activeProto.dispose(this.scene);
    }
    this.activeProto = createPrototype(this.activeProtoId);
    this.activeProto.mount(this.scene, this.quality);
    this.warmupFrames = 30;
    this.slowFrameAcc = 0;
    this.slowFrameCount = 0;
  }

  setConfig(partial: Partial<VisualEngineConfig>): void {
    this.config = {
      mode: partial.mode ?? this.config.mode,
      sensitivity: clamp(partial.sensitivity ?? this.config.sensitivity, 0.2, 2.5),
      displacement: clamp(partial.displacement ?? this.config.displacement, 0.2, 2.0),
      materialIntensity: clamp(partial.materialIntensity ?? this.config.materialIntensity, 0.2, 2.0),
      glitchIntensity: clamp(partial.glitchIntensity ?? this.config.glitchIntensity, 0.0, 2.0),
      autoOrbit: partial.autoOrbit ?? this.config.autoOrbit,
    };
    this.renderParams.materialIntensity = this.config.materialIntensity;
    this.renderParams.glitchIntensity = this.config.glitchIntensity;
    const desiredProto =
      this.config.mode === 'auto' ? FAMILY_TO_PROTO[this.currentFamily] : this.config.mode;
    if (desiredProto !== this.activeProtoId) {
      this.activeProtoId = desiredProto;
      this.mountActivePrototype();
    }
  }

  setFamily(family: SoundFamilyId): void {
    this.currentFamily = family;
    this.familyTint.setHex(FAMILY_TINTS[family] ?? 0xf97316);
    if (this.config.mode === 'auto') {
      const desiredProto = FAMILY_TO_PROTO[family];
      if (desiredProto !== this.activeProtoId) {
        this.activeProtoId = desiredProto;
        this.mountActivePrototype();
      }
    }
  }

  getActivePrototypeId(): VisualPrototypeId {
    return this.activeProtoId;
  }

  private readonly renderFrame = (): void => {
    if (this.quality === 'off' || !this.renderer || !this.scene || !this.camera) return;

    const now = performance.now();
    const dtMs = Math.max(0.1, now - this.lastTickMs);
    this.lastTickMs = now;
    const dtSec = Math.min(0.1, dtMs / 1000);
    this.elapsedSec += dtSec;

    const tStart = performance.now();

    const f = this.latestFrame;
    const s = this.smoothedFrame;
    s.rms += (f.rms - s.rms) * 0.25;
    s.peak = f.peak;
    s.subBass += (f.subBass - s.subBass) * 0.25;
    s.lowMid += (f.lowMid - s.lowMid) * 0.25;
    s.highMid += (f.highMid - s.highMid) * 0.25;
    s.air += (f.air - s.air) * 0.25;
    s.centroidNorm += (f.centroidNorm - s.centroidNorm) * 0.18;
    s.transient = Math.max(f.transient, s.transient * 0.85);
    s.isPlaying = f.isPlaying;

    applyVisualRouting(
      s,
      this.routing,
      this.config.sensitivity,
      this.config.displacement,
      this.scaledFrame,
    );

    if (this.config.autoOrbit && this.dragMode === 'none') {
      this.camAzimuth += 0.14 * dtSec;
      this.applyCameraTransform();
    }

    this.activeProto?.update(
      this.scaledFrame,
      dtSec,
      this.elapsedSec,
      this.familyTint,
      this.renderParams,
    );
    this.renderer.render(this.scene, this.camera);

    this.frameTimeMs = performance.now() - tStart;
    this.fps = this.fps * 0.9 + (1000 / dtMs) * 0.1;
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles + this.renderer.info.render.points;

    if (this.warmupFrames > 0) {
      this.warmupFrames--;
      return;
    }

    this.slowFrameAcc += dtMs;
    this.slowFrameCount++;
    if (this.slowFrameCount >= 60) {
      const avgDt = this.slowFrameAcc / this.slowFrameCount;
      this.slowFrameAcc = 0;
      this.slowFrameCount = 0;
      if (avgDt > 34) {
        if (this.quality === 'ultra') {
          this.setQuality('high');
          this.onQualityAutoDowngrade?.('high');
        } else if (this.quality === 'high') {
          this.setQuality('medium');
          this.onQualityAutoDowngrade?.('medium');
        } else if (this.quality === 'medium') {
          this.setQuality('low');
          this.onQualityAutoDowngrade?.('low');
        }
      }
    }
  };

  updateFeatures(frame: AudioFeatureFrame): void {
    this.latestFrame = frame;
  }

  setQuality(tier: RenderQualityTier): void {
    if (tier === this.quality) return;
    this.quality = tier;
    this.warmupFrames = 30;
    this.slowFrameAcc = 0;
    this.slowFrameCount = 0;

    if (this.webglFailed || !this.renderer) return;

    if (tier === 'off') {
      this.renderer.setAnimationLoop(null);
      this.renderer.domElement.style.display = 'none';
      this.fps = 0;
      this.frameTimeMs = 0;
      this.drawCalls = 0;
      this.triangles = 0;
      return;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, TIER_DPR[tier]));
    this.mountActivePrototype();
    this.lastTickMs = performance.now();
    this.renderer.setAnimationLoop(this.renderFrame);
  }

  getStats(): VisualizationStats {
    return {
      fps: Math.round(this.fps),
      frameTimeMs: Number(this.frameTimeMs.toFixed(2)),
      quality: this.quality,
      drawCalls: this.drawCalls,
      triangles: this.triangles,
    };
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.renderer?.domElement ?? null;
  }

  dispose(): void {
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    if (this.scene && this.activeProto) {
      this.activeProto.dispose(this.scene);
      this.activeProto = null;
    }
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      this.renderer.dispose();
    }
    this.renderer = null;
    this.scene = null;
    this.camera = null;
  }
}
