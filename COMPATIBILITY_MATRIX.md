# NoiseLab — Matrice de Compatibilité (`COMPATIBILITY_MATRIX.md`)

| Environnement / Navigateur | Statut vérifié | Détails observés |
|---|---|---|
| **Chromium (Playwright / Vite preview)** | **Testé & Validé** | `AudioWorklet` (`48 kHz`), `AnalyserNode`, `ScopeCanvas` 2D, `ThreeVisualizer` WebGL2/GLSL (`proto-a`, `proto-b`, `proto-c`), `localStorage`, export `.wav` et `.noiselab.json` : **0 erreur console**. |
| **Node.js v24.22.0 (Vitest / Bench)** | **Testé & Validé** | 38/38 tests unitaires/intégration/stress passés ; déterminisme cross-runtime (`audioHash` identique Node ↔ Chromium). |
| **Microsoft Edge (Chromium)** | Non testé directement | Partage le même moteur Blink/V8/WebAudio que Chromium ; à confirmer manuellement. |
| **Mozilla Firefox** | **Non testé** | Risque connu : `AudioContext({ sampleRate: 48000 })` ou comportement `AudioWorklet` / `AnalyserNode` pouvant varier selon le matériel audio hôte. |
| **Apple Safari (macOS / iOS)** | **Non testé** | Risque connu : restrictions WebAudio/WebGL et gestion spécifique de `AudioContext` sur iOS. |
