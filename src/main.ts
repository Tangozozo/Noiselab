import './style.css';
import {
  MAX_PRESET_BYTES,
  type MacroParams,
  type RenderQualityTier,
  type SoundFamilyId,
  type SynthPatch,
  type WavSampleFormat,
} from './contracts/index.ts';
import { AudioEngine } from './audio/audio-engine.ts';
import { AudioFeatureExtractor } from './audio/feature-extractor.ts';
import { ProceduralEngine } from './procedural/procedural-engine.ts';
import { morphPatches } from './procedural/patch-morph.ts';
import { PatchController } from './ui/patch-controller.ts';
import { MidiKeyboardController, type MacroKey } from './ui/midi-keyboard.ts';
import { AdvancedPanel } from './ui/advanced-panel.ts';
import { LayoutManager } from './ui/layout-manager.ts';
import { RotaryKnob } from './ui/rotary-knob.ts';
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
import {
  FACTORY_PRESETS,
  getFactoryPreset,
  isFactoryPresetName,
} from './presets/factory-presets.ts';
import { exportPatchAsync } from './export/export-client.ts';
import { LiveAudioRecorder } from './export/live-recorder.ts';
import { LiveVideoRecorder } from './export/video-recorder.ts';
import { decodeShareHash, encodeShareHash } from './presets/url-share.ts';
import { clamp } from './core/dsp-utils.ts';

type UiMode = 'direct' | 'lab';
const UI_MODE_KEY = 'noiselab.uiMode';

const btnModeDirect = document.getElementById('btn-mode-direct') as HTMLButtonElement;
const btnModeLab = document.getElementById('btn-mode-lab') as HTMLButtonElement;

const familySelect = document.getElementById('family-select') as HTMLSelectElement;
const factoryQuickSelect = document.getElementById('factory-quick-select') as HTMLSelectElement;
const seedInput = document.getElementById('seed-input') as HTMLInputElement;
const btnNewSeed = document.getElementById('btn-new-seed') as HTMLButtonElement;
const mutateAmountInput = document.getElementById('mutate-amount') as HTMLInputElement;
const mutateVal = document.getElementById('mutate-val') as HTMLSpanElement;
const btnMutate = document.getElementById('btn-mutate') as HTMLButtonElement;
const btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
const btnRedo = document.getElementById('btn-redo') as HTMLButtonElement;
const btnRandomPreset = document.getElementById('btn-random-preset') as HTMLButtonElement;
const knobsGrid = document.getElementById('knobs-grid') as HTMLDivElement;

const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnStop = document.getElementById('btn-stop') as HTMLButtonElement;
const btnFreeze = document.getElementById('btn-freeze') as HTMLButtonElement;
const btnKbdPlay = document.getElementById('btn-kbd-play') as HTMLButtonElement;
const btnMidiConnect = document.getElementById('btn-midi-connect') as HTMLButtonElement;
const btnExport = document.getElementById('btn-export') as HTMLButtonElement;
const btnRecWav = document.getElementById('btn-rec-wav') as HTMLButtonElement;
const btnRecWebm = document.getElementById('btn-rec-webm') as HTMLButtonElement;
const btnShareUrl = document.getElementById('btn-share-url') as HTMLButtonElement;
const btnResetLayout = document.getElementById('btn-reset-layout') as HTMLButtonElement;
const btnMorphA = document.getElementById('btn-morph-a') as HTMLButtonElement;
const btnMorphB = document.getElementById('btn-morph-b') as HTMLButtonElement;
const morphSlider = document.getElementById('morph-slider') as HTMLInputElement;
const morphVal = document.getElementById('morph-val') as HTMLSpanElement;

const layoutManager = new LayoutManager(
  document.getElementById('cockpit') as HTMLDivElement,
  document.getElementById('rack-left') as HTMLElement,
  document.getElementById('rack-right') as HTMLElement,
  document.getElementById('splitter-left') as HTMLDivElement,
  document.getElementById('splitter-right') as HTMLDivElement,
);
btnResetLayout.addEventListener('click', () => layoutManager.resetLayout());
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
const visMatInput = document.getElementById('vis-mat') as HTMLInputElement;
const visGlitchInput = document.getElementById('vis-glitch') as HTMLInputElement;
const visAutoOrbitCheck = document.getElementById('vis-auto-orbit') as HTMLInputElement;
const visSensVal = document.getElementById('vis-sens-val') as HTMLSpanElement;
const visDispVal = document.getElementById('vis-disp-val') as HTMLSpanElement;
const visMatVal = document.getElementById('vis-mat-val') as HTMLSpanElement;
const visGlitchVal = document.getElementById('vis-glitch-val') as HTMLSpanElement;
const btnVisDrawer = document.getElementById('btn-vis-drawer') as HTMLButtonElement;
const btnCamMode = document.getElementById('btn-cam-mode') as HTMLButtonElement;
const btnFocus3d = document.getElementById('btn-focus-3d') as HTMLButtonElement;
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
const exportFormatSel = document.getElementById('export-format') as HTMLSelectElement;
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

