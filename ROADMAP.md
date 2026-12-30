# NoiseLab — Roadmap Post-V1 (`ROADMAP.md`)

## V1.0 — Livrée & Vérifiée
- Moteur hybride temps réel `AudioWorklet` (0 allocation dans `processBlock`, lissage anti-clic, plafond `-0.3 dBFS`).
- 8 familles sonores déterministes (PRNG Mulberry32), `Mutate`, `Undo/Redo` complet (macros + panneau avancé).
- Visualisation 3D Three.js + GLSL (`Industrial Resonance`, `Digital Corruption` Bayer 4x4, `Sonic Matter` Chladni), mode `Auto` par famille, caméra orbite/zoom/reset, 5 paliers (`Ultra`..`Off`).
- Modes `DIRECT` / `LAB (Pro)`, oscilloscope 2D, presets sécurisés (`<= 64 Ko`), export WAV Mono/Stéréo 44.1/48 kHz avec boucle crossfade sans clic.

## V1.1 — Consolidation Technique & Cross-Browser
1. **Export WAV asynchrone (Web Worker)** (`done`) : `exportPatchToWav` déporté dans `wav-export-worker.ts` (zero-copy `Transferable`).
2. **Refactoring `src/core/`** (`todo`) : déplacer `prng.ts`, `dsp-utils.ts`, `dsp-metrics.ts` hors de `src/prototypes/`.
3. **CI Multi-Navigateurs** (`todo`) : ajouter tests Playwright automatisés sur Chromium + Firefox (+ vérification manuelle Edge/Safari) dans `COMPATIBILITY_MATRIX.md`.

## V1.2 — Extensions Produit (P3)
1. **Export WAV Float32** (`NL-014`).
2. **Partage rapide par URL courte** (`NL-015` : seed + famille + macros encodés).
3. **Post-processing GLSL optionnel** (palier `Ultra` uniquement, sous réserve de maintenir ≥ 60 FPS).
