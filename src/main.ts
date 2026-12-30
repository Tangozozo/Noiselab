import './style.css';
import type { MacroParams, SoundFamilyId, SynthPatch } from './contracts/index.ts';
import { AudioEngine } from './audio/audio-engine.ts';
import { AudioFeatureExtractor } from './audio/feature-extractor.ts';
import { ProceduralEngine } from './procedural/procedural-engine.ts';
import { PatchController } from './ui/patch-controller.ts';
import { AdvancedPanel } from './ui/advanced-panel.ts';
import { LayoutManager } from './ui/layout-manager.ts';
import { RotaryKnob } from './ui/rotary-knob.ts';
import { ScopeCanvas } from './ui/scope-canvas.ts';
import { MidiKeyboardController, type MacroKey } from './ui/midi-keyboard.ts';
import { PresetsPanel } from './ui/presets-panel.ts';
import { CaptureController } from './ui/capture-controller.ts';
import { MorphController } from './ui/morph-controller.ts';
import { VisualControls } from './ui/visual-controls.ts';
import { GranularPanel } from './ui/granular-panel.ts';
import { SequencerDrawer } from './ui/sequencer-drawer.ts';
import { applySemitoneOffset } from './procedural/step-sequencer.ts';
import { decodeShareHash, encodeShareHash, type SharedUrlState } from './presets/url-share.ts';
import { clamp } from './core/dsp-utils.ts';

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
const btnRandomPreset = document.getElementById('btn-random-preset') as HTMLButtonElement;
const knobsGrid = document.getElementById('knobs-grid') as HTMLDivElement;

const btnStart = document.getElementById('btn-start') as HTMLButtonElement;
const btnStop = document.getElementById('btn-stop') as HTMLButtonElement;
const btnFreeze = document.getElementById('btn-freeze') as HTMLButtonElement;
const btnKbdPlay = document.getElementById('btn-kbd-play') as HTMLButtonElement;
const btnMidiConnect = document.getElementById('btn-midi-connect') as HTMLButtonElement;
const btnShareUrl = document.getElementById('btn-share-url') as HTMLButtonElement;
const btnResetLayout = document.getElementById('btn-reset-layout') as HTMLButtonElement;

const statusPill = document.getElementById('status-pill') as HTMLSpanElement;
const engineLed = document.getElementById('engine-led') as HTMLSpanElement;
const rmsMeter = document.getElementById('rms-meter') as HTMLDivElement;
const peakHoldEl = document.getElementById('peak-hold') as HTMLDivElement;
const telRmsEl = document.getElementById('tel-rms') as HTMLSpanElement;
const telPeakEl = document.getElementById('tel-peak') as HTMLSpanElement;
const telFilterEl = document.getElementById('tel-filter') as HTMLSpanElement;
const telDriveEl = document.getElementById('tel-drive') as HTMLSpanElement;
const metricsOut = document.getElementById('metrics-out') as HTMLPreElement;
const advContainer = document.getElementById('advanced-container') as HTMLDivElement;
const granularContainer = document.getElementById('granular-container') as HTMLDivElement;
const scopeCanvas = new ScopeCanvas(document.getElementById('scope-canvas') as HTMLCanvasElement);

const layoutManager = new LayoutManager(
  document.getElementById('cockpit') as HTMLDivElement,
  document.getElementById('rack-left') as HTMLElement,
  document.getElementById('rack-right') as HTMLElement,
  document.getElementById('splitter-left') as HTMLDivElement,
  document.getElementById('splitter-right') as HTMLDivElement,
);
btnResetLayout.addEventListener('click', () => layoutManager.resetLayout());

const procedural = new ProceduralEngine();
const audioEngine = new AudioEngine();
const featureExtractor = new AudioFeatureExtractor();

for (const fam of procedural.listFamilies()) {
  const opt = document.createElement('option');
  opt.value = fam.id;
  opt.textContent = fam.label;
  opt.title = fam.shortDescription;
  familySelect.appendChild(opt);
}

function hydratePatchFromShare(shared: SharedUrlState): SynthPatch {
  const base = procedural.generate({
    family: shared.family,
    seed: shared.seed,
    macros: shared.macros,
  }).patch;
  return shared.overrides ? { ...base, ...shared.overrides } : base;
}

let seedCounter = 1;
let variationCounter = 0;

