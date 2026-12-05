# Project decisions

These decisions guide upcoming work. [Contracts](contracts.md) describes the current implementation and the target that dependent integrations need.

## Engine and first integration

- The deterministic engine generates the initial snapshot, module parameters and layout. The backend manages sessions and persists results.
- Easy, Normal and Hard use three, four and five module instances. Prefer distinct types, then repeat types as needed. Each instance has its own `instanceId` and seed. The `moduleType` selects the implementation. Repeated types must produce different puzzles in the same round.
- The engine derives completion and strikes from validated actions. A valid miss can produce a strike. Duplicate, stale and malformed actions have separate rejection reasons.
- The first integration is a Solo round with the test module. The frontend creates a session and submits a move. The server generates and validates through the engine, saves the result in SQLite, and exposes it to the leaderboard. Member 1 coordinates with Members 2, 3 and 4, who own the engine, backend and leaderboard pieces. The test module stays out of production selection.

## Sessions, time and ranking

- Only Solo is in scope for now; Duo is postponed. Several Solo sessions can run at the same time. The admin opens an event at the booth, and after that each player who scans the QR enters a nickname and starts their own round. The admin can also launch a demo, reset a session or pause new sessions.
- The booth QR is a fixed link to `/play`, not a per-session code. Duo join codes (`/join/:code`) and Defuser/Expert role tokens are postponed together with Duo. The offline result QR transports a result for admin import.
- The server supplies `serverTimeMs`, `startedAtMs` and `deadlineAtMs` in Unix milliseconds. The client estimates the clock offset and then uses a monotonic clock to display the countdown. Disconnecting preserves the deadline.
- Score is elapsed time plus strikes multiplied by the configured penalty, which defaults to 15 s. The penalty is added once when the round ends; strikes do not shorten the countdown. Store the score as integer milliseconds and display it in seconds with three decimals.
- Rank by event and difficulty. Defused rounds come first, sorted by lower score. Exploded rounds follow, sorted by more solved modules and then fewer strikes. Results that are still equal are ties and share a rank. Pending offline results are excluded from ranking and rewards.
- Several events can be active at the same time. The admin creates each event with a name, and event names must be unique. A session reset permits a new round with a fresh seed. A spectator reset returns the display to idle. An event reset closes that event after confirmation, preserving history. Settings updates apply to future rounds. The exact snapshot point is open.

## Booth and offline operation

- The spectator follows a session until it ends, then selects another active session or returns to idle. An admin can manually select the featured session. Spectator renders public snapshots and validated events.
- Admin login uses an environment-configured password and a short-lived bearer token signed with a server secret. Use HTTPS, rate-limit failed logins and protect each admin endpoint.
- There are no teams for now; rewards are per player. A browser-local `participantId` identifies a player for MVP rewards, and the player's own result determines the tier. Each player has a single-use claim code and can claim one physical reward per event. The backend calculates eligibility, inventory, quotas and carryover. The admin UI (A03) displays them and confirms handovers. Admins set stock, windows and thresholds.
- The booth laptop hosts the app and SQLite over LAN or hotspot. A WAN outage with working LAN supports normal play. A preloaded player can finish after losing LAN. Only the player's own device receives the private state needed for local validation. The spectator gets the public projection.
- The backend accepts an offline result from QR, pasted payload or sync, validates and deduplicates it, and replays the action log. The admin approves or rejects valid pending results. Approved results can rank and qualify for rewards. Replay verifies puzzle outcomes. Offline timing remains subject to admin review.
- Admin statistics and CSV use persisted server data. Verify LAN/hotspot, HTTPS, service worker, IndexedDB and QR camera access on Android and iOS before the demo.

## Open contract questions

1. **Session identity and settings snapshot.** Decide whether the server supplies `sessionId` to generation or attaches it to the result. Confirm whether configuration freezes at session creation or round start. G02 currently copies it at round start.
2. **Seed representation and distinct puzzles.** The current engine uses string seeds and the proposal used a numeric seed. Choose the shared type and specify how each module detects equivalent visible puzzles, bounds retries and handles an insufficient puzzle pool.
3. **Rejection at the deadline.** Specify whether an action at the deadline returns `accepted: false` and `TIME_EXPIRED` alongside an expired snapshot and `game:finished`. Define how the server and UI apply terminal events alongside a rejection.

4. **Event assignment.** Several events can be active at once, but the booth QR is a fixed `/play` link. Decide how a new session is assigned to an event, for example an event chosen on the booth device or an event parameter in the QR link.

The engine and backend owners propose the shared types. All four owners review and merge those changes before dependent sessions adopt them.
