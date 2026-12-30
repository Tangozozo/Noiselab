<div align="center">

[⬅ Portail Documentation](docs/README.md) · [README](../README.md) · [Architecture](ARCHITECTURE.md) · [DSP Design](DSP_DESIGN.md)

</div>

# NoiseLab — Génération Procédurale, Morphing & Presets (`V2.3`)

Le système procédural (`src/procedural/`) transforme une identité `(family, seed, macros)` en un `SynthPatch` complet, cohérent et reproductible bit-à-bit, sans jamais appeler `Math.random()`.

---

## 1. PRNG Déterministe & Versionnement

- **Algorithme** : `Mulberry32` initialisé par un hash **FNV-1a 32-bit** de `${ENGINE_VERSION}:${family}:${seed}` (`src/core/prng.ts`).
- **`ENGINE_VERSION = 1`** (`src/contracts/audio.ts`) : garantit qu'une seed produira toujours la même signature sonore pour une version donnée du moteur.
- **`PRNG.reset()`** permet de réinitialiser le générateur en place dans l'`AudioWorklet` sans réallouer d'objet.

---

## 2. Les 8 Familles Sonores

| Famille | Fondamentale par défaut | Modulateur | Filtre | Reverb par défaut (`Mix / Decay`) |
|---|---|---|---|---|
| `industrial-machinery` | `48 Hz` | `lorenz` | `lp` | `0.28 / 0.74` |
| `electrical-interference` | `110 Hz` | `sh` | `bp` | `0.12 / 0.48` (sèche) |
| `mechanical-decay` | `62 Hz` | `lorenz` | `lp` | `0.40 / 0.82` |
| `radio-transmission` | `220 Hz` | `sh` | `bp` | `0.28 / 0.74` |
| `digital-corruption` | `85 Hz` | `sh` | `lp` | `0.12 / 0.48` (sèche) |
| `dystopian-atmospheres` | `38 Hz` | `lorenz` | `lp` | `0.62 / 0.92` (abyssale) |
| `metallic-resonance` | `95 Hz` | `lorenz` | `bp` | `0.52 / 0.88` |
| `synthetic-environments` | `74 Hz` | `lorenz` | `lp` | `0.48 / 0.86` |

---

## 3. Idempotence des Macros (`PatchController`)

Pour éviter toute dérive récursive des paramètres multiplicatifs (`crackleDensity`, `bitGrit`, `modRate`, `wowFlutter`) lors des mouvements continus d'encodeurs :
- `PatchController` (`src/ui/patch-controller.ts`) conserve un **`basePatch` immuable** issu de `generate()`, `createVariation()`, `generateSmartRandom()` ou d'un chargement de preset.
- `applyMacrosLive(macros)` recalcule toujours `currentPatch = procedural.applyMacros(basePatch, macros)` : appeler `applyMacros` 1 fois ou 50 fois avec les mêmes macros produit un `SynthPatch` strictement identique.
- Les éditions fines depuis `AdvancedPanel` mettent à jour directement `basePatch` afin de ne jamais être écrasées par un mouvement ultérieur de macro.

```mermaid
flowchart LR
  GEN["generate() / Factory / Variation"] --> BASE["basePatch (immuable)"]
  MAC["6 Macros (Knobs)"] --> APP["applyMacros(basePatch, macros)<br/>(strictement idempotent)"]
  BASE --> APP
  APP --> CUR["currentPatch -> AudioWorklet"]
  ADV["AdvancedPanel"] -->|"met à jour"| BASE
  CUR --> HIST["PatchHistory (Undo / Redo)"]
```

---

## 4. `Smart Random`, `Morph A ↔ B` & `Factory Presets`

### `generateSmartRandom()` (`src/procedural/procedural-engine.ts`)
Sélectionne une famille contrastante, une fondamentale issue d'une gamme sombre (`DARK_SCALE_HZ` phrygien/triton), l'un des 6 archétypes texturaux (*Abyssal Drone*, *Corroded Tape*, *High-Voltage Arc*, *Metallic Cavern*, *Broken Broadcast*, *Rhythmic Forge*), des ratios Karplus-Strong inharmoniques, et applique des garde-fous anti-boue (`delayFeedback <= 0.65` et `resonanceQ <= 7.5` lorsque `grit > 0.75`).

### `morphPatches(patchA, patchB, t)` (`src/procedural/patch-morph.ts`)
- Interpolation **logarithmique** sur les fréquences (`baseFreqHz`, `cutoffHz`, `ringFreqHz`).
- Interpolation **linéaire** sur les mixes, gains, ratios et paramètres de reverb.
- Bascule des modes discrets (`filterMode`, `modMode`, `humFreqHz`, `reverbFreeze`) à `t >= 0.5`.
- **Conservation de l'identité (`family`, `seed` de `patchA`)** pour empêcher l'`AudioWorklet` de déclencher un `reseed()` au milieu du sweep.

### `FACTORY_PRESETS` (12) & Sécurité (`src/presets/`)
- **12 presets d'usine** (`src/presets/factory-presets.ts`) générés de façon déterministe, couvrant les 8 familles + 4 variations signature, en lecture seule dans l'UI.
- **Validation stricte** (`validatePresetJson()`) : limite `<= 64 Ko`, rejet des clés `__proto__`/`constructor`/`prototype`, vérification de chaque borne DSP, et **hydratation rétrocompatible** des anciens presets V1 sans champs `reverb*` (`reverbMix: 0.25, reverbDecay: 0.65, reverbDamp: 0.45, reverbFreeze: false`).
- **Partage par URL** (`src/presets/url-share.ts`) : encode `(family, seed, macros)` dans `#v=1&f=...&s=...&hz=...&t=...&g=...&c=...&sp=...&m=...` (`<= 512` caractères, rejet des caractères de contrôle et valeurs hors bornes).