const sharedOnLoad = decodeShareHash(window.location.hash);
if (sharedOnLoad) {
  familySelect.value = sharedOnLoad.family;
  seedInput.value = sharedOnLoad.seed;
}

const initialPatch: SynthPatch = sharedOnLoad
  ? hydratePatchFromShare(sharedOnLoad)
  : procedural.generate({
      family: familySelect.value as SoundFamilyId,
      seed: seedInput.value.trim() || 'noiselab-01',
    }).patch;

const patchCtrl = new PatchController(procedural, initialPatch, 25);
const visualControls = new VisualControls(initialPatch.family);

const commitHistory = () => {
  patchCtrl.commitCurrent();
  updateHistoryButtons();
};

const knobFreq = new RotaryKnob({ id: 'knob-freq', label: 'Hauteur', min: 24, max: 440, step: 1, value: 48, defaultValue: 48, decimals: 0, unit: 'Hz', onInput: () => pushMacroChangesLive(), onCommit: commitHistory });
const knobTone = new RotaryKnob({ id: 'knob-tone', label: 'Couleur', min: 0, max: 1, step: 0.01, value: 0.45, defaultValue: 0.45, decimals: 2, onInput: () => pushMacroChangesLive(), onCommit: commitHistory });
const knobGrit = new RotaryKnob({ id: 'knob-grit', label: 'Grain / Sale', min: 0, max: 1, step: 0.01, value: 0.55, defaultValue: 0.55, decimals: 2, onInput: () => pushMacroChangesLive(), onCommit: commitHistory });
const knobChaos = new RotaryKnob({ id: 'knob-chaos', label: 'Chaos', min: 0, max: 1, step: 0.01, value: 0.45, defaultValue: 0.45, decimals: 2, onInput: () => pushMacroChangesLive(), onCommit: commitHistory });
const knobSpace = new RotaryKnob({ id: 'knob-space', label: 'Espace', min: 0, max: 1, step: 0.01, value: 0.45, defaultValue: 0.45, decimals: 2, onInput: () => pushMacroChangesLive(), onCommit: commitHistory });
const knobMaster = new RotaryKnob({ id: 'knob-master', label: 'Volume', min: 0, max: 1, step: 0.01, value: 0.82, defaultValue: 0.82, decimals: 2, onInput: () => pushMacroChangesLive(), onCommit: commitHistory });

knobsGrid.append(knobFreq.element, knobTone.element, knobGrit.element, knobChaos.element, knobSpace.element, knobMaster.element);

const advancedPanel = new AdvancedPanel(
  advContainer,
  initialPatch,
  (nextPatch) => {
    const updated = patchCtrl.applyAdvancedEdit(nextPatch, false);
    presetsPanel.markModified();
    syncMacroKnobsFromPatch(updated);
    granularPanel.syncFromPatch(updated);
    audioEngine.updatePatch(updated);
    if (audioEngine.getState().status !== 'running') updateStatusUI();
  },
  (committedPatch) => {
    patchCtrl.applyAdvancedEdit(committedPatch, true);
    updateHistoryButtons();
  },
);

const granularPanel = new GranularPanel(granularContainer, {
  audioEngine,
  initialPatch,
  onPatchLive: (nextPatch) => {
    const updated = patchCtrl.applyAdvancedEdit(nextPatch, false);
    presetsPanel.markModified();
    advancedPanel.syncFromPatch(updated);
    audioEngine.updatePatch(updated);
    if (audioEngine.getState().status !== 'running') updateStatusUI();
  },
  onPatchCommit: (committedPatch) => {
    patchCtrl.applyAdvancedEdit(committedPatch, true);
    updateHistoryButtons();
  },
});

audioEngine.setGrainPositionsListener((positions, count) => {
  granularPanel.setActiveGrains(positions, count);
});

const presetsPanel = new PresetsPanel({
  getCurrentPatch: () => patchCtrl.getCurrentPatch(),
  readMacros: () => readMacros(),
  onLoadPatch: (patch) => applyPatchToUIAndEngine(patch, true),
});

const captureController = new CaptureController({
  audioEngine,
  getCurrentPatch: () => patchCtrl.getCurrentPatch(),
  ensureAudioRunning: async () => {
    if (audioEngine.getState().status !== 'running') await togglePlayback();
  },
  getCanvas: () => visualControls.getCanvas(),
  getVisualQuality: () => visualControls.getQuality(),
  onError: (msg) => {
    metricsOut.textContent = msg;
  },
});

