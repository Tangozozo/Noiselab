<div align="center">

[⬅ Portail Documentation](docs/README.md) · [README](../README.md) · [Architecture](ARCHITECTURE.md) · [Génération Procédurale](PROCEDURAL_GENERATION.md)

</div>

# NoiseLab — Conception DSP (`V2.3`)

<div align="center">
  <img src="docs/assets/dsp-pipeline.svg" alt="Chaîne complète du moteur DSP NoiseLab" width="100%" />
</div>

`HybridDspEngine` (`src/synthesis/hybrid-dsp.ts`) est un moteur de synthèse stéréo **zéro allocation dynamique** partagé bit-à-bit entre l'`AudioWorklet` temps réel (`48 kHz`) et le moteur d'export hors-ligne (`renderPatchOffline`).

---

## 1. Chaîne complète des 10 étages (`processBlock`)

1. **Enveloppe & Lissage paramétrique (Anti-clic)**
   - Enveloppe Start/Stop exponentielle (`25 ms`, `envCoeff`) : garantit un fondu sans clic au démarrage et à l'arrêt.
   - Tous les paramètres continus (`baseFreqHz`, `cutoffHz`, `resonanceQ`, `drive`, `asymmetry`, `bitGrit`, `masterGain`, mixes, `delayTimeMs`, `reverbMix`, `reverbDecay`, `reverbDamp`) sont lissés par échantillon avec une constante de temps de **`20 ms`** (`smoothCoeff`).
   - Les sorties des modulateurs sont lissées à **`2 ms`** (`modSmoothCoeff`).

2. **Modulation (`src/modulation/modulators.ts`)**
   - **`lorenz`** : attracteur chaotique de Lorenz intégré par Euler (`dt` scalé à `modRate`), générant deux signaux déphasés (`modA = x`, `modB = y`) pour les dérives organiques.
   - **`sh`** : Sample & Hold pseudo-aléatoire (PRNG `Mulberry32`), idéal pour les familles glitch et interférences radio.
   - **`lfo`** : oscillateur sinusoïdal classique.
   - **`wowFlutter`** : LFO lent (`0.42 Hz`) modulant la hauteur fondamentale (`±2.5%`).

3. **Sources primaires**
   - **Sub-oscillateur** : dent de scie anti-aliasée **PolyBLEP** + sinus sub avec `subDetune` stéréo.
   - **Bruits & Parasites** : bruit blanc (`Mulberry32`), bruit rose (`PinkNoiseFilter` 3 pôles Paul Kellet), bruit brun (intégrateur borné `0.994`), ronflement secteur **`50 / 60 Hz`** (`humMix`), et craquements impulsionnels (`crackleDensity`).

4. **Résonateurs Karplus-Strong (3 lignes pré-allouées)**
   - 3 lignes de délai accordées selon `resonatorRatios` (`[r0, r1, r2]`) autour de `effFreq`, excitées par des impulsions mécaniques (`strikeRateHz`, `strikeIntensity`) et du bruit.
   - Lecture par **interpolation linéaire fractionnaire** (`readCircularLinear`) pour éliminer tout *zipper noise* lors des modulations de pitch, et amortissement `OnePoleLP` dans la boucle.

5. **Synthèse FM 2-opérateurs & Ring Modulator**
   - Porteuse modulée en phase par un modulateur à ratio `fmRatio`, indice `fmIndex` et auto-feedback `fmFeedback`, suivie d'un modulateur en anneau (`ringFreqHz`).

6. **Micro-granulaire (4 slots pré-alloués)**
   - Wavetable interne de `1 s` (`grainBuf`) régénérée **en place** lors de `reseed(patch)` autour de la fondamentale de la famille, lue par 4 grains à fenêtre de Hann (`GRAIN_RATES = [0.5, 0.75, 1.0, 1.25]`) avec panoramique stéréo.

7. **Filtre SVF ZDF Cytomic (Andrew Simper)**
   - Remplace l'ancien Chamberlin : intégration **Zero-Delay Feedback** exacte et stable jusqu'à Nyquist même à résonance extrême (`Q = 16`) et modulation rapide de `cutoffHz`, avec modes `lp`, `bp` et `hp`.

8. **Bit-Grit, Saturation Asymétrique & `DcBlocker` stéréo**
   - Réduction de fréquence d'échantillonnage par maintien (`holdStep = 1 + floor(bitGrit * 10)`).
   - Saturation asymétrique (`asymmetricSaturate`, `drive ∈ [1..18]`, `asymmetry ∈ [0..0.4]`) générant des harmoniques paires et impaires.
   - **`DcBlocker` stéréo** (`R = 0.995`, $y[n] = x[n] - x[n-1] + 0.995\,y[n-1]$) placé immédiatement après la saturation pour éliminer toute dérive DC avant la boucle de feedback.

9. **Delay Stéréo & Reverb Algorithmique Sombre (`DarkFdnReverb`)**
   - **Delay stéréo croisé** (`delayBufL`/`R`, max `1 s`) avec lecture par **interpolation linéaire fractionnaire**.
   - **Reverb FDN 4 lignes (`src/synthesis/dark-reverb.ts`)** :
     - 4 lignes de longueurs premières scalées au `sampleRate` (`[1499, 1993, 2503, 3167]` @ 48 kHz).
     - Matrice de mélange orthogonale **Hadamard 4×4** normalisée (`0.5×`).
     - 4 filtres `OnePoleLP` de damping dans la boucle + `DcBlocker` stéréo en sortie + `Math.tanh` anti-divergence.
     - **Mode `FREEZE`** (`reverbFreeze = true`) : coupe l'entrée (`inGain = 0`), contourne le damping passe-bas et fixe le feedback à **`0.9998`** pour geler le spectre en nappe infinie stable.

```mermaid
flowchart LR
  IN["Entrée Stéréo (inL, inR)"] -->|"Normal: x0.5 / Freeze: x0"| SUM["Sommation + tanh()"]
  SUM --> D["4 Lignes Délai Premières<br/>(1499 · 1993 · 2503 · 3167)"]
  D -->|"Normal: OnePoleLP / Freeze: bypass"| HAD["Matrice Hadamard 4x4 (x0.5)"]
  HAD -->|"Normal: decay / Freeze: 0.9998"| SUM
  D --> OUT["DcBlocker Stéréo -> Sortie (outL, outR)"]
```

10. **Plafond de sécurité (`-0.3 dBFS`) & Anti-`NaN`**
    - `softLimit(sanitizeSample(...))` garantit en toutes circonstances `peak <= -0.25 dBFS` et `0` valeur `NaN` ou `Infinity`.

---

## 2. Déterminisme & `reseed(patch)`

Lorsqu'un changement de `seed` ou de `family` est détecté par `setTargetPatch(patch)`, `HybridDspEngine.reseed(patch)` réinitialise **sans aucune allocation** :
- Le `PRNG` (`rng.reset(...)`), les modulateurs (`lorenz`, `sh`, `lfo`), les filtres (`svfL/R`, `dcL/R`, `pinkL/R`), les buffers de delay/Karplus-Strong/reverb (`.fill(0)`), et régénère `grainBuf` en place.
- Si `!this.active`, `activeEnv` est remis à `0` et `snapSmoothedTargets()` cale les états lissés pour garantir une équivalence bit-à-bit avec une nouvelle instance offline (`audioHash` identique).
