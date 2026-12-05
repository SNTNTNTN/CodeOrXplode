# Member 3

## Backend & Infrastructure

Working branch: `feature/backend` (or smaller feature branches per task).

## Working with Agents

Each task is a self-contained prompt: pass the shared rules below and the entire block of the selected task to the agent. The agent first reviews the existing code and `AGENTS.md`, then outlines a plan, modifies only the allowed scope, writes tests, and returns the diff, commands run, and results. A human reviews the changes before committing, pushing, and opening a PR. Do not modify shared contracts without agreement.

BLOCKED BY = do not start dependent integration until the listed task is completed, reviewed, and merged into `main`. The owner publishes the commit SHA and notifies the team. Then save your work and run `git switch main; git pull --ff-only origin main; git switch <your-branch>; git merge main`. Resolve any conflicts, run `npm ci` if needed, and run build/test. Only then start the agent. Independent UI/mocks and tests can be worked on earlier.

P0: functionality required for the demo. P1: addition only once P0 is working. Do the first integration as early as possible using the test module; do not wait for the final visual design. Separate Air sessions by independent tasks and worktrees; preserve evidence of parallel work, human review, and tests.

## Order and Dependencies

**B01  Server, SQLite, and start script —** BLOCKED BY F01

**B02  Sessions, API, and real-time —** B01; BLOCKED BY G01, G02

**B03  Offline PWA and local state —** B01; F01; BLOCKED BY G01/G02 for local validation

**B04  Offline QR result and validation —** B02, B03; BLOCKED BY G04, G05, G07

**B05  Leaderboard, settings, and rewards API —** B01; contract with A01; B02 for completed results

**B06  Network and restart QA —** B02–B05; F06, A05 for E2E

Source of requirements: BoothBait presentation, slides 11–13 (booth, short rounds, Air, scoring); agreed concept and specifications for Function Shooter and Product Pool from team discussions. Technologies, task IDs, and contract details are proposals to be confirmed at kickoff.

## Agent Tasks

### B01  |  Server, SQLite, and start script

**Dependencies / Git gate:** BLOCKED BY F01

**Allowed scope:** `apps/server`, `deployment`

**Agent prompt:** Set up Express/Socket.IO and SQLite migrations for events, sessions, actions, results, rewards/claims, and settings. Transactions, unique `sessionId`/`actionId`, health endpoint. A single start command serves the build and API, with local assets and no CDNs. Test local Wi-Fi/hotspot and HTTPS on real phones early.

**Acceptance criteria:** Fresh start, restart, and migrations pass; health endpoint works; LAN access and HTTPS limitations are documented.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### B02  |  Sessions, API, and real-time

**Dependencies / Git gate:** B01; BLOCKED BY G01, G02

**Allowed scope:** `apps/server/src/sessions`, `api`, `sockets`

**Agent prompt:** Implement create/join/start, role token for defuser/expert, session snapshot, module action, and finish. The server authoritatively validates engine actions, deadline, and score; uses `revision`/`actionId` for deduplication. The expert does not receive private state. Socket rooms, reconnect snapshot, and payload size limit. Admin authentication; public spectator is read-only.

**Acceptance criteria:** Two clients connect; unauthorized actions are rejected; duplicate actions do not change state; server restart preserves the session and deadline.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### B03  |  Offline PWA and local state

**Dependencies / Git gate:** B01; F01; BLOCKED BY G01/G02 for local validation

**Allowed scope:** `apps/web/src/offline`, service worker config

**Agent prompt:** Cache the app shell, models, fonts, manual, and modules before start; IndexedDB stores the snapshot, action log, configuration, and deadline. The offline engine uses the same version as the server; do not pause the timer on disconnect or refresh. Reconnect reconciles revision without duplicates. Do not claim a new device can open the PWA for the first time without a network; the LAN server enables starting when only WAN drops.

**Acceptance criteria:** Airplane mode after preload: round can be completed; refresh restores state; reconnect test passes; HTTPS/SW test on a phone or documented fallback.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### B04  |  Offline QR result and validation

**Dependencies / Git gate:** B02, B03; BLOCKED BY G04, G05, G07

**Allowed scope:** `apps/server/src/results`, `apps/web/src/offline`

**Agent prompt:** Generate a compact versioned QR containing `sessionId`/`eventId`, `seed`/version, mode/difficulty, score claim, and actions or compact replay data. Validate format, size, session token, uniqueness, seed, actions, and result. If the payload is too large, use a controlled fallback (local export/manual entry with admin confirmation); never lose a result. Offline elapsed time cannot be reliably proven: mark as `pending`/`approved`, and do not award prizes automatically.

**Acceptance criteria:** QR import and duplicate scan tests pass; tampered score does not pass automatically; replay validates modules; pending status and admin approval work; document QR size limits.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### B05  |  Leaderboard, settings, and rewards API

**Dependencies / Git gate:** B01; contract with A01; B02 for completed results

**Allowed scope:** `apps/server/src/api`, `rewards`, `database`

**Agent prompt:** Implement `GET` leaderboard by event/mode/difficulty, statistics and CSV data, admin settings, and session reset. Rewards: inventory, time intervals, carryover, transactional claims, no negative stock. Snapshot settings per session. Allow only one claim per participant identifier per the agreed policy; nickname is not proof of identity.

**Acceptance criteria:** Concurrent claim test passes, duplicate claim is rejected, session reset does not delete results, admin auth works. Publish API examples for A02/A03.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### B06  |  Network and restart QA

**Dependencies / Git gate:** B02–B05; F06, A05 for E2E

**Allowed scope:** `apps/server`, `deployment`, `tests`

**Agent prompt:** Test WAN off with LAN active, total disconnect, reconnect, restart, multiple sessions (agreed target e.g., 20 concurrent), duplicate actions and QRs, and timeouts. Add SQLite backup/restore and a README for a non-technical operator.

**Acceptance criteria:** Record session counts, devices, errors, and results; no loss of confirmed results and no duplicate rewards. Single command to start.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.
