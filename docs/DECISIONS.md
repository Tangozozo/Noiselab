# NoiseLab — Architectural Decision Records (DECISIONS.md)

## ADR-001 — Ambition produit 5x+ et cible expérimental / dark ambient / crade
- **Statut** : Validée (Phase 0 / Phase 1)
- **Contexte** : Une version 2x (synthé web classique) manque d'identité ; une version 100x est irréaliste avant validation sonore.
- **Décision** : Construire un cœur **5x** complet (procédural déterministe, 8 familles, 3D réactive, export WAV) enrichi uniquement des briques **10x** validées en Phase 2. Prioriser les artistes expérimentaux, dark ambient, drone et industrial noise.
- **Conséquences** : Le DSP doit privilégier le grain, la non-linéarité, la dérive contrôlée et l'évolution lente plutôt que des oscillateurs propres.

## ADR-002 — Stack technique minimale 100 % client-side
- **Statut** : Validée (Phase 1)
- **Décision** :
  - **Langage & Build** : TypeScript strict + Vite (`base: './'`), sans backend.
  - **Audio** : Web Audio API native + `AudioWorklet` (chargé via `?worker&url` pour compatibilité Vite/basePath) + `OfflineAudioContext` pour le rendu hors ligne.
  - **Export WAV** : Encodeur WAV PCM 16-bit (et Float32 si requis plus tard) écrit en TypeScript pur, sans `ffmpeg` ni dépendance audio tierce (pas de Tone.js).
  - **3D (Phase 7)** : Three.js + GLSL sur mesure.
- **Conséquences** : Zéro dépendance runtime lourde pour le DSP, contrôle total sur l'allocation mémoire et la stabilité temps réel.

## ADR-003 — Interface légère en Phase 2 (Vanilla TS) et report de l'arbitrage UI/GSAP
- **Statut** : Validée (Phase 1)
- **Décision** : Utiliser du TypeScript/DOM natif sans framework UI ni GSAP pour le banc d'essai de Phase 2. L'arbitrage React/Preact vs Vanilla TS pour l'instrument complet sera tranché en Phase 4 selon la complexité réelle de l'état UI.
- **Conséquences** : Mise en place rapide du banc d'écoute, zéro dette de framework prématurée.

## ADR-004 — Déterminisme par PRNG versionné et validation offline
- **Statut** : Validée (Phase 1)
- **Décision** : Toute génération procédurale utilise exclusivement un PRNG Mulberry32 alimenté par un hash FNV-1a 32-bit de la seed et de la version d'algorithme. Aucun `Math.random()` dans le moteur DSP ou procédural.
- **Conséquences** : Une même `(seed, version, config)` produit exactement le même buffer audio bit-à-bit dans un moteur donné (vérifiable par hash dans les tests unitaires).

## ADR-005 — Arbitrage DSP post-prototypage (Phase 2)
- **Statut** : Validée (Phase 2, appuyée sur `PROTOTYPE_REPORT.md`)
- **Décision** :
  1. Le socle de synthèse hybride combinera **Prototype B** (bruit rose/brun, Karplus-Strong métallique, impulsions, wow/flutter, crackle, bitcrush, saturation asymétrique) + **FM feedback / RingMod / Lorenz** du **Prototype C**.
  2. Les oscillateurs soustractifs (**Prototype A**) serviront de couche sub-drone après suppression des discontinuités (PolyBLEP ou formes douces saturées) afin d'éliminer les 4 sauts mesurés.
  3. Le granulaire reste borné à 4 grains pré-alloués sans allocation dynamique, activé seulement sur les familles ciblées.
  4. La modulation **Lorenz** est retenue pour l'évolution continue ; **Sample & Hold** est réservé aux familles glitch/interférences.

