# Code or Explode — Project Context

**Version:** 0.2.0 | **Date:** 2026-12-05 | **Team:** four developers | **Status:** product direction and verified progress

This is a living project context for developers and AI coding agents. Keep it in the GitHub repository, preferably at `docs/project-context.md`. Read it together with `AGENTS.md`, the current source code, shared contracts and the assigned task. See [project decisions](project-decisions.md) for agreed direction and open questions, and [contracts](contracts.md) for the current and planned interfaces.

## 1. Project background and success criteria

We are participating in the JetBrains BoothBait hackathon. The challenge is to build a game for a JetBrains booth at a 24-hour student hackathon with approximately 500 attendees, a table, Kodee plush toys and stickers. The game should attract attention within five seconds, be understandable from ten meters, support short rounds and quick player turnover, use phones as controllers and provide a shared screen that is fun to watch. Booth staff should be able to operate it without technical expertise. JetBrains products and IDE workflows (especially inspections, refactoring and shortcuts) should appear naturally in gameplay.

Source: organizer presentation *BoothBait — Build the Booth Game Nobody Can Walk Past*, slides 11–13. The original presentation is the authority for challenge requirements.

| Official judging criterion | Weight | Planned response |
|---|---:|---|
| Technical implementation | 25% | Modular architecture, concurrent sessions, weak Wi-Fi handling, persistent storage and recovery |
| Gameplay and replayability | 25% | Short, varied, seeded puzzles, teamwork and competition |
| JetBrains Air usage | 15% | Parallel coding-agent sessions, human review, tests and demonstrable agent work |
| Game management | 15% | One-click start/reset, event settings, difficulty, rewards and live statistics |
| Booth game and JetBrains tools | 10% | Shared display, fast turnover and genuine IDE/product-related puzzles |
| Presentation and live demo | 10% | Complete live gameplay and operational failure scenarios |

Using JetBrains Air during development and showing it in the demo is mandatory. Offline operation and multiple agents offer bonus opportunities; exact bonus values are not specified. Each team member has a paid coding agent and uses JetBrains IDEs and Air. GitHub is the shared source-control platform.

## 2. Product vision

Working title: **Code or Explode** (not a final name). A fictional, stylized device is approaching a critical system failure. Players stabilize it by completing independent mini-games before the timer expires. Inspired by *Keep Talking and Nobody Explodes*, but designed as an original booth experience with JetBrains branding, mathematical puzzles, programming knowledge and lightweight skill-based mechanics.

Core principles:
- Mobile-first web experience; no native installation required for normal participation.
- Understandable immediately, satisfying to complete, easy enough for a CS student without expert knowledge, and varied enough to encourage repeat attempts.
- Short rounds: aim for approximately three minutes of play and a complete booth cycle within five minutes, including joining and reward handling. Exact durations remain configurable.
- A shared screen is a first-class part of the experience, not an optional afterthought.
- A player should never need an external service or live AI inference to solve a puzzle.
- Prefer a reliable, complete game to unnecessary visual or infrastructure complexity.

## 3. Player journey and game modes

1. A visitor sees the animated device, leaderboard and join QR on the booth display. The QR is a fixed link to the web game, not a per-session code.
2. They scan the QR, open the web application and enter a nickname. Once the admin has opened an event at the booth, each player starts their own round. Several sessions can run at the same time.
3. Solo only for now: one player controls the device and can switch to a manual. Duo (a Defuser and an Expert on a separate phone) is postponed and is not part of the current scope.
4. Before the timer starts, all necessary assets, rules and session data are available locally.
5. The game generates a device configuration with a seed and selects modules from the enabled registry. Players may navigate between available faces and solve modules.
6. Successful module completion updates progress; incorrect validated actions trigger strikes or time penalties according to game settings. A round ends when all required modules are solved, the deadline expires or the allowed mistake limit is reached.
7. Results display completion status, elapsed time, mistakes, ranking eligibility and reward information. Online results synchronize automatically; offline results use the fallback described below.
8. Visitors may play again; physical reward claims follow a separate inventory policy.

Some mini-games can be solved independently even in Duo mode. The Expert's manual should provide useful guidance without revealing hidden generated answers. Not every module needs forced asymmetric information.

