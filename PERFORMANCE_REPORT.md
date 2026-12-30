# NoiseLab — Rapport de Performance (`PERFORMANCE_REPORT.md`)

> Toutes les valeurs ci-dessous proviennent de mesures réelles (Node v24.22.0 / Vitest + Chromium via Vite preview build de production).

## 1. Performance DSP (rendu offline 5 s @ 48 kHz stéréo)
- `proto-a-subtractive` : **48.02 ms** (**0.96 %** du temps réel).
- `proto-b-industrial` : **82.51 ms** (**1.65 %** du temps réel).
- `proto-c-experimental` : **79.43 ms** (**1.59 %** du temps réel).
- Expérience `Lorenz` vs `Sample & Hold` (3 s @ 48 kHz, moyenne 10 seeds) : **15.40 ms** vs **14.10 ms**.
- **Optimisation temps réel post-audit** : suppression des allocations d'objets `{ x, y, z }` par échantillon dans `LorenzModulator.step()` et du tableau temporaire dans `HybridDspEngine` (zéro allocation dans `processBlock()`).

## 2. Performance Graphique 3D (Three.js + GLSL, Chromium)
Mesures relevées dans `#vis-telemetry` sous audio `AudioWorklet` actif (`48 kHz`) :
- **`proto-a` (Industrial Resonance)** : **5 draw calls**, 180–320 geom (`LOW`/`MEDIUM`), **0.2 ms** CPU submit, **24–87 FPS** (87 FPS stabilisé hors charge script).
- **`proto-b` (Digital Corruption)** : **1 draw call** (`InstancedMesh`), 768 geom (`LOW`), **0.1–0.3 ms** CPU submit, **28–87 FPS**.
- **`proto-c` (Sonic Matter)** : **2 draw calls**, 500 geom (`LOW`), **0.1–0.2 ms** CPU submit, **26–89 FPS**.
- **Observation** : en environnement headless/automatisé, la dégradation adaptative a basculé `HIGH → MEDIUM → LOW` lorsque le navigateur descendait sous 30 FPS durant l'exécution de scripts E2E.

## 3. Taille du build de production (`vite build`)
- `dist/index.html` : `9.31 kB` (`2.51 kB` gzip)
- `dist/assets/noiselab-worklet-*.js` : `11.85 kB` (chunk dédié `AudioWorklet`)
- `dist/assets/index-*.css` : `5.73 kB` (`1.66 kB` gzip)
- `dist/assets/index-*.js` : `62.57 kB` (`21.00 kB` gzip)
- `dist/assets/three-*.js` : `540.76 kB` (`134.40 kB` gzip, chunk isolé)
