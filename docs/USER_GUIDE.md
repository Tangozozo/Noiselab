<div align="center">

[⬅ Portail Documentation](README.md) · [Architecture](../ARCHITECTURE.md) · [DSP](../DSP_DESIGN.md) · [Visualisation 3D](../VISUALIZATION_DESIGN.md)

</div>

# NoiseLab — Manuel Utilisateur (`V2.3`)

Ce guide couvre l'ensemble des commandes de l'instrument **NoiseLab**, de la prise en main rapide en mode `DIRECT` jusqu'au sound design avancé, au jeu Web MIDI et à la capture audiovisuelle.

---

## 1. Démarrage rapide & Modes d'interface

1. Cliquez sur **`Start Audio`** dans la barre supérieure (ou appuyez sur **`Espace`** hors champ de saisie). Le voyant LED passe au vert et le badge indique **`RUNNING 48 kHz`**.
2. Choisissez votre niveau d'interface en haut à droite :
   - **`DIRECT`** : vue épurée pour sculpter rapidement (12 Factory Presets, Famille sonore, Seed, `Mutate`, `Morph A ↔ B`, `Random Preset` et les 6 encodeurs rotatifs).
   - **`LAB (Pro)`** : débloque les 4 onglets **Advanced DSP** (`06 // ADVANCED DSP`), la gestion complète des presets `.noiselab.json`, les options d'export WAV avancé (`16/32-bit`, `44.1/48 kHz`, `Mono/Stéréo`, `Boucle`), et la télémétrie temps réel.

---

## 2. Les 6 Encodeurs Rotatifs (`05 // SOUND DESIGN`)

| Encodeur (`DIRECT` / `LAB`) | Effet sonore principal | Raccourcis |
|---|---|---|
| **Hauteur** / `Base Freq` | Fréquence fondamentale (`24 – 440 Hz`) | Glisser verticalement · Molette · Double-clic (reset) · Flèches clavier / `Home` / `End` |
| **Couleur** / `Tone` | Ouverture du filtre ZDF SVF + résonance + damping des résonateurs | Idem |
| **Grain / Sale** / `Grit` | Saturation asymétrique, densité de craquements et `bitGrit` | Idem |
| **Chaos** / `Chaos` | Profondeur et vitesse de modulation (`Lorenz` / `S&H` / `LFO`) + `Wow/Flutter` | Idem |
| **Espace** / `Space` | Mix & feedback du delay stéréo, mix/decay de la reverb FDN et densité granulaire | Idem |
| **Volume** / `Master` | Gain général avant le limiteur de protection `-0.3 dBFS` | Idem |

---

## 3. Génération Procédurale, Presets & `Morph A ↔ B`

### Génération & Historique (`01 // PROCEDURAL ENGINE`)
- **Presets d'usine (12)** (`#factory-quick-select`) : charge immédiatement un des 12 presets curatés (lecture seule).
- **Famille sonore** : sélectionne l'une des 8 architectures sonores et réinitialise la fondamentale adaptée.
- **Seed déterministe + `New`** : même couple `(famille, seed, macros)` = même son bit-à-bit.
- **Variation + `Mutate`** : génère une mutation contrôlée (`5% – 100%`) autour du patch actif.
- **`Undo` / `Redo`** : historique A/B complet (macros, mutations, éditions `Advanced DSP`).
- **`Random Preset`** : génère un patch contrasté sur une gamme sombre avec garde-fous anti-boue et nom suggéré.

