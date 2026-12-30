import type { AudioFeatureFrame, RenderQualityTier, SoundFamilyId } from '../contracts/index.ts';
import type {
  AudioSourceBand,
  CameraFraming,
  ThreeVisualizer,
  VisualBehaviorMode,
  VisualEngineConfig,
  VisualRouting,
} from '../visualization/three-visualizer.ts';

export class VisualControls {
  private visualizer: ThreeVisualizer | null = null;
  private pendingFamily: SoundFamilyId;
  private pendingQuality: RenderQualityTier = 'high';
  private pendingConfig: VisualEngineConfig;
  private pendingRouting: VisualRouting;
  private dragMode: 'orbit' | 'pan' = 'orbit';

  private readonly visContainer = document.getElementById('vis-container') as HTMLDivElement;
  private readonly protoSelect = document.getElementById('vis-proto') as HTMLSelectElement;
  private readonly qualitySelect = document.getElementById('vis-quality') as HTMLSelectElement;
  private readonly sensInput = document.getElementById('vis-sens') as HTMLInputElement;
  private readonly dispInput = document.getElementById('vis-disp') as HTMLInputElement;
  private readonly matInput = document.getElementById('vis-mat') as HTMLInputElement;
  private readonly glitchInput = document.getElementById('vis-glitch') as HTMLInputElement;
  private readonly autoOrbitCheck = document.getElementById('vis-auto-orbit') as HTMLInputElement;
  private readonly sensVal = document.getElementById('vis-sens-val') as HTMLSpanElement;
  private readonly dispVal = document.getElementById('vis-disp-val') as HTMLSpanElement;
  private readonly matVal = document.getElementById('vis-mat-val') as HTMLSpanElement;
  private readonly glitchVal = document.getElementById('vis-glitch-val') as HTMLSpanElement;
  private readonly btnDrawer = document.getElementById('btn-vis-drawer') as HTMLButtonElement;
  private readonly btnCamMode = document.getElementById('btn-cam-mode') as HTMLButtonElement;
  private readonly btnFocus3d = document.getElementById('btn-focus-3d') as HTMLButtonElement;
  private readonly drawer = document.getElementById('vis-drawer') as HTMLDivElement;
  private readonly camPanXInput = document.getElementById('cam-pan-x') as HTMLInputElement;
  private readonly camPanYInput = document.getElementById('cam-pan-y') as HTMLInputElement;
  private readonly camZoomInput = document.getElementById('cam-zoom') as HTMLInputElement;
  private readonly camPanXVal = document.getElementById('cam-pan-x-val') as HTMLSpanElement;
  private readonly camPanYVal = document.getElementById('cam-pan-y-val') as HTMLSpanElement;
  private readonly camZoomVal = document.getElementById('cam-zoom-val') as HTMLSpanElement;
  private readonly routeCoreSel = document.getElementById('route-core') as HTMLSelectElement;
  private readonly routeStructureSel = document.getElementById('route-structure') as HTMLSelectElement;
  private readonly routeGlowSel = document.getElementById('route-glow') as HTMLSelectElement;
  private readonly routeDetailSel = document.getElementById('route-detail') as HTMLSelectElement;
  private readonly btnResetCam = document.getElementById('btn-reset-cam') as HTMLButtonElement;
  private readonly telemetryEl = document.getElementById('vis-telemetry') as HTMLSpanElement;

