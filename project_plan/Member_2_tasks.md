# Member 2

## Game Engine & Modules

Working branch: `feature/engine` (or smaller feature branches per task).

## Working with Agents

Each task is a self-contained prompt: pass the shared rules below and the entire block of the selected task to the agent. The agent first reviews the existing code and `AGENTS.md`, then outlines a plan, modifies only the allowed scope, writes tests, and returns the diff, commands run, and results. A human reviews the changes before committing, pushing, and opening a PR. Do not modify shared contracts without agreement.

BLOCKED BY = do not start dependent integration until the listed task is completed, reviewed, and merged into `main`. The owner publishes the commit SHA and notifies the team. Then save your work and run `git switch main; git pull --ff-only origin main; git switch <your-branch>; git merge main`. Resolve any conflicts, run `npm ci` if needed, and run build/test. Only then start the agent. Independent UI/mocks and tests can be worked on earlier.

P0: functionality required for the demo. P1: addition only once P0 is working. Do the first integration as early as possible using the test module; do not wait for the final visual design. Separate Air sessions by independent tasks and worktrees; preserve evidence of parallel work, human review, and tests.

## Order and Dependencies

**G01  Pure game engine and registry —** BLOCKED BY F01

**G02  Round, timer, strikes, and scoring —** G01

**G03  Manual and layout generator —** G01; F01 contracts

**G04  Function Shooter —** G01, G03; F02 ModuleContainer

**G05  Product Pool —** G01, G03; F02 ModuleContainer

**G06  Additional modules and balancing —** G04, G05; only if P0 passes

**G07  Engine QA and replay contract —** G02, G04, G05; BLOCKED BY B04 for E2E

Source of requirements: BoothBait presentation, slides 11–13 (booth, short rounds, Air, scoring); agreed concept and specifications for Function Shooter and Product Pool from team discussions. Technologies, task IDs, and contract details are proposals to be confirmed at kickoff.

## Agent Tasks

### G01  |  Pure game engine and registry

**Dependencies / Git gate:** BLOCKED BY F01

**Allowed scope:** `packages/game-engine`

**Agent prompt:** Implement pure TS functions `generate`, `reduceAction`, `validate`, `getPublicState`, and a registry. Deterministic PRNG, independent seed per module, versioning. The engine must not import React, the DOM, or networking. Separate the private solution from public state.

**Acceptance criteria:** Same seed + version yield the same state; registry accepts new modules without modifying core; unit tests and build pass. Merge immediately for F04/B02.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### G02  |  Round, timer, strikes, and scoring

**Dependencies / Git gate:** G01

**Allowed scope:** `packages/game-engine`

**Agent prompt:** Implement `waiting`/`playing`/`solved`/`failed` statuses, deadline, idempotent actions, strikes, completion, and `score = elapsed + configurable penalty`. Snapshot configuration at round start; separate Solo/Duo and difficulty categories. Do not trust client-reported hit/solved/score.

**Acceptance criteria:** Tests for expiry, max strikes, repeated actions, finishing only once, and ensuring settings changes do not affect an active round.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### G03  |  Manual and layout generator

**Dependencies / Git gate:** G01; F01 contracts

**Allowed scope:** `packages/game-engine`, `apps/web/src/modules` registry

**Agent prompt:** Define manual entries by type and difficulty, without hidden parameters. Generate face layout, active modules per configuration, and stable IDs. Add a simple test module for early integration, without coupling to the final list of mini-games.

**Acceptance criteria:** A test round can be played before the real modules are built; the same seed produces the same layout; F05 receives a documented manual API.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### G04  |  Function Shooter

**Dependencies / Git gate:** G01, G03; F02 ModuleContainer

**Allowed scope:** `packages/game-engine/modules/function-shooter`, `apps/web/src/modules/function-shooter`

**Agent prompt:** Implement five functions: linear `kx+n`, quadratic `a(x−p)²+q`, sine `a·sin(bx)+c`, cosine `a·cos(bx)+c`, absolute value `a|x−p|+q`. The seed picks the type and hidden parameters from the discrete slider grid; pick `x` in 5–10 and `y` in 0–10 on the curve, with bounded retries and a guaranteed fallback. The UI displays the formula, sliders ≥44 px, a dashed trajectory for `x=0–2.5`, and FIRE draws the full trajectory. Hit if `|f(x)−y|≤0.5`; a miss keeps the target/type. Dark theme, orange curve, blue JetBrains target. The event contains `params`/`type`; the engine computes the hit, the server confirms. The manual explains the parameters.

**Acceptance criteria:** 1000 seeds per type are solvable; the same seed is reproducible; tests right at and outside tolerance; invalid parameters rejected; strike/solved once per action; target 20–40 s (verify by playtesting).

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### G05  |  Product Pool

**Dependencies / Git gate:** G01, G03; F02 ModuleContainer

**Allowed scope:** `packages/game-engine/modules/product-pool`, `apps/web/src/modules/product-pool`

**Agent prompt:** Separate prompt bank, generator, raycast, physics, and Canvas. 10–12 clear questions for IJ, PC, WS, CL, DG, TC, RD, GO; single target, optionally two balls in sequence. 6-pocket table, JB cue ball and 4–5 product balls, optionally BUG. Drag/release for touch+mouse, cancel near cue ball, `touch-action:none`. Circle sweep 2R, dotted line, ghost ball, neutral arrow, and wall reflection. Fixed timestep, elastic collisions, friction, pocket capture, input lock while balls are moving. The seed places the target for a straightforward solvable shot. Wrong ball/BUG = strike; a later sequence target potted too early respawns without overlapping; cue ball respawns. Send angle/power, the engine computes the outcome, do not trust client `pottedBalls`.

**Acceptance criteria:** Tests for deterministic replay, collisions, raycast, pockets, sequence order, respawn, input lock, and wrong-ball hit. Shot duration target 1.5–2.5 s; verify touch input and solvability. Single target is P0, sequence is P1.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### G06  |  Additional modules and balancing

**Dependencies / Git gate:** G04, G05; only if P0 passes

**Allowed scope:** `packages/game-engine/modules`, `apps/web/src/modules`

**Agent prompt:** Add at least one short module with IDE inspection/refactoring/shortcut if confirmed by the team. Use the same registry and manual. Test real rounds and balance generated puzzles; do not introduce arbitrary code execution.

**Acceptance criteria:** The new module has tests, an unambiguous solution, and a manual entry; round duration stays within target. If behind schedule, keep only the two confirmed modules and replace or disable the test module.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### G07  |  Engine QA and replay contract

**Dependencies / Git gate:** G02, G04, G05; BLOCKED BY B04 for E2E

**Allowed scope:** `packages/game-engine`, `tests`

**Agent prompt:** Verify action serialization, fixed timestep, and identical browser/server results. Reject `NaN`, `Infinity`, unknown types, out-of-range parameters, and actions after completion. Document test fixtures and engine version for offline QR replay.

**Acceptance criteria:** Automated tests pass on a fresh clone; fixtures reproduce the same result on server and client; publish commit SHA and known limitations.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.
