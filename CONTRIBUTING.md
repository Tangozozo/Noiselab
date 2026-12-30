# Contribuer à NoiseLab

Merci de l'intérêt porté à **NoiseLab** ! Ce document résume les règles techniques non négociables et le workflow de vérification du dépôt.

## Installation locale

```bash
npm install
npm run dev
```

## Règles d'architecture & temps réel

1. **Zéro allocation dynamique en temps réel** : aucune allocation (`new Float32Array`, objets temporaires, closures) dans `HybridDspEngine.processBlock()`, `DarkFdnReverb.processSample()`, `src/modulation/` ou `ThreeVisualizer.renderFrame()`.
2. **Zéro `Math.random()`** : utiliser exclusivement le PRNG déterministe `Mulberry32` (`src/core/prng.ts`).
3. **Architecture acyclique stricte** : `src/contracts/` n'importe rien ; les couches DSP/procédurales n'importent jamais `src/ui/` ni `src/main.ts`.
4. **Sécurité audio & presets** : préserver le plafond `-0.3 dBFS`, les garde-fous anti-`NaN`/`Infinity`, la limite de `64 Ko` et le rejet des clés `__proto__`/`constructor`/`prototype` dans `validatePresetJson()`.

## Vérifications obligatoires avant PR

```bash
npx tsc --noEmit
npm test
npm run build
npm run bench
```
