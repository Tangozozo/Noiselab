<div align="center">

[⬅ Portail Documentation](docs/README.md) · [README](../README.md) · [Architecture](ARCHITECTURE.md) · [Performance](PERFORMANCE_REPORT.md)

</div>

# NoiseLab — Moteur Visuel 3D & Analyse Spectrale (`V2.3`)

La visualisation de NoiseLab (`src/visualization/`) est pilotée en temps réel par les données spectrales réelles du signal audio, avec **zéro allocation par frame** dans `renderFrame()`.

---

## 1. Chaîne de synchronisation Audio → GPU

```text
AudioWorklet (48 kHz)
  └─▶ AnalyserNode (fftSize = 2048, 1024 bins)
        └─▶ getFloatFrequencyData(freqDb)          [buffer Float32Array pré-alloué]
              └─▶ Magnitude linéaire : 10^(max(-100, dB) / 20)
                    └─▶ AudioFeatureFrame [0..1]
                          ├─ subBass   (20 – 120 Hz)
                          ├─ lowMid    (120 – 500 Hz)
                          ├─ highMid   (500 – 3000 Hz)
                          ├─ air       (3000 – 14000 Hz)
                          ├─ rms / peak / transient / centroidNorm
                          └─▶ applyVisualRouting() ─▶ Uniforms GLSL (ThreeVisualizer)
```

L'extraction linéaire (`AudioFeatureExtractor`, `src/audio/feature-extractor.ts`) évite les distorsions d'échelle liées au moyennage de décibels quantifiés sur 8 bits.

---

## 2. Les 3 Prototypes GLSL (`src/visualization/prototypes/`)

| Prototype | ID | Géométrie & Shaders | Palier `Ultra` |
|---|---|---|---|
| **Industrial Resonance** | `proto-a` | Icosaèdre déformé par bruit 3D + normales dérivées `dFdx`/`dFdy` + anneaux usinés avec `ShaderMaterial` (`RING_VERT`/`RING_FRAG` Fresnel + stress orange sur transitoires) | `detail = 5`, `tubular = 72` (`5` draw calls) |
| **Digital Corruption** | `proto-b` | Strates instanciées avec dithering ordonné Bayer 4×4, scanlines et aberration chromatique pilotée par `uGlitch` et `uTransient` | `256` strates instanciées (`1` draw call) |
| **Sonic Matter** | `proto-c` | Nuage de particules organisé selon des figures de Chladni (double harmonique pilotée par `uCentroid` et `uSubBass`) | `4096` particules (`2` draw calls) |

En mode `Auto`, chaque famille sonore sélectionne automatiquement le prototype et la teinte chromatique fonctionnelle associés (`FAMILY_TO_PROTO` / `FAMILY_TINTS` dans `three-visualizer.ts`).

---

## 3. Paliers de qualité, Routage & `ScopeCanvas`

- **5 paliers de qualité** : `ultra` (DPR max `2`), `high` (`1.5`), `medium` (`1.25`), `low` (`1`), `off` (coupe la boucle `setAnimationLoop(null)` pour libérer 100 % du GPU).

```mermaid
stateDiagram-v2
  [*] --> Ultra: Défaut / Choix utilisateur
  Ultra --> High: Chute FPS soutenue (post-warmup 30f)
  High --> Medium: Chute FPS soutenue
  Medium --> Low: Chute FPS soutenue
  Low --> Off: Mode Audio Only manuel
```

```mermaid
flowchart LR
  B["Bandes Audio<br/>subBass · lowMid · highMid · air · transient · rms"] --> R["applyVisualRouting()<br/>(0 alloc)"]
  R --> C1["Noyau / Onde (uSubBass)"]
  R --> C2["Anneaux / Strates (uLowMid)"]
  R --> C3["Éclats / Glitch (uTransient)"]
  R --> C4["Détails / Particules (uAir / uHighMid)"]
```
- **Dégradation adaptative** : si le temps CPU de soumission ou le FPS chute durablement après la fenêtre de chauffe (`30` frames), `ThreeVisualizer` rétrograde automatiquement d'un palier et notifie le sélecteur UI.
- **Tiroir `Cadrage & Routage`** :
  - Recadrage caméra (`Pan X`, `Pan Y`, `Zoom`), `Auto-Orbit` (suspendu automatiquement pendant un drag souris), `Material` et `Glitch`.
  - Matrice de routage audio → 3D permettant d'assigner indépendamment `Noyau / Onde`, `Anneaux / Strates`, `Éclats / Glitch` et `Détails / Particules` à n'importe quelle bande (`subBass`, `lowMid`, `highMid`, `air`, `transient`, `rms`, `off`).
- **`ScopeCanvas` (`src/ui/scope-canvas.ts`)** : buffers alignés sur `analyser.fftSize` et `frequencyBinCount`, commutable au clic entre **`WAVE`** (oscilloscope) et **`SPEC LOG`** (64 barres logarithmiques `20 Hz – 16 kHz`).
