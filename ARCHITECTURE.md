# NoiseLab — Architecture Technique (ARCHITECTURE.md)

## 1. Principes directeurs
- **Graphe de dépendances strictement acyclique** : aucun module bas niveau n'importe un module haut niveau ou l'UI.
- **Séparation temps réel / thread principal** : le DSP personnalisé s'exécute dans un `AudioWorklet` sans allocation dynamique ni accès DOM.
- **Moteur pur partagé** : les mêmes algorithmes DSP purs alimentent l'`AudioWorklet` temps réel et le rendu hors ligne (`export` / tests Vitest), garantissant la cohérence écoute ↔ export WAV.

## 2. Modules et responsabilités

| Module | Dossier | Responsabilité | Dépendances autorisées |
|---|---|---|---|
| **Contracts** | `src/contracts/` | Interfaces, schémas, types de patchs et ports | Aucune |
| **Procedural** | `src/procedural/` | PRNG Mulberry32, 8 familles, contraintes inter-paramètres, variations | `contracts` |
| **Synthesis** | `src/synthesis/` | Primitives DSP pures (PolyBLEP, Karplus-Strong, FM, RingMod, SVF, Sat, Granulaire) | `contracts` |
| **Modulation** | `src/modulation/` | Lorenz, LFO, Sample & Hold, Wow/Flutter | `contracts` |
| **Audio Engine** | `src/audio/` | Cycle de vie `AudioContext`, chargement `AudioWorklet` (`?worker&url`), rampes `AudioParam`, `AnalyserNode`, extraction `AudioFeatureFrame` | `contracts`, `synthesis`, `modulation` |
| **Visualization** | `src/visualization/` | Scène Three.js, shaders GLSL, qualité adaptative (`high`/`medium`/`low`/`off`) | `contracts` |
| **Presets** | `src/presets/` | Sérialisation JSON, validation stricte (≤ 64 Ko), migration de version, `localStorage` | `contracts` |
| **Export** | `src/export/` | Rendu hors ligne déterministe, crossfade de boucle sans clic, encodage WAV PCM 16-bit | `contracts`, `synthesis`, `modulation`, `procedural` |
| **User Interface** | `src/ui/` | Console laboratoire sombre, liaisons DOM accessibles, orchestration | Tous les ports (`contracts`, `audio`, `procedural`, `visualization`, `presets`, `export`) |

## 3. Graphe de dépendances acyclique

```mermaid
flowchart LR
  contracts["contracts (types purs)"]
  procedural["procedural"]
  synthesis["synthesis (DSP pur)"]
  modulation["modulation"]
  audio["audio (AudioWorklet + Web Audio)"]
  visualization["visualization (Three.js + GLSL)"]
  presets["presets (JSON + sécurité)"]
  exportMod["export (Offline + WAV)"]
  ui["ui (Console laboratoire)"]

  procedural --> contracts
  synthesis --> contracts
  modulation --> contracts
  audio --> contracts
  audio --> synthesis
  audio --> modulation
  visualization --> contracts
  presets --> contracts
  exportMod --> contracts
  exportMod --> synthesis
  exportMod --> modulation
  exportMod --> procedural
  ui --> audio
  ui --> procedural
  ui --> visualization
  ui --> presets
  ui --> exportMod
```

## 4. Lots parallélisables (Phases 5 à 8)
Une fois `src/contracts/` figé et compilé :
1. **Lot A (Audio)** : `synthesis` + `modulation` + `audio` (`AudioWorklet` + VS1).
2. **Lot B (Procédural & Persistance)** : `procedural` + `presets` (indépendants du Web Audio API).
3. **Lot C (Visualisation)** : `visualization` (dépend uniquement de `AudioFeatureFrame` dans `contracts`, testable avec des frames synthétiques).
4. **Lot D (Export)** : `export` (dès que `synthesis` + `modulation` sont stables).
