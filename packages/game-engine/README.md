# Layout and public manual

Import `generateLayout`, `getManual`, and their types from `@codeorxplode/game-engine`.

## Round layout

`generateLayout(seed, { difficulty, allowedModuleIds })` selects three distinct types for `easy`, four for `medium`, and five for `hard`. The allowlist must contain at least that many distinct types. Duplicate entries and allowlist order do not affect the selection.

The seed determines the selected types and their positions on the `front`, `right`, `back`, and `left` faces. Each face has three indexed slots from 0 to 2. Treat `face` and `slot` as the placement coordinates. Use `instanceId` as the stable UI key within the layout and `moduleId` for the registry lookup, engine generation, and round actions.

## F05 manual

Before the round starts, load the manual using the public module type IDs and the round difficulty. F05 can retain the result for offline use in either mode.

```ts
import { getManual } from '@codeorxplode/game-engine';

const entries = getManual(difficulty, publicSnapshot.modules.map(({ moduleId }) => moduleId));
```

Each entry has `moduleId`, `difficulty`, `title`, `rules`, and `visibleInformation`. Content is in English and comes from static rules. The API requires no instance state or seed. It returns one entry per requested type in first-occurrence order and raises a `RangeError` for a type without an entry. The current catalogue covers `test-module`, whose rules are identical across difficulties.

## One-module practice round

Generate `test-module` through the existing engine and put it in a one-module snapshot for `createRound`. The web registry exposes its view as `moduleRegistry['test-module']`. Render it inside `ModuleContainer` with the module's public state and forward its numeric `onAction` payload as an existing round action for `test-module`. The production layout uses the difficulty counts above, including when the test module appears in its explicit allowlist.

## Replay contract (G07)

`@codeorxplode/game-engine/replay` replays a recorded Function Shooter or Product Pool round. Given the same engine version, start configuration and ordered actions, browser and server compute the same result, down to every float in the final snapshot. B04 uses it to confirm an offline result before admin approval.

```ts
import { ENGINE_VERSION, parseReplay, runReplay, replayResultsEqual, serializeReplay } from '@codeorxplode/game-engine/replay';

const replay = parseReplay(text);
const result = runReplay(replay);
```

A replay is one JSON object:

```json
{
  "format": "codeorxplode.engine-replay",
  "formatVersion": 1,
  "engineVersion": "1.0.0",
  "sessionId": "g07-function-shooter",
  "seed": "g07-fs-5",
  "moduleId": "function-shooter",
  "settings": { "durationMs": 120000, "maxStrikes": 3, "strikePenaltyMs": 10000, "mode": "solo", "difficulty": "easy" },
  "startedAt": 1765000000000,
  "endAtMs": null,
  "actions": [
    { "actionId": "a1", "moduleId": "function-shooter", "revision": 0, "atMs": 3000, "payload": { "type": "cosine", "params": { "a": -2, "b": 0.5, "c": 7.5 } } }
  ]
}
```

`engineVersion` must equal `ENGINE_VERSION`. The seed and engine version generate the puzzle exactly as `createFunctionShooterRound` and `createProductPoolRound` do, and `settings` is the G02 settings snapshot taken at round start. `startedAt` is the client's round start in epoch milliseconds. Each action's `atMs` and the optional `endAtMs` are offsets from it in whole milliseconds, so the result does not depend on the wall clock. Actions are applied in array order with the `actionId`, `moduleId`, `revision` and `payload` the client sent. `endAtMs` adds a final tick, which expires a round still running at the deadline. Product Pool settles each shot when the next action arrives after its playback, and settles the last shot at the end of its playback.

`runReplay` returns `status`, `reason`, `strikes`, `revision`, `scoreMs`, `endedAtMs`, the final private `snapshot` and one entry per action with `accepted`, `strike` and `solved`. Product Pool entries also carry `steps` (fixed 1/120 s physics steps) and `pocketed` in step order. The result is JSON-normalized, so compare it with `replayResultsEqual` or deep equality after a JSON round trip. A rejected action never adds a strike, changes the revision or ends the round again.

`serializeReplay` refuses `NaN` and `Infinity` anywhere in the replay with a `NON_FINITE_NUMBER` `ReplayError`, because `JSON.stringify` would turn them into `null`. If a `null` arrives anyway, the module rejects that action. `parseReplay` and `readReplay` raise `ReplayError` with `INVALID_JSON`, `INVALID_FORMAT`, `UNSUPPORTED_FORMAT_VERSION` or `UNKNOWN_MODULE` for a bad envelope. `runReplay` raises `UNSUPPORTED_ENGINE_VERSION` or `INVALID_SETTINGS`. Treat any of these as a result that needs admin review, not as a failed round.

### Fixtures

`fixtures/*.replay.json` holds `cases`, `replay` and `expected` in this format:

- `function-shooter`: a miss 0.0015 outside the 0.5 tolerance, a hit exactly at 0.5, then rejected `null` (former `NaN`), out-of-range, off-grid, unknown-type, other-type, duplicate, stale and after-end shots.
- `product-pool`: a neutral shot, a shot that pots JB at step 81 and a wrong product at step 154, and a solving shot, plus rejected actions during playback, `null`, out-of-range power, an unknown payload type, client-reported `pottedBalls`, another module, a duplicate, a stale revision and an action after the end.
- `product-pool-unsolved`: the final table after the two non-solving shots, with the round expiring at the deadline.

Run `npm test -w @codeorxplode/game-engine` for Node. Run `npm run test:browser -w @codeorxplode/game-engine` to bundle the same replay code with esbuild, run it in Node and in installed headless Chrome, Edge and Firefox, and compare every fixture and a 200-seed sweep byte for byte with Node. Pass `--browser <path>` or set `REPLAY_BROWSERS` (paths separated by `;`) for other browsers. After a deliberate engine change, bump `ENGINE_VERSION`, run the tests once with `UPDATE_REPLAY_FIXTURES=1` and review the fixture diff.

### Determinism

ECMAScript leaves `Math.sin`, `cos`, `atan2`, `hypot` and `**` to the implementation, and Firefox computed a different Product Pool table than V8. The modules now use `src/deterministic-math.ts`, which builds these from `+`, `−`, `×`, `÷` and `Math.sqrt`. IEEE 754 rounds those identically in every engine. Keep new module math on these operations.

### Known limitations

- A replay covers one module, matching the current one-module adapters. A multi-module round needs the agreed Product Pool action contract in the generic engine first.
- The replay proves move outcomes for the times it is given. `startedAt` and `atMs` are reported by the client, so whether offline elapsed time can be trusted remains a separate B04 question.
- The browser check ran on V8 (Node 20, Chrome 158, Edge 158) and SpiderMonkey (Firefox 158). Safari and iOS (JavaScriptCore) were not tested and should be checked on a booth phone.
- The deterministic math changed the floats of curves and tables produced under engine version `1.0.0`. The version was not bumped because no result has been stored yet.
- `test:browser` imports `esbuild` through Vite's install and needs a desktop browser.
