# Hold Button

The module shows one big button with a word on it and the round timer. `words.ts` holds nine JetBrains and programming words, and each one has its own release digit from 1 to 9. The seed picks the word. The player finds it in the manual, presses and holds the button, and lets go when the last digit of the timer matches. For example, AIR is released when the timer ends in 2, such as 3:52, 2:42 or 0:32.

The public state carries `label` and `solved`. The digit stays in the private solution.

On release, the UI sends `{ shownSeconds }`: the whole seconds the timer showed, which is `ceil(remainingMs / 1000)`. The round reducer passes each module the remaining time at the moment it handles the action. The module accepts a release only if `shownSeconds` is at most one second below and at most three seconds above the engine's own value, so network delay does not punish the player. It rejects other values without a strike. A release whose last digit matches solves the module, and any other accepted release costs one strike.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`, and the server's `PLAYABLE_MODULE_IDS`.

Run `npm run dev` and open `/src/modules/hold-button/playtest.html` on the Vite URL to play it alone with the manual. Add `?seed=example` to replay a specific puzzle.
