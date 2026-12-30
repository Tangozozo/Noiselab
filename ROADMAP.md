# NoiseLab — Roadmap (`ROADMAP.md`)

## V1.0 — Livrée & Vérifiée
- Moteur hybride temps réel `AudioWorklet` (0 allocation dans `processBlock`, lissage anti-clic, plafond `-0.3 dBFS`).
- 8 familles sonores déterministes (PRNG Mulberry32), `Mutate`, `Undo/Redo`, `Smart Random Preset`.
- Visualisation 3D Three.js + GLSL (`Industrial Resonance`, `Digital Corruption` Bayer 4×4, `Sonic Matter` Chladni), modes `DIRECT` / `LAB (Pro)`, presets sécurisés (`<= 64 Ko`) et export WAV Web Worker.

## V2.0 — Giga Overhaul (Livrée)
- **DSP** : SVF ZDF Cytomic (Andrew Simper), `DcBlocker` stéréo post-saturation, interpolation linéaire fractionnaire (delay + Karplus-Strong), `reseed()` 0 allocation dans le worklet.
- **Analyse & 3D** : `getFloatFrequencyData()` linéaire, `SPEC LOG` 20 Hz–16 kHz, vrai palier 3D `Ultra`, recadrage caméra et routage audio → zones 3D.
- **Architecture** : `StereoBuffer` dans `src/contracts/`, `PatchController` idempotent (`basePatch` immuable), zéro import `src/prototypes/` en production.

## V2.1 — Performance & Capture (Livrée)
- Export WAV **32-bit IEEE Float** (`NL-014`).
- Enregistreur Live **`● REC WAV`** temps réel depuis l'`AudioWorklet` (`LiveAudioRecorder`).
- Capture Vidéo Audiovisuelle **`● REC WEBM`** (`canvas.captureStream()` + `MediaStreamAudioDestinationNode`).
- Partage par URL **`#v=1&...`** (`NL-015`).

## V2.2 — Profondeur Sonore, Morphing & Jeu Instrumental (Livrée)
- **Reverb algorithmique sombre FDN 4 lignes + mode `FREEZE`** (`DarkFdnReverb`, matrice Hadamard 4×4, 0 allocation) + hydratation rétrocompatible des presets V1.
- **Crossfader `Morph A ↔ B`** continu (interpolation logarithmique des fréquences, sans `reseed()`).
- **Support Web MIDI + Clavier PC chromatique** (`MidiKeyboardController`).

## V2.3 — Finition, Factory Presets & Déploiement Public (Livrée)
- **12 Factory Presets curatés** (lecture seule, validés par `validatePresetJson()`).
- **CI/CD GitHub Pages** (`.github/workflows/deploy.yml`), favicon SVG inline `NL`, métadonnées OG/SEO, `README.md`.

## Pistes futures (Post-V2.3)
- Matrice de tests CI multi-navigateurs (Playwright Chromium + Firefox) et tests manuels avec contrôleur MIDI physique.
- Export audio compressé optionnel (Opus/MP3) si un besoin utilisateur est confirmé.
