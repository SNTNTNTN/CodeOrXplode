# Function Shooter

Aim the curve at the blue target. The dashed preview covers x = 0–2.5. SHOOT animates the full curve from x = 0 to 10. A shot hits when the vertical difference at the target's x-coordinate is at most 0.5. A miss adds a strike, and the same target and function type stay in place for the next try.

## Parameters

All ranges live in the `FUNCTIONS` config in `rules.ts`. Each entry lists its inclusive range, step and initial slider value. Sine and cosine use radians.

| Function | Parameter ranges, steps, and initial values |
| --- | --- |
| Linear `k·x + n` | `k` −2 to 2, 0.1, 0.5. `n` 0 to 10, 0.5, 3. |
| Quadratic `a·(x − p)² + q` | `a` −1 to 1, 0.05, 0.5, never 0. `p` 0 to 10, 0.5, 5. `q` 0 to 10, 0.5, 3. |
| Sine and cosine `a·sin(b·x) + c` | `a` 0.5 to 4, 0.5, 2. `b` 0.2 to 2, 0.1, 0.5. `c` 0 to 10, 0.5, 3. |
| Absolute value `a·|x − p| + q` | `a` −2 to 2, 0.1, 1, never 0. `p` 0 to 10, 0.5, 5. `q` 0 to 10, 0.5, 3. |

`getSliderValues(slider)` builds each grid as exact decimals, so `0.7` from the UI or an HTTP body matches the grid value, while a float-drifted `0.30000000000000004` does not. The UI slider moves over these values by index, so the player can never pick an off-grid value or an excluded zero.

## Generation

`generate(seed)` seeds the engine PRNG (an FNV-1a hash feeding mulberry32) and picks a function type. It samples every hidden parameter from its slider grid, picks a target x in [5, 10] rounded to 0.01 and sets the target y to the curve's value there. If y falls outside [0, 10] it resamples, so the target is always reachable with the sliders and the hidden params hit it exactly. The same seed always gives the same type, params and target. The engine registry calls `generatePuzzle(random)` with a per-module PRNG derived from the round seed.

## Pure API

The module index re-exports the rules, and the package exposes them as `@codeorxplode/game-engine/function-shooter`:

- `evaluate(type, params, x)` returns f(x).
- `checkHit(module, params)` compares f(targetX) with targetY using `HIT_TOLERANCE`. A difference of exactly 0.5 hits.
- `validateShot(module, params)` returns `{ ok: true, params }` or `{ ok: false, error, param? }` with `MODULE_SOLVED`, `INVALID_PARAMS`, `MISSING_PARAM`, `UNKNOWN_PARAM`, `NOT_NUMERIC`, `OUT_OF_RANGE` or `OFF_GRID`.

The public state is only `type`, `targetX`, `targetY` and `solved`. Hidden params stay in the engine `solution` and never reach an online client. Offline and practice rounds still generate the bomb from the seed on the phone.

Run the tests with `npm test -w @codeorxplode/game-engine`.

## Playtest

Start Vite with `npm run dev -w @codeorxplode/web -- --host 127.0.0.1` after building the shared, engine and UI packages. Open `/src/modules/function-shooter/playtest.html` on the URL shown by Vite. Add `?seed=example` to replay a specific puzzle. The page shows elapsed time once the round finishes. The target completion time is 20–40 seconds.

## Integration

`functionShooter` implements G01's `ModuleDefinition`. The local `createFunctionShooterRound` adapter checks the shot type against the puzzle before passing the action to G02. G02 owns revision checks, replay rejection, strikes and completion.

`FunctionShooter` in `apps/web/src/modules/function-shooter` takes optional `onSolved`, `onStrike` and `onShot({ type, params, hit })` callbacks. They fire once per confirmed shot, after the trajectory animation, when `outcomeKey` changes. `FunctionShooterModule` passes the attempt timestamp as that key.

`getFunctionShooterManual(difficulty)` returns a G03-compatible public entry covering all five formulas. See `HANDOFF.md` for the server-side follow-up.
