# NoiseLab — Conception DSP (DSP_DESIGN.md)

## 1. Chaîne de signal hybride (ADR-005)

```text
[Sub-Osc PolyBLEP/Doux] ──┐
[Bruit White/Pink/Brown] ─┼─► [Banc Karplus-Strong (3 lignes)] ─► [SVF 2x Oversamplé] ─► [Sat Asym / Bitcrush] ─► [Delay Feedback] ─► [Limiteur -0.3 dBFS]
[FM 2-op + RingMod] ──────┤                                            ▲                        ▲
[Micro-Granulaire 4x] ────┘                                            │                        │
                                                           [Lorenz / LFO / S&H]          [Wow / Flutter]
```

## 2. Spécification des étages

1. **Sub-Oscillateur doux (révisé suite Phase 2)** :
   - Onde `sine` + `triangle` ou `saw` corrigée par **PolyBLEP** pour supprimer les 4 discontinuités de phase mesurées dans `proto-a` sous fort drive.
2. **Générateur de bruit & micro-impulsions** :
   - Bruit blanc (PRNG), rose (filtre Paul Kellet 7 pôles), brun (intégrateur à fuite), plus crépitements électriques et ronflement secteur 50/60 Hz dosable.
3. **Banc de résonateurs métalliques (Karplus-Strong)** :
   - 3 lignes à retard pré-allouées (ratios inharmoniques paramétrables selon la famille) avec filtre passe-bas 1-pôle dans la boucle et clamp de sécurité (`[-1.5, 1.5]`) pour éviter toute divergence.
4. **Synthèse FM 2-op avec feedback + Ring Modulation** :
   - Indice FM et feedback modulables ; ring mod pour les timbres métalliques, radio et interférences.
5. **Micro-granulaire (4 slots pré-alloués)** :
   - Activé uniquement lorsque `grainMix > 0` (familles *Dystopian Atmospheres* et *Synthetic Environments*). Aucune allocation dans la boucle.
6. **Filtrage & Non-linéarités** :
   - Filtre SVF Chamberlin 2x oversamplé (`lp` / `bp` / `hp`, Q borné `[0.5, 16]`, fréquence bornée `[18 Hz, 0.42 * sr]`).
   - Saturation asymétrique `tanh(x * drive + bias) - tanh(bias)` + réduction de fréquence d'échantillonnage (bit-grit) dosable.
7. **Protection de sortie obligatoire (P0)** :
   - `sanitizeSample(x)` (remplace `NaN`/`Infinity` par `0`).
   - Limiteur doux `Math.tanh(x) * 0.966` garantissant un plafond strict ≤ **-0.3 dBFS**.

## 3. Contraintes temps réel `AudioWorklet`

- **Zéro allocation** dans `process()` (tous les `Float32Array` de délai et buffers granulaires sont alloués dans le constructeur).
- **Lissage de paramètres** : chaque changement de `SynthPatch` reçu via `MessagePort` est lissé sur ~15–30 ms par filtre 1-pôle pour éviter tout clic.
- **Budget CPU cible** : < 10 % du temps réel (les prototypes Phase 2 ont mesuré 1.01 % à 1.70 % en rendu pur).
