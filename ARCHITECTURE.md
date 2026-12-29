# ARCHITECTURE.md — GRAND BILLIARDS STUDIO 3D (Championship Edition)

## 1. System Overview & Architectural Philosophy

**Grand Billiards Studio 3D — Championship Edition** is a tournament-grade 3D billiards simulation engineered around strict separation of concerns, deterministic physics, zero-dependency procedural PBR graphics, and Web Audio foley synthesis.

The architecture strictly isolates three independent layers:

1. **Core Simulation & Rules (`src/core/`)** — Pure TypeScript with zero React, DOM, or Three.js dependencies. Runs deterministically in Node (`node:test`) and the browser.
2. **3D PBR Studio Renderer (`src/renderers/`)** — Imperative Three.js WebGL2 engine mounted once inside an isolated `<div ref>` container, driving 60–120fps rendering (with `isSoftwareGl` + `afterDraw` pacing for software WebGL).
3. **Audio & Themes (`src/audio/`, `src/themes/`)** — Procedural Web Audio API foley synthesizer and 4 international championship venue themes + full-spectrum HSL felt/rail customization + 5 procedural cue designs.
4. **Broadcast UI Shell (`src/ui/`)** — Lightweight React + Tailwind + Framer Motion HUD overlay synchronized exclusively via discrete event snapshots and DOM refs.

---

## 2. Hard Invariants (Non-Negotiable)

- **Zero React Re-Renders in `requestAnimationFrame`**: The animation loop never invokes `React.useState` or `React.useReducer`. Continuous visuals (ball poses, quaternion spin, cue pullback, chalk dust particles, camera damping) update imperatively in Three.js; high-frequency HUD readouts (power meter fill, speed preview) mutate via DOM refs or discrete phase events.
- **16× Sub-Stepped 6-DOF Rigid Body Physics**: Each simulation frame (clamped to `dt <= 0.05s`) executes 16 physics sub-steps (`subDt = dt / 16`), maintaining both linear velocity `v = (vx, vy, vz)` and 3D angular velocity `ω = (ωx, ωy, ωz)` per sphere:
  - Sliding-to-rolling transition via contact patch slip velocity `u_c = v_horizontal + (ω × r_down)`.
  - Sliding friction (`μ_s`), rolling resistance (`μ_r`), and vertical spin decay (`μ_spin`).
  - Complete English/Topspin/Backspin mechanics: Follow, Draw, Left/Right English cushion rebound deflection, Cue Squirt/Deflection, Collision-Induced Throw (CIT), Massé swerve, and Jump Shot vertical impulse (`elevation 0°–75°`).
  - Realistic pocket jaw collisions (mitered Pool jaws, rounded Snooker jaws, pocketless Carom rails) with pocket rattle/drop physics.
- **Zero External Media / Zero 404s**: All textures (2K Simonis twill cloth + dynamic chalk/burn marks, 1024px Aramith Phenolic numbered balls + 6-dot Measle cue ball, mahogany/walnut/carbon rails, mother-of-pearl diamond sights) and all audio effects are generated procedurally in code.
- **Complete GPU Lifecycle Hygiene**: Every geometry, material, render target, PMREM texture, and procedural canvas texture is tracked and explicitly disposed on table morphing, theme regeneration, or component unmount.

---

## 3. Directory Blueprint

```text
src/
├── core/
│   ├── physicsEngine.ts      # 6-DOF sphere physics (16x sub-steps, slide/roll, spin, massé, jump, CIT)
│   ├── tableGeometry.ts      # Official geometry specs for Pool, Carom (pocketless + 8x4 sights), Snooker
│   ├── rules/
│   │   ├── ruleInterface.ts  # Shared match state, shot result, legal ball, foul & rack contracts
│   │   ├── pool8Ball.ts      # WPA 8-Ball (open table, solids/stripes, call pocket, ball-in-hand)
│   │   ├── pool9And10Ball.ts # Matchroom 9-Ball (lowest ball, push-out, early 9) & Pro 10-Ball (call shot)
│   │   ├── caromRules.ts     # UMB 3-Cushion (>=3 cushions before 2nd object ball) & Libre (High Run + Balkline)
│   │   └── snookerRules.ts   # Snooker 6-Red & 15-Red (Red/Color alternation, re-spot, 4-7pt fouls, Free Ball, Century Break)
│   ├── aiProPlayer.ts        # 4-tier AI (Novice, Club, Pro, World Champion) with cut, 3-cushion & safety solver
│   ├── shotHistory.ts        # Shot telemetry log, Time-Travel Undo/Redo, 0.35x Replay frames, localStorage career stats
│   ├── gameSession.ts        # Imperative match state machine coordinating physics, rules, AI, shot clock & Shot Lab
│   └── core.test.ts          # Deterministic node:test verification suite for physics, rules, AI & time-travel
├── renderers/
│   ├── studioScene.ts        # Three.js WebGL2 renderer, ACESFilmic, PCFSoftShadowMap, Overhead Softbox PMREM
│   ├── proceduralAssets.ts   # 2K Simonis cloth + dynamic burn/chalk decal canvas, 1024px phenolic balls, wood/metal
│   ├── tableBuilder.ts       # Multi-part composite 3D table auto-morphing between Pool / Carom / Snooker
│   ├── cueAndChalkMesh.ts    # 5 procedural 3D cue designs, stroke animation, chalk ritual & pooled dust particles
│   ├── aimGuide3D.ts         # 3 assist tiers (Pro/Club/Standard), Ghost Ball, spin trajectory, Diamond Grid
│   └── cameraDirector.ts     # Eye-Level Pro, Orbit 3/4, Overhead Tactical, Broadcast TV Auto-Track, 0.35x Slow-Mo, Title Tour
├── audio/
│   └── billiardsFoley.ts     # Web Audio API synthesis: phenolic clicks, cue/miscue, cloth roll, cushion thud, pocket, chalk, applause
├── themes/
│   └── venueThemes.ts        # 4 championship venues + Full-Spectrum HSL felt/rail customizer + 5 cue skins
└── ui/                       # Broadcast HUD, Title Screen, Tactile Power Pull, Spin/Elevation, Vernier Wheel, Drawers, PWA
```

---

## 4. Data Flow

1. **User Input** (Pointer drag / Tap-to-Focus / Vernier Fine-Aim / Power Pull / Keyboard) -> `StudioScene` -> `GameSession`.
2. **Shot Execution** -> `GameSession` fires impulse into `PhysicsEngine`, capturing per-frame replay snapshots (`ShotHistory`) and emitting real-time collision events (`ball-ball`, `cushion`, `pocket`, `cue`, `miscue`) to `BilliardsFoley` and `ProceduralAssets` (felt chalk/burn marks).
3. **Shot Resolution** -> When all balls reach rest (`v < ε`, `ω < ε`), `GameSession` invokes the active `RuleSet.evaluateShot()`, updates scores/breaks/high-runs, saves history/stats to `localStorage`, and emits a discrete `HudSnapshot` to React.
4. **AI Turn** -> On AI turns, `aiProPlayer.computeBestShot()` analyzes table geometry and legal targets, smoothly aims the cue, and executes a realistic timed stroke.
