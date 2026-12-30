import './style.css';
import {
  MAX_PRESET_BYTES,
  type MacroParams,
  type RenderQualityTier,
  type SoundFamilyId,
  type SynthPatch,
} from './contracts/index.ts';
import { AudioEngine } from './audio/audio-engine.ts';
import { AudioFeatureExtractor } from './audio/feature-extractor.ts';
import { ProceduralEngine } from './procedural/procedural-engine.ts';
import { PatchHistory } from './procedural/patch-history.ts';
import { AdvancedPanel } from './ui/advanced-panel.ts';
import { ScopeCanvas } from './ui/scope-canvas.ts';
import {
  ThreeVisualizer,
  type AudioSourceBand,
  type CameraFraming,
  type VisualBehaviorMode,
} from './visualization/three-visualizer.ts';
import {
  deletePresetFromStorage,
  loadSavedPresets,
  savePresetToStorage,
  serializePreset,
  validatePresetJson,
} from './presets/preset-manager.ts';
import { exportPatchAsync } from './export/export-client.ts';
import { clamp } from './prototypes/dsp-utils.ts';

type UiMode = 'direct' | 'lab';
const UI_MODE_KEY = 'noiselab.uiMode';

const btnModeDirect = document.getElementById('btn-mode-direct') as HTMLButtonElement;
const btnModeLab = document.getElementById('btn-mode-lab') as HTMLButtonElement;

const familySelect = document.getElementById('family-select') as HTMLSelectElement;
const seedInput = document.getElementById('seed-input') as HTMLInputElement;
const btnNewSeed = document.getElementById('btn-new-seed') as HTMLButtonElement;
const mutateAmountInput = document.getElementById('mutate-amount') as HTMLInputElement;
const mutateVal = document.getElementById('mutate-val') as HTMLSpanElement;
const btnMutate = document.getElementById('btn-mutate') as HTMLButtonElement;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;

const freqInput = document.getElementById('freq-input') as HTMLInputElement;
const toneInput = document.getElementById('tone-input') as HTMLInputElement;
const gritInput = document.getElementById('grit-input') as HTMLInputElement;
const chaosInput = document.getElementById('chaos-input') as HTMLInputElement;
const spaceInput = document.getElementById('space-input') as HTMLInputElement;
const masterInput = document.getElementById('master-input') as HTMLInputElement;

const lblFreq = document.getElementById('lbl-freq') as HTMLSpanElement;
const lblTone = document.getElementById('lbl-tone') as HTMLSpanElement;
const lblGrit = document.getElementById('lbl-grit') as HTMLSpanElement;
const lblChaos = document.getElementById('lbl-chaos') as HTMLSpanElement;
const lblSpace = document.getElementById('lbl-space') as HTMLSpanElement;
const lblMaster = document.getElementById('lbl-master') as HTMLSpanElement;

const freqVal = document.getElementById('freq-val') as HTMLSpanElement;
const toneVal = document.getElementById('tone-val') as HTMLSpanElement;
const gritVal = document.getElementById('grit-val') as HTMLSpanElement;
const chaosVal = document.getElementById('chaos-val') as HTMLSpanElement;
const spaceVal = document.getElementById('space-val') as HTMLSpanElement;
const masterVal = document.getElementById('master-val') as HTMLSpanElement;

