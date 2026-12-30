# NoiseLab

Instrument web de synthèse sonore procédurale et de visualisation 3D temps réel, orienté textures industrielles, dark ambient et sound design expérimental.

**[Ouvrir l'instrument en ligne](https://tangozozo.github.io/Noiselab/)**

![Cockpit NoiseLab](docs/assets/noiselab-cockpit.png)

## Écouter (rendus directs du moteur)

- [`iron-silo.wav`](docs/audio/iron-silo.wav) — *Industrial Machinery* : impulsions lourdes, résonateurs graves et saturation asymétrique.
- [`abyssal-sub-vault.wav`](docs/audio/abyssal-sub-vault.wav) — *Dystopian Atmospheres* : drone sub-grave, granulaire sombre et reverb FDN.
- [`cold-steel-tank.wav`](docs/audio/cold-steel-tank.wav) — *Metallic Resonance* : banc Karplus-Strong inharmonique à Q élevé.

## Ce que ça fait

- **Synthèse temps réel (`AudioWorklet`)** : sub PolyBLEP, bruits (blanc/rose/brun), Karplus-Strong 3 lignes, FM 2-op + Ring Mod, micro-granulaire, filtre SVF ZDF Cytomic, delay stéréo et reverb FDN 4 lignes avec mode `FREEZE`.
- **8 familles & 12 presets d'usine** : génération déterministe par seed (Mulberry32), variations (`Mutate`), `Morph A ↔ B`, jeu au clavier PC (`KB`) et Web MIDI.
- **3D WebGL réactive** : trois scènes GLSL (*Industrial Resonance*, *Digital Corruption*, *Sonic Matter*) chargées à la volée et pilotées par l'analyse spectrale réelle (`getFloatFrequencyData`).
- **Capture & partage** : export WAV hors-ligne (16-bit PCM / 32-bit Float, boucle sans clic), enregistrement live `.wav` et `.webm` (audio + 3D), et partage complet par URL (y compris après mutation ou réglage avancé).

## Installation

```bash
npm install
npm run dev      # Développement local
npm test         # Suite Vitest
npm run build    # Build production (dist/)
```

## Documentation

- [Index de la documentation](docs/README.md)
- [Manuel d'utilisation](docs/USER_GUIDE.md) (raccourcis, clavier PC, mapping MIDI CC, capture)
- [Architecture](docs/ARCHITECTURE.md) · [Conception DSP](docs/DSP_DESIGN.md) · [Génération procédurale](docs/PROCEDURAL_GENERATION.md) · [Visualisation 3D](docs/VISUALIZATION_DESIGN.md)
- [Décisions techniques](docs/DECISIONS.md) · [Compatibilité navigateurs](docs/COMPATIBILITY_MATRIX.md)
- [Contribuer](CONTRIBUTING.md) · [Licence MIT](LICENSE)