for (const fp of FACTORY_PRESETS) {
  const opt = document.createElement('option');
  opt.value = fp.name;
  opt.textContent = `${fp.name} (${fp.patch.family})`;
  factoryQuickSelect.appendChild(opt);
}

let seedCounter = 1;
let variationCounter = 0;

const sharedOnLoad = decodeShareHash(window.location.hash);
if (sharedOnLoad) {
  familySelect.value = sharedOnLoad.family;
  seedInput.value = sharedOnLoad.seed;
}

const initialPatch: SynthPatch = procedural.generate({
  family: (sharedOnLoad?.family ?? familySelect.value) as SoundFamilyId,
  seed: sharedOnLoad?.seed ?? (seedInput.value.trim() || 'noiselab-01'),
  macros: sharedOnLoad?.macros,
}).patch;

const patchCtrl = new PatchController(procedural, initialPatch, 25);

const commitHistory = () => {
  patchCtrl.commitCurrent();
  updateHistoryButtons();
};

const knobFreq = new RotaryKnob({
  id: 'knob-freq',
  label: 'Hauteur',
  min: 24,
  max: 440,
  step: 1,
  value: 48,
  defaultValue: 48,
  decimals: 0,
  unit: 'Hz',
  onInput: () => pushMacroChangesLive(),
  onCommit: commitHistory,
});
const knobTone = new RotaryKnob({
  id: 'knob-tone',
  label: 'Couleur',
  min: 0,
  max: 1,
  step: 0.01,
  value: 0.45,
  defaultValue: 0.45,
  decimals: 2,
  onInput: () => pushMacroChangesLive(),
  onCommit: commitHistory,
});
const knobGrit = new RotaryKnob({
  id: 'knob-grit',
  label: 'Grain / Sale',
  min: 0,
  max: 1,
  step: 0.01,
  value: 0.55,
  defaultValue: 0.55,
  decimals: 2,
  onInput: () => pushMacroChangesLive(),
  onCommit: commitHistory,
});
const knobChaos = new RotaryKnob({
  id: 'knob-chaos',
  label: 'Chaos',
  min: 0,
  max: 1,
  step: 0.01,
  value: 0.45,
  defaultValue: 0.45,
  decimals: 2,
  onInput: () => pushMacroChangesLive(),
  onCommit: commitHistory,
});
const knobSpace = new RotaryKnob({
  id: 'knob-space',
  label: 'Espace',
  min: 0,
  max: 1,
  step: 0.01,
  value: 0.45,
  defaultValue: 0.45,
  decimals: 2,
  onInput: () => pushMacroChangesLive(),
  onCommit: commitHistory,
});
const knobMaster = new RotaryKnob({
  id: 'knob-master',
  label: 'Volume',
  min: 0,
  max: 1,
  step: 0.01,
  value: 0.82,
  defaultValue: 0.82,
  decimals: 2,
  onInput: () => pushMacroChangesLive(),
  onCommit: commitHistory,
});

knobsGrid.append(
  knobFreq.element,
  knobTone.element,
  knobGrit.element,
  knobChaos.element,
  knobSpace.element,
  knobMaster.element,
);

function formatRecTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const liveAudioRecorder = new LiveAudioRecorder(300, () => {
  void stopLiveWavAndDownload();
});
const liveVideoRecorder = new LiveVideoRecorder();

audioEngine.setRecordChunkListener((left, right) => {
  liveAudioRecorder.pushChunk(left, right);
});