const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnStop = document.getElementById('btn-stop') as HTMLButtonElement;
const btnExport = document.getElementById('btn-export') as HTMLButtonElement;
const statusPill = document.getElementById('status-pill') as HTMLSpanElement;
const engineLed = document.getElementById('engine-led') as HTMLSpanElement;
const rmsMeter = document.getElementById('rms-meter') as HTMLDivElement;
const metricsOut = document.getElementById('metrics-out') as HTMLPreElement;
const advContainer = document.getElementById('advanced-container') as HTMLDivElement;
const visContainer = document.getElementById('vis-container') as HTMLDivElement;
const visProtoSelect = document.getElementById('vis-proto') as HTMLSelectElement;
const visQualitySelect = document.getElementById('vis-quality') as HTMLSelectElement;
const visSensInput = document.getElementById('vis-sens') as HTMLInputElement;
const visDispInput = document.getElementById('vis-disp') as HTMLInputElement;
const visSensVal = document.getElementById('vis-sens-val') as HTMLSpanElement;
const visDispVal = document.getElementById('vis-disp-val') as HTMLSpanElement;
const btnVisDrawer = document.getElementById('btn-vis-drawer') as HTMLButtonElement;
const visDrawer = document.getElementById('vis-drawer') as HTMLDivElement;
const camPanXInput = document.getElementById('cam-pan-x') as HTMLInputElement;
const camPanYInput = document.getElementById('cam-pan-y') as HTMLInputElement;
const camZoomInput = document.getElementById('cam-zoom') as HTMLInputElement;
const camPanXVal = document.getElementById('cam-pan-x-val') as HTMLSpanElement;
const camPanYVal = document.getElementById('cam-pan-y-val') as HTMLSpanElement;
const camZoomVal = document.getElementById('cam-zoom-val') as HTMLSpanElement;
const routeCoreSel = document.getElementById('route-core') as HTMLSelectElement;
const routeStructureSel = document.getElementById('route-structure') as HTMLSelectElement;
const routeGlowSel = document.getElementById('route-glow') as HTMLSelectElement;
const routeDetailSel = document.getElementById('route-detail') as HTMLSelectElement;
const btnResetCam = document.getElementById('btn-reset-cam') as HTMLButtonElement;
const visTelemetry = document.getElementById('vis-telemetry') as HTMLSpanElement;
const scopeCanvas = new ScopeCanvas(document.getElementById('scope-canvas') as HTMLCanvasElement);

// Presets & Advanced Export elements
const presetNameInput = document.getElementById('preset-name') as HTMLInputElement;
const btnPresetSave = document.getElementById('btn-preset-save') as HTMLButtonElement;
const presetListSelect = document.getElementById('preset-list') as HTMLSelectElement;
const btnPresetLoad = document.getElementById('btn-preset-load') as HTMLButtonElement;
const btnPresetDel = document.getElementById('btn-preset-del') as HTMLButtonElement;
const btnPresetExport = document.getElementById('btn-preset-export') as HTMLButtonElement;
const presetImportFile = document.getElementById('preset-import-file') as HTMLInputElement;
const presetStatus = document.getElementById('preset-status') as HTMLParagraphElement;

const exportDurationSel = document.getElementById('export-duration') as HTMLSelectElement;
const exportSrSel = document.getElementById('export-sr') as HTMLSelectElement;
const exportChSel = document.getElementById('export-ch') as HTMLSelectElement;
const exportLoopCheck = document.getElementById('export-loop') as HTMLInputElement;

const procedural = new ProceduralEngine();
const audioEngine = new AudioEngine();
const featureExtractor = new AudioFeatureExtractor();
const syncFramingSliders = (framing: CameraFraming) => {
  camPanXInput.value = String(framing.panX);
  camPanYInput.value = String(framing.panY);
  camZoomInput.value = String(framing.zoom);
  camPanXVal.textContent = framing.panX.toFixed(2);
  camPanYVal.textContent = framing.panY.toFixed(2);
  camZoomVal.textContent = framing.zoom.toFixed(2);
};

const visualizer = new ThreeVisualizer(
  (downgradedTier) => {
    visQualitySelect.value = downgradedTier;
  },
  syncFramingSliders,
);
visualizer.mount(visContainer);

for (const fam of procedural.listFamilies()) {
  const opt = document.createElement('option');
  opt.value = fam.id;
  opt.textContent = `${fam.label} — ${fam.shortDescription}`;
  familySelect.appendChild(opt);
}

let seedCounter = 1;
let variationCounter = 0;
let currentPatch: SynthPatch = procedural.generate({
  family: familySelect.value as SoundFamilyId,
  seed: seedInput.value.trim() || 'noiselab-01',
}).patch;

const history = new PatchHistory(currentPatch, 25);

const advancedPanel = new AdvancedPanel(
  advContainer,
  currentPatch,
  (nextPatch) => {
    currentPatch = nextPatch;
    syncMacroSlidersFromPatch(currentPatch);
    audioEngine.updatePatch(currentPatch);
    if (audioEngine.getState().status !== 'running') {
      updateStatusUI();
    }
  },
  (committedPatch) => {
    history.push(committedPatch);
    updateHistoryButtons();
  },
);

