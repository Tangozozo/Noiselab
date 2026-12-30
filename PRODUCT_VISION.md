# NoiseLab — Product Vision (Phase 1)

## 1. Positionnement & Identité

**NoiseLab** est un instrument numérique expérimental 100 % client-side dédié à la génération, la sculpture, la visualisation et l'export de paysages sonores **dark ambient, drone, industrial noise, tape decay, lo-fi glitch et sound art**.

NoiseLab ne cherche pas à imiter un synthétiseur polyphonique propre ni un DAW complet. Il privilégie les textures **organiques, crades, instables mais contrôlables et reproductibles**, où le souffle, la saturation, la dérive mécanique et les résonances métalliques sont des matières premières musicales.

## 2. Ambition retenue : 5x+ (Cœur 5x + briques 10x prouvées)

- **Cœur 5x complet** : moteur audio temps réel stable, génération procédurale déterministe par seed, 8 familles sonores cohérentes, paramètres macroscopiques et avancés, modulation temporelle, visualisation 3D réactive au signal réel, sauvegarde/partage de presets et export WAV hors ligne (oneshots et boucles sans clic).
- **Briques 10x sélectives** : retenues uniquement si elles prouvent leur valeur sonore et leur sobriété CPU lors des prototypes de Phase 2 (ex. résonateurs métalliques Karplus-Strong, modulation chaotique bornée, feedback sale, granulaire léger).

## 3. Utilisateurs cibles

### Profil principal — Artistes expérimentaux & producteurs dark ambient / noise / drone
- **Problème** : les synthés web classiques sonnent trop lisses/stériles ; les chaînes modulaires ou DAW demandent un setup lourd pour obtenir une texture évolutive vivante, sale et exportable rapidement.
- **Ce que NoiseLab simplifie** : générer immédiatement une base sonore dense et texturée à partir d'une famille + une seed, la dégrader ou la faire dériver en direct avec des macro-contrôles expressifs, puis exporter des stems/boucles WAV longues sans clics.
- **Critères d'adoption** : grain sonore crédible (non plastique), évolution organique non répétitive, reproductibilité exacte d'une trouvaille par seed, zéro coupure audio.

### Profil secondaire — Sound designers (cinéma, jeu vidéo indépendant, installations)
- **Besoin** : textures industrielles, interférences, ambiances dystopiques et résonances métalliques prêtes à l'emploi en WAV 48 kHz.

### Profil tertiaire — Artistes audiovisuels
- **Besoin** : visualisation 3D directement pilotée par les caractéristiques réelles du signal (énergie spectrale, transitoires, centroïde) dans une esthétique de laboratoire sombre.

## 4. Étude technique et concurrentielle (6 références)

| Référence | Intérêt | Principes | Points forts | Limites | Transposable à NoiseLab | À ne pas reprendre |
|---|---|---|---|---|---|---|
| **Soma Lyra-8 / Pulsar-23** | Instrument organique, drone/noise brut et imprévisible | Auto-modulation, feedback croisé, saturation non linéaire, dérive analogique | Timbres vivants, crades, expressivité immédiate avec peu de contrôles | Difficilement reproductible, pas de rappel exact | Feedback contrôlé, cross-modulation, instabilité bornée | Câblage libre total sans garde-fous |
| **VCV Rack / Cardinal** | Architecture modulaire complète | Graphe de modules CV/Audio libres | Souplesse infinie, communauté | Courbe d'apprentissage élevée, UX lourde sur navigateur | Séparation claire sources / modulateurs / effets | Interface de patchbay complexe et surchargée |
| **Hainbach / Tape Loops & Test Equipment** | Esthétique laboratoire, usure magnétique et machines de test | Boucles asymétriques, wow/flutter, saturation bande, fréquences de test | Chaleur sale, caractère unique, temporalité lente | Matériel coûteux et fragile | Dérive de vitesse (wow/flutter), usure/crackle, esthétique instrumentation sombre | Imitation cosmétique de VU-mètres vintage inutiles |
| **PaulXStretch / Granulator** | Élongation extrême et nuages spectraux dark ambient | Fenêtrage FFT / micro-grains superposés | Nappes abyssales et drones infinis | Coût CPU élevé, latence, dépendance à des buffers longs | Micro-granulaire sur buffer synthétisé si le ratio CPU/son est validé | Traitement lourd bloquant le thread principal |
| **Pure Data / SuperCollider** | Modèles DSP procéduraux purs | Synthèse mathématique directe, contrôle algorithmique | Légèreté, précision DSP, reproductibilité | Aucune ergonomie immédiate pour non-programmeurs | Modèles DSP compacts (Karplus-Strong, Lorenz, SVF, wavefolding) | Éditeur textuel ou patching abstrait |
| **TouchDesigner / Shadertoy** | Réactivité audiovisuelle temps réel | Extraction de features audio → uniformes GLSL / géométrie | Couplage signal/image fidèle | Lourd, orienté développeurs graphiques | Chaîne `AnalyserNode → features → Three.js/GLSL` + dégradation adaptative | Shaders décoratifs déconnectés du signal |

## 5. Les 8 familles sonores (logique DSP dédiée)

1. **Industrial Machinery** : impulsions mécaniques périodiques/irrégulières + résonateurs graves + saturation asymétrique.
2. **Electrical Interference** : ronflements 50/60 Hz + harmoniques, crépitements haute fréquence, ring modulation instable.
3. **Mechanical Decay** : bruit filtré + résonateurs métalliques amortis + wow/flutter lent + dégradation progressive.
4. **Radio Transmission** : bruit rose/blanc en bande étroite + balayage de porteuses FM + dérive fréquentielle + coupures intermittentes.
5. **Digital Corruption** : bitcrush, réduction de fréquence d'échantillonnage, sauts de phase quantifiés, glitches contrôlés.
6. **Dystopian Atmospheres** : drones sub-graves désaccordés + nappes filtrées à évolution lente (chaos/LFO) + espace réverbérant sombre.
7. **Metallic Resonance** : bancs de résonateurs Karplus-Strong / filtres en peigne à Q élevé excités par impulsions et bruit.
8. **Synthetic Environments** : textures abstraites à modulation croisée (FM + filtrage résonant + granulaire léger).
