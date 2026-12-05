# Function Shooter

Aim the curve at the blue target. The dashed preview covers x = 0–2.5. FIRE plots the full curve through x = 10. A shot hits when the vertical difference at the target's x-coordinate is at most 0.5.

## Playtest settings

Each parameter entry lists its inclusive range, step, and initial slider value. The sine and cosine arguments use radians.

| Function | Parameter ranges, steps, and initial values |
| --- | --- |
| Linear | `k` −2 to 2, 0.25, 0.5. `n` 0 to 10, 0.5, 3. |
| Quadratic | `a` −1 to 1, 0.25, 0.5. `p` 0 to 10, 0.5, 5. `q` 0 to 10, 0.5, 3. |
| Sine and cosine | `a` −4 to 4, 0.5, 2. `b` 0.25 to 1.5, 0.25, 0.5. `c` 0 to 10, 0.5, 3. |
| Absolute value | `a` −2 to 2, 0.25, 1. `p` 0 to 10, 0.5, 5. `q` 0 to 10, 0.5, 3. |

The engine chooses the function type with G01's versioned random stream. It samples x from 5 to 10 in steps of 0.25 and evaluates the sampled curve. After 24 unsuccessful draws, it uses a fixed solvable target and a valid grid solution for the chosen type. The initial slider settings are fixed per function type.

Start Vite with `npm run dev -w @codeorxplode/web -- --host 127.0.0.1` after building the shared, engine, and UI packages. Open `/src/modules/function-shooter/playtest.html` on the URL shown by Vite. Add `?seed=example` to replay a specific puzzle. Start playtest begins a local G02 round. The page shows elapsed time once the round finishes. The target completion time is 20–40 seconds.

## Integration

`functionShooter` implements G01's `ModuleDefinition`. The local `createFunctionShooterRound` adapter checks the shot type against the puzzle before passing the action to G02. Use the adapter's public projection for the UI and its confirmed outcome for shot feedback. G02 owns revision checks, replay rejection, strikes, and completion.

G02's `validateAttempt` receives the payload alone. Without the local guard, a well-formed shot for a different function type is treated as a miss. A shared production action handler needs a state-aware admissibility check before enabling this module.

`getFunctionShooterManual(difficulty)` returns a G03-compatible public entry covering all five formulas. The engine package's current export map and build entry points exclude this module folder. Production registration, a public package export, and the shared manual catalog require coordination with Engine, Frontend and Backend owners.
