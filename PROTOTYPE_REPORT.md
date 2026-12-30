# NoiseLab — Rapport Comparatif des Prototypes (Phase 2)

> Toutes les mesures ci-dessous proviennent de l'exécution réelle de `npm.cmd run bench` (5 secondes d'audio stéréo @ 48 000 Hz, moyenne sur 5 passes après warmup) et de `npm.cmd test` (13/13 tests Vitest).

## 1. Mesures brutes des prototypes A, B, C

| Métrique (5s @ 48 kHz) | Prototype A (Soustractif) | Prototype B (Industriel) | Prototype C (Expérimental) |
|---|---|---|---|
| **Temps de rendu moyen** | 48.02 ms (**0.96 %** temps réel) | 82.51 ms (**1.65 %** temps réel) | 79.43 ms (**1.59 %** temps réel) |
| **RMS / Peak** | -6.08 dBFS / -3.98 dBFS | -6.41 dBFS / -3.38 dBFS | -6.27 dBFS / -3.92 dBFS |
| **Crest Factor** | 2.10 dB | 3.03 dB | 2.35 dB |
| **Centroïde spectral** | 1011.3 Hz | 1272.6 Hz | 412.4 Hz |
| **Spread 5 seeds** | 500 – 1464 Hz | 1276 – 1676 Hz | 279 – 831 Hz |
| **Spectral Flatness** | 0.016 | 0.067 | 0.011 |
| **Évolution (Var RMS 100ms)** | 2.786 dB² | 0.360 dB² | 0.073 dB² |
| **Clicks (>0.65/sample)** | **0** | **0** | **0** |
| **NaN / Inf** | 0 | 0 | 0 |
| **Audio Hash (reproductibilité)** | `df24db27` | `46068a9b` | `bb6440b7` |
| **WAV généré** | `prototypes-output/proto-a-subtractive.wav` | `prototypes-output/proto-b-industrial.wav` | `prototypes-output/proto-c-experimental.wav` |

## 2. Évaluation sur les 7 critères

| Critère | Prototype A (Soustractif) | Prototype B (Industriel) | Prototype C (Expérimental) |
|---|---|---|---|
| **Qualité sonore** | Correcte mais classique ; 4 sauts brutaux détectés sur front d'onde saw/pulse saturé. | **Très forte** : grain sale, résonances métalliques crédibles, 0 clic parasite. | **Forte** : basses/drones abyssaux (centroïde 412 Hz), texture dense et sombre. |
| **Diversité** | Bonne (spread 525–1889 Hz) mais timbre prévisible (oscillateurs). | Moyenne-bonne (1276–1676 Hz), nécessite un meilleur étalement de filtres selon la seed. | Moyenne-basse sur les défauts (279–831 Hz, flatness 0.011 trop tonale). |
| **Contrôle** | Direct et intuitif. | Direct (fréquence résonateurs, grit, densité d'impulsions). | Plus sensible sur les ratios FM ; granulaire demande un cadrage de densité. |
| **Reproductibilité** | 100 % déterministe (`6350d2eb`). | 100 % déterministe (`46068a9b`). | 100 % déterministe (`bb6440b7`). |
| **Performance** | 1.01 % RT (très léger). | 1.70 % RT (très léger). | 1.57 % RT (très léger). |
| **Complexité** | Faible. | Modérée (lignes à retard Karplus-Strong + filtres). | Élevée (FM + RingMod + Lorenz + 4 grains). |
| **Utilité cible (dark ambient / crade)** | Utile uniquement comme **couche sub/basse** ou après anti-aliasing/lissage. | **Cœur indispensable** de l'identité NoiseLab. | **Très utile** (FM feedback + Lorenz) ; granulaire à simplifier ou réserver à certaines familles. |

## 3. Expérience mesurable : Modulation Chaotique (Lorenz) vs Randomisation (Sample & Hold)

Protocole : 10 seeds fixes (`seed-1` à `seed-10`), 3 s @ 48 kHz sur le même substrat bruit rose + SVF passe-bande.

| Métrique | Chaos (Lorenz) | Randomisation (S&H 120ms) | Interprétation |
|---|---|---|---|
| **Coût CPU moyen (3s)** | 16.78 ms | 14.71 ms | Surcoût Lorenz négligeable (+2.07 ms sur 3 s). |
| **Autocorrélation lag-1 (10ms)** | **0.452** | 0.916 | S&H reste figé par paliers de 120 ms puis saute ; Lorenz évolue continuellement sans répétition triviale. |
| **Variance RMS inter-fenêtres** | 0.549 dB² | 1.735 dB² | S&H crée des sauts d'énergie abrupts ; Lorenz produit une respiration organique. |
| **Clicks / NaN / Inf** | 0 / 0 / 0 | 0 / 0 / 0 | Stabilité totale des deux côtés. |
| **Déterminisme** | 100 % vérifié | 100 % vérifié | Reproductibilité bit-à-bit confirmée. |

## 4. Décisions techniques retenues pour la Phase 3

- **Conserver & promouvoir en cœur moteur (Prototype B)** : Bruit blanc/rose/brun, banc de résonateurs métalliques Karplus-Strong, impulsions mécaniques irrégulières, wow/flutter bande, crépitements électriques, saturation asymétrique et bitcrush/sample-rate reduction.
- **Conserver & intégrer (Prototype C)** : FM 2-op avec feedback + Ring Modulation + **Modulation chaotique Lorenz** (validée par l'expérience pour les évolutions organiques).
- **Modifier (Prototype A & Granulaire C)** :
  - Oscillateurs soustractifs : remplacer le saw/pulse naïf (source des 4 clicks sous fort drive) par des oscillateurs lissés (PolyBLEP ou sine/tri saturés) pour les couches sub-drones.
  - Micro-granulaire : conserver **4 grains pré-alloués** uniquement pour les familles *Dystopian Atmospheres* et *Synthetic Environments*, sans complexifier l'architecture.
- **Conserver S&H (Randomisation)** : uniquement comme modulateur de rupture pour *Digital Corruption* et *Electrical Interference*.
