# NoiseLab — Plan de Tests et Validation (TEST_PLAN.md)

## 1. Critères d'acceptation par Vertical Slice

### Vertical Slice 1 — Première expérience sonore temps réel (Phase 5)
- L'utilisateur ouvre NoiseLab, clique pour activer l'`AudioContext` (politique autoplay respectée).
- Le `AudioWorklet` se charge sans erreur en `vite dev` ET en `vite build` + `vite preview`.
- L'utilisateur sélectionne une source/famille, modifie un paramètre (ex. fréquence, grit, cutoff) et entend la variation **sans clic ni craquement**.
- L'arrêt (`Stop`) coupe proprement la sortie (fade-out court) et libère/suspend le graphe sans fuite.

### Vertical Slice 2 — Génération procédurale déterministe (Phase 6)
- Sélection d'une des 8 familles + saisie d'une seed → génération d'un `SynthPatch` complet respectant les bornes de la famille.
- **Preuve de reproductibilité** : deux rendus offline avec la même `(seed, family, engineVersion)` produisent exactement le même `audioHash`.
- Régénérer une variation modifie de façon perceptible le timbre tout en restant dans la logique de la famille.

### Vertical Slice 3 — Environnement de création complet (Phase 6)
- Contrôles macroscopiques et avancés synchronisés bidirectionnellement sans boucle infinie.
- Modulateurs (Lorenz, LFO, S&H, Wow/Flutter) et chaîne SVF + saturation/bitcrush + feedback delay stables sous paramètres extrêmes.

### Vertical Slice 4 — Visualisation audiovisuelle 3D (Phase 7)
- `AudioFeatureFrame` extrait du signal réel (`AnalyserNode` + état moteur) à chaque frame sans allocation GC excessive.
- Le rendu Three.js/GLSL réagit visiblement aux basses fréquences, transitoires et centroïde spectral.
- Passage en mode `low` ou `off` libère le GPU sans interrompre ni perturber l'audio.

### Vertical Slice 5 — Sauvegarde, sécurité & export WAV (Phase 8)
- Export WAV PCM 16-bit (oneshot et boucle avec crossfade) validé par lecture binaire de l'en-tête RIFF/WAVE et continuité des bords de boucle.
- Import JSON malformé, > 64 Ko, champs inconnus ou valeurs `NaN`/`Infinity` → rejeté proprement avec message explicite, sans crash ni altération de l'état courant.

---

## 2. Stratégie de tests (Phase 9)

1. **Tests unitaires (Vitest)** :
   - PRNG Mulberry32, hash FNV-1a.
   - Primitives DSP (SVF 2x, PolyBLEP, Karplus-Strong, Lorenz, limiteur -0.3 dBFS, encodeur WAV).
   - Générateur des 8 familles (bornes strictes, déterminisme).
   - Validateur de presets (cas valides, injections, NaN, taille excessive, versions).
2. **Tests d'intégration** :
   - Communication contrats `Procedural → AudioEnginePort → Export`.
   - Extraction `AudioFeatureFrame` → `VisualizationEnginePort`.
3. **Tests de stabilité & performance** :
   - Rendu continu simulé (paramètres extrêmes, changements rapides, 100 générations consécutives).
   - Mesure temps réel CPU (< 10 % pour le DSP offline/worklet).
4. **Tests E2E navigateur (Playwright)** :
   - Parcours complet : démarrage → activation audio → génération → édition → export WAV → sauvegarde/rechargement preset → gestion d'erreur import invalide.
5. **Validation sonore** :
   - Génération d'un échantillon WAV par famille sonore (8 fichiers) + inspection métriques (`RMS`, `Peak <= -0.25 dBFS`, `clickCount === 0`, `spectralCentroid`, `flatness`) + écoute humaine.
