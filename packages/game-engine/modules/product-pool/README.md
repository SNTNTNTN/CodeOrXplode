# Product Pool

Read the engineering prompt and pot the ball showing the matching JetBrains product logo (TeamCity shows TC). Each puzzle has a plain white cue ball, four or five product balls, and six pockets. Potting any wrong product costs one strike for the shot. Potting the right product solves the module. A shot with no product potted is neutral, and a scratched cue ball returns at a clear position.

Start a drag on the cue ball and pull in the opposite direction of the shot. A longer pull increases power. Release near the cue ball to cancel. The preview sweeps at two ball radii, displays a dashed path to first contact, and shows a ghost ball and a neutral direction arrow. The line includes one cushion reflection when the cue has a clear path to a wall.

## Run the practice round

Build the shared, game-engine, and UI packages. Run `npm run dev -w @codeorxplode/web -- --host 127.0.0.1` and open `/src/modules/product-pool/playtest.html` on the URL printed by Vite. Click **Start playtest**. Add `?seed=example` to replay a specific puzzle.

The status shows the confirmed duration of each shot. Physics runs at 120 fixed steps per second with a 288-step cap. Playback lasts at least 1.5 seconds so a short shot can be followed, with a maximum of 2.4 seconds. Use the product legend for the public labels and names.

## Replay and session integration

The module uses the G01 engine version and seed derivation. It tries at most eight randomized tables and verifies a direct pot by simulating the exact angle and power. The fallback provides a clear shot to a middle pocket. The public state carries the prompt, ball labels and positions, and solved status. The generated answer stays in the private snapshot and ball ordering is by label.

A shot payload has `angle` in radians in the range −2π to 2π and normalized `power` from 0.12 to 1. At each fixed tick, captured balls are ordered by ball label. Pots are recorded in tick order. All pots in a shot count toward its outcome, so a shot can both solve the module and incur one strike. If this uses the final strike, G02's strike-limit rule determines the round result.

The standalone adapter uses G02's round reducer and current `moduleId` and `revision` action fields. It refuses input while an accepted shot is playing and settles the replay once. The UI sends only angle and power. Replay frames, the final table and the outcome originate in the engine.

G01's current module hooks only update module state on a hit. A production integration needs one authoritative result that carries the settled table on every accepted shot, including a miss or strike, and can carry completion and strike together. The Engine and Backend owners need to agree on that action contract and on replay serialization. Frontend and Engine owners also need to register the view and publish the engine module and its `getProductPoolManual(difficulty)` entry through the shared catalog. The latter returns the G03 public manual shape. The practice HTML is a Vite development entry.

Product names and their primary use cases follow the [JetBrains product catalog](https://www.jetbrains.com/products/).
