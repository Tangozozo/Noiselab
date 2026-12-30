# NoiseLab (`NL-01`)

Instrument numérique expérimental de synthèse sonore procédurale et de visualisation 3D temps réel, orienté textures industrielles, dark ambient, interférences électroniques et sound design audiovisuel. 100 % client-side (TypeScript, Web Audio `AudioWorklet`, Three.js / GLSL).

---

## Fonctionnalités clés

- **Moteur DSP hybride temps réel (`AudioWorklet`, 0 allocation)** :
  - Oscillateur sub PolyBLEP, générateurs de bruit (blanc, rose, brun), ronflement secteur 50/60 Hz, craquements, 3 lignes Karplus-Strong, FM 2-op + Ring Mod, micro-granulaire 4 slots.
  - Filtre **SVF ZDF Cytomic (Andrew Simper)** LP/BP/HP, saturation asymétrique + `DcBlocker` stéréo, delay stéréo interpolé, **Reverb algorithmique sombre FDN 4 lignes + mode `FREEZE`**, limiteur `-0.3 dBFS`.
- **8 familles sonores déterministes (PRNG Mulberry32)** : `Industrial Machinery`, `Electrical Interference`, `Mechanical Decay`, `Radio Transmission`, `Digital Corruption`, `Dystopian Atmospheres`, `Metallic Resonance`, `Synthetic Environments`.
- **12 Factory Presets curatés** (lecture seule) + sauvegarde/import/export `.noiselab.json` sécurisés (`<= 64 Ko`) + **partage par URL** (`#v=1&...`).
- **Morph A ↔ B & Jeu instrumental** : crossfader continu logarithmique/linéaire sans clic, jeu chromatique au clavier PC (`Z..M`, `Q..I`, `[`/`]`) et support **Web MIDI** (Note On + CC).
- **Visualisation 3D WebGL/GLSL réactive au signal réel (`getFloatFrequencyData`)** :
  - 3 moteurs visuels : `Industrial Resonance`, `Digital Corruption`, `Sonic Matter` avec paliers `Ultra`..`Off`, recadrage caméra, routage audio→3D et oscilloscope/spectre log 2D.
- **Capture & Export** : Export WAV hors-ligne en Web Worker (**16-bit PCM** et **32-bit Float**, boucle crossfade sans clic), **Enregistreur Live (`REC WAV`)** et **Capture Vidéo Audiovisuelle (`REC WEBM`)**.

---

## Commandes

```bash
npm install
npm run dev       # Serveur de développement Vite
npm test          # Suite de tests Vitest
npm run build     # Vérification tsc --noEmit + build Vite (dist/)
npm run preview   # Prévisualisation locale de dist/
npm run bench     # Benchmark DSP offline (5s @ 48 kHz)
```

---

## Architecture synthétique

```text
src/
├── contracts/       # Types & ports acycliques (zéro dépendance)
├── core/            # PRNG Mulberry32, SVF ZDF, DcBlocker, métriques audio
├── modulation/      # Lorenz, Sample & Hold, LFO (zéro allocation)
├── synthesis/       # HybridDspEngine & DarkFdnReverb (AudioWorklet + Offline)
├── audio/           # AudioEngine, AudioWorkletProcessor, AudioFeatureExtractor
├── procedural/      # ProceduralEngine (8 familles) & morphPatches (A ↔ B)
├── visualization/   # ThreeVisualizer + 3 prototypes GLSL (A/B/C)
├── presets/         # Validation JSON, Factory Presets (12), partage URL
├── export/          # Encodeurs WAV 16/32-bit, Web Worker, Live WAV & WebM
└── ui/              # PatchController, RotaryKnob, AdvancedPanel, ScopeCanvas, MIDI/KB
```
