<div align="center">

[⬅ Portail Documentation](docs/README.md) · [README](../README.md) · [DSP Design](DSP_DESIGN.md) · [Génération Procédurale](PROCEDURAL_GENERATION.md) · [Visualisation 3D](VISUALIZATION_DESIGN.md)

</div>

# NoiseLab — Architecture Logicielle (`V2.3`)

NoiseLab est une application Web Audio / WebGL **100 % client-side** (TypeScript strict + Vite) conçue selon une **architecture acyclique par couches** : `src/contracts/` n'importe aucun module d'implémentation, et les moteurs DSP/procéduraux ne dépendent jamais de l'interface (`src/ui/`, `src/main.ts`).

---

## 1. Graphe de dépendances acyclique

```mermaid
flowchart TD
  CONTRACTS["src/contracts/<br/>Types & Ports purs (0 dépendance)"]
  CORE["src/core/<br/>PRNG Mulberry32 · SVF ZDF · DcBlocker · Métriques"]
  MOD["src/modulation/<br/>Lorenz · Sample&Hold · LFO"]
  SYNTH["src/synthesis/<br/>HybridDspEngine · DarkFdnReverb"]
  PROC["src/procedural/<br/>ProceduralEngine · morphPatches"]
  PRESETS["src/presets/<br/>preset-manager · factory-presets · url-share"]
  EXPORT["src/export/<br/>wav-exporter · wav-export-worker · live-recorder · video-recorder"]
  AUDIO["src/audio/<br/>AudioEngine · noiselab-worklet · AudioFeatureExtractor"]
  VIS["src/visualization/<br/>ThreeVisualizer · Prototypes GLSL A/B/C"]
  UI["src/ui/<br/>PatchController · RotaryKnob · AdvancedPanel · ScopeCanvas · MidiKeyboard"]
  MAIN["src/main.ts<br/>Assemblage & Transport"]

  CONTRACTS --> CORE
  CORE --> MOD
  CORE --> SYNTH
  MOD --> SYNTH
  CONTRACTS --> PROC
  CORE --> PROC
  CONTRACTS --> PRESETS
  PROC --> PRESETS
  SYNTH --> EXPORT
  CORE --> EXPORT
  SYNTH --> AUDIO
  CORE --> AUDIO
  CORE --> VIS
  AUDIO --> MAIN
  PROC --> MAIN
  PRESETS --> MAIN
  EXPORT --> MAIN
  VIS --> MAIN
  UI --> MAIN
```

---

## 2. Flux d'exécution temps réel & hors-ligne

```mermaid
sequenceDiagram
  participant User as Utilisateur / MIDI / KB
  participant UI as PatchController + UI
  participant Worklet as AudioWorklet (noiselab-worklet)
  participant Analyser as AnalyserNode (48 kHz)
  participant Vis as ThreeVisualizer + ScopeCanvas
  participant Rec as LiveAudioRecorder / WebM
  participant Worker as Web Worker (wav-export-worker)

  User->>UI: Mouvement knob / Morph / Preset
  UI->>UI: applyMacrosLive() sur basePatch immuable
  UI->>Worklet: postMessage({ type: 'patch', patch })
  Worklet->>Worklet: processBlock() 128 samples (0 alloc)
  Worklet-->>Analyser: Flux stéréo temps réel
  Worklet-->>Rec: postMessage('record-chunk', [L, R]) (si REC WAV)
  Analyser-->>Vis: getFloatFrequencyData() -> 60-145 FPS
  Analyser-->>Rec: MediaStreamAudioDestinationNode (si REC WEBM)
  User->>Worker: Export WAV (16-bit / 32-bit Float)
  Worker-->>User: Transferable ArrayBuffer (zéro blocage UI)
```

---

## 3. Responsabilités des modules

| Module | Rôle principal | Contraintes clés |
|---|---|---|
| `src/contracts/` | Contrats `SynthPatch`, `AudioEnginePort`, `ProceduralEnginePort`, `VisualizationEnginePort`, `PresetSchemaV1`, `ExportOptions` | Zéro import vers l'implémentation |
| `src/core/` | `PRNG` (`Mulberry32` + `reset()`), `StateVariableFilter` (ZDF Cytomic), `DcBlocker`, `PinkNoiseFilter`, `analyzeStereoBuffer()` | Aucun état global mutable |
| `src/modulation/` | `LorenzModulator`, `SampleAndHoldModulator`, `LfoModulator` | Zéro allocation dans `step()` et `reset()` |
| `src/synthesis/` | `HybridDspEngine` (10 étages DSP) et `DarkFdnReverb` (FDN 4×4 + Freeze) | Buffers pré-alloués, zéro allocation dans `processBlock()` |
| `src/audio/` | `AudioEngine`, `noiselab-worklet.ts` (`?worker&url`), `AudioFeatureExtractor` | Buffers `Float32Array(1024)` pré-alloués, transferts `ArrayBuffer` |
| `src/procedural/` | `ProceduralEngine` (8 familles, `generateSmartRandom`), `morphPatches()` | 100 % déterministe, zéro `Math.random()` |
| `src/presets/` | `validatePresetJson()` (`<= 64 Ko`), `FACTORY_PRESETS` (12), `encodeShareHash`/`decodeShareHash` | Rejet `__proto__`/`constructor`/`prototype`, hydratation V1 |
| `src/export/` | `encodeWavChannels` (PCM16 / Float32), `wav-export-worker.ts`, `LiveAudioRecorder`, `LiveVideoRecorder` | Plafond Live WAV 300 s, tracks vidéo stoppées proprement |
| `src/visualization/` | `ThreeVisualizer` + `proto-a`, `proto-b`, `proto-c` + `applyVisualRouting()` | `<= 6` draw calls, rétrogradation adaptative FPS |
| `src/ui/` | `PatchController` (`basePatch` immuable + `PatchHistory`), `RotaryKnob`, `AdvancedPanel`, `ScopeCanvas`, `LayoutManager`, `MidiKeyboardController` | Accessibilité ARIA/clavier, zéro dépendance framework |

---

## 4. Règles temps réel & Build

- **Worklet & Worker sous sous-chemin (`base: './'`)** : `vite.config.ts` utilise `worker: { format: 'es' }` et `?worker&url` / `?worker` afin que le déploiement GitHub Pages fonctionne sans configuration serveur.
- **Priorité audio absolue** : le thread `AudioWorklet` est totalement indépendant de `ThreeVisualizer` ; une baisse de FPS graphique n'affecte jamais la synthèse audio.