### Crossfader `Morph A ↔ B`
1. Réglez un premier son et cliquez **`Set A`** (par défaut, `Slot A` contient le patch initial et `Slot B` une variation prête à l'emploi).
2. Chargez un autre preset ou mutez le son, puis cliquez **`Set B`**.
3. Faites glisser le fader **`Morph A ↔ B`** (`A 100%` → `A50/B50` → `B 100%`) pour interpoler en continu tous les paramètres DSP (interpolation logarithmique sur les fréquences, linéaire sur les mixes) sans clic ni coupure.

### Presets utilisateur (`02 // PRESETS`, mode `LAB`)
- Les presets sont regroupés en deux sections : **`FACTORY PRESETS (12)`** (protégés contre la suppression) et **`USER PRESETS`** (sauvegardés dans `localStorage`).
- **`Export .json` / `Import .json`** : échangez des fichiers `.noiselab.json` validés (≤ 64 Ko, hydratation automatique des anciens presets V1 sans champs `reverb*`).

---

## 4. Reverb Sombre FDN & Mode `FREEZE`

- Cliquez sur **`FREEZE`** dans la barre supérieure pour geler instantanément la queue de réverbération FDN 4×4 (l'entrée est coupée et la boucle est maintenue en nappe infinie sans saturation).
- En mode **`LAB` → `Grit / Space`**, ajustez finement `Reverb Mix`, `Reverb Decay` et `Reverb Damp`.

---

## 5. Jeu au Clavier PC (`KB`) & Web MIDI (`MIDI`)

<div align="center">
  <img src="assets/keyboard-midi-map.svg" alt="Clavier PC chromatique et mapping Web MIDI CC" width="100%" />
</div>

### Clavier PC (`KB`)
1. Cliquez sur **`KB`** dans la barre de transport (`KB ON`).
2. Assurez-vous que le focus n'est pas dans un champ texte, puis jouez `baseFreqHz` sur 2 octaves chromatiques :
   - **Octave grave (`C2..B2`)** : `Z S X D C V G B H N J M`
   - **Octave aiguë (`C3..C4`)** : `Q 2 W 3 E R 5 T 6 Y 7 U I`
   - **Octave `-` / `+`** : `[` et `]` (`-1` à `+2`)

### Contrôleur Web MIDI (`MIDI`)
1. Cliquez sur **`MIDI`** (Chrome / Edge recommandés) et autorisez l'accès MIDI. Le bouton affiche `MIDI: <nom>` (ou `MIDI OFF` si aucun périphérique n'est détecté).
2. **Notes MIDI** : pilotent `baseFreqHz` (`24 – 440 Hz`).
3. **Potentiomètres CC** : `CC 21` (`Base Freq`), `CC 74`/`22` (`Tone`), `CC 71`/`23` (`Grit`), `CC 1`/`73`/`24` (`Chaos`), `CC 91`/`25` (`Space`), `CC 7`/`26` (`Master`).

---

## 6. Scène 3D, Cadrage & Oscilloscope

- **Caméra** : glisser pour orbiter, clic droit (ou bouton **`Souris : Orbite`** → `Déplacer`) pour pan, molette pour zoomer, **`Reset Cam`** pour recentrer, **`Focus 3D`** pour masquer les racks latéraux.
- **Tiroir `Cadrage & Routage`** : réglez Pan X/Y, Zoom, `Auto-Orbit`, `Material`, `Glitch`, et assignez librement les bandes audio (`Sub-Bass`, `Low-Mid`, `High-Mid`, `Air`, `Transients`, `RMS`) aux 4 zones 3D.
- **Qualité 3D** : `Ultra` · `High` · `Medium` · `Low` · `Off (Audio only)`.
- **Oscilloscope** : cliquez directement sur le graphe en haut de la scène pour basculer entre **`WAVE`** (forme d'onde) et **`SPEC LOG`** (`20 Hz – 16 kHz`).

---

## 7. Capture Live, Export WAV & Partage URL

| Action | Format & Usage |
|---|---|
| **`Export WAV`** | Rendu hors-ligne déterministe en Web Worker (`16-bit PCM` par défaut ; en `LAB`, choix **`32-bit Float`**, `2–30 s`, `44.1/48 kHz`, `Mono/Stéréo`, `Boucle sans clic`). |
| **`● REC WAV`** | Enregistre votre performance temps réel (mouvements de knobs, `Morph`, `FREEZE`, `KB`) directement depuis l'`AudioWorklet` (plafond 300 s). |
| **`● REC WEBM`** | Capture simultanément le canvas 3D (30 FPS) et le flux audio stéréo en vidéo `.webm` (`VP9/VP8 + Opus`). Nécessite une qualité 3D différente de `Off`. |
| **`Partager`** | Encode `(famille, seed, macros)` dans le hash `#v=1&...` et copie l'URL prête à partager. |

---

## 8. Dépannage rapide

- **Aucun son au clic sur `Start Audio`** : vérifiez que l'onglet n'est pas muet et que votre navigateur autorise `AudioContext` après geste utilisateur.
- **`Capture WebM impossible`** : vérifiez que `Qualité` 3D n'est pas sur `Off` ; sous Safari, le support `MediaRecorder` WebM dépend de la version d'OS.
- **`MIDI N/A` ou `MIDI OFF`** : Web MIDI nécessite Chromium/Edge (ou Firefox avec permission explicite) et un périphérique branché avant/pendant la session.
