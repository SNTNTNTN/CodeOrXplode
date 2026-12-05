# Function Shooter handoff for Backend (Member 3)

The Aim spec was folded into Function Shooter. The engine side is done, and nothing in `apps/server` was changed. This note lists what the server still needs.

## What already works

Online rounds go through `POST /api/sessions/:sessionId/actions` with payload `{ type, params }`. `functionShooter.resolveAttempt` now calls `validateShot` and `checkHit`, so an invalid shot or a shot on a solved module is rejected as `INVALID_ACTION` with no strike. A miss adds a strike, and a hit solves the module. A token for another player's session keeps the existing `401 UNAUTHORIZED`. Nothing depends on a 403.

The public state is only `type`, `targetX`, `targetY` and `solved`. Hidden params stay in the snapshot's `solution`, which `getPublicState` strips.

## Functions to call

```ts
import { checkHit, FUNCTIONS, generate, validateShot } from '@codeorxplode/game-engine/function-shooter';
```

A shoot route, either a dedicated one or a more specific error inside the session action handler, should:

1. Load the module's public state (`type`, `targetX`, `targetY`, `solved`).
2. Call `validateShot(module, body.params)`.
3. If it returns `{ ok: false, error: 'MODULE_SOLVED' }`, respond `409`. For any other error (`INVALID_PARAMS`, `MISSING_PARAM`, `UNKNOWN_PARAM`, `NOT_NUMERIC`, `OUT_OF_RANGE`, `OFF_GRID`), respond `400` with `error` and `param`.
4. Otherwise call `checkHit(module, validation.params)`, record the shot, and respond `{ hit, solved: hit, strike: !hit }`.

Slider config for a client response comes from `FUNCTIONS[type]`: `formula` and `sliders` (`name`, `min`, `max`, `step`). Strip `initial` and `excludeZero` if the shape must match the spec exactly. Use `PREVIEW_MAX_X` (2.5) and `HIT_TOLERANCE` (0.5) for the constants. `generate(seed)` gives the same puzzle for the same seed. Session rounds use `engine.generate('function-shooter', seed)`, which derives a per-module seed first.

## Route tests still missing on the server

- A shot with a missing param, a non-numeric param, an out-of-range param, an off-grid param (for example `k: 0.55`) and `a: 0` for quadratic and absolute returns `400` (or `INVALID_ACTION` on the session route) and adds no strike.
- A shot after the module is solved returns `409` (or `INVALID_ACTION`) and adds no strike.
- A miss returns `strike: true`, and the round's strike count goes up by one. The same target is kept.
- A hit returns `hit: true, solved: true`.
- No client-facing response (session view, spectator view, socket events) contains `solution` or a `params` object from the hidden solution.
- Another player's token on the route returns `401`.

## Open decision

Generation changed, so the same seed now gives a different puzzle than before. `ENGINE_VERSION` is still `1.0.0`. Offline results recorded on a phone running the old build would replay against the new rules on the server. Bumping the version makes those results fail with `UNSUPPORTED_ENGINE_VERSION` and go to admin review. It also changes every module's derived seed, so the Product Pool fixture would need regenerating. The team should decide before deploying.
