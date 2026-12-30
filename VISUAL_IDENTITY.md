# NoiseLab — Audit Initial & Direction Artistique (`VISUAL_IDENTITY.md`)

## 1. Audit initial du projet existant

### 1.1 Fonctionnalités réellement opérationnelles (à conserver intégralement)
- **Moteur DSP hybride temps réel (`src/synthesis/hybrid-dsp.ts`, `src/audio/noiselab-worklet.ts`, `src/audio/audio-engine.ts`)** : `AudioWorklet` zéro allocation, lissage 1-pôle (~20 ms) sans clic, fade-in/out 25 ms, limiteur de sécurité `-0.3 dBFS`, anti-`NaN`/`Inf`.
- **Génération procédurale déterministe (`src/procedural/procedural-engine.ts`, `src/procedural/patch-history.ts`)** : PRNG Mulberry32 versionné, 8 familles sonores cohérentes, `Mutate` borné, historique `Undo`/`Redo` 25 états.
- **Analyse audio temps réel (`src/audio/feature-extractor.ts`)** : extraction zéro allocation (`rms`, `peak`, `subBass`, `lowMid`, `highMid`, `air`, `centroidNorm`, `transient`).
- **Presets sécurisés & Export WAV (`src/presets/preset-manager.ts`, `src/export/wav-exporter.ts`)** : validation stricte `<= 64 Ko` (liste blanche, rejet `__proto__`), stockage local, `.noiselab.json`, export WAV Mono/Stéréo 44.1/48 kHz avec crossfade cosinus égal-puissance sans clic.
- **Suite de tests (`tests/`)** : 34/34 tests Vitest verts couvrant DSP, variations, features, sécurité presets et export WAV.

### 1.2 Fonctionnalités partiellement implémentées
- **Visualisation 3D (`src/visualization/three-visualizer.ts`)** : fonctionnelle et reliée à `AudioFeatureFrame` avec dégradation adaptative (`high`/`medium`/`low`/`off`), mais limitée à un icosaèdre + particules génériques sans identité forte, sans contrôle caméra (orbite/zoom/reset), sans réaction différenciée par famille sonore et sans palier `Ultra`.
- **Mode DIRECT vs LAB (`src/main.ts`, `index.html`)** : fonctionnel sur le plan logique, mais l'interface reste une succession verticale de panneaux plats sans hiérarchie instrumentale (`MAIN ENGINE`, `SOUND DESIGN`, `VISUAL ENGINE`, `ADVANCED DSP`, `TELEMETRY`).

### 1.3 Fonctionnalités visuellement présentes mais techniquement inactives
- Aucune commande factice détectée lors de l'audit : chaque slider, bouton et sélecteur est câblé au moteur. En revanche, la section `VISUAL ENGINE` (sensibilité audio, intensité déplacement, caméra, presets visuels) n'existe pas encore.

### 1.4 Défauts d'ergonomie & matérialité
- Disposition linéaire verticale peu hiérarchisée (pas de vue cockpit/console instrumentale).
- Contrôles HTML natifs (`<input type="range">`, `<select>`) sans habillage mécanique cohérent, sans indicateurs d'activité modulée ni visualisation spectrale/oscilloscope.
- Le panneau 3D occupe un bandeau horizontal fixe (`290px`) sans interaction souris/clavier (orbite/zoom/reset).

### 1.5 Problèmes de performance identifiés
- **Bundle JS monolithique** : `dist/assets/index-*.js` pèse `581.39 kB` (`150.36 kB` gzip) car `three` est bundlé dans le chunk principal (warning Vite > 500 kB). Solution immédiate : `manualChunks: { three: ['three'] }`.
- Le compteur `renderer.info` (draw calls, triangles) n'est pas encore remonté dans les stats pour mesurer objectivement le coût GPU de chaque scène.

### 1.6 Plan de conservation vs refonte
- **À préserver sans réécriture** : `src/contracts/`, `src/synthesis/`, `src/modulation/`, `src/procedural/`, `src/audio/`, `src/presets/`, `src/export/`.
- **À refondre par étapes** : `src/visualization/` (après comparaison des 3 prototypes A/B/C) et la couche UI (`index.html`, `src/style.css`, `src/ui/`).

---

## 2. Direction Artistique — Identité NoiseLab

### 2.1 Domaine & Métaphore
NoiseLab est un **banc de mesure acoustique et générateur de phénomènes sonores de laboratoire industriel** : châssis en aluminium anodisé noir, acier brossé, écrans CRT/oscilloscope ambre, jauges calibrées, gravures techniques au laser.

### 2.2 Palette système
- `--obsidian`: `#07080a` (fond profond)
- `--chassis`: `#0e1014` (surface châssis principal)
- `--graphite`: `#161920` (modules encastrés)
- `--steel`: `#262b35` (bordures usinées 1 px)
- `--chrome`: `#8b95a5` (repères métalliques, graduations)
- `--cold-white`: `#e2e7ef` (valeurs numériques actives)
- `--signal-orange`: `#f97316` (accent principal : énergie, transitoires, état actif)
- **Couleurs secondaires fonctionnelles uniquement** :
  - `--ok-phosphor`: `#22c55e` (audio `RUNNING`)
  - `--warn-amber`: `#eab308` (dégradation GPU / limiteur)
  - Teinte subtile de famille sonore dans la scène 3D (jamais de néons décoratifs).

### 2.3 Matérialité & Typographie
- Châssis structuré par modules encadrés (`1px solid var(--steel)`), repères d'angles techniques, LED d'état réelles, sliders calibrés avec piste sombre et curseur usiné.
- Typographie technique monospace (`ui-monospace`, `JetBrains Mono` / `Consolas`) avec `tabular-nums` sur toutes les lectures numériques (Hz, dBFS, FPS, ms) pour éviter tout tremblement visuel.