const morphController = new MorphController({
  initialPatch,
  initialSlotB: procedural.createVariation(initialPatch, 0.55, `${initialPatch.seed}~morphB`).patch,
  getCurrentPatch: () => patchCtrl.getCurrentPatch(),
  onMorphedLive: (morphed) => {
    const updated = patchCtrl.applyAdvancedEdit(morphed, false);
    syncMacroKnobsFromPatch(updated);
    syncFreezeButton(Boolean(updated.reverbFreeze));
    advancedPanel.syncFromPatch(updated);
    granularPanel.syncFromPatch(updated);
    audioEngine.updatePatch(updated);
    if (audioEngine.getState().status !== 'running') updateStatusUI();
  },
  onCommit: commitHistory,
  onStatus: (text) => presetsPanel.setStatus(text),
});

let seqBaseFreqHz = initialPatch.baseFreqHz;
const sequencerDrawer = new SequencerDrawer({
  ensureAudioRunning: async () => {
    if (audioEngine.getState().status !== 'running') await togglePlayback();
    return audioEngine.getState().status === 'running';
  },
  onStart: () => {
    seqBaseFreqHz = knobFreq.getValue();
  },
  onStop: () => {
    knobFreq.setValue(Math.round(clamp(seqBaseFreqHz, 24, 440)));
    pushMacroChangesLive();
  },
  onStep: (_stepIndex, step, autoTarget) => {
    if (autoTarget === 'morph') {
      morphController.setMorphNormalized(step.autoValue);
      if (step.active && step.pitchSemi !== 0) {
        knobFreq.setValue(Math.round(clamp(applySemitoneOffset(seqBaseFreqHz, step.pitchSemi), 24, 440)));
        pushMacroChangesLive();
      }
      return;
    }
    if (step.active) {
      if (step.pitchSemi !== 0) {
        knobFreq.setValue(Math.round(clamp(applySemitoneOffset(seqBaseFreqHz, step.pitchSemi), 24, 440)));
      } else {
        knobFreq.setValue(Math.round(clamp(seqBaseFreqHz, 24, 440)));
      }
    }
    if (autoTarget !== 'off') {
      macroKnobMap[autoTarget].setValue(step.autoValue);
    }
    if (step.active || autoTarget !== 'off') {
      pushMacroChangesLive();
    }
  },
  onConfigChange: (cfg) => audioEngine.setSequencerConfig(cfg),
});

audioEngine.setSeqTickListener((stepIndex) => sequencerDrawer.handleWorkletTick(stepIndex));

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
    presetsPanel.setStatus(`Note ${noteName} (${hz.toFixed(1)} Hz)`);
  },
  onMacroCc: (macro, valueNorm) => {
    const knob = macroKnobMap[macro];
    knob.setValue(macro === 'baseFreqHz' ? Math.round(24 + valueNorm * 416) : Number(valueNorm.toFixed(2)));
    pushMacroChangesLive();
  },
  onStatus: (text) => presetsPanel.setStatus(text),
  onOctaveChange: (oct) => {
    if (midiKbd.isKeyboardEnabled()) {
      btnKbdPlay.textContent = `KB ON (${oct >= 0 ? `+${oct}` : oct})`;
    }
  },
});

let meterRafId: number | null = null;
let peakHold = 0;

