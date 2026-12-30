import { MAX_PRESET_BYTES, type MacroParams, type SynthPatch } from '../contracts/index.ts';
import {
  deletePresetFromStorage,
  loadSavedPresets,
  savePresetToStorage,
  serializePreset,
  validatePresetJson,
} from '../presets/preset-manager.ts';
import {
  FACTORY_PRESETS,
  getFactoryPreset,
  isFactoryPresetName,
} from '../presets/factory-presets.ts';

export interface PresetsPanelDeps {
  getCurrentPatch: () => SynthPatch;
  readMacros: () => MacroParams;
  onLoadPatch: (patch: SynthPatch) => void;
}

export class PresetsPanel {
  private readonly factoryQuickSelect = document.getElementById('factory-quick-select') as HTMLSelectElement;
  private readonly presetNameInput = document.getElementById('preset-name') as HTMLInputElement;
  private readonly btnSave = document.getElementById('btn-preset-save') as HTMLButtonElement;
  private readonly listSelect = document.getElementById('preset-list') as HTMLSelectElement;
  private readonly btnLoad = document.getElementById('btn-preset-load') as HTMLButtonElement;
  private readonly btnDel = document.getElementById('btn-preset-del') as HTMLButtonElement;
  private readonly btnExport = document.getElementById('btn-preset-export') as HTMLButtonElement;
  private readonly importFile = document.getElementById('preset-import-file') as HTMLInputElement;
  private readonly statusEl = document.getElementById('preset-status') as HTMLParagraphElement;
  private deleteConfirmName: string | null = null;
  private deleteConfirmTimer: number | null = null;
  private activePresetName: string | null = null;
  private isModified = false;

  constructor(private readonly deps: PresetsPanelDeps) {
    for (const fp of FACTORY_PRESETS) {
      const opt = document.createElement('option');
      opt.value = fp.name;
      opt.textContent = `${fp.name} (${fp.patch.family})`;
      this.factoryQuickSelect.appendChild(opt);
    }

    this.factoryQuickSelect.addEventListener('change', () => {
      const name = this.factoryQuickSelect.value;
      if (!name) return;
      const found = getFactoryPreset(name);
      if (!found) return;
      this.deps.onLoadPatch(found.patch);
      this.listSelect.value = `factory:${found.name}`;
      this.syncDeleteState();
      this.setLoadedPreset(found.name, `Preset d'usine "${found.name}" chargé.`);
    });

    this.listSelect.addEventListener('change', () => this.syncDeleteState());

    this.btnSave.addEventListener('click', () => {
      const current = this.deps.getCurrentPatch();
      const name = (this.presetNameInput.value.trim() || `${current.family}-${current.seed}`).slice(0, 64);
      if (isFactoryPresetName(name)) {
        this.setStatus(`"${name}" est un preset d'usine en lecture seule.`);
        return;
      }
      const raw = serializePreset(name, this.deps.readMacros(), current);
      const check = validatePresetJson(raw);
      if (!check.ok) {
        this.setStatus(check.error);
        return;
      }
      if (savePresetToStorage(check.preset)) {
        this.refreshList(`user:${check.preset.name}`);
        this.setLoadedPreset(check.preset.name, `Preset "${check.preset.name}" sauvegardé.`);
        this.presetNameInput.value = '';
      } else {
        this.setStatus('Impossible de sauvegarder (stockage local plein).');
      }
    });

    this.btnLoad.addEventListener('click', () => {
      const selected = this.listSelect.value;
      if (!selected) return;
      if (selected.startsWith('factory:')) {
        const found = getFactoryPreset(selected.slice('factory:'.length));
        if (!found) return;
        this.factoryQuickSelect.value = found.name;
        this.deps.onLoadPatch(found.patch);
        this.setLoadedPreset(found.name, `Preset d'usine "${found.name}" chargé.`);
        return;
      }
      const uName = selected.startsWith('user:') ? selected.slice('user:'.length) : selected;
      const found = loadSavedPresets().find((p) => p.name === uName);
      if (!found) {
        this.setStatus('Preset introuvable.');
        return;
      }
      this.deps.onLoadPatch(found.patch);
      this.setLoadedPreset(found.name, `Preset "${found.name}" chargé.`);
    });

    this.btnDel.addEventListener('click', () => {
      const selected = this.listSelect.value;
      if (!selected || selected.startsWith('factory:')) return;
      const uName = selected.startsWith('user:') ? selected.slice('user:'.length) : selected;
      if (this.deleteConfirmName !== uName) {
        this.deleteConfirmName = uName;
        this.btnDel.textContent = 'Confirmer ?';
        this.btnDel.classList.add('recording');
        if (this.deleteConfirmTimer !== null) window.clearTimeout(this.deleteConfirmTimer);
        this.deleteConfirmTimer = window.setTimeout(() => this.clearDeleteConfirm(), 3000);
        return;
      }
      this.clearDeleteConfirm();
      deletePresetFromStorage(uName);
      this.refreshList();
      this.setStatus(`Preset "${uName}" supprimé.`);
    });

    this.btnExport.addEventListener('click', () => {
      const current = this.deps.getCurrentPatch();
      const name = (this.presetNameInput.value.trim() || `${current.family}-${current.seed}`).slice(0, 64);
      const json = serializePreset(name, this.deps.readMacros(), current);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${name.replace(/[^a-z0-9_-]/gi, '_')}.noiselab.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.setStatus('Fichier .noiselab.json exporté.');
    });

    this.importFile.addEventListener('change', async () => {
      const file = this.importFile.files?.[0];
      this.importFile.value = '';
      if (!file) return;
      if (file.size > MAX_PRESET_BYTES) {
        this.setStatus(`Fichier refusé (> ${MAX_PRESET_BYTES} octets).`);
        return;
      }
      const res = validatePresetJson(await file.text());
      if (!res.ok) {
        this.setStatus(`Import refusé : ${res.error}`);
        return;
      }
      savePresetToStorage(res.preset);
      this.refreshList(`user:${res.preset.name}`);
      this.deps.onLoadPatch(res.preset.patch);
      this.setLoadedPreset(res.preset.name, `Preset "${res.preset.name}" importé et activé.`);
    });

    this.refreshList();
  }

  setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  setLoadedPreset(name: string, statusText: string): void {
    this.activePresetName = name;
    this.isModified = false;
    this.statusEl.textContent = statusText;
  }

  markModified(): void {
    if (!this.activePresetName || this.isModified) return;
    this.isModified = true;
    this.statusEl.textContent = `● ${this.activePresetName} (modifié)`;
  }

  clearLoadedPreset(): void {
    this.activePresetName = null;
    this.isModified = false;
  }

  setPresetNameInput(name: string): void {
    this.presetNameInput.value = name;
  }

  private clearDeleteConfirm(): void {
    this.deleteConfirmName = null;
    if (this.deleteConfirmTimer !== null) {
      window.clearTimeout(this.deleteConfirmTimer);
      this.deleteConfirmTimer = null;
    }
    this.btnDel.textContent = '✕';
    this.btnDel.classList.remove('recording');
  }

  private syncDeleteState(): void {
    this.clearDeleteConfirm();
    const val = this.listSelect.value;
    this.btnDel.disabled = !val || val.startsWith('factory:');
  }

  private refreshList(selectValue?: string): void {
    const userPresets = loadSavedPresets();
    this.listSelect.innerHTML = '';

    const factoryGroup = document.createElement('optgroup');
    factoryGroup.label = `FACTORY PRESETS (${FACTORY_PRESETS.length})`;
    for (const fp of FACTORY_PRESETS) {
      const opt = document.createElement('option');
      opt.value = `factory:${fp.name}`;
      opt.textContent = `${fp.name} (${fp.patch.family})`;
      factoryGroup.appendChild(opt);
    }
    this.listSelect.appendChild(factoryGroup);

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
    this.listSelect.appendChild(userGroup);

    this.btnLoad.disabled = false;
    if (selectValue) {
      this.listSelect.value = selectValue;
    }
    this.syncDeleteState();
  }
}
