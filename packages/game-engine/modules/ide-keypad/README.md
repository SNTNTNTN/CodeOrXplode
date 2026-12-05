# IDE Keypad

The module shows four buttons in a 2×2 grid, each with a JetBrains IDE logo: IntelliJ IDEA, DataGrip, PyCharm and WebStorm. The seed shuffles their positions and generates a seven-character serial number of capital letters and digits that always ends in a digit. The serial is printed on the Bottom face of the device, not on the module.

If the last digit is even, the order is IntelliJ IDEA, DataGrip, PyCharm, WebStorm. If it is odd, the order is reversed. The public state carries `serial`, `buttons`, `pressed` and `solved`. The order stays in the private solution.

The UI sends one button id per press as the payload. A correct press lights the button and counts as a hit, and the fourth correct press solves the module. A wrong press costs one strike and keeps the lit buttons. Pressing a lit button or sending an unknown id is rejected without a strike.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`, and the server's `PLAYABLE_MODULE_IDS`.

Run `npm run dev` and open `/src/modules/ide-keypad/playtest.html` on the Vite URL to play it alone with the manual. Add `?seed=example` to replay a specific puzzle. For a practice round with the whole device, open `/game?seed=x` and turn to the Bottom face to read the serial.
