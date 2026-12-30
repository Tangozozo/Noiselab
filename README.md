<div align="center">

<img src="docs/assets/banner.svg" alt="NoiseLab — Procedural Audiovisual Instrument" width="100%" />

<br /><br />

**Instrument numérique de synthèse sonore procédurale & laboratoire audiovisuel 3D temps réel.**  
*Conçu pour le sound design expérimental, les textures industrielles, le dark ambient et la capture audiovisuelle — 100 % client-side.*

<p>
  <a href="https://tangozozo.github.io/Noiselab/">
    <img src="https://img.shields.io/badge/LIVE_DEMO-NoiseLab_V2.3-f97316?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live Demo" />
  </a>
  <a href="https://github.com/Tangozozo/Noiselab/actions/workflows/deploy.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/Tangozozo/Noiselab/deploy.yml?style=for-the-badge&label=PAGES_CI" alt="Deploy Status" />
  </a>
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-6.3-646cff?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/Three.js-WebGL%2FGLSL-000000?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Vitest-61%2F61_PASS-22c55e?style=for-the-badge" alt="Tests" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-8e98a8?style=for-the-badge" alt="MIT License" />
  </a>
</p>

<p>
  <a href="https://tangozozo.github.io/Noiselab/"><strong>▶ Ouvrir l'instrument en ligne</strong></a> ·
  <a href="#-architecture--chaîne-du-signal">Architecture</a> ·
  <a href="#-8-familles-sonores--12-factory-presets">Familles & Presets</a> ·
  <a href="#-guide-dutilisation--contrôles">Guide & Web MIDI</a> ·
  <a href="#-benchmarks--qualité-mesurée">Benchmarks</a> ·
  <a href="CONTRIBUTING.md">Contribuer</a>
</p>

</div>

---

<div align="center">
  <img src="docs/assets/noiselab-cockpit.png" alt="Cockpit NoiseLab V2.3 en mode LAB (Cold Steel Tank, Ultra 3D)" width="100%" />
  <br />
  <sub><em>Cockpit 3 colonnes en mode <strong>LAB (Pro)</strong> : preset d'usine <strong>Cold Steel Tank</strong>, moteur 3D <strong>Industrial Resonance</strong> en qualité <strong>Ultra</strong>, encodeurs rotatifs SVG et oscilloscope temps réel.</em></sub>
</div>

---

## ✨ Ce qui distingue NoiseLab

| Pilier | Implémentation réelle |
|---|---|
| **Moteur DSP temps réel 0 allocation** | `HybridDspEngine` exécuté dans un `AudioWorkletProcessor` dédié (`48 kHz`), zéro allocation dynamique dans `processBlock()`, lissage anti-clic (20 ms), `DcBlocker` stéréo et plafond de sécurité **`-0.3 dBFS`**. |
| **Synthèse hybride & FDN Reverb Freeze** | Sub PolyBLEP, bruits (blanc, rose, brun), ronflement 50/60 Hz, craquements, 3 lignes Karplus-Strong, FM 2-op + Ring Mod, micro-granulaire 4 slots, **SVF ZDF Cytomic**, delay interpolé et **Reverb sombre FDN 4 lignes (Hadamard 4×4) + mode `FREEZE`**. |
| **Déterminisme strict** | PRNG **Mulberry32** (`0` appel `Math.random()`), `reseed()` zéro allocation en place, `PatchController` idempotent séparant `basePatch` et macros, reproductibilité bit-à-bit entre temps réel et export offline. |
| **3 moteurs 3D GLSL réactifs au signal** | Extraction spectrale linéaire via `AnalyserNode.getFloatFrequencyData()` (`10^(db/20)`) pilotant `Industrial Resonance`, `Digital Corruption` (Bayer 4×4 + aberration) et `Sonic Matter` (Chladni) jusqu'à **4096 particules** (`Ultra`). |
| **Jeu instrumental & Morphing** | Crossfader continu **`Morph A ↔ B`** (interpolation logarithmique des fréquences sans `reseed()`), clavier PC chromatique 2 octaves et support **Web MIDI** (Notes + CC). |
| **Capture & Partage instantané** | Export WAV **16-bit PCM & 32-bit IEEE Float** en Web Worker (boucle crossfade sans clic), **Enregistreur Live (`● REC WAV`)**, **Capture Vidéo (`● REC WEBM`)** et partage par URL **`#v=1&...`**. |

---

## 🧭 Architecture & Chaîne du signal

