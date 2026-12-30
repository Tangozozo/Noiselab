<div align="center">

<img src="assets/banner.svg" alt="NoiseLab — Documentation" width="100%" />

<h3>NL-01 // PORTAIL DE DOCUMENTATION TECHNIQUE &amp; UTILISATEUR (V2.3)</h3>

[⬅ Retour au README](../README.md) · [▶ Démo en ligne](https://tangozozo.github.io/Noiselab/) · [📘 Manuel Utilisateur](USER_GUIDE.md)

</div>

---

## 🧭 Choisir votre parcours

| Profil | Point d'entrée recommandé | Ce que vous allez y trouver |
|---|---|---|
| **Musicien / Sound Designer** | [**USER_GUIDE.md**](USER_GUIDE.md) | Prise en main `DIRECT` / `LAB`, 6 encodeurs, `Morph A ↔ B`, `FREEZE`, clavier PC, Web MIDI, capture `.wav` / `.webm` et partage par URL. |
| **Ingénieur Audio / DSP** | [**DSP_DESIGN.md**](../DSP_DESIGN.md) | Les 10 étages de `HybridDspEngine`, SVF ZDF Cytomic, `DcBlocker` stéréo, `DarkFdnReverb` Hadamard 4×4 + `Freeze`, lissage anti-clic et `reseed()`. |
| **Architecte / Développeur TS** | [**ARCHITECTURE.md**](../ARCHITECTURE.md) | Graphe acyclique des 10 modules, contrats `src/contracts/`, flux Web Audio / `AudioWorklet` / Web Worker / Three.js. |
| **Ingénieur Génération Procédurale** | [**PROCEDURAL_GENERATION.md**](../PROCEDURAL_GENERATION.md) | PRNG Mulberry32, FNV-1a, 8 familles, `PatchController` idempotent, `Smart Random`, `morphPatches()`, 12 Factory Presets et sécurité JSON/URL. |
| **Ingénieur Graphique 3D / GLSL** | [**VISUALIZATION_DESIGN.md**](../VISUALIZATION_DESIGN.md) | Extraction spectrale `getFloatFrequencyData()`, routage audio → 3D, 3 moteurs GLSL (`Ultra`..`Off`), `ScopeCanvas` `WAVE`/`SPEC LOG`. |
| **QA / Release / Audit** | [**TEST_REPORT.md**](../TEST_REPORT.md) | Inventaire des **61/61 tests Vitest**, vérifications E2E Chromium, benchmarks (`PERFORMANCE_REPORT.md`), compatibilité (`COMPATIBILITY_MATRIX.md`) et ADR (`DECISIONS.md`). |

---

## 📚 Index complet de la documentation

| Document | Rôle | Statut |
|---|---|---|
| [docs/USER_GUIDE.md](USER_GUIDE.md) | Manuel utilisateur complet de l'instrument | V2.3 |
| [ARCHITECTURE.md](../ARCHITECTURE.md) | Architecture logicielle, contrats et séquences temps réel | V2.3 |
| [DSP_DESIGN.md](../DSP_DESIGN.md) | Moteur de synthèse hybride et reverb FDN | V2.3 |
| [PROCEDURAL_GENERATION.md](../PROCEDURAL_GENERATION.md) | Système procédural déterministe, morphing et presets | V2.3 |
| [VISUALIZATION_DESIGN.md](../VISUALIZATION_DESIGN.md) | Moteur visuel Three.js / GLSL et analyse spectrale | V2.3 |
| [PERFORMANCE_REPORT.md](../PERFORMANCE_REPORT.md) | Benchmarks DSP, métriques GPU et taille `dist/` | V2.3 |
| [TEST_REPORT.md](../TEST_REPORT.md) | Couverture Vitest (61/61) et QA navigateur Chromium | V2.3 |
| [DECISIONS.md](../DECISIONS.md) | Architectural Decision Records (`ADR-001` → `ADR-012`) | V2.3 |
| [ROADMAP.md](../ROADMAP.md) | Historique V1.0 → V2.3 et pistes futures | V2.3 |
| [COMPATIBILITY_MATRIX.md](../COMPATIBILITY_MATRIX.md) | Compatibilité navigateurs et runtimes | V2.3 |
| [FINAL_EVALUATION.md](../FINAL_EVALUATION.md) | Évaluation pondérée (`8.27 / 10`) | V2.3 |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Règles d'ingénierie et checklist PR | V2.3 |
