# Letter Lock

The module shows a question number and one green letter card per letter of the answer, at most five. The questions live only in the manual. The player finds the numbered question there, turns each card with ▲ and ▼ until the cards spell the answer and presses SUBMIT.

`questions.ts` holds ten JetBrains questions with answers of three to five capital letters. The seed picks the question. Each card offers the right letter and four random other letters in random order, and the cards never start on the answer. The public state carries `code`, `slots`, `start` and `solved`. The answer stays in the private solution.

The UI sends the spelled word as the payload. A word that does not match the card count or uses a letter a card does not offer is rejected without a strike. Any other wrong word costs one strike, and the right word solves the module. G02 handles duplicate actions, stale revisions, the deadline and scoring.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`, so practice rounds include it. Online rounds use the server's `PLAYABLE_MODULE_IDS`, which the Backend owner has to extend.

Run `npm run dev` and open `/src/modules/letter-lock/playtest.html` on the Vite URL to play it alone with the manual. Add `?seed=example` to replay a specific puzzle. For a practice round with the whole device, open `/game?seed=x`.
