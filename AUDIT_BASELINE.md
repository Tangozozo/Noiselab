# NoiseLab — Audit Baseline (`AUDIT_BASELINE.md`)

> Réalisé avant le Giga Overhaul sur le commit `baseline: NoiseLab v1.1 before giga overhaul`.

## 1. Classification des fonctionnalités existantes

| Fonctionnalité | État réel | Preuve / Fichier |
|---|---|---|
| Moteur DSP hybride temps réel (`AudioWorklet`, 0 alloc) | **Implémentée & vérifiée** | `src/synthesis/hybrid-dsp.ts`, `src/audio/noiselab-worklet.ts`, `src/modulation/modulators.ts` |
| Génération procédurale déterministe (8 familles + `Mutate` + `Undo/Redo`) | **Implémentée & vérifiée** | `src/procedural/procedural-engine.ts`, `src/procedural/patch-history.ts` |
| Analyse audio temps réel (`AnalyserNode` fftSize=2048) | **Implémentée & vérifiée** | `src/audio/feature-extractor.ts`, `tests/visualization.test.ts` |
| Scène 3D Three.js + 3 prototypes GLSL + Pan/Zoom + Routage | **Implémentée & vérifiée** | `src/visualization/three-visualizer.ts`, `src/visualization/prototypes/` |
| Presets sécurisés (`<= 64 Ko`, rejet `__proto__`, `.noiselab.json`) | **Implémentée & vérifiée** | `src/presets/preset-manager.ts`, `tests/phase8-presets-export.test.ts` |
| Export WAV asynchrone (Web Worker, boucle sans clic) | **Implémentée & vérifiée** | `src/export/wav-export-worker.ts`, `src/export/export-client.ts` |
| Cockpit 3 colonnes + modes `DIRECT` / `LAB` + Scope 2D | **Implémentée, perfectible UX/VST** | `index.html`, `src/style.css`, `src/ui/scope-canvas.ts` |
| Compatibilité Firefox / Edge / Safari | **Non testée** | `COMPATIBILITY_MATRIX.md` (Chromium + Node testés uniquement) |

## 2. Problèmes architecturaux & UX identifiés

1. **Dépendances vers `src/prototypes/`** : les modules de production (`hybrid-dsp.ts`, `procedural-engine.ts`, `feature-extractor.ts`, `three-visualizer.ts`, `wav-exporter.ts`, `main.ts`) importent `prng.ts`, `dsp-utils.ts` et `dsp-metrics.ts` depuis `src/prototypes/`. → **Migration vers `src/core/` requise**.
2. **Contrôles `Sound Design` génériques** : 6 `<input type="range">` basiques alors qu'un instrument VST gagne en lisibilité et précision avec des **encodeurs rotatifs usinés** (`RotaryKnob` SVG + clavier/molette/drag).
3. **Scroll vertical dans `AdvancedPanel`** : les 4 groupes DSP sont empilés dans le rack droit. → **Organisation en 4 onglets compacts** (`Sources` | `Reso/FM` | `Filter/Mod` | `Grit/Space`).
4. **Oscilloscope mono-mode** : `ScopeCanvas` n'affiche que la forme d'onde temporelle ; ajouter un mode **Spectre FFT (`SPEC`)** commutable au clic.
5. **Télémétrie & Shaders 3D** : expliciter `CPU X.Xms` (jamais "GPU time") et enrichir le relief métallique de `proto-a` via dérivées `dFdx`/`dFdy` + contrôles `Material` / `Glitch` / `Auto-Orbit`.
