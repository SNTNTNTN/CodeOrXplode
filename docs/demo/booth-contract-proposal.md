# Booth & Rewards Contract Proposal (A01 / B05)

This document summarizes the draft contract implemented in `apps/web/src/admin/booth-contract.ts` for Member 3 (`B05`) and team review before promoting `EventSettings`, `Result`, and `Reward` into `packages/shared/src/index.ts`.

## Core Alignment

All timestamps, durations, penalties, and scores use milliseconds (`durationMs`, `strikePenaltyMs` defaulting to `15000`, `elapsedMs`, `scoreMs`, `serverTimeMs`, `startedAtMs`, `deadlineAtMs`) to match `packages/game-engine/src/round.ts` and `docs/project-decisions.md`.

Difficulty values are `easy`, `normal`, and `hard` (defaulting to 3, 4, and 5 module instances). `ModuleType` stays an open `string` so work-in-progress modules can be added, renamed, or disabled through the catalog without breaking booth types. Current scope is Solo (`mode: 'solo'`); `mode` stays on the contract so Duo can be enabled later without schema breakage.

## Proposed Types to Move to `packages/shared`

- `EventSettings`: `eventId`, `eventName`, `durationMs`, `difficulty`, `activeModuleTypes`, `moduleCount`, `maxStrikes`, `strikePenaltyMs`, `acceptingSessions`.
- `Reward` and `RewardClaim`: `rewardId`, `name`, `tier`, `initialStock`, `remainingStock`, `currentWindowQuota`, `currentWindowRemaining`, `thresholdDescription`, `enabled`; claims carry `claimId`, `claimCode`, `eventId`, `participantId`, `playerName`, `sessionId`, `rewardId`, `status` (`eligible` | `pending` | `claimed` | `unavailable`), `createdAtMs`, `claimedAtMs?`.
- `Result` / `LeaderboardEntry`: `resultId`, `sessionId`, `eventId`, `playerName`, `mode`, `difficulty`, `elapsedMs`, `strikes`, `penaltyMs`, `scoreMs`, `source` (`online` | `offline-qr`), `completedAtMs`, `rank`. Sorted by `scoreMs`, `strikes`, `completedAtMs`, then `sessionId`.
- `OfflineResultImport`: `importId`, `sessionId`, `eventId`, `playerName`, `mode`, `difficulty`, `claimedElapsedMs`, `claimedStrikes`, `claimedScoreMs`, `replayedValid`, `validationErrors`, `status` (`pending` | `approved` | `rejected` | `duplicate`), `reason?`, `submittedAtMs`, `reviewedAtMs?`.
- `EventStats`: `eventId`, `totalRounds`, `solvedRounds`, `failedRounds`, `successRate`, `averageCompletionMs`, `uniqueParticipants`, `repeatPlays`, `stockSummary`.

## Proposed REST Endpoints & Socket.IO Events

Admin endpoints expect `Authorization: Bearer <token>` issued by `POST /api/admin/login`. Errors return `{ error: { code, message, details? } }`.

| Endpoint | Purpose |
|---|---|
| `GET /api/settings`, `PUT /api/admin/settings` | Read and update event settings for future rounds |
| `POST /api/admin/sessions/start`, `POST /api/admin/sessions/:sessionId/reset` | Start demo round or reset a single session without deleting results |
| `POST /api/admin/spectator/reset`, `POST /api/admin/spectator/featured` | Return spectator display to idle or pin a featured session |
| `POST /api/admin/events/reset` | Close active event and open a new one while preserving history |
| `GET /api/admin/rewards`, `PUT /api/admin/rewards/config` | Read and update inventory, window durations, and thresholds |
| `GET /api/admin/claims`, `POST /api/admin/claims/:claimId/confirm` | List claims and transactionally confirm physical handover |
| `GET /api/leaderboard?eventId=&difficulty=&limit=` | Public Solo leaderboard for solved eligible results |
| `GET /api/admin/offline-results`, `POST /api/admin/offline-results/import` | List and submit offline QR/pasted results (`pending`, `duplicate`, `rejected`) |
| `POST /api/admin/offline-results/:id/approve`, `/reject` | Approve or reject pending offline results |
| `GET /api/admin/stats`, `GET /api/admin/stats/export.csv` | Persisted event statistics and CSV export |

Socket.IO events align with `docs/contracts.md`: `game:started`, `game:snapshot`, `module:action`, `module:solved`, `game:strike`, `game:finished`, `leaderboard:updated`, and `spectator:featured`.

## Remaining Items to Confirm with Member 3

1. Exact reward window remainder policy (first `R` windows vs last `R` windows) and whether `PUT /api/admin/rewards/config` accepts `windowDurationMs` or `windowCount`.
2. Whether `GET /api/settings` and `GET /api/modules` (catalog) are public or admin-only.
3. Route wrapper hookup with Member 1 so `apps/web/src/routes/{AdminPage,LeaderboardPage,SpectatorPage}.tsx` render `AdminView`, `LeaderboardView`, and `SpectatorView`.