## 4. Visual design and navigation (agreed direction)

- A lightweight 3D device is centered in a fixed camera view. No unrestricted camera rotation, panning, zoom or physics-heavy 3D navigation.
- Players tap a visible side or use navigation controls to select a predefined face. The model rotates smoothly to the target orientation. Quaternion interpolation and 500–700 ms transitions are suggested implementation defaults, not fixed requirements.
- Six possible faces (front/back/left/right/top/bottom) are the proposed model; actual active faces depend on the module layout. A face can contain one or more module entry points.
- Opening a module presents a sufficiently large interactive panel suitable for touch. Returning to the device must preserve module state and the round timer.
- Show timer, strikes, solved/total progress, status LEDs, clear success/failure feedback and optional audio with mute. Prefer a dark IDE-inspired palette, high contrast, readable labels and JetBrains-inspired accents.
- Touch targets should be at least 44 px where practical; no horizontal scrolling on a typical 360 px phone. Provide a simple 2D fallback if WebGL is unavailable (planned).
- Keep assets local, minimize geometry and texture complexity, limit device pixel ratio and avoid expensive rendering when the scene is hidden.

## 5. Game engine and module architecture

The set of modules is deliberately extensible. Two modules are confirmed for the initial game: **Nišan / Function Shooter** and **Product Pool**. Other modules may be added or removed during implementation. A small test module is useful for early integration but is not necessarily a release feature.

A versioned, deterministic game engine should be shared between browser and server. Use a seeded PRNG, derive a stable seed for each module instance, and generate the module type, layout, parameters and relevant visual metadata from the seed and frozen session settings. Randomness must not produce impossible tasks. Different seeds should provide variety; identical seed + engine version + configuration must reproduce the same state. Unique seeds alone do not guarantee unique visible puzzles.

Use a stable instance ID for actions and completion, and a separate module type for registry lookup. The layout prefers different types and repeats them when necessary. See [contracts](contracts.md) for the integration target.

Each module provides generation, pure action validation/reduction, public state projection, manual content, UI rendering and tests. The UI receives moduleId, seed, playerName, difficulty, mode, disabled and relevant state. Existing `onSolved`, `onStrike`, `onShot` or generic `onAction` callbacks must be adapted to the shared contract. Completion/strike notifications must originate from validated results, not untrusted client assertions. The core engine owns timer, strike policy, final status and scoring; modules do not change those independently.

Engine code must not depend on React, Canvas, DOM, networking or wall-clock calls inside deterministic reducers. Persist module state outside transient UI components. Reject invalid numbers, unknown actions, illegal transitions and actions after completion. Use action IDs and revisions to prevent duplicate processing. Keep hidden answer data out of public online snapshots; offline validation necessarily exposes more logic to the client and is not cheat-proof.

### 5.1 Confirmed module: Nišan / Function Shooter

**Objective:** hit a JetBrains product logo with the graph of a mathematical function. Target completion time: 20–40 seconds.

Function types:

| Type | Formula | Slider parameters |
|---|---|---|
| Linear | f(x) = kx + n | k, n |
| Quadratic | f(x) = a(x − p)² + q | a, p, q |
| Sine | f(x) = a sin(bx) + c | a, b, c |
| Cosine | f(x) = a cos(bx) + c | a, b, c |
| Absolute | f(x) = a abs(x − p) + q | a, p, q |

- Generate the type and hidden valid parameters from the seed, using the exact discrete grid supported by the sliders. Choose target x in [5,10] and set y to the function value, requiring y in [0,10]. Use bounded retries and a guaranteed valid fallback; never generate an unreachable target. Slider ranges/steps and initial values are open balancing decisions.
- Generate once per module instance, not on every reopen. The target and function type remain unchanged after a miss.
- Show target, formula and large finger-friendly sliders. While aiming, draw only the dashed initial path for x from 0 to 2.5. FIRE draws the entire path across the graph. Use orange for the curve, blue for the target, dark background and monospace formula styling.
- Hit iff abs(f(targetX) − targetY) ≤ 0.5. Hit completes the module and turns its LED green; miss emits one strike. The parent game chooses the penalty. Lock or deduplicate repeated submissions.
- Shot event includes player identity, function type, parameters and validated hit outcome for the shared display. Online server calculates the outcome from submitted parameters. Offline local engine evaluates the same rule; server replays on synchronization.
- Expert manual explains slope, amplitude/shape, horizontal and vertical shifts and frequency. It must not expose the hidden solution parameters.
- Tests: at least 1000 seeds per function type yield reachable targets; same seed reproduces type and target; exact tolerance boundary and just-outside cases; invalid slider parameters; single completion/strike per action; state persists on reopen. Playtest the duration goal.

