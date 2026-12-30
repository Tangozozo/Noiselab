# NoiseLab — Génération Procédurale (PROCEDURAL_GENERATION.md)

## 1. Déterminisme & Reproductibilité
- **Hash de seed** : FNV-1a 32-bit sur `${engineVersion}:${family}:${seed}`.
- **PRNG** : Mulberry32 exclusivement (zéro `Math.random()`).
- **Variation contrôlée** : une variation dérive une sous-seed déterministe ou perturbe les paramètres dans un rayon borné (`amount ∈ [0, 1]`) tout en respectant les contraintes de la famille.

## 2. Logique des 8 familles sonores

| Famille (`SoundFamilyId`) | Sources dominantes | Modulateur principal | Traitement clé | Profil attendu |
|---|---|---|---|---|
| `industrial-machinery` | Sub-osc + impulsions mécaniques + Karplus-Strong | LFO irrégulier + Lorenz lent | Saturation asymétrique forte, SVF LP/BP grave | Rythmique lourde, forge, moteurs |
| `electrical-interference` | Hum 50/60 Hz + crackle + RingMod | **S&H** rapide + micro-dérives | BP étroit résonant, bit-grit léger | Parasites, arcs électriques, néons |
| `mechanical-decay` | Bruit rose/brun + Karplus-Strong amorti | **Lorenz** + Wow/Flutter prononcé | Saturation bande douce, delay court | Usure, bande magnétique, rouille |
| `radio-transmission` | FM porteuse instable + bruit rose BP | **S&H** + dérive lente | Filtre BP balayé, coupures intermittentes | Ondes courtes, brouillage, balises |
| `digital-corruption` | FM feedback dur + bruit blanc | **S&H** quantifié | Sample-rate reduction élevée, RingMod | Glitches, aliasing sale, trames brisées |
| `dystopian-atmospheres` | Sub-drone doux + bruit brun + Granulaire 4x | **Lorenz** lent | SVF LP sombre, feedback delay long | Nappes abyssales, drones cinéma |
| `metallic-resonance` | Impulsions + 3 résonateurs Karplus-Strong Q élevé | **Lorenz** modéré | BP résonant + feedback | Tiges métalliques, cuves, échos froids |
| `synthetic-environments` | FM 2-op + RingMod + Granulaire 4x | **Lorenz** | SVF morphing + delay stéréo | Espaces abstraits, faune électronique |

## 3. Contraintes inter-paramètres
- Les macros utilisateur (`density`, `grit`, `chaos`, `space`, `tone`) ne remplacent pas le patch mais le modulent de façon cohérente :
  - `chaos` ajuste à la fois la vitesse de Lorenz/S&H et la profondeur de modulation du filtre/pitch.
  - `grit` lie conjointement le `drive` de saturation, le `crackle` et la réduction de sample-rate (bornée selon la famille).
  - `space` lie le temps/feedback du delay et le mix granulaire sans jamais dépasser un feedback stable (`<= 0.88`).
