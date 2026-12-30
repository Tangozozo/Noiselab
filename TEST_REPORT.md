<div align="center">

[⬅ Portail Documentation](docs/README.md) · [README](../README.md) · [Performance](PERFORMANCE_REPORT.md) · [Compatibilité](COMPATIBILITY_MATRIX.md)

</div>

# NoiseLab — Rapport de Tests & QA (`V2.3`)

## 1. Suite automatisée Vitest (`npm test` — 10 fichiers · 61/61 passés)

| Fichier de test | Tests | Couverture vérifiée |
|---|---:|---|
| `tests/prototypes.test.ts` | 13 | Prototypes A/B/C, stabilité extrême, déterminisme seed, Lorenz vs S&H |
| `tests/hybrid-engine.test.ts` | 10 | 8 familles sonores (`<= -0.25 dBFS`, `0` clic, déterminisme) + lissage live |
| `tests/phase6-variations.test.ts` | 6 | `createVariation`, bornes DSP, `generateSmartRandom` sur 8 familles |
| `tests/visualization.test.ts` | 6 | Extraction spectrale linéaire `computeFeaturesFromFloatArrays()`, routage 3D |
| `tests/v21-capture-share.test.ts` | 6 | WAV 32-bit IEEE Float (`NL-014`), `LiveAudioRecorder`, `encodeShareHash`/`decodeShareHash` |
| `tests/overhaul-v2.test.ts` | 5 | Idempotence `applyMacros`, SVF ZDF (LP/HP/BP & Q=16), `DcBlocker` (`< 0.01`), signatures des 8 familles, `reseed()` |
| `tests/phase8-presets-export.test.ts` | 5 | Export WAV 44.1/48 kHz, boucle crossfade sans clic, Web Worker, validation presets |
| `tests/v22-reverb-morph-midi.test.ts` | 5 | `DarkFdnReverb` + `Freeze` (5 s @ 48 kHz), hydratation presets V1, `morphPatches()`, MIDI/clavier PC |
| `tests/phase9-qa-stability.test.ts` | 3 | Paramètres extrêmes (`NaN`, `Infinity`), export WAV long 10 s stéréo |
| `tests/v23-factory-presets.test.ts` | 2 | Validation JSON des 12 `FACTORY_PRESETS`, couverture des 8 familles, rendu offline sans clic |

**Dernière exécution complète :** `Test Files 10 passed (10)` · `Tests 61 passed (61)` (`9.53s`), `npx tsc --noEmit` (`0` erreur), `npm run build` (`1.59s`).

---

## 2. QA Navigateur réel (Chromium `1440×900`, `http://localhost:4173/`)

- **V2.0** : `PROTO-A/B/C` en `Ultra` (`144/143/145 FPS`), `SPEC LOG`, `#btn-random-preset`, `0` erreur console/GLSL.
- **V2.1** : `Partager` (`#v=1&...`) + rechargement, `● REC WAV` (`■ 00:01 WAV`), `● REC WEBM` (`■ 00:01 WEBM`), sélecteur `#export-format` (`pcm16` / `float32`) en `LAB`.
- **V2.2** : `#morph-slider` actif dès le chargement (`A50/B50`), `#btn-freeze` (`freeze-active`), `#btn-kbd-play` (`KB ON`) + touche `KeyZ` (`65 Hz`, `Note C2`), `#btn-midi-connect` (`MIDI OFF`), sliders `Reverb Mix/Decay/Damp` en `LAB`.
- **V2.3** : `#factory-quick-select` en mode `DIRECT`, `<optgroup>` `FACTORY PRESETS (12)` & `USER PRESETS` en mode `LAB`, protection lecture seule (`#btn-preset-del` désactivé sur preset d'usine), capture cockpit `Ultra`.

---

## 3. Limites non testées

- Navigateurs **Firefox**, **Edge** et **Safari** (non exécutés localement).
- Contrôleur **MIDI matériel** branché physiquement (seul l'état sans périphérique `MIDI OFF` a été testé dans Chromium).
- Ouverture des exports `.wav` / `.webm` générés dans un DAW ou lecteur vidéo externe.