let meterRafId: number | null = null;

function setUiMode(mode: UiMode): void {
  document.body.classList.toggle('mode-direct', mode === 'direct');
  document.body.classList.toggle('mode-lab', mode === 'lab');
  btnModeDirect.classList.toggle('active', mode === 'direct');
  btnModeLab.classList.toggle('active', mode === 'lab');
  btnModeDirect.setAttribute('aria-pressed', String(mode === 'direct'));
  btnModeLab.setAttribute('aria-pressed', String(mode === 'lab'));

  if (mode === 'direct') {
    lblFreq.textContent = 'Hauteur';
    lblTone.textContent = 'Couleur';
    lblGrit.textContent = 'Grain / Sale';
    lblChaos.textContent = 'Chaos';
    lblSpace.textContent = 'Espace';
    lblMaster.textContent = 'Volume';
  } else {
    lblFreq.textContent = 'Base Freq';
    lblTone.textContent = 'Tone (Cutoff / Q)';
    lblGrit.textContent = 'Grit (Sat / Crackle / Bit)';
    lblChaos.textContent = 'Chaos (Lorenz / S&H / Wow)';
    lblSpace.textContent = 'Space (Delay / Granulaire)';
    lblMaster.textContent = 'Master Gain';
  }

  try {
    localStorage.setItem(UI_MODE_KEY, mode);
  } catch {
    // ignore storage restriction
  }
}

function readMacros(): MacroParams {
  return {
    baseFreqHz: Number(freqInput.value),
    tone: Number(toneInput.value),
    grit: Number(gritInput.value),
    chaos: Number(chaosInput.value),
    space: Number(spaceInput.value),
    masterGain: Number(masterInput.value),
  };
}

function syncMacroLabels(): void {
  freqVal.textContent = String(Math.round(Number(freqInput.value)));
  toneVal.textContent = Number(toneInput.value).toFixed(2);
  gritVal.textContent = Number(gritInput.value).toFixed(2);
  chaosVal.textContent = Number(chaosInput.value).toFixed(2);
  spaceVal.textContent = Number(spaceInput.value).toFixed(2);
  masterVal.textContent = Number(masterInput.value).toFixed(2);
}

function syncMacroSlidersFromPatch(patch: SynthPatch): void {
  const isBandFamily =
    patch.family === 'radio-transmission' || patch.family === 'electrical-interference';
  const toneNorm = isBandFamily
    ? (patch.cutoffHz - 220) / 3600
    : (patch.cutoffHz - 90) / 4200;

  freqInput.value = String(Math.round(clamp(patch.baseFreqHz, 24, 440)));
  toneInput.value = clamp(toneNorm, 0, 1).toFixed(2);
  gritInput.value = clamp((patch.drive - 1.2) / 11.5, 0, 1).toFixed(2);
  chaosInput.value = clamp((patch.modDepth - 0.1) / 0.85, 0, 1).toFixed(2);
  spaceInput.value = clamp((patch.delayMix - 0.1) / 0.65, 0, 1).toFixed(2);
  masterInput.value = clamp(patch.masterGain, 0, 1).toFixed(2);
  syncMacroLabels();
}

function updateHistoryButtons(): void {
  btnUndo.disabled = !history.canUndo();
  btnRedo.disabled = !history.canRedo();
}

function applyPatchToUIAndEngine(patch: SynthPatch, pushHistory: boolean): void {
  currentPatch = patch;
  familySelect.value = patch.family;
  seedInput.value = patch.seed;
  visualizer.setFamily(patch.family);
  syncMacroSlidersFromPatch(patch);
  advancedPanel.syncFromPatch(patch);
  audioEngine.updatePatch(patch);
  if (pushHistory) {
    history.push(patch);
  }
  updateHistoryButtons();
  if (audioEngine.getState().status !== 'running') {
    updateStatusUI();
  }
}

