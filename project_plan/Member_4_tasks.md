# Member 4

## Booth & Administration

Working branch: `feature/booth` (or smaller feature branches per task).

## Working with Agents

Each task is a self-contained prompt: pass the shared rules below and the entire block of the selected task to the agent. The agent first reviews the existing code and `AGENTS.md`, then outlines a plan, modifies only the allowed scope, writes tests, and returns the diff, commands run, and results. A human reviews the changes before committing, pushing, and opening a PR. Do not modify shared contracts without agreement.

BLOCKED BY = do not start dependent integration until the listed task is completed, reviewed, and merged into `main`. The owner publishes the commit SHA and notifies the team. Then save your work and run `git switch main; git pull --ff-only origin main; git switch <your-branch>; git merge main`. Resolve any conflicts, run `npm ci` if needed, and run build/test. Only then start the agent. Independent UI/mocks and tests can be worked on earlier.

P0: functionality required for the demo. P1: addition only once P0 is working. Do the first integration as early as possible using the test module; do not wait for the final visual design. Separate Air sessions by independent tasks and worktrees; preserve evidence of parallel work, human review, and tests.

## Order and Dependencies

**A01  Booth UI skeleton and rewards contract —** BLOCKED BY F01

**A02  Admin settings and round management —** A01; BLOCKED BY B02, B05 for integration

**A03  Rewards and inventory —** A01; BLOCKED BY B05

**A04  Spectator and leaderboard —** A01; BLOCKED BY B02, B05 for live; G04/G05 for shot events

**A05  Admin QR import and statistics —** A02; BLOCKED BY B04, B05

**A06  Booth QA and demo —** A02–A05; BLOCKED BY F06, B06, G07

Source of requirements: BoothBait presentation, slides 11–13 (booth, short rounds, Air, scoring); agreed concept and specifications for Function Shooter and Product Pool from team discussions. Technologies, task IDs, and contract details are proposals to be confirmed at kickoff.

## Agent Tasks

### A01  |  Booth UI skeleton and rewards contract

**Dependencies / Git gate:** BLOCKED BY F01

**Allowed scope:** `apps/web/src/admin`, `leaderboard`, `spectator`

**Agent prompt:** Build the layout and mock adapter according to the shared contracts. Agree with the Backend member (Member 3) on event settings, intervals, reward inventory, claims, pending QR, statistics, and API. Mock data is for development only and clearly marked.

**Acceptance criteria:** Routes `/admin`, `/leaderboard`, `/spectator` work; contract confirmed with B05; mock is replaceable without refactoring the UI.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### A02  |  Admin settings and round management

**Dependencies / Git gate:** A01; BLOCKED BY B02, B05 for integration

**Allowed scope:** `apps/web/src/admin`

**Agent prompt:** Provide one-click start/reset, event name, duration, difficulty, number and active types of modules, max strikes, and penalty. Validate input and display server errors. Resetting an active round requires confirmation; resetting an event is not the same as resetting a session.

**Acceptance criteria:** A non-technical user can start/reset a game; settings affect new rounds, not active ones; admin auth and errors work.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### A03  |  Rewards and inventory

**Dependencies / Git gate:** A01; BLOCKED BY B05

**Allowed scope:** `apps/web/src/admin/rewards`

**Agent prompt:** UI for initial quantities of stickers/Kodee, event duration, intervals, thresholds, and remaining stock. Propose even per-interval quotas with remainder handling and carryover; gold for the best score in an interval, others per rules. Display `eligible`/`pending`/`claimed` states, confirm handover via the transactional API; prevent double issuance.

**Acceptance criteria:** 24h simulation test passes, stock never goes below zero, future quotas are not consumed early, unavailable rewards show a clear state; policy is configurable.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### A04  |  Spectator and leaderboard

**Dependencies / Git gate:** A01; BLOCKED BY B02, B05 for live; G04/G05 for shot events

**Allowed scope:** `apps/web/src/spectator`, `leaderboard`

**Agent prompt:** Idle screen: large QR, short message, record, and animated bomb. Active round: team, large timer, solved/total, strikes, and public Function Shooter/Product Pool animations from confirmed events. Never display the manual or hidden solutions. Ranking by mode/difficulty; lower score is better, deterministic tie-break. Reconnect snapshot, stale indicator, and active session selector.

**Acceptance criteria:** Readable from 10 m (verify on a real screen); updates without refresh; offline screen does not pretend to be live; multiple sessions do not mix results.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### A05  |  Admin QR import and statistics

**Dependencies / Git gate:** A02; BLOCKED BY B04, B05

**Allowed scope:** `apps/web/src/admin`

**Agent prompt:** Add camera QR scanning (HTTPS/permissions), fallback manual entry/paste, or file import per B04. Display `pending`, `rejected`, `duplicate`, and `approved` statuses, admin confirmation, and reason. Statistics: round count, success rate, average time, repeat plays if a reliable ID exists, stock levels; CSV export.

**Acceptance criteria:** Scanning and fallback work; scanning the same QR twice does not duplicate the result; approval is visible on the leaderboard; CSV data comes from the real database.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.

### A06  |  Booth QA and demo

**Dependencies / Git gate:** A02–A05; BLOCKED BY F06, B06, G07

**Allowed scope:** `apps/web/src/admin`, `spectator`, `docs/demo`

**Agent prompt:** Organize a test with two phones, a large screen, and an operator. Verify 5 s attention grab, 10 m readability, and a cycle under 5 min. Prepare the demo: round, new seed, WAN off, offline QR, restart, rewards, and Air sessions/diffs/tests from all members. Record actual results and limitations.

**Acceptance criteria:** Demo rehearsal succeeds; operator has a brief guide; all 25/25/15/15/10/10 criteria are mapped to the demonstration, with no unverified claims.

Deliverable: PR with the task ID, description of changes, test results, and any blockers; after merging, notify dependent team members.
