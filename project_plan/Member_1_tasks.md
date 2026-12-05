# Member 1

## Frontend & 3D Scene

Working branch: `feature/frontend` (or smaller feature branches per task).

## Working with Agents

Each task is a self-contained prompt: pass the shared rules below and the entire block of the selected task to the agent. The agent first reviews the existing code and `AGENTS.md`, then outlines a plan, modifies only the allowed scope, writes tests, and returns the diff, commands run, and results. A human reviews the changes before committing, pushing, and opening a PR. Do not modify shared contracts without agreement.

BLOCKED BY = do not start dependent integration until the listed task is completed, reviewed, and merged into `main`. The owner publishes the commit SHA and notifies the team. Then save your work and run `git switch main; git pull --ff-only origin main; git switch <your-branch>; git merge main`. Resolve any conflicts, run `npm ci` if needed, and run build/test. Only then start the agent. Independent UI/mocks and tests can be worked on earlier.

P0: functionality required for the demo. P1: addition only once P0 is working. Do the first integration as early as possible using the test module; do not wait for the final visual design. Separate Air sessions by independent tasks and worktrees; preserve evidence of parallel work, human review, and tests.

## Order and Dependencies

**F01  Initial skeleton and contracts —** None; the team confirms contracts together before merging.

**F02  Mobile UI and navigation —** F01

**F03  3D bomb and face navigation —** F01; F02 for styling

**F04  Game screen and engine integration —** F02, F03; BLOCKED BY G01, G02

**F05  Solo/Duo and manual —** F02; BLOCKED BY G03, B02

**F06  Real module integration and offline flow —** BLOCKED BY G04, G05, B03, B04; F04

**F07  UX, performance, and testing —** F06; B06, A05 for E2E

Source of requirements: BoothBait presentation, slides 11–13 (booth, short rounds, Air, scoring); agreed concept and specifications for Function Shooter and Product Pool from team discussions. Technologies, task IDs, and contract details are proposals to be confirmed at kickoff.

## Agent Tasks

### F01  |  Initial skeleton and contracts

**Dependencies / Git gate:** None; the team confirms contracts together before merging.

**Allowed scope:** root, `apps/web`, `packages/shared`, `packages/game-engine` skeleton, `docs`

**Agent prompt:** Initialize npm workspaces, React/Vite/TS, the server skeleton, and shared packages. Agree with the team on the `GameSession`, `ModuleInstance`, `ModuleAction`, `ModuleProps`, `GameSnapshot`, `EventSettings`, `Result`, `Reward` types and API/socket contracts. Define public/private state, `actionId`, `revision`, `sessionId`, `seed`, `moduleId`, and engine version. Add `AGENTS.md`, `README`, `.gitignore`, lockfile, `dev`/`build`/`test` scripts, and CI. Do not implement other members' business logic.

**Acceptance criteria:** Fresh clone + `npm ci` + `npm run build`/`test` pass; all four members confirm the contracts. Merge to `main` and publish the commit SHA; everyone else pulls.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### F02  |  Mobile UI and navigation

**Dependencies / Git gate:** F01

**Allowed scope:** `apps/web/src/game`, `routes`, `packages/ui`

**Agent prompt:** Create a dark IDE theme, start screen, nickname input, Solo/Duo selection, join code, and preparation screen. Define a shared `ModuleContainer` with enough space for Canvas and sliders, with touch targets ≥44 px. Implement a temporary session adapter following the contract; do not invent additional APIs.

**Acceptance criteria:** UI works at 360 px width and on desktop; no horizontal scrolling; stub is clearly marked and replaceable.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### F03  |  3D bomb and face navigation

**Dependencies / Git gate:** F01; F02 for styling

**Allowed scope:** `apps/web/src/scene`

**Agent prompt:** Use Three.js/R3F, lightweight geometry, and local assets. Fixed camera, centered model; clicking a visible face or arrows triggers rotation to a predefined orientation. Use quaternion interpolation, 500–700 ms as the initial value; block conflicting clicks during transitions. No `OrbitControls`, free panning, or zooming. Display module status and clickable surfaces; add a 2D fallback if WebGL is unavailable.

**Acceptance criteria:** All available faces can be opened; no orientation jumps; clicking opens the correct module ID; mobile test and fallback pass.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### F04  |  Game screen and engine integration

**Dependencies / Git gate:** F02, F03; BLOCKED BY G01, G02

**Allowed scope:** `apps/web/src/game`, `scene`

**Agent prompt:** After the engine is merged, load the real registry and public snapshot. Display the timer, strikes, solved/total, module overlay, and return to the bomb without losing state. The UI only sends actions; the validated snapshot determines win/loss. Add brief animations and sound with a mute toggle.

**Acceptance criteria:** Test round runs from start to finish; switching between modules preserves state; timer does not reset; duplicate solved events do not increment the count.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### F05  |  Solo/Duo and manual

**Dependencies / Git gate:** F02; BLOCKED BY G03, B02

**Allowed scope:** `apps/web/src/game`, `manual`

**Agent prompt:** Solo allows switching between the bomb and the manual; in Duo, the defuser sees the bomb and the expert sees the manual. Display join code/QR and readiness status. Preload the manual before the round starts, with no network requests during the round; do not display hidden solutions or seed parameters.

**Acceptance criteria:** Two phones can start a round; the expert can read the manual offline; Solo works standalone; no private answers are exposed in the public snapshot.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### F06  |  Real module integration and offline flow

**Dependencies / Git gate:** BLOCKED BY G04, G05, B03, B04; F04

**Allowed scope:** `apps/web/src/game`, `scene`

**Agent prompt:** Connect Function Shooter and Product Pool through the registry without modifying their rules. Use a network adapter that selects online validation or the local engine on disconnect; display offline status, result QR, and pending sync. Implement resume after page refresh.

**Acceptance criteria:** Complete round on a phone with both modules; losing network does not reset state; QR is available; reconnecting produces no duplicate actions.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### F07  |  UX, performance, and testing

**Dependencies / Git gate:** F06; B06, A05 for E2E

**Allowed scope:** `apps/web/src/game`, `scene`, `tests`

**Agent prompt:** Check Android/iOS, reduce DPR and scene complexity, and pause animations when not visible. Test rapid clicks, expiry, touch, mute, and fallback. Do not add new effects until P0 passes.

**Acceptance criteria:** Build and tests pass; record tested devices and results; the main flow has no blocking bugs.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.