function setUiMode(mode: UiMode): void {
  document.body.classList.toggle('mode-direct', mode === 'direct');
  document.body.classList.toggle('mode-lab', mode === 'lab');
  btnModeDirect.classList.toggle('active', mode === 'direct');
  btnModeLab.classList.toggle('active', mode === 'lab');
  btnModeDirect.setAttribute('aria-pressed', String(mode === 'direct'));
  btnModeLab.setAttribute('aria-pressed', String(mode === 'lab'));

  const labels =
    mode === 'direct'
      ? ['Hauteur', 'Couleur', 'Grain / Sale', 'Chaos', 'Espace', 'Volume']
      : ['Base Freq', 'Tone', 'Grit', 'Chaos', 'Space', 'Master'];
  [knobFreq, knobTone, knobGrit, knobChaos, knobSpace, knobMaster].forEach((k, i) => k.setLabel(labels[i]!));

  try {
    localStorage.setItem(UI_MODE_KEY, mode);
  } catch {
    // ignore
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
  const isBandFamily = patch.family === 'radio-transmission' || patch.family === 'electrical-interference';
  const toneNorm = isBandFamily ? (patch.cutoffHz - 220) / 3600 : (patch.cutoffHz - 90) / 4200;
  knobFreq.setValue(Math.round(clamp(patch.baseFreqHz, 24, 440)));
  knobTone.setValue(clamp(toneNorm, 0, 1));
  knobGrit.setValue(clamp((patch.drive - 1.2) / 11.5, 0, 1));
  knobChaos.setValue(clamp((patch.modDepth - 0.1) / 0.85, 0, 1));
  knobSpace.setValue(clamp((patch.delayMix - 0.1) / 0.65, 0, 1));
  knobMaster.setValue(clamp(patch.masterGain, 0, 1));
}

function syncFreezeButton(frozen: boolean): void {
  btnFreeze.classList.toggle('freeze-active', frozen);
  btnFreeze.setAttribute('aria-pressed', String(frozen));
}

function updateHistoryButtons(): void {
  btnUndo.disabled = !patchCtrl.canUndo();
  btnRedo.disabled = !patchCtrl.canRedo();
}

function applyPatchToUIAndEngine(patch: SynthPatch, pushHistory: boolean): void {
  const active = patchCtrl.setBasePatch(patch, pushHistory);
  familySelect.value = active.family;
  seedInput.value = active.seed;
  visualControls.setFamily(active.family);
  syncMacroKnobsFromPatch(active);
  syncFreezeButton(Boolean(active.reverbFreeze));
  advancedPanel.syncFromPatch(active);
  granularPanel.syncFromPatch(active);
  audioEngine.updatePatch(active);
  updateHistoryButtons();
  if (audioEngine.getState().status !== 'running') updateStatusUI();
}

function updateStatusUI(liveRms = 0, livePeak = 0): void {
  const p = patchCtrl.getCurrentPatch();
  const state = audioEngine.getState();
  const isRunning = state.status === 'running';
  statusPill.textContent = isRunning ? `RUNNING ${(state.sampleRate / 1000).toFixed(0)} kHz` : state.status.toUpperCase();
  statusPill.classList.toggle('running', isRunning);
  engineLed.classList.toggle('active', isRunning);

  const rmsDb = liveRms > 1e-6 ? 20 * Math.log10(liveRms) : -90;
  const peakDb = livePeak > 1e-6 ? 20 * Math.log10(livePeak) : -90;
  telRmsEl.textContent = `RMS ${rmsDb.toFixed(1)} dB`;
  telPeakEl.textContent = `PEAK ${peakDb.toFixed(1)} dB`;
  telFilterEl.textContent = `${p.filterMode.toUpperCase()} ${p.cutoffHz.toFixed(0)} Hz`;
  telDriveEl.textContent = `DRV ${p.drive.toFixed(1)}x`;
  metricsOut.textContent = [
    `Famille : ${p.family} | Seed: "${p.seed}"`,
    `Mode    : mod=${p.modMode} | filter=${p.filterMode.toUpperCase()} (${p.cutoffHz.toFixed(0)} Hz, Q=${p.resonanceQ.toFixed(1)})`,
    `Live    : RMS ${rmsDb.toFixed(1)} dBFS | Peak ${peakDb.toFixed(1)} dBFS | Drive=${p.drive.toFixed(1)}x | BitGrit=${p.bitGrit.toFixed(2)} | FM=${p.fmIndex.toFixed(1)}`,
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
    const frame = featureExtractor.extract(audioEngine.getAnalyserNode(), isPlaying, state.sampleRate);
    visualControls.updateTelemetry(frame);
    scopeCanvas.drawFromAnalyser(audioEngine.getAnalyserNode(), isPlaying);

    if (isPlaying) {
      rmsMeter.style.width = `${Math.min(100, frame.rms * 220).toFixed(1)}%`;
      peakHold = Math.max(frame.peak, peakHold * 0.96);
      const peakPct = Math.min(99, peakHold * 100);
      peakHoldEl.style.left = `${peakPct.toFixed(1)}%`;
      peakHoldEl.classList.toggle('clip', peakHold >= 0.96);
      updateStatusUI(frame.rms, frame.peak);
      captureController.updateTimers();
      meterRafId = requestAnimationFrame(tick);
    } else {
      rmsMeter.style.width = '0%';
      peakHold = 0;
      peakHoldEl.style.left = '0%';
      peakHoldEl.classList.remove('clip');
      meterRafId = null;
    }
  };
  meterRafId = requestAnimationFrame(tick);
}

function pushMacroChangesLive(): void {
  const next = patchCtrl.applyMacrosLive(readMacros());
  presetsPanel.markModified();
  advancedPanel.syncFromPatch(next);
  granularPanel.syncFromPatch(next);
  audioEngine.updatePatch(next);
  if (audioEngine.getState().status !== 'running') updateStatusUI();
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
  const next = procedural.generate({ family, seed: seedInput.value.trim() || 'noiselab-01', macros }).patch;
  applyPatchToUIAndEngine(next, true);
}

async function togglePlayback(): Promise<void> {
  if (audioEngine.getState().status === 'running') {
    sequencerDrawer.stop();
    await captureController.stopAllRecordings();
    btnStop.disabled = true;
    btnStop.classList.remove('accent');
    await audioEngine.stop();
    btnStart.disabled = false;
    updateStatusUI();
  } else {
    btnStart.disabled = true;
    try {
      await audioEngine.start(patchCtrl.getCurrentPatch());
      btnStop.disabled = false;
      btnStop.classList.add('accent');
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
  const target = e.target as HTMLElement | null;
  const tag = target?.tagName;
  const role = target?.getAttribute('role');
  if (
    tag === 'INPUT' ||
    tag === 'SELECT' ||
    tag === 'TEXTAREA' ||
    tag === 'BUTTON' ||
    tag === 'SUMMARY' ||
    tag === 'A' ||
    role === 'button' ||
    role === 'slider'
  ) {
    return;
  }
  e.preventDefault();
  void togglePlayback();
});

btnFreeze.addEventListener('click', () => {
  const current = patchCtrl.getCurrentPatch();
  const nextFreeze = !current.reverbFreeze;
  const updated = patchCtrl.applyAdvancedEdit({ ...current, reverbFreeze: nextFreeze }, true);
  syncFreezeButton(nextFreeze);
  audioEngine.updatePatch(updated);
  updateHistoryButtons();
});

btnKbdPlay.addEventListener('click', () => {
  const next = !midiKbd.isKeyboardEnabled();
  midiKbd.setKeyboardEnabled(next);
  btnKbdPlay.classList.toggle('accent', next);
  btnKbdPlay.setAttribute('aria-pressed', String(next));
  const oct = midiKbd.getOctaveOffset();
  btnKbdPlay.textContent = next ? `KB ON (${oct >= 0 ? `+${oct}` : oct})` : 'KB';
});

btnMidiConnect.addEventListener('click', async () => {
  btnMidiConnect.disabled = true;
  const label = await midiKbd.connectMidi();
  btnMidiConnect.textContent = label;
  btnMidiConnect.classList.toggle('accent', label.startsWith('MIDI:') || (label.startsWith('MIDI (') && !label.endsWith('(0)')));
  btnMidiConnect.disabled = false;
});

let shareTimer: number | null = null;
btnShareUrl.addEventListener('click', async () => {
  const current = patchCtrl.getCurrentPatch();
  const macros = readMacros();
  const baseline = procedural.generate({ family: current.family, seed: current.seed, macros }).patch;
  const hash = encodeShareHash(current.family, current.seed, macros, current, baseline);
  window.history.replaceState(null, '', hash);
  try {
    await navigator.clipboard?.writeText(window.location.href);
  } catch {
    // ignore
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
  if (parsed) applyPatchToUIAndEngine(hydratePatchFromShare(parsed), true);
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
  const current = patchCtrl.getCurrentPatch();
  const amount = Number(mutateAmountInput.value) / 100;
  const varSeed = `${current.seed.split('~')[0]}~v${variationCounter}`;
  applyPatchToUIAndEngine(procedural.createVariation(current, amount, varSeed).patch, true);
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
  presetsPanel.setPresetNameInput(res.suggestedName);
  presetsPanel.setStatus(`Preset aléatoire : ${res.suggestedName}`);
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
  syncFreezeButton(Boolean(initialPatch.reverbFreeze));
}
updateHistoryButtons();
updateStatusUI();