### 5.2 Confirmed module: Product Pool

**Objective:** identify the JetBrains product matching a technical task and pot the corresponding labeled ball in a compact 2D billiards game.

- Inspect module conventions and container sizes before writing UI. Separate prompt bank, seeded layout generator, physics, raycast, validation and Canvas rendering.
- Display a short developer-oriented engineering prompt. Store 10–12 extensible, unambiguous prompts. Required product coverage: IJ IntelliJ IDEA, PC PyCharm, WS WebStorm, CL CLion, DG DataGrip, TC TeamCity, RD Rider, GO GoLand.
- Single-target gameplay is initial priority. Optional harder mode requires two products in exact order, e.g. refactor a Spring Boot API then run CI (IJ → TC). Avoid ambiguous prompts due to overlapping product features. Example single prompt: debug a CMake C++ segfault → CL.
- Responsive HTML5 Canvas table with six pockets, white cue ball labeled JB and 4–5 product balls containing target(s) and plausible distractors. Optional black BUG hazard. Use readable two-letter labels and distinct colors.
- Mouse/touch pull-back drag and release to aim and set power. Use `touch-action: none` on Canvas; cancel if dragged close to cue ball. Lock shots while balls move.
- Aiming assist: exact circle-sweep raycast with radius 2R, dotted cue trajectory to first impact, translucent ghost ball and neutral white/cyan direction arrow for the struck ball; subtle cushion reflection line. Never reveal correct/wrong products with aim colors.
- Deterministic physics: fixed timestep, elastic ball collisions, wall reflections, pocket capture, friction, velocity threshold, bounded simulation duration. Target shot resolution 1.5–2.5 seconds. No spin or complex physical realism required.
- Correct final target potted completes module; first target in a two-step sequence advances the prompt. Wrong or BUG ball potted emits a mistake. Required later target potted prematurely must respawn at a valid non-overlapping location. Cue ball potted must respawn at a clear spot. Define simultaneous-pocket ordering deterministically, and ensure all remaining required targets stay reachable.
- Seed layout must provide at least one reasonably simple successful shot; verify via simulated candidate shot or tested layouts, not unrestricted randomness. Target total puzzle duration is approximately 20–40 seconds (proposed).
- Send aim angle and power as action input; derive pocketed balls and completion in shared physics engine, not client-reported `pottedBalls`. Server replays online and on offline import. The shared screen can animate verified shots with the player's name.
- Expert manual describes JetBrains product use cases. No direct answer marking on the table.
- Tests: reproducible layout and fixed-step replay across browser/server, collision and raycast geometry, pockets, wrong targets, order, respawn/non-overlap, shot lock, invalid input, touch handling and practical solvability.

### 5.3 Optional module backlog

Ideas, not committed scope: virtual dependency/color puzzle based on product stickers; IDE symbol sequence; short code tracing/debugger; refactoring operations; code inspection/Quick Fix; keyboard shortcuts; merge conflict; simulated AI patch review. Prefer at least one genuine IDE workflow module if time permits, because the brief specifically emphasizes inspections, refactoring and shortcuts. Simulated AI suggestions can be deterministic; no runtime LLM required. Do not execute arbitrary submitted code.

## 6. Ranking, difficulty and fairness

Score is elapsed time plus the configured penalty per strike (default 15 s), added once when the round ends. It is displayed in seconds with three decimals. Rank separately by event and difficulty: defused rounds first by lower score, then exploded rounds by more solved modules and fewer strikes. Results that are still equal are ties.

