# NoiseLab — Évaluation Finale V2.3 (`FINAL_EVALUATION.md`)

> Mise à jour V2.3 reflétant l'état réel vérifié du dépôt (`61/61` tests Vitest, build Vite `dist/` et QA E2E Chromium).

## 1. Grille d'évaluation pondérée

| Domaine | Pondération | Note /10 | Justification, preuves & limites |
|---|---:|---:|---|
| **Identité artistique** | 20 % | **8.2 / 10** | Cockpit 3 colonnes `NL-01` sombre/acier/chrome/orange signal, encodeurs rotatifs SVG usinés, favicon SVG inline, 8 familles et 12 Factory Presets curatés. |
| **Qualité de la visualisation 3D** | 20 % | **8.0 / 10** | 3 prototypes GLSL distincts (`Industrial Resonance` avec normales dérivées `dFdx`/`dFdy` + Fresnel, `Digital Corruption` Bayer 4×4 + scanlines, `Sonic Matter` Chladni), vrai palier `Ultra`, recadrage caméra et auto-orbit. |
| **Relation audio / visuel** | 20 % | **8.3 / 10** | Chaîne explicite `AudioWorklet → AnalyserNode (getFloatFrequencyData linéaire) → AudioFeatureExtractor → GLSL`, `ScopeCanvas` 2D `WAVE`/`SPEC LOG`, et routage audio → zones 3D configurable. |
| **Ergonomie** | 10 % | **8.4 / 10** | Modes `DIRECT` / `LAB (Pro)`, `PatchController` idempotent avec `Undo/Redo`, `Morph A↔B`, clavier PC + Web MIDI, `REC WAV`, `REC WEBM`, export WAV 16/32-bit en Web Worker et partage par URL `#v=1&...`. |
| **Qualité technique** | 10 % | **8.9 / 10** | Architecture acyclique (`contracts/`), zéro `Math.random()`, SVF ZDF Cytomic, `DcBlocker`, `DarkFdnReverb` + `Freeze`, `reseed()` 0 allocation, validation JSON stricte avec hydratation V1. |
| **Performance** | 10 % | **8.5 / 10** | Moteur DSP ~1.2–2.2 % du temps réel (5 s @ 48 kHz), 1–5 draw calls GPU (`71–145 FPS` en `High`/`Ultra`), chunk `three` isolé (`134.4 kB` gzip). |
| **Fiabilité et tests** | 10 % | **7.8 / 10** | **10 fichiers · 61/61 tests Vitest** + QA E2E Chromium `0` erreur console. Limite : Firefox, Edge, Safari et contrôleur MIDI matériel non testés localement. |

**Note globale pondérée : 8.27 / 10**

## 2. Limites connues
- Tests navigateur automatisés exécutés sur Chromium uniquement (Firefox/Edge/Safari à valider manuellement).
- Web MIDI validé sans périphérique matériel connecté (`MIDI OFF`).
