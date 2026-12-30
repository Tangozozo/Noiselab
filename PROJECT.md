# NoiseLab

Instrument numérique expérimental 100 % client-side dédié à la synthèse sonore procédurale (**dark ambient, drone, industrial noise, tape decay, lo-fi glitch**) et à la visualisation 3D GLSL réactive.

## Commandes (Windows PowerShell 5.1)
- `npm.cmd run dev` : serveur de développement Vite.
- `npm.cmd run build` : vérification `tsc --noEmit` + build production `dist/`.
- `npm.cmd run preview` : prévisualisation du build de production.
- `npm.cmd test` : suite Vitest (6 fichiers, 38 tests).
- `npm.cmd run bench` : benchmark DSP offline + expérience Lorenz vs S&H.

## Documentation
- Vision & architecture : `PRODUCT_VISION.md`, `ARCHITECTURE.md`, `DECISIONS.md`
- DSP & Génération : `DSP_DESIGN.md`, `PROCEDURAL_GENERATION.md`, `PROTOTYPE_REPORT.md`
- Identité & 3D : `VISUAL_IDENTITY.md`, `VISUAL_PROTOTYPES.md`, `VISUALIZATION_DESIGN.md`
- QA & Évaluation : `TEST_PLAN.md`, `TEST_REPORT.md`, `PERFORMANCE_REPORT.md`, `COMPATIBILITY_MATRIX.md`, `BACKLOG.md`, `ROADMAP.md`, `FINAL_EVALUATION.md`