Easy uses three module instances, Normal four and Hard five. Timer and strike limits remain configurable and need playtesting. Solo Normal is the main competition category while Duo is postponed.

## 7. Booth display and administration

### Public shared screen

Idle: prominent join QR, clear call to action, animated device, best score and leaderboard. Active: team name, large countdown, solved/total, strikes, current module and public validated action/shot animations. Show winner/result and invite next players. Never expose hidden solutions or admin controls. If many sessions run concurrently, select a featured session; reconnect with a snapshot and clearly indicate stale/disconnected data. During complete local-network loss, live updates cannot reach the display; show last known state and reconcile later.

### Admin panel

One-click start and session reset; multiple events, each created with an admin-entered name that must be unique; event duration; difficulty, active module types/count, time limit, mistake policy; rewards inventory, quotas and claims; leaderboard; QR result import and approval; live/basic statistics and CSV export. Separate session reset from destructive event reset and require confirmation where data may be lost. Protect administrative operations with authentication. Use real persisted data, not production mocks.

Statistics: games started/completed, success rate, average completion time, activity over time, module failures if recorded, rewards remaining, repeated play/unique participants only if a reliable identifier exists. Optional voluntary student-program link/contact opt-in; not required for gameplay. Collect minimal personal information.

## 8. Rewards and booth turnover

Goal: reward good performance without exhausting all physical prizes early in the event. Proposed policy: configurable inventory for stickers and Kodee plush toys; split available stock into time-window quotas (e.g. four-hour windows) with remainder distribution and carryover. Bronze/silver can be based on successful completion or score thresholds; gold can go to top eligible teams in each interval. Participation can receive digital recognition. These are proposed reward rules, not organizer-specified quantities or final thresholds.

Rewards are per player; there are no teams for now. The player's result determines the reward tier and the player receives a single-use claim code. The server calculates quotas and carryover and enforces inventory and one physical reward per participant per event; the admin UI displays them. A browser-local participant ID supports MVP claims. Confirm stock and thresholds with booth staff.

## 9. Connectivity, persistence and offline mode

Proposed local-first topology: a booth laptop runs the server and serves the web app, SQLite and shared screen. Phones join its LAN/hotspot or a reachable deployment via QR. All critical assets and manuals are local; no CDN or external runtime dependency. Online means the client can reach the game server, not necessarily the public internet.

| Failure scenario | Required/planned behavior |
|---|---|
| WAN outage, LAN available | Local server still hosts new and active sessions, leaderboard and admin |
| Server connection/LAN lost during round | Preloaded client completes round with local engine and persisted action log; manual already available |
| Fresh device without WAN or LAN | Cannot load a never-cached app; use local network when restored or a preloaded device |
| Reconnect | Send pending actions/result, validate and deduplicate, reconcile revisions and snapshots |
| Refresh/restart | Restore persisted state and deadline; confirmed scores and reward inventory survive restart |

PWA service worker caches app shell, fonts, models, manuals and module assets before start. IndexedDB stores snapshot, settings/version, deadline, action log and pending results. Timer must not pause on disconnect or refresh. Server uses authoritative timing when connected. Test HTTPS/secure-context constraints for service workers and camera QR scanning on actual Android and iOS devices; ordinary HTTP LAN hosting alone does not guarantee those APIs work. Choose a viable deployment and fallback early.

### QR result fallback

When a round finishes without server connectivity, produce a compact, versioned QR with event/session ID, seed, engine version, mode/difficulty/configuration reference, claimed elapsed time/strikes/score and action log or compact replay representation. Admin scans the QR locally (or pastes/imports payload if camera is unavailable). Validate schema, limits, session credentials, uniqueness, configuration and deterministic replay; never trust claimed hit/score directly. Large replay logs may exceed QR capacity: use a bounded encoding or local export/manual approval fallback without losing the result.

Offline elapsed time cannot be cryptographically proven merely by replay or a client-generated signature. Mark results pending/approved/rejected; require explicit admin approval where timing cannot be verified. Deduplicate by session/result ID and transactionally store accepted results. Treat offline ranking and prize eligibility as policy decisions, not perfect fraud prevention.

## 10. Proposed technical architecture