  constructor(initialFamily: SoundFamilyId) {
    this.pendingFamily = initialFamily;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.autoOrbitCheck.checked = false;
    }
    this.pendingConfig = this.readConfig();
    this.pendingRouting = this.readRouting();
    this.bindEvents();
    void this.mountThreeAsync();
  }

  private async mountThreeAsync(): Promise<void> {
    const { ThreeVisualizer: VisualizerCtor } = await import('../visualization/three-visualizer.ts');
    const vis = new VisualizerCtor(
      (downgradedTier) => {
        this.pendingQuality = downgradedTier;
        this.qualitySelect.value = downgradedTier;
      },
      (framing) => this.syncFramingSliders(framing),
    );
    vis.mount(this.visContainer);
    vis.setFamily(this.pendingFamily);
    vis.setQuality(this.pendingQuality);
    vis.setConfig(this.pendingConfig);
    vis.setRouting(this.pendingRouting);
    vis.setPrimaryDragMode(this.dragMode);
    this.visualizer = vis;
  }

  setFamily(family: SoundFamilyId): void {
    this.pendingFamily = family;
    this.visualizer?.setFamily(family);
  }

  updateTelemetry(frame: AudioFeatureFrame): void {
    if (!this.visualizer) return;
    this.visualizer.updateFeatures(frame);
    const visStats = this.visualizer.getStats();
    const activeProto = this.visualizer.getActivePrototypeId().toUpperCase();
    this.telemetryEl.textContent = `3D [${activeProto} · ${visStats.quality.toUpperCase()}]: ${visStats.fps} FPS | CPU ${visStats.frameTimeMs}ms | ${visStats.drawCalls} calls · ${visStats.triangles} geom | SUB ${frame.subBass.toFixed(2)} · MID ${frame.highMid.toFixed(2)} · AIR ${frame.air.toFixed(2)}`;
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.visualizer?.getCanvas() ?? null;
  }

  getQuality(): RenderQualityTier {
    return this.visualizer?.getStats().quality ?? this.pendingQuality;
  }

  private readConfig(): VisualEngineConfig {
    return {
      mode: this.protoSelect.value as VisualBehaviorMode,
      sensitivity: Number(this.sensInput.value),
      displacement: Number(this.dispInput.value),
      materialIntensity: Number(this.matInput.value),
      glitchIntensity: Number(this.glitchInput.value),
      autoOrbit: this.autoOrbitCheck.checked,
    };
  }

  private readRouting(): VisualRouting {
    return {
      coreSource: this.routeCoreSel.value as AudioSourceBand,
      structureSource: this.routeStructureSel.value as AudioSourceBand,
      glowSource: this.routeGlowSel.value as AudioSourceBand,
      detailSource: this.routeDetailSel.value as AudioSourceBand,
    };
  }

  private syncFramingSliders(framing: CameraFraming): void {
    this.camPanXInput.value = String(framing.panX);
    this.camPanYInput.value = String(framing.panY);
    this.camZoomInput.value = String(framing.zoom);
    this.camPanXVal.textContent = framing.panX.toFixed(2);
    this.camPanYVal.textContent = framing.panY.toFixed(2);
    this.camZoomVal.textContent = framing.zoom.toFixed(2);
  }

  private bindEvents(): void {
    const syncConfig = () => {
      this.sensVal.textContent = Number(this.sensInput.value).toFixed(1);
      this.dispVal.textContent = Number(this.dispInput.value).toFixed(1);
      this.matVal.textContent = Number(this.matInput.value).toFixed(1);
      this.glitchVal.textContent = Number(this.glitchInput.value).toFixed(1);
      this.pendingConfig = this.readConfig();
      this.visualizer?.setConfig(this.pendingConfig);
    };

    this.protoSelect.addEventListener('change', syncConfig);
    this.sensInput.addEventListener('input', syncConfig);
    this.dispInput.addEventListener('input', syncConfig);
    this.matInput.addEventListener('input', syncConfig);
    this.glitchInput.addEventListener('input', syncConfig);
    this.autoOrbitCheck.addEventListener('change', syncConfig);

    this.btnCamMode.addEventListener('click', () => {
      this.dragMode = this.dragMode === 'orbit' ? 'pan' : 'orbit';
      this.visualizer?.setPrimaryDragMode(this.dragMode);
      this.visContainer.classList.toggle('pan-mode', this.dragMode === 'pan');
      this.btnCamMode.textContent = this.dragMode === 'pan' ? 'Souris : Déplacer' : 'Souris : Orbite';
      this.btnCamMode.classList.toggle('accent', this.dragMode === 'pan');
      this.btnCamMode.setAttribute('aria-pressed', String(this.dragMode === 'pan'));
    });

    this.btnFocus3d.addEventListener('click', () => {
      const active = document.body.classList.toggle('focus-3d');
      this.btnFocus3d.classList.toggle('accent', active);
      this.btnFocus3d.setAttribute('aria-pressed', String(active));
    });

    this.btnResetCam.addEventListener('click', () => this.visualizer?.resetCamera());

    this.btnDrawer.addEventListener('click', () => {
      const nextHidden = !this.drawer.hidden;
      this.drawer.hidden = nextHidden;
      this.btnDrawer.setAttribute('aria-expanded', String(!nextHidden));
    });

    const pushFraming = () => {
      const panX = Number(this.camPanXInput.value);
      const panY = Number(this.camPanYInput.value);
      const zoom = Number(this.camZoomInput.value);
      this.camPanXVal.textContent = panX.toFixed(2);
      this.camPanYVal.textContent = panY.toFixed(2);
      this.camZoomVal.textContent = zoom.toFixed(2);
      this.visualizer?.setCameraFraming({ panX, panY, zoom });
    };
    [this.camPanXInput, this.camPanYInput, this.camZoomInput].forEach((el) => {
      el.addEventListener('input', pushFraming);
    });

    const pushRouting = () => {
      this.pendingRouting = this.readRouting();
      this.visualizer?.setRouting(this.pendingRouting);
    };
    [this.routeCoreSel, this.routeStructureSel, this.routeGlowSel, this.routeDetailSel].forEach((el) => {
      el.addEventListener('change', pushRouting);
    });

    this.qualitySelect.addEventListener('change', () => {
      this.pendingQuality = this.qualitySelect.value as RenderQualityTier;
      this.visualizer?.setQuality(this.pendingQuality);
      if (this.visualizer) {
        const st = this.visualizer.getStats();
        this.telemetryEl.textContent = `3D (${st.quality.toUpperCase()}): ${st.fps} FPS | CPU ${st.frameTimeMs}ms | SUB 0.00 · MID 0.00 · AIR 0.00`;
      }
    });
  }
}
