# AGENTS.md — Engineering Discipline & Maintenance Protocol

## 1. Strict Layer Boundaries

1. **Pure Core (`src/core/`)**:
   - NEVER import `react`, `three`, or browser DOM APIs (`window`, `document`, `HTMLCanvasElement`) inside `src/core/`.
   - Keep `src/core/` 100% deterministic and testable via `npx --yes tsx --test src/core/core.test.ts`.
   - All coordinates use meters (`m`) on the standard horizontal playing plane `(x, z)` with vertical axis `+y` (up):
     - `x ∈ [-halfLength, +halfLength]` (long axis: Head rail at `-halfLength`, Foot rail at `+halfLength`).
     - `z ∈ [-halfWidth, +halfWidth]` (short axis: Side rails at `±halfWidth`).
     - `y = radius` when resting on the slate bed (`y = 0` is the cloth surface).

2. **Three.js Renderer (`src/renderers/`)**:
   - Mount `WebGLRenderer` exactly once inside an empty `<div ref>` container.
   - NEVER call React `setState` inside the per-frame render/physics loop.
   - Pre-allocate scratch `THREE.Vector3`, `THREE.Quaternion`, `THREE.Matrix4`, and `THREE.Raycaster` objects at module/class scope—zero per-frame heap allocations.
   - Always check `isSoftwareGl` via WebGL debug renderer string and use `afterDraw()` loop pacing on software WebGL without altering scene objects, layout, or physics.
   - Always call `.dispose()` on superseded geometries, materials, and textures when switching table modes, venue themes, or unmounting.

3. **React UI (`src/ui/`)**:
   - NEVER use CSS `backdrop-filter` / `backdrop-blur` over the live WebGL canvas; use crisp opaque or `rgba(...)` surfaces for 60–120fps compositing.
   - Keep at least 85% of the viewport unobstructed during play.
   - All buttons and icon controls must be native `<button>` elements with clear visible labels or `aria-label` attributes.
   - Mirror game lifecycle state to `document.body.dataset.state` (`title` | `playing` | `paused` | `gameover`).
   - Support `?autostart=1` query parameter and `Enter` / `Space` on Title Screen to enter gameplay immediately.

## 2. Physics & Rules Integrity

- Physics sub-stepping is locked at `16` sub-steps per frame (`dt` clamped to `0.05s`).
- Ball-to-ball collisions must conserve momentum, apply tangential friction (Collision-Induced Throw), and transfer realistic spin.
- Cushion collisions must factor in side English (`ωy`) to accurately open or close rebound angles (essential for UMB 3-Cushion diamond systems).
- Every rule module (`pool8Ball`, `pool9And10Ball`, `caromRules`, `snookerRules`) must implement `BilliardsRuleSet` cleanly with no placeholder logic.

## 3. Verification Workflow

Before completing any change:
1. Run `npx --yes tsx --test src/core/core.test.ts` — all core physics, rules, AI, and history tests must pass.
2. Run TypeScript check (`lint_applet`) and production build (`compile_applet`) — zero errors.
3. Verify GPU resource disposal and live browser rendering across desktop and mobile viewports.