This stack is a recommendation from planning, not a verified description of the current repository. Inspect existing files and follow team-approved changes rather than reinitialize the project.

| Layer | Proposed technology |
|---|---|
| Web | React, TypeScript, Vite, Tailwind CSS |
| 3D | Three.js, React Three Fiber, optional Drei |
| Mini-games | TypeScript, SVG/Canvas as appropriate |
| Shared logic | Pure TypeScript engine and shared contracts |
| State | React state or Zustand; IndexedDB persistence |
| Backend | Node.js, Express, Socket.IO |
| Database | SQLite with migrations and transactions |
| Offline | Service worker / Vite PWA tooling |
| QR | Local QR encoder and camera scanner with fallback |
| Tests | Vitest, Playwright or equivalent |
| Repo/deploy | npm workspaces monorepo, one-command local start, optional Docker Compose |

Proposed layout:

```text
apps/web/src/
  game/ scene/ manual/ modules/ offline/
  admin/ leaderboard/ spectator/
apps/server/src/
  api/ sessions/ sockets/ database/ rewards/ results/
packages/
  game-engine/   # generator, reducers, validators, per-module rules
  shared/        # types, API/event contracts
  ui/            # reusable visual components
 docs/            # context, contracts, architecture, Air evidence
AGENTS.md
README.md
```

Logical flow: player UI → validated module action → engine reducer (server online / local engine offline) → snapshot and domain events → player UI, spectator, results and rewards. Server owns confirmed leaderboard and inventory. Use REST for session/admin/query operations and WebSockets for real-time snapshots/events. Proposed routes: `/`, `/play`, `/manual`, `/join/:code`, `/spectator`, `/leaderboard`, `/admin`, `/api/*`.

Shared data includes session ID, action ID, module ID, revision, seed, engine version, mode, difficulty, team name, status, deadline, frozen settings, strikes and module states. Suggested event names: `session:created`, `player:joined`, `game:started`, `module:action`, `module:solved`, `game:strike`, `game:finished`, `game:snapshot`, `leaderboard:updated`, `reward:claimed`, `settings:updated`. Exact payloads and API names belong in [contracts](contracts.md) or actual shared types. Role tokens distinguish Defuser, Expert and admin; spectator is read-only. Validate input and cap payload sizes; never commit credentials.

## 11. Team ownership and task map

Four developers, each with a paid agent. Individual task documents are the detailed work orders; this section summarizes them. Task IDs correspond to the original four member documents. Dependencies below mean prerequisites for the affected integration, not a ban on parallel mock/UI work.

| ID | Owner / task | Prerequisites |
|---|---|---|
| F01 | Frontend: skeleton and shared contracts | Team agreement |
| F02 | Mobile UI and navigation | F01 |
| F03 | Fixed-camera 3D device | F01; F02 styling |
| F04 | Game screen and engine integration | F02, F03, G01, G02 |
| F05 | Solo/Duo and manual | F02, G03, B02 |
| F06 | Real modules and offline integration | F04, G04, G05, B03, B04 |
| F07 | UX/performance QA | F06; B06, A05 for E2E |
| G01 | Engine and registry | F01 |
| G02 | Round state, timer, score | G01 |
| G03 | Manual and module layout | G01, F01 |
| G04 | Nišan | G01, G03; F02 container |
| G05 | Product Pool | G01, G03; F02 container |
| G06 | Extra modules and balancing (optional) | G04, G05; P0 stable |
| G07 | Engine QA and replay contract | G02, G04, G05 |
| B01 | Backend, SQLite and startup | F01 |
| B02 | Session API and real-time | B01, G01, G02 |
| B03 | PWA and local state | B01, F01; G01/G02 for local validation |
| B04 | Offline QR import/replay | B02, B03, G04, G05, G07 |
| B05 | Leaderboard/settings/rewards API | B01; agreement with A01; B02 for results |
| B06 | Network/restart QA | B02–B05; F06, A05 for E2E |
| A01 | Booth UI skeleton and reward contract | F01 |
| A02 | Admin settings and round controls | A01; B02/B05 for integration |
| A03 | Rewards and inventory | A01, B05 |
| A04 | Spectator and leaderboard | A01; B02/B05 live; G04/G05 shots |
| A05 | Admin QR and statistics | A02, B04, B05 |
| A06 | Booth QA and demo | A02–A05, F06, B06, G07 |