function updateStatusUI(liveRms = 0, livePeak = 0): void {
  const state = audioEngine.getState();
  const isRunning = state.status === 'running';
  statusPill.textContent = isRunning ? `RUNNING ${(state.sampleRate / 1000).toFixed(0)} kHz` : state.status.toUpperCase();
  statusPill.classList.toggle('running', isRunning);
  engineLed.classList.toggle('active', isRunning);

  const rmsDb = liveRms > 1e-6 ? 20 * Math.log10(liveRms) : -90;
  const peakDb = livePeak > 1e-6 ? 20 * Math.log10(livePeak) : -90;

  metricsOut.textContent = [
    `Famille : ${currentPatch.family} | Seed: "${currentPatch.seed}"`,
    `Mode    : mod=${currentPatch.modMode} | filter=${currentPatch.filterMode.toUpperCase()} (${currentPatch.cutoffHz.toFixed(0)} Hz, Q=${currentPatch.resonanceQ.toFixed(1)})`,
    `Live    : RMS ${rmsDb.toFixed(1)} dBFS | Peak ${peakDb.toFixed(1)} dBFS | Drive=${currentPatch.drive.toFixed(1)}x | BitGrit=${currentPatch.bitGrit.toFixed(2)} | FM=${currentPatch.fmIndex.toFixed(1)}`,
    state.errorMessage ? `Erreur  : ${state.errorMessage}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function startMeterLoop(): void {
  if (meterRafId !== null) return;
  const tick = () => {
    const state = audioEngine.getState();
    const isPlaying = state.status === 'running';
    const frame = featureExtractor.extract(
      audioEngine.getAnalyserNode(),
      isPlaying,
      state.sampleRate,
    );
    visualizer.updateFeatures(frame);
    const visStats = visualizer.getStats();
    const activeProto = visualizer.getActivePrototypeId().toUpperCase();
    visTelemetry.textContent = `3D [${activeProto} · ${visStats.quality.toUpperCase()}]: ${visStats.fps} FPS (${visStats.frameTimeMs} ms) | ${visStats.drawCalls} calls · ${visStats.triangles} geom | SUB ${frame.subBass.toFixed(2)} · MID ${frame.highMid.toFixed(2)} · AIR ${frame.air.toFixed(2)}`;
    scopeCanvas.drawFromAnalyser(audioEngine.getAnalyserNode(), isPlaying);

    if (isPlaying) {
      rmsMeter.style.width = `${Math.min(100, frame.rms * 220).toFixed(1)}%`;
      updateStatusUI(frame.rms, frame.peak);
      meterRafId = requestAnimationFrame(tick);
    } else {
      rmsMeter.style.width = '0%';
      meterRafId = null;
    }
  };
  meterRafId = requestAnimationFrame(tick);
}

function regenerateFromSeed(resetFreqToFamily = false): void {
  const family = familySelect.value as SoundFamilyId;
  const macros = readMacros();
  if (resetFreqToFamily) {
    const desc = procedural.listFamilies().find((f) => f.id === family);
    if (desc) {
      freqInput.value = String(desc.defaultBaseFreqHz);
      macros.baseFreqHz = desc.defaultBaseFreqHz;
      syncMacroLabels();
    }
  }
  const next = procedural.generate({
    family,
    seed: seedInput.value.trim() || 'noiselab-01',
    macros,
  }).patch;
  applyPatchToUIAndEngine(next, true);
}

function pushMacroChangesLive(): void {
  syncMacroLabels();
  currentPatch = procedural.applyMacros(currentPatch, readMacros());
  advancedPanel.syncFromPatch(currentPatch);
  audioEngine.updatePatch(currentPatch);
  if (audioEngine.getState().status !== 'running') {
    updateStatusUI();
  }
}

function refreshPresetList(selectName?: string): void {
  const presets = loadSavedPresets();
  presetListSelect.innerHTML = '';
  if (presets.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '— Aucun preset enregistré —';
    presetListSelect.appendChild(opt);
    btnPresetLoad.disabled = true;
    btnPresetDel.disabled = true;
    return;
  }
  btnPresetLoad.disabled = false;
  btnPresetDel.disabled = false;
  for (const p of presets) {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = `${p.name} (${p.patch.family})`;
    presetListSelect.appendChild(opt);
  }
  if (selectName) {
    presetListSelect.value = selectName;
  }
}

async function togglePlayback(): Promise<void> {
  const st = audioEngine.getState().status;
  if (st === 'running') {
    btnStop.disabled = true;
    await audioEngine.stop();
    btnStart.disabled = false;
    updateStatusUI();
  } else {
    btnStart.disabled = true;
    try {
      await audioEngine.start(currentPatch);
      btnStop.disabled = false;
      startMeterLoop();
    } catch (err) {
      btnStart.disabled = false;
      updateStatusUI();
      console.error('AudioEngine start error:', err);
    }
  }
}

btnModeDirect.addEventListener('click', () => setUiMode('direct'));
btnModeLab.addEventListener('click', () => setUiMode('lab'));

btnStart.addEventListener('click', () => void togglePlayback());
btnStop.addEventListener('click', () => void togglePlayback());

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space') return;
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
  e.preventDefault();
  void togglePlayback();
});

btnExport.addEventListener('click', async () => {
  const isLab = document.body.classList.contains('mode-lab');
  btnExport.disabled = true;
  btnExport.textContent = 'Exporting...';
  try {
    const res = await exportPatchAsync({
      patch: currentPatch,
      durationSec: isLab ? Number(exportDurationSel.value) : 5,
      sampleRate: isLab ? (Number(exportSrSel.value) as 44100 | 48000) : 48000,
      channels: isLab ? (Number(exportChSel.value) as 1 | 2) : 2,
      loopSeamless: isLab ? exportLoopCheck.checked : true,
      crossfadeMs: 150,
    });

    const blob = new Blob([res.wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `noiselab-${currentPatch.family}-${currentPatch.seed}-${res.audioHash}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  } finally {
    btnExport.disabled = false;
    btnExport.textContent = 'Export WAV';
  }
});