<div align="center">
  <img src="docs/assets/dsp-pipeline.svg" alt="NoiseLab Hybrid DSP & Audiovisual Pipeline" width="100%" />
</div>

<br />

L'architecture suit un graphe acyclique strict : `src/contracts/` ne dépend d'aucun module, et les couches DSP / procédurales n'importent jamais l'interface.

```mermaid
flowchart LR
  subgraph DSP ["AudioWorklet Thread (0 alloc · 48 kHz)"]
    SRC["Sub PolyBLEP + Noise<br/>Karplus-Strong (x3) + FM/Ring + Grain"] --> SVF["ZDF SVF<br/>(LP / BP / HP)"]
    SVF --> SAT["Bit-Grit + Sat Asym<br/>+ DcBlocker Stéréo"]
    SAT --> DEL["Delay Stéréo<br/>(Interpolation linéaire)"]
    DEL --> FDN["Dark FDN Reverb 4x4<br/>(+ Mode FREEZE)"]
    FDN --> LIM["Limiteur -0.3 dBFS<br/>+ Anti-NaN/Inf"]
  end

  LIM --> ANA["AnalyserNode<br/>(getFloatFrequencyData)"]
  ANA --> OUT["Sortie Audio +<br/>MediaStreamDestination"]
  ANA --> FEAT["AudioFeatureExtractor<br/>(Sub / LowMid / HighMid / Air / Transients)"]
  FEAT --> THREE["ThreeVisualizer<br/>(Proto A/B/C · Ultra..Off)"]
  ANA --> SCOPE["ScopeCanvas 2D<br/>(WAVE / SPEC LOG 20Hz–16kHz)"]
  OUT --> WEBM["LiveVideoRecorder (.webm)<br/>+ LiveAudioRecorder (.wav)"]
```

<details>
<summary><strong>📂 Arborescence détaillée de <code>src/</code></strong></summary>

```text
src/
├── contracts/       # Interfaces & types purs (SynthPatch, AudioEnginePort, PresetSchemaV1)
├── core/            # PRNG Mulberry32, SVF ZDF Cytomic, DcBlocker, PinkNoiseFilter, métriques
├── modulation/      # LorenzModulator, SampleAndHoldModulator, LfoModulator (0 alloc)
├── synthesis/       # HybridDspEngine & DarkFdnReverb (partagés AudioWorklet ↔ Offline)
├── audio/           # AudioEngine, noiselab-worklet.ts, AudioFeatureExtractor
├── procedural/      # ProceduralEngine (8 familles, Smart Random) & morphPatches (A ↔ B)
├── visualization/   # ThreeVisualizer + 3 prototypes GLSL (proto-a, proto-b, proto-c)
├── presets/         # Validation JSON (<= 64 Ko), Factory Presets (12), url-share.ts (#v=1)
├── export/          # Encodeurs WAV 16/32-bit, Web Worker, LiveAudioRecorder & LiveVideoRecorder
└── ui/              # PatchController, RotaryKnob, AdvancedPanel, ScopeCanvas, MidiKeyboardController
```

</details>

---

## 🎛️ 8 Familles Sonores & 12 Factory Presets

Chaque famille possède un profil DSP, une plage de fréquence fondamentale et un comportement visuel 3D dédié :

| Famille (`SoundFamilyId`) | Caractère sonore | Modules dominants | Visuel 3D Auto |
|---|---|---|---|
| `industrial-machinery` | Impulsions lourdes, résonateurs graves, saturation asymétrique | Sub + Karplus-Strong + Lorenz | `Proto A` — Industrial Resonance |
| `electrical-interference` | Ronflement secteur 50/60 Hz, arcs électriques, S&H rapide | Hum + Crackle + Ring Mod | `Proto B` — Digital Corruption |
| `mechanical-decay` | Usure magnétique, wow/flutter prononcé, résonances amorties | Pink/Brown Noise + Wow + FDN | `Proto A` — Industrial Resonance |
| `radio-transmission` | Ondes courtes, porteuses FM instables, filtre bande étroit | FM + Ring Mod + BP + S&H | `Proto B` — Digital Corruption |
| `digital-corruption` | Bit-grit agressif, aliasing sale, FM feedback dur, glitches | Bit-Grit + FM Feedback + S&H | `Proto B` — Digital Corruption |
| `dystopian-atmospheres` | Drones sub-graves, nuages granulaires sombres, longue queue FDN | Sub + Grain + Lorenz + FDN | `Proto C` — Sonic Matter |
| `metallic-resonance` | Banc Karplus-Strong inharmonique à Q élevé, échos froids | Karplus-Strong (Q haut) + FDN | `Proto A` — Industrial Resonance |
| `synthetic-environments` | Textures évolutives FM + Ring Mod + granulaire | FM + Ring Mod + Grain + FDN | `Proto C` — Sonic Matter |

