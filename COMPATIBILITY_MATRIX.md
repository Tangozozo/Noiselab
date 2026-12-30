# NoiseLab — Matrice de Compatibilité (`COMPATIBILITY_MATRIX.md`)

| Environnement / Navigateur | Statut vérifié | Détails observés |
|---|---|---|
| **Chromium (Playwright / Vite preview, 1440×900)** | **Testé & Validé (V2.3)** | `AudioWorklet` (`48 kHz`), `AnalyserNode` (`getFloatFrequencyData`), `ScopeCanvas` (`WAVE` / `SPEC LOG`), `ThreeVisualizer` WebGL2/GLSL (`proto-a/b/c` jusqu'à `Ultra`), `MediaRecorder` WebM, `REC WAV`, `FREEZE`, `Morph A↔B`, Clavier PC, `Web MIDI` (`MIDI OFF` sans périphérique), Factory Presets (`<optgroup>`) et partage URL : **0 erreur console/WebGL**. |
| **Node.js v24.22.0 (Vitest / Bench)** | **Testé & Validé (V2.3)** | 10 fichiers · **61/61 tests** unitaires, intégration, stabilité et sécurité passés ; déterminisme cross-runtime (`audioHash` identique). |
| **Microsoft Edge (Chromium)** | Non testé directement | Partage le même moteur Blink/V8/WebAudio que Chromium ; à confirmer manuellement. |
| **Mozilla Firefox** | **Non testé** | Risque connu : `MediaRecorder` WebM et `AudioContext({ sampleRate: 48000 })` / `Web MIDI` (permission explicite) peuvent varier selon la configuration hôte. |
| **Apple Safari (macOS / iOS)** | **Non testé** | Risque connu : `Web MIDI` non supporté nativement, support `MediaRecorder` WebM limité/absent selon version, et restrictions iOS sur `AudioContext`. |