Dependency clarification: G07 must deliver its engine-level tests/replay contract **before** B04 consumes it. Any G07 end-to-end test that needs B04 runs afterwards as a separate verification step. This avoids a circular gate in the original task descriptions. A01/B05 contract agreement can occur before implementation; it is not a requirement to finish both tasks first.

F01 is the first cross-team gate: merge the approved skeleton/contracts into main, publish the commit SHA and have everyone pull. Thereafter use independent tasks, small PRs and frequent integration. Member 2 and 3 have higher workload/risk; redistribute extra modules or QA to other members as capacity permits.

## 12. GitHub and JetBrains Air workflow

- Start from current `main`; do not recreate the repo or overwrite existing work. Each task has a feature branch/worktree. Use separate worktrees for agents editing independent tasks.
- Before starting a task with a blocking dependency, wait for the prerequisite PR to be reviewed and merged, receive the SHA, then integrate latest main into the task branch. Preserve uncommitted work first.

```bash
git switch main
git pull --ff-only origin main
git switch <task-branch>
git merge main
# npm ci if dependencies changed; then run agreed build/test commands
```

- Agent reads this context, `AGENTS.md`, contracts and relevant source; states plan, scope and dependencies before editing. Do not change shared interfaces, dependencies or unrelated files without team coordination.
- Use parallel Air sessions for implementation, tests and review where useful. Human owner reviews diffs, resolves conflicts, runs tests and approves commits/PRs. Do not allow agents to push/merge automatically without review.
- PR includes task ID, behavior summary, tests and outcomes, known limitations and downstream gates. Notify dependent owners after merge. Keep main runnable; integrate a thin complete round early rather than wait for final assets.
- Preserve evidence of parallel agent sessions, actual delegated work, human review/diff, corrections and tests for judging. No need to build a custom ACP agent unless separately agreed.

## 13. Release priorities and acceptance criteria

P0: complete mobile game, fixed-camera animated device, Solo/Duo and manual, two confirmed mini-games, seeded generation and validation, shared screen, leaderboard, admin settings/reward inventory, offline completion and QR import, persistent results, one-command start and Air demonstration. P1: additional IDE workflow module, richer statistics, polish, optional two-step billiards, refined difficulty. P2: extensive replay, sophisticated anti-cheat, nonessential visual effects. Priorities reflect initial planning, not actual implementation state.

Minimum acceptance checks:
- Complete Solo and Duo rounds on real phones; correct countdown, mistakes, win/loss and navigation without losing state.
- Multiple generated seeds with valid and varied puzzles; deterministic module tests and replay across client/server.
- Shared screen shows active game and QR; readable from a distance; audience understands purpose quickly.
- Admin changes settings and inventory, starts/resets a round, approves QR results, exports basic statistics.
- Test WAN-off with LAN, total disconnect after preload, refresh, reconnect, duplicate action/QR and restart; no lost confirmed scores or double rewards.
- Test simultaneous sessions and real device performance; record actual results rather than claim arbitrary capacity. Suggested load-test target: 20 concurrent sessions, to be confirmed.
- Verify touch controls and WebGL fallback. Playtest timing and difficulty, including Nišan and Product Pool shot duration.
- Demonstrate actual Air work, reviewed changes and tests; do not fabricate evidence.

Live demo order: show booth idle/QR → play short round → show new seed and ranking → demonstrate network failure and QR import → restart/persistence → settings/reward management → Air sessions and human review. Use real tested functionality and disclose limitations.

## 14. Open decisions and risks