btnPresetSave.addEventListener('click', () => {
  const name = (presetNameInput.value.trim() || `${currentPatch.family}-${currentPatch.seed}`).slice(0, 64);
  const raw = serializePreset(name, readMacros(), currentPatch);
  const check = validatePresetJson(raw);
  if (!check.ok) {
    presetStatus.textContent = check.error;
    return;
  }
  const saved = savePresetToStorage(check.preset);
  if (saved) {
    refreshPresetList(check.preset.name);
    presetStatus.textContent = `Preset "${check.preset.name}" sauvegardé.`;
    presetNameInput.value = '';
  } else {
    presetStatus.textContent = 'Impossible de sauvegarder (stockage local plein).';
  }
});

btnPresetLoad.addEventListener('click', () => {
  const selected = presetListSelect.value;
  if (!selected) return;
  const found = loadSavedPresets().find((p) => p.name === selected);
  if (!found) {
    presetStatus.textContent = 'Preset introuvable.';
    return;
  }
  applyPatchToUIAndEngine(found.patch, true);
  presetStatus.textContent = `Preset "${found.name}" chargé.`;
});

btnPresetDel.addEventListener('click', () => {
  const selected = presetListSelect.value;
  if (!selected) return;
  deletePresetFromStorage(selected);
  refreshPresetList();
  presetStatus.textContent = `Preset "${selected}" supprimé.`;
});

