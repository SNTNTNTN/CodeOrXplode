# Contracts

Shared types currently live in `packages/shared/src/index.ts`. G01 exports `generate`, `validate`, `reduceAction` and `getPublicState`. G02 adds `createRound` and `reduceRound`, using explicit timestamps and milliseconds. Existing actions use `moduleId` and `revision`.

## Integration target

The [project decisions](project-decisions.md) record product behavior and the open questions. The following contract still needs shared implementation and team review.

- The planned `createSession` API generates the initial snapshot from a seed and settings. Confirm session identity, seed type and settings snapshot timing before fixing its signature.
- A module instance carries `instanceId`, `moduleType`, seed, placement and completion state. Use `moduleType` to look up logic and UI. Use `instanceId` to target actions and track completion.
- An action carries `actionId`, `sessionId`, `instanceId`, `expectedRevision`, `type` and `payload`. The result carries `snapshot`, `accepted`, optional `rejectionReason` and `events`. Planned rejection reasons are `DUPLICATE_ACTION`, `STALE_REVISION`, `INVALID_ACTION`, `MODULE_NOT_FOUND`, `MODULE_ALREADY_SOLVED`, `ROUND_NOT_ACTIVE` and `TIME_EXPIRED`. Expiry event behavior remains open.
- Module views receive instance identity, seed, player name, mode, difficulty, role-appropriate state and disabled status. They submit a `ModuleAction` through `onAction`. The difficulty values are `easy`, `normal` and `hard`.
- Planned spectator events are `game:started`, `game:snapshot`, `module:action`, `module:solved`, `game:strike`, `game:finished`, `leaderboard:updated` and `spectator:featured`. Validated module events identify the session and instance and carry the public outcome for animation.
- Offline import is planned at `POST /api/admin/offline-results/import`, with `pending`, `duplicate` and `rejected` responses. Use `GET /api/admin/offline-results` to review imports and `POST /api/admin/offline-results/:id/approve` or `/reject` for decisions.

Use the same shared types in mock and real adapters. Shared code changes require whole-team agreement and a merge to `main` before dependent sessions use them.
