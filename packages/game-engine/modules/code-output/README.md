# Code Output

The module shows a short C program on a terminal-style screen. The player works out what it prints, looks the output up in the manual table and types the word next to it.

`snippets.ts` holds ten programs that use `for`, `do … while`, `switch` fall-through, `while` with `%` and `/`, bit shifts, nested loops, `char` arithmetic, reverse string printing, Fibonacci, and `continue`/`break`. Each one prints a different output. The manual table has twenty rows: the ten real outputs and ten near misses, such as the result of an off-by-one mistake, so guessing is risky. Every row maps to a programming meme word: DUCK, SEGFAULT, LGTM, HEISENBUG and so on.

The seed picks the program. The public state carries `code`, `lines` and `solved`. The word stays in the private solution.

The UI trims the input and upper-cases it, then sends it as the payload. A word that is not in the manual table is rejected without a strike, so typos are free. Any other wrong word costs one strike, and the right word solves the module.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`, and the server's `PLAYABLE_MODULE_IDS`.

Run `npm run dev` and open `/src/modules/code-output/playtest.html` on the Vite URL to play it alone with the manual. Add `?seed=example` to replay a specific puzzle.