btnPresetExport.addEventListener('click', () => {
  const name = (presetNameInput.value.trim() || `${currentPatch.family}-${currentPatch.seed}`).slice(0, 64);
  const json = serializePreset(name, readMacros(), currentPatch);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^a-z0-9_-]/gi, '_')}.noiselab.json`;
  a.click();
  URL.revokeObjectURL(url);
  presetStatus.textContent = `Fichier .noiselab.json exporté.`;
});

presetImportFile.addEventListener('change', async () => {
  const file = presetImportFile.files?.[0];
  presetImportFile.value = '';
  if (!file) return;
  if (file.size > MAX_PRESET_BYTES) {
    presetStatus.textContent = `Fichier refusé (> ${MAX_PRESET_BYTES} octets).`;
    return;
  }
  const text = await file.text();
  const res = validatePresetJson(text);
  if (!res.ok) {
    presetStatus.textContent = `Import refusé : ${res.error}`;
    return;
  }
  savePresetToStorage(res.preset);
  refreshPresetList(res.preset.name);
  applyPatchToUIAndEngine(res.preset.patch, true);
  presetStatus.textContent = `Preset "${res.preset.name}" importé et activé.`;
});

familySelect.addEventListener('change', () => regenerateFromSeed(true));
seedInput.addEventListener('change', () => regenerateFromSeed(false));

btnNewSeed.addEventListener('click', () => {
  seedCounter++;
  seedInput.value = `noiselab-${String(seedCounter).padStart(2, '0')}`;
  regenerateFromSeed(false);
});

mutateAmountInput.addEventListener('input', () => {
  mutateVal.textContent = mutateAmountInput.value;
});

btnMutate.addEventListener('click', () => {
  variationCounter++;
  const amount = Number(mutateAmountInput.value) / 100;
  const varSeed = `${currentPatch.seed.split('~')[0]}~v${variationCounter}`;
  const generated = procedural.createVariation(currentPatch, amount, varSeed);
  applyPatchToUIAndEngine(generated.patch, true);
});

btnUndo.addEventListener('click', () => {
  const prev = history.undo();
  if (prev) applyPatchToUIAndEngine(prev, false);
});

btnRedo.addEventListener('click', () => {
  const next = history.redo();
  if (next) applyPatchToUIAndEngine(next, false);
});

[freqInput, toneInput, gritInput, chaosInput, spaceInput, masterInput].forEach((el) => {
  el.addEventListener('input', pushMacroChangesLive);
  el.addEventListener('change', () => {
    history.push(currentPatch);
    updateHistoryButtons();
  });
});

const syncVisualConfig = () => {
  visSensVal.textContent = Number(visSensInput.value).toFixed(1);
  visDispVal.textContent = Number(visDispInput.value).toFixed(1);
  visualizer.setConfig({
    mode: visProtoSelect.value as VisualBehaviorMode,
    sensitivity: Number(visSensInput.value),
    displacement: Number(visDispInput.value),
  });
};

visProtoSelect.addEventListener('change', syncVisualConfig);
visSensInput.addEventListener('input', syncVisualConfig);
visDispInput.addEventListener('input', syncVisualConfig);
btnResetCam.addEventListener('click', () => visualizer.resetCamera());

btnVisDrawer.addEventListener('click', () => {
  const nextHidden = !visDrawer.hidden;
  visDrawer.hidden = nextHidden;
  btnVisDrawer.setAttribute('aria-expanded', String(!nextHidden));
});

const pushFramingFromSliders = () => {
  const panX = Number(camPanXInput.value);
  const panY = Number(camPanYInput.value);
  const zoom = Number(camZoomInput.value);
  camPanXVal.textContent = panX.toFixed(2);
  camPanYVal.textContent = panY.toFixed(2);
  camZoomVal.textContent = zoom.toFixed(2);
  visualizer.setCameraFraming({ panX, panY, zoom });
};

[camPanXInput, camPanYInput, camZoomInput].forEach((el) => {
  el.addEventListener('input', pushFramingFromSliders);
});

const pushRoutingFromSelects = () => {
  visualizer.setRouting({
    coreSource: routeCoreSel.value as AudioSourceBand,
    structureSource: routeStructureSel.value as AudioSourceBand,
    glowSource: routeGlowSel.value as AudioSourceBand,
    detailSource: routeDetailSel.value as AudioSourceBand,
  });
};

[routeCoreSel, routeStructureSel, routeGlowSel, routeDetailSel].forEach((el) => {
  el.addEventListener('change', pushRoutingFromSelects);
});

visQualitySelect.addEventListener('change', () => {
  visualizer.setQuality(visQualitySelect.value as RenderQualityTier);
  const st = visualizer.getStats();
  visTelemetry.textContent = `3D (${st.quality.toUpperCase()}): ${st.fps} FPS (${st.frameTimeMs} ms) | SUB 0.00 · MID 0.00 · AIR 0.00`;
});

let initialMode: UiMode = 'direct';
try {
  if (localStorage.getItem(UI_MODE_KEY) === 'lab') initialMode = 'lab';
} catch {
  // ignore
}

setUiMode(initialMode);
refreshPresetList();
syncMacroLabels();
updateHistoryButtons();
updateStatusUI();