async function stopLiveWavAndDownload(): Promise<void> {
  if (!liveAudioRecorder.isRecording()) return;
  audioEngine.setRecording(false);
  await new Promise((resolve) => setTimeout(resolve, 35));
  const isLab = document.body.classList.contains('mode-lab');
  const format: WavSampleFormat = isLab ? (exportFormatSel.value as WavSampleFormat) : 'pcm16';
  const res = liveAudioRecorder.stop(format);
  btnRecWav.classList.remove('recording');
  btnRecWav.textContent = '● REC WAV';
  if (res.sampleCount > 0) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const suffix = res.format === 'float32' ? '-32f' : '';
    downloadBlob(
      new Blob([res.wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }),
      `noiselab-live-${stamp}${suffix}.wav`,
    );
  }
}

async function stopLiveWebmAndDownload(): Promise<void> {
  if (!liveVideoRecorder.isRecording()) return;
  const res = await liveVideoRecorder.stop();
  btnRecWebm.classList.remove('recording');
  btnRecWebm.textContent = '● REC WEBM';
  if (res.blob.size > 0) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    downloadBlob(res.blob, `noiselab-av-${stamp}.webm`);
  }
}

const advancedPanel = new AdvancedPanel(
  advContainer,
  initialPatch,
  (nextPatch) => {
    const updated = patchCtrl.applyAdvancedEdit(nextPatch, false);
    syncMacroKnobsFromPatch(updated);
    audioEngine.updatePatch(updated);
    if (audioEngine.getState().status !== 'running') {
      updateStatusUI();
    }
  },
  (committedPatch) => {
    patchCtrl.applyAdvancedEdit(committedPatch, true);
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
    knobFreq.setLabel('Hauteur');
    knobTone.setLabel('Couleur');
    knobGrit.setLabel('Grain / Sale');
    knobChaos.setLabel('Chaos');
    knobSpace.setLabel('Espace');
    knobMaster.setLabel('Volume');
  } else {
    knobFreq.setLabel('Base Freq');
    knobTone.setLabel('Tone');
    knobGrit.setLabel('Grit');
    knobChaos.setLabel('Chaos');
    knobSpace.setLabel('Space');
    knobMaster.setLabel('Master');
  }

  try {
    localStorage.setItem(UI_MODE_KEY, mode);
  } catch {
    // ignore storage restriction
  }
}

function readMacros(): MacroParams {
  return {
    baseFreqHz: knobFreq.getValue(),
    tone: knobTone.getValue(),
    grit: knobGrit.getValue(),
    chaos: knobChaos.getValue(),
    space: knobSpace.getValue(),
    masterGain: knobMaster.getValue(),
  };
}

function syncMacroKnobsFromPatch(patch: SynthPatch): void {
  const isBandFamily =
    patch.family === 'radio-transmission' || patch.family === 'electrical-interference';
  const toneNorm = isBandFamily
    ? (patch.cutoffHz - 220) / 3600
    : (patch.cutoffHz - 90) / 4200;

  knobFreq.setValue(Math.round(clamp(patch.baseFreqHz, 24, 440)));
  knobTone.setValue(clamp(toneNorm, 0, 1));
  knobGrit.setValue(clamp((patch.drive - 1.2) / 11.5, 0, 1));
  knobChaos.setValue(clamp((patch.modDepth - 0.1) / 0.85, 0, 1));
  knobSpace.setValue(clamp((patch.delayMix - 0.1) / 0.65, 0, 1));
  knobMaster.setValue(clamp(patch.masterGain, 0, 1));
}

function updateHistoryButtons(): void {
  btnUndo.disabled = !patchCtrl.canUndo();
  btnRedo.disabled = !patchCtrl.canRedo();
}

function syncFreezeButton(frozen: boolean): void {
  btnFreeze.classList.toggle('freeze-active', frozen);
  btnFreeze.setAttribute('aria-pressed', String(frozen));
}

function applyPatchToUIAndEngine(patch: SynthPatch, pushHistory: boolean): void {
  const active = patchCtrl.setBasePatch(patch, pushHistory);
  familySelect.value = active.family;
  seedInput.value = active.seed;
  visualizer.setFamily(active.family);
  syncMacroKnobsFromPatch(active);
  syncFreezeButton(Boolean(active.reverbFreeze));
  advancedPanel.syncFromPatch(active);
  audioEngine.updatePatch(active);
  updateHistoryButtons();
  if (audioEngine.getState().status !== 'running') {
    updateStatusUI();
  }
}

