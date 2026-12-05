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