<details>
<summary><strong>🎹 Liste des 12 Factory Presets curatés (lecture seule)</strong></summary>

1. **Iron Silo** (`industrial-machinery`) — `factory-iron-silo`
2. **Subway Arc 50Hz** (`electrical-interference`) — `factory-subway-arc`
3. **Corroded Tape Reel** (`mechanical-decay`) — `factory-tape-reel`
4. **Numbers Station 4.8k** (`radio-transmission`) — `factory-numbers-48k`
5. **Bitrot Frame** (`digital-corruption`) — `factory-bitrot`
6. **Abyssal Sub-Vault** (`dystopian-atmospheres`) — `factory-sub-vault`
7. **Cold Steel Tank** (`metallic-resonance`) — `factory-steel-tank`
8. **Synthetic Fauna** (`synthetic-environments`) — `factory-synth-fauna`
9. **Foundry Piston** (`industrial-machinery`) — `factory-foundry-piston`
10. **Cryo Chamber** (`dystopian-atmospheres`) — `factory-cryo-chamber`
11. **Signal Rupture** (`digital-corruption`) — `factory-signal-rupture`
12. **Bell Reactor** (`metallic-resonance`) — `factory-bell-reactor`

</details>

---

## 🧊 Moteur Visuel 3D GLSL

| Prototype | Technique GLSL & Géométrie | Palier `Ultra` |
|---|---|---|
| **A — Industrial Resonance** | Icosaèdre déformé par bruit 3D + normales dérivées `dFdx`/`dFdy` + anneaux usinés avec shader Fresnel & stress orange sur transitoires | `detail = 5`, `tubular = 72` (`5` draw calls) |
| **B — Digital Corruption** | Strates instanciées avec dithering Bayer 4×4, scanlines et aberration chromatique pilotée par `uGlitch` / `uTransient` | `256` strates instanciées (`1` draw call) |
| **C — Sonic Matter** | Particules organisées selon figures harmoniques de Chladni pilotées par `uCentroid` et `uSubBass` | `4096` particules (`2` draw calls) |

- **5 paliers de qualité** : `Ultra` · `High` · `Medium` · `Low` · `Off (Audio only)` avec rétrogradation automatique adaptative.
- **Contrôle caméra** : Orbite, Pan (clic droit / mode Déplacer), Zoom molette, Auto-Orbit, tiroir **Cadrage & Routage** (routage libre des bandes `Sub-Bass`, `Low-Mid`, `High-Mid`, `Air`, `Transients`, `RMS` vers les 4 zones 3D) et mode **Focus 3D**.

---

## 🎮 Guide d'utilisation & Contrôles

