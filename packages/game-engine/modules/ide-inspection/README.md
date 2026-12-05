# IDE Inspection

The player sees a short Kotlin, Java or TypeScript sample with one highlighted line and the finding a JetBrains IDE inspection reports for it. Four replacements for the highlighted code are offered. Tapping the Quick Fix that removes the problem without changing behavior solves the module. Any other valid choice costs one strike and leaves the puzzle unchanged.

## Task bank and generation

`tasks.ts` holds eleven static tasks. Each has a finding, the code lines, the highlighted line, the replaced `target`, one `fix` and three distractors. Distractors are chosen to be clearly wrong: they flip the condition, change a value or leave the reported problem in place. Code is only displayed as text and never executed.

The module uses G01's versioned seed. The seed picks the task and shuffles its four replacements. Option ids `a` to `d` are assigned after shuffling, so an id says nothing about the answer. The public state carries `language`, `finding`, `code`, `line`, `target`, `options` and `solved`. The private solution is the id of the correct option. The task id stays out of the public state. The task bank ships with the client like Product Pool's questions, so the answer is private to the snapshot, not to someone reading the bundle.

## Actions and round rules

The UI sends the chosen option id as the payload. `validateAttempt` admits only `a` to `d`, so any other payload is an invalid action and G02 ignores it without a strike. A valid wrong id is a miss and adds exactly one strike. The right id solves the module. G02 owns duplicate action ids, stale revisions, the deadline, strike limits and scoring.

`createIdeInspectionRound(seed, sessionId)` is a local adapter on top of G02 for the playtest. Its `choose` returns the next round and an outcome of `solved`, `strike` or `rejected`.

## Manual

`getIdeInspectionManual(difficulty)` returns a G03-compatible entry. It explains what inspections report and how to reason about each kind of finding in the bank, without quoting any replacement. Adding a task with a new kind of finding needs a matching manual rule.

## Playtest and balance check

Build the shared, game-engine and UI packages. Run `npm run dev -w @codeorxplode/web -- --host 0.0.0.0`, open `/src/modules/ide-inspection/playtest.html` on a phone on the same network and tap **Start playtest**. Add `?seed=example` to replay a specific task. The page reports the time to finish and shows the manual below the module.

For balancing, play the same configuration with and without this module. Record the module solve time, the whole round time, the strike count and any task that confused players. The proposed target is 10–20 seconds per solve. Confirm it in real rounds.

## Integration

The module is not part of the demo. It is not in the web `moduleRegistry`, the default engine or the shared manual catalogue, so `PLAYABLE_MODULE_IDS` and layouts do not pick it up. Add it there only after the team confirms that a stable P0 round with Function Shooter and Product Pool stays within the target round length with this module included. Like the other two modules, production registration and a public package export need agreement from the Engine, Frontend and Backend owners.
