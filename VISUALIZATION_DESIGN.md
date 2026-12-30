# NoiseLab — Conception Visualisation 3D (VISUALIZATION_DESIGN.md)

## 1. Chaîne de synchronisation Signal → GPU

```text
AudioWorklet → AnalyserNode (fftSize=1024) → AudioFeatureExtractor (0 alloc) → AudioFeatureFrame → ThreeVisualizer (GLSL Uniforms)
```

- Aucun buffer audio brut n'est envoyé au GPU : seules **9 valeurs scalaires bornées `[0..1]`** (`rms`, `peak`, `subBass`, `lowMid`, `highMid`, `air`, `centroidNorm`, `transient`, `isPlaying`) transitent par frame.
- Lissage exponentiel côté rendu pour éviter le scintillement tout en préservant l'attaque des transitoires (`Math.max(f.transient, prev * 0.85)`).

## 2. Mappings Audio → GLSL

| Feature audio | Bande / Source | Effet visuel |
|---|---|---|
| `subBass` (20–120 Hz) | Basse / Sub-drone | Amplitude de déformation du monolithe |
| `lowMid` (120–500 Hz) | Corps / Résonateurs | Ondulation secondaire & vitesse de tangage |
| `highMid` (500–3000 Hz) | Saturation / FM | Intensité des reflets chrome/acier (Fresnel) |
| `air` (3000–14000 Hz) | Crackle / Bit-grit | Taille, turbulence verticale et opacité des particules |
| `centroidNorm` | Centre de gravité spectral | Fréquence spatiale de déformation du shader |
| `transient` | Dérivée positive d'énergie | Flash ambre sur les arêtes fracturées + expansion des particules |

## 3. Dégradation adaptative & Priorité audio

| Palier (`RenderQualityTier`) | Détail Icosaèdre | Particules | DPR max | Usage |
|---|---|---|---|---|
| `high` | 5 | 1600 | 2.0 | GPU dédié / bureau |
| `medium` | 3 | 700 | 1.5 | Portable / GPU intégré |
| `low` | 2 | 250 | 1.0 | Mode économie |
| `off` | — | 0 | — | Boucle WebGL stoppée (`setAnimationLoop(null)`), 0 coût GPU |

- **Rétrogradation automatique** : si la moyenne glissante sur 60 frames dépasse `34 ms/frame` (< 30 FPS), le visualiseur rétrograde automatiquement (`high → medium → low`).
- **Fallback WebGL** : si le contexte WebGL échoue, un bandeau discret s'affiche sans jamais perturber le moteur audio.
