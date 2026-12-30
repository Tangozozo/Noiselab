<div align="center">

[⬅ Portail Documentation](docs/README.md) · [README](../README.md) · [Tests](TEST_REPORT.md) · [Visualisation 3D](VISUALIZATION_DESIGN.md)

</div>

# NoiseLab — Rapport de Performance (`V2.3`)

<div align="center">
  <img src="docs/assets/benchmarks-chart.svg" alt="Benchmarks DSP, 3D Ultra et Bundles dist/" width="100%" />
</div>

Toutes les métriques ci-dessous proviennent de mesures réelles exécutées sur le dépôt (`npm run bench` sous Node.js v24.22.0, `npm run build`, et Chromium `1440×900` sur `http://localhost:4173/`).

---

## 1. Benchmarks DSP (`npm run bench` — 5 s @ 48 kHz)

| Prototype / Modulateur | Temps moyen (5 s audio) | Ratio Temps Réel | RMS / Peak | Clics / NaN / Inf | Hash déterministe |
|---|---:|---:|---:|---:|---|
| `proto-a-subtractive` | `59.02 ms` | `1.18 % RT` | `-6.08 / -3.98 dBFS` | `0 / 0 / 0` | `ad6be58a` |
| `proto-b-industrial` | `107.35 ms` | `2.15 % RT` | `-6.41 / -3.38 dBFS` | `0 / 0 / 0` | `7b22ef98` |
| `proto-c-experimental` | `102.83 ms` | `2.06 % RT` | `-6.27 / -3.92 dBFS` | `0 / 0 / 0` | `02f846a9` |
| `chaos-lorenz` (5 seeds) | `20.82 ms` | — | — | `0 / 0 / 0` | Vérifié |
| `random-sh` (5 seeds) | `16.95 ms` | — | — | `0 / 0 / 0` | Vérifié |

---

## 2. Rendu 3D WebGL / GLSL (Chromium `1440×900`, palier `Ultra`)

| Prototype | FPS mesuré | Soumission CPU frame | Draw calls GPU | Géométrie |
|---|---:|---:|---:|---|
| `proto-a` (`Industrial Resonance`) | `144 FPS` | `0.3 ms` | `5` calls | `3312` triangles |
| `proto-b` (`Digital Corruption`) | `143 FPS` | `0.2 ms` | `1` call | `3072` triangles |
| `proto-c` (`Sonic Matter`) | `145 FPS` | `0.3 ms` | `2` calls | `4096` particules |

*Note : la télémétrie affiche explicitement le temps de soumission CPU (`CPU X.Xms`) et non un temps GPU estimé.*

---

## 3. Taille des artefacts de production (`dist/` — V2.3)

| Fichier | Taille brute | Taille gzip | Rôle |
|---|---:|---:|---|
| `dist/index.html` | `18.68 kB` | `4.28 kB` | Shell HTML + favicon SVG inline |
| `dist/assets/index-*.css` | `10.38 kB` | `2.93 kB` | Thème laboratoire `NL-01` |
| `dist/assets/index-*.js` | `108.48 kB` | `34.83 kB` | Application UI + moteurs TS |
| `dist/assets/noiselab-worklet-*.js` | `16.41 kB` | — | `AudioWorkletProcessor` DSP temps réel |
| `dist/assets/wav-export-worker-*.js` | `19.65 kB` | — | Export WAV asynchrone (PCM16 & Float32) |
| `dist/assets/three-*.js` | `540.76 kB` | `134.40 kB` | Chunk Three.js isolé |