function updateStatusUI(liveRms = 0, livePeak = 0): void {
  const currentPatch = patchCtrl.getCurrentPatch();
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
    visTelemetry.textContent = `3D [${activeProto} · ${visStats.quality.toUpperCase()}]: ${visStats.fps} FPS | CPU ${visStats.frameTimeMs}ms | ${visStats.drawCalls} calls · ${visStats.triangles} geom | SUB ${frame.subBass.toFixed(2)} · MID ${frame.highMid.toFixed(2)} · AIR ${frame.air.toFixed(2)}`;
    scopeCanvas.drawFromAnalyser(audioEngine.getAnalyserNode(), isPlaying);

    if (isPlaying) {
      rmsMeter.style.width = `${Math.min(100, frame.rms * 220).toFixed(1)}%`;
      updateStatusUI(frame.rms, frame.peak);
      if (liveAudioRecorder.isRecording()) {
        btnRecWav.textContent = `■ ${formatRecTime(liveAudioRecorder.getElapsedSec())} WAV`;
      }
      if (liveVideoRecorder.isRecording()) {
        btnRecWebm.textContent = `■ ${formatRecTime(liveVideoRecorder.getElapsedSec())} WEBM`;
      }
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
      knobFreq.setValue(desc.defaultBaseFreqHz);
      macros.baseFreqHz = desc.defaultBaseFreqHz;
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
  const next = patchCtrl.applyMacrosLive(readMacros());
  advancedPanel.syncFromPatch(next);
  audioEngine.updatePatch(next);
  if (audioEngine.getState().status !== 'running') {
    updateStatusUI();
  }
}

function syncPresetDeleteState(): void {
  const val = presetListSelect.value;
  btnPresetDel.disabled = !val || val.startsWith('factory:');
}

function refreshPresetList(selectValue?: string): void {
  const userPresets = loadSavedPresets();
  presetListSelect.innerHTML = '';

  const factoryGroup = document.createElement('optgroup');
  factoryGroup.label = `FACTORY PRESETS (${FACTORY_PRESETS.length})`;
  for (const fp of FACTORY_PRESETS) {
    const opt = document.createElement('option');
    opt.value = `factory:${fp.name}`;
    opt.textContent = `${fp.name} (${fp.patch.family})`;
    factoryGroup.appendChild(opt);
  }
  presetListSelect.appendChild(factoryGroup);

  const userGroup = document.createElement('optgroup');
  userGroup.label = `USER PRESETS (${userPresets.length})`;
  if (userPresets.length === 0) {
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.disabled = true;
    emptyOpt.textContent = '— Aucun preset utilisateur —';
    userGroup.appendChild(emptyOpt);
  } else {
    for (const p of userPresets) {
      const opt = document.createElement('option');
      opt.value = `user:${p.name}`;
      opt.textContent = `${p.name} (${p.patch.family})`;
      userGroup.appendChild(opt);
    }
  }
  presetListSelect.appendChild(userGroup);

  btnPresetLoad.disabled = false;
  if (selectValue) {
    presetListSelect.value = selectValue;
  }
  syncPresetDeleteState();
}

async function togglePlayback(): Promise<void> {
  const st = audioEngine.getState().status;
  if (st === 'running') {
    await stopLiveWavAndDownload();
    await stopLiveWebmAndDownload();
    btnStop.disabled = true;
    await audioEngine.stop();
    btnStart.disabled = false;
    updateStatusUI();
  } else {
    btnStart.disabled = true;
    try {
      await audioEngine.start(patchCtrl.getCurrentPatch());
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

btnFreeze.addEventListener('click', () => {
  const current = patchCtrl.getCurrentPatch();
  const nextFreeze = !current.reverbFreeze;
  const updated = patchCtrl.applyAdvancedEdit({ ...current, reverbFreeze: nextFreeze }, true);
  syncFreezeButton(nextFreeze);
  audioEngine.updatePatch(updated);
  updateHistoryButtons();
});

const macroKnobMap: Record<MacroKey, RotaryKnob> = {
  baseFreqHz: knobFreq,
  tone: knobTone,
  grit: knobGrit,
  chaos: knobChaos,
  space: knobSpace,
  masterGain: knobMaster,
};

const midiKbd = new MidiKeyboardController({
  onNoteHz: (hz, noteName) => {
    knobFreq.setValue(Math.round(clamp(hz, 24, 440)));
    pushMacroChangesLive();
    presetStatus.textContent = `Note ${noteName} (${hz.toFixed(1)} Hz)`;
  },
  onMacroCc: (macro, valueNorm) => {
    const knob = macroKnobMap[macro];
    if (macro === 'baseFreqHz') {
      knob.setValue(Math.round(24 + valueNorm * (440 - 24)));
    } else {
      knob.setValue(Number(valueNorm.toFixed(2)));
    }
    pushMacroChangesLive();
  },
  onStatus: (text) => {
    presetStatus.textContent = text;
  },
});

btnKbdPlay.addEventListener('click', () => {
  const next = !midiKbd.isKeyboardEnabled();
  midiKbd.setKeyboardEnabled(next);
  btnKbdPlay.classList.toggle('accent', next);
  btnKbdPlay.setAttribute('aria-pressed', String(next));
  btnKbdPlay.textContent = next ? 'KB ON' : 'KB';
});

btnMidiConnect.addEventListener('click', async () => {
  btnMidiConnect.disabled = true;
  const label = await midiKbd.connectMidi();
  btnMidiConnect.textContent = label;
  btnMidiConnect.classList.toggle('accent', label.startsWith('MIDI:') || (label.startsWith('MIDI (') && !label.endsWith('(0)')));
  btnMidiConnect.disabled = false;
});

let morphSlotA: SynthPatch = { ...initialPatch };
let morphSlotB: SynthPatch = procedural.createVariation(
  initialPatch,
  0.55,
  `${initialPatch.seed}~morphB`,
).patch;

function updateMorphLabel(t: number): void {
  const pctB = Math.round(t * 100);
  const pctA = 100 - pctB;
  morphVal.textContent = pctB === 0 ? 'A 100%' : pctA === 0 ? 'B 100%' : `A${pctA}/B${pctB}`;
}

btnMorphA.addEventListener('click', () => {
  morphSlotA = { ...patchCtrl.getCurrentPatch() };
  btnMorphA.classList.add('accent');
  if (morphSlotB) morphSlider.disabled = false;
  presetStatus.textContent = `Slot A capturé (${morphSlotA.family}).`;
});

btnMorphB.addEventListener('click', () => {
  morphSlotB = { ...patchCtrl.getCurrentPatch() };
  btnMorphB.classList.add('accent');
  morphSlider.disabled = false;
  presetStatus.textContent = `Slot B capturé (${morphSlotB.family}).`;
});

morphSlider.addEventListener('input', () => {
  if (!morphSlotB) return;
  const t = Number(morphSlider.value) / 100;
  updateMorphLabel(t);
  const morphed = morphPatches(morphSlotA, morphSlotB, t);
  const updated = patchCtrl.applyAdvancedEdit(morphed, false);
  syncMacroKnobsFromPatch(updated);
  syncFreezeButton(Boolean(updated.reverbFreeze));
  advancedPanel.syncFromPatch(updated);
  audioEngine.updatePatch(updated);
  if (audioEngine.getState().status !== 'running') {
    updateStatusUI();
  }
});

morphSlider.addEventListener('change', () => {
  if (!morphSlotB) return;
  patchCtrl.commitCurrent();
  updateHistoryButtons();
});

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
    const currentPatch = patchCtrl.getCurrentPatch();
    const format: WavSampleFormat = isLab ? (exportFormatSel.value as WavSampleFormat) : 'pcm16';
    const res = await exportPatchAsync({
      patch: currentPatch,
      durationSec: isLab ? Number(exportDurationSel.value) : 5,
      sampleRate: isLab ? (Number(exportSrSel.value) as 44100 | 48000) : 48000,
      channels: isLab ? (Number(exportChSel.value) as 1 | 2) : 2,
      loopSeamless: isLab ? exportLoopCheck.checked : true,
      crossfadeMs: 150,
      format,
    });

    const suffix = format === 'float32' ? '-32f' : '';
    downloadBlob(
      new Blob([res.wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' }),
      `noiselab-${currentPatch.family}-${currentPatch.seed}-${res.audioHash}${suffix}.wav`,
    );
  } finally {
    btnExport.disabled = false;
    btnExport.textContent = 'Export WAV';
  }
});

btnRecWav.addEventListener('click', async () => {
  if (liveAudioRecorder.isRecording()) {
    await stopLiveWavAndDownload();
    return;
  }
  if (audioEngine.getState().status !== 'running') {
    await togglePlayback();
  }
  if (audioEngine.getState().status !== 'running') return;
  liveAudioRecorder.start(audioEngine.getState().sampleRate);
  audioEngine.setRecording(true);
  btnRecWav.classList.add('recording');
  btnRecWav.textContent = '■ 00:00 WAV';
});

btnRecWebm.addEventListener('click', async () => {
  if (liveVideoRecorder.isRecording()) {
    await stopLiveWebmAndDownload();
    return;
  }
  if (audioEngine.getState().status !== 'running') {
    await togglePlayback();
  }
  if (audioEngine.getState().status !== 'running') return;
  const canvas = visualizer.getCanvas();
  const audioStream = audioEngine.getAudioStream();
  if (!canvas || visualizer.getStats().quality === 'off' || !audioStream) {
    metricsOut.textContent = 'Capture WebM impossible : activez la visualisation 3D (Qualité != Off).';
    return;
  }
  try {
    liveVideoRecorder.start(canvas, audioStream, 30);
    btnRecWebm.classList.add('recording');
    btnRecWebm.textContent = '■ 00:00 WEBM';
  } catch (err) {
    metricsOut.textContent = err instanceof Error ? err.message : String(err);
  }
});

let shareTimer: number | null = null;
btnShareUrl.addEventListener('click', async () => {
  const currentPatch = patchCtrl.getCurrentPatch();
  const hash = encodeShareHash(currentPatch.family, currentPatch.seed, readMacros());
  window.history.replaceState(null, '', hash);
  try {
    await navigator.clipboard?.writeText(window.location.href);
  } catch {
    // ignore clipboard permission denial
  }
  btnShareUrl.textContent = 'Copié !';
  if (shareTimer !== null) window.clearTimeout(shareTimer);
  shareTimer = window.setTimeout(() => {
    btnShareUrl.textContent = 'Partager';
    shareTimer = null;
  }, 1800);
});

window.addEventListener('hashchange', () => {
  const parsed = decodeShareHash(window.location.hash);
  if (!parsed) return;
  const next = procedural.generate({
    family: parsed.family,
    seed: parsed.seed,
    macros: parsed.macros,
  }).patch;
  applyPatchToUIAndEngine(next, true);
});

btnPresetSave.addEventListener('click', () => {
  const currentPatch = patchCtrl.getCurrentPatch();
  const name = (presetNameInput.value.trim() || `${currentPatch.family}-${currentPatch.seed}`).slice(0, 64);
  if (isFactoryPresetName(name)) {
    presetStatus.textContent = `"${name}" est un preset d'usine en lecture seule.`;
    return;
  }
  const raw = serializePreset(name, readMacros(), currentPatch);
  const check = validatePresetJson(raw);
  if (!check.ok) {
    presetStatus.textContent = check.error;
    return;
  }
  const saved = savePresetToStorage(check.preset);
  if (saved) {
    refreshPresetList(`user:${check.preset.name}`);
    presetStatus.textContent = `Preset "${check.preset.name}" sauvegardé.`;
    presetNameInput.value = '';
  } else {
    presetStatus.textContent = 'Impossible de sauvegarder (stockage local plein).';
  }
});

presetListSelect.addEventListener('change', () => syncPresetDeleteState());

btnPresetLoad.addEventListener('click', () => {
  const selected = presetListSelect.value;
  if (!selected) return;
  if (selected.startsWith('factory:')) {
    const fName = selected.slice('factory:'.length);
    const found = getFactoryPreset(fName);
    if (!found) return;
    factoryQuickSelect.value = found.name;
    applyPatchToUIAndEngine(found.patch, true);
    presetStatus.textContent = `Preset d'usine "${found.name}" chargé.`;
    return;
  }
  const uName = selected.startsWith('user:') ? selected.slice('user:'.length) : selected;
  const found = loadSavedPresets().find((p) => p.name === uName);
  if (!found) {
    presetStatus.textContent = 'Preset introuvable.';
    return;
  }
  applyPatchToUIAndEngine(found.patch, true);
  presetStatus.textContent = `Preset "${found.name}" chargé.`;
});

btnPresetDel.addEventListener('click', () => {
  const selected = presetListSelect.value;
  if (!selected || selected.startsWith('factory:')) return;
  const uName = selected.startsWith('user:') ? selected.slice('user:'.length) : selected;
  deletePresetFromStorage(uName);
  refreshPresetList();
  presetStatus.textContent = `Preset "${uName}" supprimé.`;
});

factoryQuickSelect.addEventListener('change', () => {
  const name = factoryQuickSelect.value;
  if (!name) return;
  const found = getFactoryPreset(name);
  if (!found) return;
  applyPatchToUIAndEngine(found.patch, true);
  presetListSelect.value = `factory:${found.name}`;
  syncPresetDeleteState();
  presetStatus.textContent = `Preset d'usine "${found.name}" chargé.`;
});

btnPresetExport.addEventListener('click', () => {
  const currentPatch = patchCtrl.getCurrentPatch();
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
  refreshPresetList(`user:${res.preset.name}`);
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
  const currentPatch = patchCtrl.getCurrentPatch();
  const amount = Number(mutateAmountInput.value) / 100;
  const varSeed = `${currentPatch.seed.split('~')[0]}~v${variationCounter}`;
  const generated = procedural.createVariation(currentPatch, amount, varSeed);
  applyPatchToUIAndEngine(generated.patch, true);
});

btnUndo.addEventListener('click', () => {
  const prev = patchCtrl.undo();
  if (prev) applyPatchToUIAndEngine(prev, false);
});

btnRedo.addEventListener('click', () => {
  const next = patchCtrl.redo();
  if (next) applyPatchToUIAndEngine(next, false);
});

btnRandomPreset.addEventListener('click', () => {
  seedCounter++;
  const entropySeed = `rnd-${seedCounter}-${Date.now().toString(36).slice(-4)}`;
  const res = procedural.generateSmartRandom(entropySeed, patchCtrl.getCurrentPatch().family);
  applyPatchToUIAndEngine(res.patch, true);
  presetNameInput.value = res.suggestedName;
  presetStatus.textContent = `Preset aléatoire : ${res.suggestedName}`;
});

const syncVisualConfig = () => {
  visSensVal.textContent = Number(visSensInput.value).toFixed(1);
  visDispVal.textContent = Number(visDispInput.value).toFixed(1);
  visMatVal.textContent = Number(visMatInput.value).toFixed(1);
  visGlitchVal.textContent = Number(visGlitchInput.value).toFixed(1);
  visualizer.setConfig({
    mode: visProtoSelect.value as VisualBehaviorMode,
    sensitivity: Number(visSensInput.value),
    displacement: Number(visDispInput.value),
    materialIntensity: Number(visMatInput.value),
    glitchIntensity: Number(visGlitchInput.value),
    autoOrbit: visAutoOrbitCheck.checked,
  });
};

visProtoSelect.addEventListener('change', syncVisualConfig);
visSensInput.addEventListener('input', syncVisualConfig);
visDispInput.addEventListener('input', syncVisualConfig);
visMatInput.addEventListener('input', syncVisualConfig);
visGlitchInput.addEventListener('input', syncVisualConfig);
visAutoOrbitCheck.addEventListener('change', syncVisualConfig);

let dragMode: 'orbit' | 'pan' = 'orbit';
btnCamMode.addEventListener('click', () => {
  dragMode = dragMode === 'orbit' ? 'pan' : 'orbit';
  visualizer.setPrimaryDragMode(dragMode);
  visContainer.classList.toggle('pan-mode', dragMode === 'pan');
  btnCamMode.textContent = dragMode === 'pan' ? 'Souris : Déplacer' : 'Souris : Orbite';
  btnCamMode.classList.toggle('accent', dragMode === 'pan');
  btnCamMode.setAttribute('aria-pressed', String(dragMode === 'pan'));
});

btnFocus3d.addEventListener('click', () => {
  const active = document.body.classList.toggle('focus-3d');
  btnFocus3d.classList.toggle('accent', active);
  btnFocus3d.setAttribute('aria-pressed', String(active));
});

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
  visTelemetry.textContent = `3D (${st.quality.toUpperCase()}): ${st.fps} FPS | CPU ${st.frameTimeMs}ms | SUB 0.00 · MID 0.00 · AIR 0.00`;
});

let initialMode: UiMode = 'direct';
try {
  if (localStorage.getItem(UI_MODE_KEY) === 'lab') initialMode = 'lab';
} catch {
  // ignore
}

setUiMode(initialMode);
if (sharedOnLoad) {
  syncMacroKnobsFromPatch(initialPatch);
  visualizer.setFamily(initialPatch.family);
}
refreshPresetList();
updateHistoryButtons();
updateStatusUI();
