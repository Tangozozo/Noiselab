# NoiseLab — Métriques Baseline (`BASELINE_METRICS.md`)

> Relevées juste avant le Giga Overhaul.

## 1. Dépendances (`package.json`)
- `three`: `^0.184.0` (ou version installée dans `package-lock.json`)
- `typescript`: `^5.8.3` (dev)
- `vite`: `^6.3.5` (dev)
- `vitest`: `^3.1.4` (dev)
- `@types/three`: installé (dev)

## 2. Tests & TypeScript
- `tsc --noEmit`: **0 erreur**
- `npm.cmd test` (`vitest run`): **6 fichiers · 41/41 tests passés** (4.51 s)

## 3. Build de production (`vite build`)
- `dist/index.html`: `15.77 kB` (`3.29 kB` gzip)
- `dist/assets/index-*.css`: `7.75 kB` (`2.28 kB` gzip)
- `dist/assets/index-*.js`: `66.46 kB` (`22.25 kB` gzip)
- `dist/assets/noiselab-worklet-*.js`: `11.94 kB`
- `dist/assets/wav-export-worker-*.js`: `15.24 kB`
- `dist/assets/three-*.js`: `540.76 kB` (`134.40 kB` gzip)

## 4. Benchmarks DSP & 3D mesurés
- DSP offline 5 s @ 48 kHz : `proto-a` `48.02 ms` (0.96 % RT), `proto-b` `82.51 ms` (1.65 % RT), `proto-c` `79.43 ms` (1.59 % RT).
- 3D WebGL (Chromium `1440×900`, `#vis-container` `830×784 px`) : `proto-a` `5 calls` / `23–87 FPS`, `proto-b` `1 call` / `55–87 FPS`, `proto-c` `2 calls` / `61–89 FPS`.
