# NoiseLab — Rapport de Tests (`TEST_REPORT.md`)

## 1. Suite automatisée Vitest (`npm.cmd test`)
- **Résultat** : **6 fichiers de test · 38/38 tests passés** (0 échec, 0 test désactivé).
- **Couverture** :
  - `tests/prototypes.test.ts` (13 tests) : PRNG déterministe, stabilité A/B/C sous valeurs extrêmes/`NaN`/`Infinity`, plafond `-0.3 dBFS`, 0 clic, en-tête WAV, expérience Lorenz vs S&H.
  - `tests/hybrid-engine.test.ts` (10 tests) : les 8 familles sonores (stabilité, 0 clic, reproductibilité bit-à-bit), lissage anti-clic lors d'un switch brutal en cours de lecture.
  - `tests/phase6-variations.test.ts` (4 tests) : `PatchHistory` (Undo/Redo/capacité), `createVariation` déterministe, bornes `applyMacros`.
  - `tests/visualization.test.ts` (4 tests) : `AudioFeatureExtractor` (silence, sub-bass vs air, transitoires) et cycle `mount/update/dispose` des 3 prototypes 3D.
  - `tests/phase8-presets-export.test.ts` (4 tests) : validation sécurisée presets (`<= 64 Ko`, rejet `__proto__`, versions/familles/bornes), WAV Mono/Stéréo, boucle sans clic.
  - `tests/phase9-qa-stability.test.ts` (3 tests) : stress 50 générations + 20 mutations, paramètres corrompus `NaN`/`Infinity`, export WAV long 10 s.

## 2. TypeScript & Build Production (`npm.cmd run build`)
- `tsc --noEmit` : **0 erreur** (`strict: true`, `noUncheckedIndexedAccess: true`).
- `vite build` : **succès**, `AudioWorklet` émis en chunk autonome et `three` isolé.

## 3. Tests E2E Navigateur réel (`http://localhost:4173/`)
- **Vérifiés sous Chromium** : démarrage `AudioWorklet` (`RUNNING 48 kHz`), LED active, oscilloscope 2D, bascule automatique `Auto` par famille (`PROTO-A` → `PROTO-B` → `PROTO-C`), bascule à chaud `DIRECT` ↔ `LAB (Pro)`, `Mutate`/`Undo`, sauvegarde/chargement preset `"Dark Silo"`, export WAV bouclable, `Reset Cam` et `Stop` (`STOPPED`) avec **0 erreur console**.
- **Limites non couvertes** : pas de test automatisé sur Firefox/Safari ni d'écoute humaine subjective par l'agent.
