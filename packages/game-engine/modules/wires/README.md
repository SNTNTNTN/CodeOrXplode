# Wires

The module shows four horizontal wires stacked from top to bottom, one each of blue, red, white and black. The manual lists ten rules. The player goes through them in order, follows the first rule that applies and cuts that wire. The last rule is "Otherwise, cut the red wire", so every order of the wires has exactly one answer.

`WIRE_RULES` holds the rules as data. Each rule has its manual text, an `applies` check and a `cut` function that returns a colour or the wire at a position, so the manual and the engine cannot drift apart. Every rule is the first match for at least one of the 24 possible orders. Rule 1 alone covers six of them, so the generator first picks one of the ten rules evenly and then picks an order for which that rule is the first match. This way every rule shows up about equally often.

The public state carries `wires` (top to bottom), `cut` and `solved`. The wire to cut stays in the private solution. The UI sends the colour of the tapped wire. The right wire solves the module. A wrong wire costs one strike and stays cut. Cutting a wire that is already cut, or sending an unknown colour, is rejected without a strike.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`, and the server's `PLAYABLE_MODULE_IDS`.

Run `npm run dev` and open `/src/modules/wires/playtest.html` on the Vite URL to play it alone with the manual. Add `?seed=example` to replay a specific puzzle.