### Modes d'interface & Raccourcis
- **`DIRECT`** : prise en main immédiate (Presets d'usine, Famille, Seed, `Mutate`, `Random Preset`, `Morph A ↔ B`, 6 encodeurs rotatifs).
- **`LAB (Pro)`** : débloque l'éditeur DSP à 4 onglets (`Sources`, `Reso / FM`, `Filter / Mod`, `Grit / Space` incluant `Reverb Mix/Decay/Damp`), la gestion complète des presets `.noiselab.json`, les options d'export WAV avancé et la télémétrie temps réel.
- **`Espace`** : Start / Stop audio (hors champs de saisie).
- **Oscilloscope `#scope-canvas`** : clic pour basculer **`WAVE`** ↔ **`SPEC LOG`** (`20 Hz – 16 kHz`).

### Clavier PC (`KB`) & Web MIDI (`MIDI`)

<div align="center">
  <img src="docs/assets/keyboard-midi-map.svg" alt="Clavier PC chromatique et mapping Web MIDI CC" width="100%" />
</div>

<br />

- Activez **`KB`** pour jouer `baseFreqHz` chromatiquement sur 2 octaves (indépendant AZERTY/QWERTY via `KeyboardEvent.code`) :
  - Octave grave : `Z S X D C V G B H N J M` (`C2..B2`)
  - Octave aiguë : `Q 2 W 3 E R 5 T 6 Y 7 U I` (`C3..C4`)
  - Décalage d'octave : `[` / `]` (`-1` à `+2`)
- Cliquez **`MIDI`** pour connecter vos périphériques Web MIDI (Note On → hauteur + mapping CC par défaut) :

| CC MIDI | Macro NoiseLab | Plage |
|---|---|---|
| `CC 21` | `Base Freq` | `24 – 440 Hz` |
| `CC 74` / `CC 22` | `Tone` | `0.00 – 1.00` |
| `CC 71` / `CC 23` | `Grit` | `0.00 – 1.00` |
| `CC 1` / `CC 73` / `CC 24` | `Chaos` | `0.00 – 1.00` |
| `CC 91` / `CC 25` | `Space` | `0.00 – 1.00` |
| `CC 7` / `CC 26` | `Master Gain` | `0.00 – 1.00` |

---

## 📊 Benchmarks & Qualité mesurée

<div align="center">
  <img src="docs/assets/benchmarks-chart.svg" alt="Benchmarks DSP, Rendu 3D Ultra et Bundles dist/" width="100%" />
</div>

<br />

Mesures réelles exécutées sur Node.js v24 (`npm run bench` — rendu 5 s @ 48 kHz) et Chromium `1440×900` :

| Cible | Temps de rendu (5 s) | Ratio Temps Réel | Clics / NaN / Inf |
|---|---:|---:|---:|
| `proto-a-subtractive` | `59.02 ms` | `1.18 % RT` | `0 / 0 / 0` |
| `proto-b-industrial` | `107.35 ms` | `2.15 % RT` | `0 / 0 / 0` |
| `proto-c-experimental` | `102.83 ms` | `2.06 % RT` | `0 / 0 / 0` |
| **Suite Vitest (V2.3)** | `9.53 s` | **10 fichiers · 61/61 passés** | `0` échec |
| **Chromium 3D `Ultra`** | `71 – 145 FPS` | `1 – 5` draw calls GPU | `0` erreur console/WebGL |

- **Sécurité presets** : validation stricte (`<= 64 Ko`), rejet de `__proto__` / `constructor` / `prototype`, hydratation rétrocompatible des presets V1.
- **Bundles `dist/`** : `index.js` `108.48 kB` (`34.83 kB` gzip), `noiselab-worklet.js` `16.41 kB`, `wav-export-worker.js` `19.65 kB`, chunk isolé `three.js` `540.76 kB` (`134.40 kB` gzip).

---

## 🚀 Installation & Déploiement

```bash
git clone https://github.com/Tangozozo/Noiselab.git
cd Noiselab
npm install
npm run dev       # Serveur de développement Vite
npm test          # Suite complète (61 tests Vitest)
npm run build     # tsc --noEmit && vite build → dist/
npm run preview   # Prévisualisation locale du build prod
npm run bench     # Benchmark DSP offline 5s @ 48 kHz
```

Le dépôt inclut [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) : il suffit d'activer **Settings → Pages → Source: GitHub Actions** sur GitHub pour publier automatiquement `dist/` à chaque push sur `main`/`master`.

---

## 📚 Documentation technique

- [**Portail Documentation (`docs/README.md`)**](docs/README.md) — Index navigable par profil
- [**Manuel Utilisateur (`docs/USER_GUIDE.md`)**](docs/USER_GUIDE.md) — Prise en main, Morph A↔B, `FREEZE`, Clavier PC, Web MIDI, Capture WAV/WebM
- [ARCHITECTURE.md](ARCHITECTURE.md) — Graphe acyclique, contrats et séquences temps réel
- [DSP_DESIGN.md](DSP_DESIGN.md) — Les 10 étages DSP, SVF ZDF Cytomic et Dark FDN Reverb
- [PROCEDURAL_GENERATION.md](PROCEDURAL_GENERATION.md) — PRNG Mulberry32, 8 familles, `PatchController` et sécurité presets
- [VISUALIZATION_DESIGN.md](VISUALIZATION_DESIGN.md) — Analyse spectrale linéaire et 3 moteurs GLSL
- [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) · [TEST_REPORT.md](TEST_REPORT.md) · [DECISIONS.md](DECISIONS.md)
- [ROADMAP.md](ROADMAP.md) · [COMPATIBILITY_MATRIX.md](COMPATIBILITY_MATRIX.md) · [FINAL_EVALUATION.md](FINAL_EVALUATION.md) (`8.27 / 10`)
- [CONTRIBUTING.md](CONTRIBUTING.md) · [LICENSE](LICENSE)