| Decision / risk | Current state |
|---|---|
| Name, branding assets | Working title only; verify authorized asset use |
| Face layout and slot placement | Tune with playtests. The round counts are three, four and five by difficulty. |
| Extra IDE workflow modules | Backlog; desirable for brief alignment |
| Slider ranges, steps, starting values | Must be agreed and tested for solvability |
| Pool layout, physics constants, simultaneous capture | Must be tuned and tested |
| Timer and strike limits | Tune in playtests. Scoring and ranking rules are recorded in the project decisions. |
| Reward quantity and window | Must confirm with staff. Rewards are per player, identified by a browser-local participant ID. |
| Local network/HTTPS and QR camera | Test early on real devices; fallback required |
| Offline score authenticity and QR size | Known limitations; approval and bounded export |
| Throughput and concurrent sessions | Measure; 500 attendees is event scale, not simultaneous users |
| Engine and API contract details | Session identity, settings snapshot timing, seed type, puzzle uniqueness and deadline rejection remain open. |

## 15. Maintaining this document

Use this file as product-level context, not a replacement for code or detailed API documentation. Update it through normal PR review whenever an agreed requirement, architectural decision, module behavior or release scope changes. Do not silently change accepted requirements based on an agent's assumption. Record decisions in the log below, including reason and affected tasks. Keep implementation progress factual and tied to a PR/commit or test report. If current code conflicts with a planned requirement, flag the conflict instead of assuming either is correct.

Suggested companion documents: `AGENTS.md` (agent editing rules), `docs/contracts.md` (actual shared types and API), `docs/ARCHITECTURE.md` (implementation decisions), `docs/AIR_WORKFLOW.md` (evidence), and GitHub issues/task documents (work progress). This document should remain the stable starting point for new agents.

### Decision log

| Date | Decision | Status / source |
|---|---|---|
| 2026-12-05 | Defuse-inspired technical booth game; Solo/Duo; seeded variation; QR fallback; rewards over time | Agreed product direction in team discussion |
| 2026-12-05 | Fixed camera and tap-to-rotate faces instead of unrestricted 3D movement | Agreed revision |
| 2026-12-05 | Nišan and Product Pool as initial modules | Confirmed module specs |
| 2026-12-05 | Four subsystem owners, GitHub task gates, paid agents via Air | Initial implementation plan |
| 2026-12-05 | Proposed shared TS engine, local server, PWA, SQLite and offline approval policy | Planning proposal; verify against current repo |
| 2026-12-05 | Solo only (Duo postponed); fixed `/play` QR; admin opens events and players start their own rounds; several events and sessions run concurrently; per-player rewards; defused-first ranking with penalty added at the end | Backend and booth agreement; affects F05, B02, B05, A02–A04 |

### Implementation status (update as the project progresses)

| Area | Status | Evidence / owner note |
|---|---|---|
| Skeleton and contracts | F01 merged. Shared integration target documented. | Initial skeleton in `412d32e`. |
| Player UI and 3D | Route and container skeleton on main. | F02-F07 integration pending. |
| Game engine and modules | G01 and G02 merged. G03 in local development at the last status check. | [G01 PR](https://github.com/SNTNTNTN/CodeOrXplode/pull/1), [G02 PR](https://github.com/SNTNTNTN/CodeOrXplode/pull/2) |
| Server and offline | Server and PWA scaffolding on main. | Sessions, offline replay and QR import still pending on main. |
| Booth/admin/rewards | Scaffolding on main. | Live integrations still pending on main. |
| Acceptance tests and demo | Main build and test CI passed at `a9440d3`. | First integrated demo round pending. |

### Agent kickoff prompt

> Read `docs/project-context.md`, `AGENTS.md`, actual shared contracts and the assigned task. Inspect the current branch and repository before making changes. Identify relevant accepted requirements, unresolved decisions, dependency gates and permitted files. If a blocking dependency has not been merged, report it and do not implement the dependent integration; independent mocks/tests are allowed only when clearly marked. Follow the existing stack and contracts, preserve unrelated changes, implement the smallest complete solution, add relevant tests, and report actual test/build outcomes and limitations. Do not invent current implementation status or push/merge without human review. If your work changes an agreed architectural or product decision, propose a documented update with justification.

### Changelog

- **0.2.0** ? Recorded project decisions, the shared integration target and the remaining contract questions. Verified progress through G02 on main.

- **0.1.0 — 2026-12-05:** initial consolidated context based on the organizer brief, team discussion, two module specifications and four task documents. No repository inspection or execution of project tests was performed. Clarified the G07/B04 integration gate and distinguished proposed defaults from confirmed product requirements.
