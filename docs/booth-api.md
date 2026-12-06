# Booth API: events, settings, leaderboard and rewards

This is the backend for the admin, leaderboard and rewards screens (A02, A03, A05). Events and settings live in `apps/server/src/events`, rewards and claims in `apps/server/src/rewards`, leaderboard and statistics in `apps/server/src/leaderboard`, and the routes in `apps/server/src/api/booth.ts`. Migration `004_booth.sql` adds the columns they need.

Admin routes need `Authorization: Bearer <token>` from `POST /api/admin/login`. Errors look like `{ "error": "CODE", "message": "..." }`, the same as the sessions API. IDs (`eventId`, `rewardId`, `claimId`) are strings.

## Events and settings

Exactly one event is active. The server creates `Event 1` on first start. Every new session is linked to the active event and copies its round settings (`durationMs`, `maxStrikes`, `strikePenaltyMs`, `mode`) when it is created, so changing settings only affects later sessions. If a player doesn't send `difficulty`, the event's difficulty is used. While `acceptingSessions` is `false`, `POST /api/sessions` answers `409 NOT_ACCEPTING`.

`activeModuleTypes` and `moduleCount` are stored but not yet used for layout. Rounds always use the server's three playable modules.

```http
GET /api/settings
PUT /api/admin/settings
{ "durationMs": 180000, "difficulty": "medium", "maxStrikes": 3, "strikePenaltyMs": 15000, "acceptingSessions": true }
```

Both return `{ settings }` with `eventId`, `eventName`, `mode`, `durationMs`, `difficulty` (`easy`, `medium`, `hard`), `activeModuleTypes`, `moduleCount`, `maxStrikes`, `strikePenaltyMs` and `acceptingSessions`. The PUT body is a partial patch and may also rename the event with `eventName`.

`POST /api/admin/events/reset` with `{ "eventName": "Day 2" }` (optional) closes the active event and opens a new one with the same settings and reward windows but no rewards. Nothing is deleted. `GET /api/admin/events` lists all events with `status` `active` or `closed`.

`POST /api/admin/sessions/:sessionId/reset` abandons a running round. Results that were already written stay.

## Leaderboard and statistics

```http
GET /api/leaderboard?eventId=1&mode=solo&difficulty=medium&limit=20
```

Public. Every parameter is optional; `eventId` defaults to the active event and `limit` to 20 (max 100). Only first attempts are listed (see Attempts in `docs/sessions-api.md`); solved rounds come first, sorted by `scoreMs`, then `strikes`, then finish time, then `sessionId`. It returns `{ eventId, entries }`, each entry with `rank`, `resultId`, `sessionId`, `eventId`, `playerName`, `attempt`, `mode`, `difficulty`, `solvedModules`, `elapsedMs`, `strikes`, `penaltyMs`, `scoreMs`, `source` (`online` or `offline-qr`) and `completedAtMs`. Pending offline results have no result row yet, so they never show up until an admin approves them.

`GET /api/admin/stats?eventId=` returns `{ stats }` with round counts, `successRate`, `averageCompletionMs`, `uniqueParticipants`, `repeatPlays`, `pendingOfflineResults`, `claimsIssued`, `claimsHandedOver` and a `stockSummary` per reward. `GET /api/admin/stats/export.csv?eventId=` downloads every result of the event with its rank, attempt number, reward and claim status; only first attempts get a rank. Cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so spreadsheets don't run them as formulas.

## Rewards

Rewards belong to an event. Create them, then set the time windows:

```http
POST /api/admin/rewards
{ "name": "Hoodie", "tier": "gold", "initialStock": 10, "maxScoreMs": 60000, "thresholdDescription": "Under one minute" }

PUT /api/admin/rewards/config
{ "eventStartAtMs": 1764950400000, "eventDurationMs": 28800000, "totalWindows": 8,
  "items": [{ "rewardId": "1", "initialStock": 12, "enabled": true }] }
```

`maxScoreMs: null` (the default) means any solved round qualifies. Every field of the config body is optional. `GET /api/admin/rewards` and the config PUT return the inventory: `{ eventId, windows, items }`, where `windows` has `eventStartAtMs`, `eventDurationMs`, `totalWindows`, `windowDurationMs` and `currentWindowIndex`, and each item has `initialStock`, `remainingStock`, `currentWindowQuota`, `carryoverFromPrevious`, `currentWindowRemaining`, `availability`, `maxScoreMs` and `enabled`.

Stock is split evenly over the windows and the first windows get the remainder, so 10 items over 4 windows release 3, 3, 2, 2. Whatever a window doesn't hand out carries over to the next. Windows start at `eventStartAtMs`, which defaults to when the event was created; before that the first window applies, after the end the last one does. `initialStock` can't go below what was already issued, and the stock column can't go negative.

## Claims

The player claims with their own token after a solved round:

```http
POST /api/rewards/claims
Authorization: Bearer <playerToken>
{ "sessionId": "..." }
```

The server checks that the round is solved, is the participant's first attempt, belongs to the active event and was played with a `participantId`. It then gives the strictest reward (lowest `maxScoreMs`) that the score qualifies for and that still has quota in the current window, takes one from stock and returns `201 { claim }` with an eight-character `claimCode` such as `K7QM-3TXA`. Asking again for the same session returns the same claim with `200`. Errors are `403 NOT_ELIGIBLE`, `409 DUPLICATE_CLAIM` when the participant already has a reward in this event, and `409 REWARD_UNAVAILABLE` when nothing is left right now.

Each participant gets one reward per event. The check uses `participantId`, the browser-local ID, never the nickname. Someone who clears their browser storage gets a new ID, which is the accepted MVP limit. Issuing runs in one SQLite transaction, with a unique index on `(event_id, participant_id)` and a stock update that only succeeds while stock is above zero, so parallel claims can't give out more than there is.

`GET /api/admin/claims?eventId=` lists claims, newest first. A claim's `status` is `eligible` until the admin hands the item over with `POST /api/admin/claims/:claimId/confirm`, which sets it to `claimed`. Confirming twice answers `409 CONFLICT`.