## ADR-006 — Interface Vanilla TypeScript modulaire (zéro framework UI, zéro GSAP)
- **Statut** : Validée (Phase 4)
- **Contexte** : NoiseLab couple un `AudioWorklet` temps réel et un canvas Three.js 60 FPS avec des contrôles de type instrumentation de laboratoire.
- **Décision** : Conserver une couche UI en TypeScript/DOM modulaire sans React ni GSAP.
- **Conséquences** : Bundle minimal, zéro overhead de virtual DOM pendant le rendu WebGL/audio, contrôle direct de l'accessibilité clavier/ARIA et des mises à jour DOM ciblées.

## ADR-007 — Sécurité stricte des presets et imports
- **Statut** : Validée (Phase 4)
- **Décision** : Tout preset importé est limité à 64 Ko, parsé via `JSON.parse` dans un `try/catch`, validé par une liste blanche stricte de champs et de types (rejet des valeurs `NaN`, `Infinity`, chaînes surdimensionnées, clés inconnues ou prototype pollution), sans aucune exécution dynamique.
- **Conséquences** : Surface d'attaque minimale sur le partage de fichiers `.noiselab.json` et URLs.

## ADR-008 — SVF ZDF Cytomic & `DcBlocker` stéréo (V2.0)
- **Statut** : Validée (Overhaul V2)
- **Décision** : Remplacer le filtre Chamberlin par un SVF Zero-Delay Feedback (Andrew Simper) et insérer un `DcBlocker` (`R = 0.995`) stéréo après la saturation asymétrique, ainsi qu'une interpolation linéaire fractionnaire sur le delay et Karplus-Strong.
- **Conséquences** : Stabilité totale jusqu'à Nyquist et `Q = 16`, suppression de la dérive DC en feedback et suppression du *zipper noise*.

## ADR-009 — `PatchController` immuable & `reseed()` zéro allocation (V2.0)
- **Statut** : Validée (Overhaul V2)
- **Décision** : Séparer `basePatch` immuable et `currentPatch` dans `PatchController` afin de rendre `applyMacros()` strictement idempotent, et implémenter `HybridDspEngine.reseed()` en place (sans allocation).
- **Conséquences** : Aucune dérive cumulative des paramètres lors des mouvements de macros et alignement déterministe temps réel ↔ export offline.

## ADR-010 — Capture Live WAV / WebM & Export 32-bit Float (V2.1)
- **Statut** : Validée (V2.1)
- **Décision** : Transférer des buffers pré-alloués de `4096` samples depuis l'`AudioWorklet` vers `LiveAudioRecorder` (plafond `300 s`), combiner `canvas.captureStream()` + `MediaStreamAudioDestinationNode` via `MediaRecorder` WebM, et supporter IEEE 32-bit Float (`tag 3`) dans `wav-exporter.ts`.
- **Conséquences** : Enregistrement fidèle des performances live sans dépendance externe (`ffmpeg`).

## ADR-011 — Reverb FDN 4×4 + `Freeze`, Morph A ↔ B & Web MIDI (V2.2)
- **Statut** : Validée (V2.2)
- **Décision** : Implémenter `DarkFdnReverb` (4 lignes premières, matrice Hadamard, mode `Freeze` sans allocation), conserver l'identité `(family, seed)` de `A` dans `morphPatches()` pour éviter tout `reseed()` en cours de sweep, et hydrater automatiquement les anciens presets V1 dépourvus des champs `reverb*`.
- **Conséquences** : Nappes infinies stables, crossfading continu sans clic et rétrocompatibilité totale des presets V1.

## ADR-012 — 12 Factory Presets lecture seule & Déploiement GitHub Pages (V2.3)
- **Statut** : Validée (V2.3)
- **Décision** : Générer 12 presets d'usine déterministes validés par `validatePresetJson()`, les isoler dans un `<optgroup>` protégé contre la suppression, et configurer Vite (`base: './'`, `worker: { format: 'es' }`) avec GitHub Actions.
- **Conséquences** : Instrument immédiatement jouable dès le premier chargement et déployable sans serveur.
