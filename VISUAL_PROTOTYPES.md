# NoiseLab — Rapport Comparatif des 3 Prototypes 3D (`VISUAL_PROTOTYPES.md`)

> Toutes les mesures ci-dessous proviennent de l'exécution réelle sur `http://localhost:4173/` (Chromium, build de production Vite) sous audio `AudioWorklet` actif (`RUNNING 48 kHz`), avec **0 erreur console** et **0 erreur de compilation GLSL/WebGL**.

## 1. Mesures réelles en navigateur

| Prototype | Draw Calls | Géométrie (palier `LOW`) | FPS stabilisé | Temps CPU submit | Erreurs GLSL |
|---|---:|---:|---:|---:|---:|
| **A — Industrial Resonance** | **5** | 180 triangles/segments | 87 FPS | 0.1 ms | 0 |
| **B — Digital Corruption** | **1** (`InstancedMesh`) | 768 triangles | 87 FPS | 0.1 ms | 0 |
| **C — Sonic Matter** | **2** (`Points` + ring) | 500 particules | 89 FPS | 0.1 ms | 0 |

> **Constat technique mesuré** : lors du démarrage initial de l'AudioContext, le pic transitoire des premières frames a déclenché la rétrogradation adaptative `HIGH → LOW`. En phase d'implémentation finale, on ajoutera une fenêtre de grâce de ~30 frames après `mount` / `setPrototype` avant d'évaluer la rétrogradation.

## 2. Comparaison sur les 8 critères

| Critère | A — Industrial Resonance | B — Digital Corruption | C — Sonic Matter |
|---|---|---|---|
| **Identité visuelle** | **Très forte** : évoque immédiatement une machine/turbine de laboratoire industriel (graphite, chrome, orange signal). | **Forte** : esthétique brutaliste/numérique très marquée (strates Bayer 4x4). | Bonne mais plus proche des visualiseurs d'ondes classiques. |
| **Originalité** | Élevée (noyau nervuré + 3 anneaux gyroscopiques + cage). | **Très élevée** (192 strates instanciées + dithering ordonné + cisaillement quantifié). | Moyenne-bonne (figures nodales de Chladni). |
| **Qualité esthétique** | Très lisible, contrastes acier/chrome/orange maîtrisés. | Très graphique, fort caractère expérimental. | Élégante mais plus diffuse à petite taille. |
| **Lisibilité** | **Excellente** : basses sur le noyau, médiums sur les anneaux, aigus sur la cage. | Bonne, mais les cisaillements rapides peuvent devenir agressifs en continu. | Moyenne (nuage de points sans silhouette centrale forte). |
| **Relation avec le son** | **Très directe** et multi-bandes (sub → déformation, mid → anneaux, transitoires → stress orange). | Excellente sur les transitoires/glitches (`sh`, `digital-corruption`). | Excellente sur les drones lents et résonances (`dystopian-atmospheres`). |
| **Performance** | 5 draw calls, 87 FPS (très fluide). | **1 draw call**, 87 FPS (optimal GPU). | 2 draw calls, 89 FPS (optimal GPU). |
| **Possibilités d'évolution** | **Très riches** : caméra orbitale, presets visuels, couplage avec strates ou champ de particules. | Moyennes (très typé glitch/strates). | Bonnes en couche secondaire autour d'un noyau. |
| **Cohérence NoiseLab** | **Maximale** : incarne l'instrument industriel/dystopique. | Maximale pour les familles numériques/interférences. | Complémentaire pour les ambiances abyssales. |

## 3. Recommandation retenue : Architecture Hybride centrée sur **A (Industrial Resonance)**

- **Base principale : Prototype A (`Industrial Resonance`)** — meilleure lisibilité, identité instrumentale la plus forte et couplage multi-bandes le plus expressif.
- **Intégration sélective de B & C comme modes/comportements visuels liés aux familles sonores** :
  - Puisque les 3 prototypes sont déjà modulaires (`VisualPrototype`, 1 à 5 draw calls, ~87–89 FPS), le **Visual Engine** final proposera **3 comportements visuels sélectionnables (et automatiquement recommandés selon la famille sonore)** :
    1. `Industrial Resonance` (défaut : `industrial-machinery`, `metallic-resonance`, `mechanical-decay`).
    2. `Digital Corruption` (`digital-corruption`, `electrical-interference`, `radio-transmission`).
    3. `Sonic Matter` (`dystopian-atmospheres`, `synthetic-environments`).
- **Raison** : au lieu de jeter B et C qui tournent déjà en 1–2 draw calls à 87–89 FPS, les conserver comme **3 modes visuels du même moteur** donne à NoiseLab une véritable réactivité par famille sonore sans coût de maintenance excessif.
