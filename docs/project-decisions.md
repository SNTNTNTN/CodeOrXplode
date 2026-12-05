# Project decisions

These decisions guide upcoming work. [Contracts](contracts.md) describes the current implementation and the target that dependent integrations need.

## Engine and first integration

- The deterministic engine generates the initial snapshot, module parameters and layout. The backend manages sessions and persists results.
- Easy, Normal and Hard use three, four and five module instances. Prefer distinct types, then repeat types as needed. Each instance has its own `instanceId` and seed. The `moduleType` selects the implementation. Repeated types must produce different puzzles in the same round.
- The engine derives completion and strikes from validated actions. A valid miss can produce a strike. Duplicate, stale and malformed actions have separate rejection reasons.
- The first integration is a Solo round with the test module. The frontend creates a session and submits a move. The server generates and validates through the engine, saves the result in SQLite, and exposes it to the leaderboard. Member 1 coordinates with Members 2, 3 and 4, who own the engine, backend and leaderboard pieces. The test module stays out of production selection.

## Sessions, time and ranking

- Players can have concurrent Solo and Duo sessions. The Solo player or Duo Defuser starts the round once the required players are ready. The admin can launch a demo, reset a session or pause new sessions.
- The booth QR points to `/play`, Duo QR points to `/join/:code`, and the offline result QR transports a result for admin import. Duo also supports a manually entered join code. Role tokens grant access as Defuser or Expert.
- The server supplies `serverTimeMs`, `startedAtMs` and `deadlineAtMs` in Unix milliseconds. The client estimates the clock offset and then uses a monotonic clock to display the countdown. Disconnecting preserves the deadline.
- Score is elapsed milliseconds plus strikes multiplied by the configured penalty, which defaults to 15,000 ms. Rank successful eligible rounds by event, mode and difficulty. Sort by lower score, fewer strikes, earlier recorded finish and then session ID. Pending offline results are excluded from ranking and rewards.
- One event is active at a time. A session reset permits a new round with a fresh seed. A spectator reset returns the display to idle. An event reset closes the active event and starts a new one after confirmation, preserving history. Settings updates apply to future rounds. The exact snapshot point is open.

## Booth and offline operation

- The spectator follows a session until it ends, then selects another active session or returns to idle. An admin can manually select the featured session. Spectator renders public snapshots and validated events.
- Admin login uses an environment-configured password and a short-lived bearer token signed with a server secret. Use HTTPS, rate-limit failed logins and protect each admin endpoint.
- A browser-local `participantId` identifies a player for MVP rewards. The team result determines the tier. Each player has an individual, single-use claim code and can claim one physical reward per event. The backend enforces eligibility, inventory, quotas and carryover. Admins set stock, windows and thresholds.
- The booth laptop hosts the app and SQLite over LAN or hotspot. A WAN outage with working LAN supports normal play. A preloaded Defuser can finish after losing LAN. Only the Defuser receives the private state needed for local validation. Expert and Spectator get role-specific projections.
- The backend accepts an offline result from QR, pasted payload or sync, validates and deduplicates it, and replays the action log. The admin approves or rejects valid pending results. Approved results can rank and qualify for rewards. Replay verifies puzzle outcomes. Offline timing remains subject to admin review.
- Admin statistics and CSV use persisted server data. Verify LAN/hotspot, HTTPS, service worker, IndexedDB and QR camera access on Android and iOS before the demo.

## Open contract questions

1. **Session identity and settings snapshot.** Decide whether the server supplies `sessionId` to generation or attaches it to the result. Confirm whether configuration freezes at session creation or round start. G02 currently copies it at round start.
2. **Seed representation and distinct puzzles.** The current engine uses string seeds and the proposal used a numeric seed. Choose the shared type and specify how each module detects equivalent visible puzzles, bounds retries and handles an insufficient puzzle pool.
3. **Rejection at the deadline.** Specify whether an action at the deadline returns `accepted: false` and `TIME_EXPIRED` alongside an expired snapshot and `game:finished`. Define how the server and UI apply terminal events alongside a rejection.

The engine and backend owners propose the shared types. All four owners review and merge those changes before dependent sessions adopt them.
