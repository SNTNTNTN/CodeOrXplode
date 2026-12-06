# Whack-an-IDE

A whack-a-mole module. A sticker on the Top face of the device shows the target logo, one of five JetBrains products: Rider, CLion, GoLand, PhpStorm or RubyMine. In the module, logos pop out of a 3×3 grid of holes one at a time and stay up for 500 ms. Whacking the target three times solves the module. Whacking another logo, or letting a target logo hide again, costs one strike.

The seed picks the target and a schedule seed. `getPop(state, index)` derives every pop from the schedule seed, so the engine and the client agree on which logo shows up in which hole at pop `index`. Pops come in blocks of three. Each block holds the target once (70 %) or twice (30 %) at random positions, so at most four wrong logos appear in a row and three hits take about seven to eight seconds. The public state carries `target`, `schedule`, `cursor`, `hits` and `solved`.

The client plays the pops from `cursor` and sends `{ action: 'whack', pop }` when a logo is whacked, or `{ action: 'escape', pop }` when a target logo hides untouched. The engine accepts only pops at or after `cursor` and looks up what that pop really was. Whacking the target is a hit. Whacking another logo or a target escaping is a strike. An escape for a pop that was not the target is rejected. Each accepted action moves `cursor` past that pop. The web view runs pops only while the module is open and visible, so closing it pauses the holes.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`, and the server's `PLAYABLE_MODULE_IDS`.

Run `npm run dev` and open `/src/modules/whack-an-ide/playtest.html` on the Vite URL to play it alone with the manual. Add `?seed=example` to replay a specific puzzle.
