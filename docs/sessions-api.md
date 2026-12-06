# Sessions API and real-time events

The server owns every round. It generates the modules, validates each action through the game engine, enforces the deadline and computes the score. The client only sends intents and renders what comes back. The code lives in `apps/server/src/sessions` (the round logic), `src/api` (REST) and `src/sockets` (Socket.IO).

Only Solo rounds exist for now. Each session belongs to the active event and copies its settings when created; see `docs/booth-api.md`.

## Playing a round

Create a session with `POST /api/sessions` and a body of `{ nickname, participantId?, difficulty? }`, where difficulty is `easy`, `medium` or `hard` and defaults to the event's difficulty. The response holds `sessionId`, `playerToken` and the `session` view. Keep the token on the device: every player call sends it as `Authorization: Bearer <playerToken>`. The server stores only a hash of it.

`POST /api/sessions/:id/start` starts the countdown. Calling it again is harmless. `GET /api/sessions/:id` returns the current view, which is what a client should fetch after reloading.

Send a move with `POST /api/sessions/:id/actions` and `{ actionId, moduleId, revision, payload }`. Generate a fresh `actionId` per move and reuse it when retrying, because a repeated `actionId` never changes the state. `revision` must equal the session's current `revision`. The response is `{ accepted, rejectionReason?, session, events }`. A wrong answer is still accepted and counts as a strike. The rejection reasons are `DUPLICATE_ACTION`, `STALE_REVISION`, `INVALID_ACTION`, `MODULE_NOT_FOUND`, `MODULE_ALREADY_SOLVED`, `ROUND_NOT_ACTIVE` and `TIME_EXPIRED`. An action that arrives at or after the deadline is rejected with `TIME_EXPIRED`, and the same response already carries the finished session and a `game:finished` event.

The session view has `status` (`waiting`, `playing`, `solved`, `failed` or `abandoned`), `revision`, `strikes`, `maxStrikes`, `solvedModuleIds`, the `modules` with their placement and public state, and the timing fields `serverTimeMs`, `startedAtMs`, `deadlineAtMs` and `endedAtMs` in Unix milliseconds. Once a round ends, `scoreMs` and `reason` (`completed`, `expired`, `max-strikes` or `abandoned`) are set. Responses to the player (create, start and get) also carry `offline: { seed, strikePenaltyMs }` so the phone can keep the round going without a connection; spectator views and Socket.IO updates never include the seed.

Rounds draw from ten real modules: `code-output`, `function-shooter`, `hold-button`, `ide-inspection`, `ide-keypad`, `letter-lock`, `product-pool`, `tech-questions`, `whack-an-ide` and `wires`. Easy and medium rounds spread three or four of them over the device faces, and hard rounds use five of them. The IDE Keypad public state carries the serial number that the client prints on the Bottom face; pressing a button that is already lit is rejected with `INVALID_ACTION` and adds no strike. A Letter Lock word that uses a letter its cards do not offer is rejected with `INVALID_ACTION` and adds no strike. A Whack-an-IDE action is `{ action, pop }` with `action` set to `whack` or `escape`. The engine looks up what pop `pop` really was in the public schedule and rejects pops before the cursor and escapes of logos that were not the target. A whacked target is a hit; a whacked non-target or an escaped target adds a strike. Its target is shown on the Top face. A Wires action is the colour of the wire to cut. Cutting a wire that is already cut is rejected with `INVALID_ACTION` and adds no strike; a wrong wire is accepted, stays cut and adds a strike. A Code Output word that is not in the manual table is rejected with `INVALID_ACTION` and adds no strike. A Hold Button release sends `{ shownSeconds }`, the whole seconds the client timer showed; the engine compares it with the server clock and rejects it with `INVALID_ACTION` and no strike if it is more than one second below or three seconds above. A release whose last digit is wrong is accepted and adds a strike. A Function Shooter shot for a different function type than the puzzle is rejected with `INVALID_ACTION` and adds no strike. A miss is accepted and adds a strike. Every accepted Product Pool shot returns the final table in the module's public state, including a shot that adds a strike.

## Attempts

The web client keeps a random `participantId` in the browser's local storage and sends it with every new session. When a round starts, the server numbers it as the player's `attempt` within its event: earlier started rounds count if they share the `participantId` or the nickname (case and surrounding spaces ignored). Rounds that were created but never started do not count. Every session view carries `attempt`. Only attempt 1 can claim a reward, and the leaderboard ranks only first attempts. Repeat rounds still appear in the CSV export with their attempt number.

When a round ends, the server writes a row to `results` with the outcome, score, time, strikes, solved module count and difficulty. A timer ends each round at its deadline even if nobody calls the server, and after a restart the server picks up running rounds with their original deadline.

## Finishing a round without a connection

When the connection drops during a round, the client rebuilds the round from the last session view and the seed and keeps playing with the same engine. Each move is logged as `{ actionId, moduleId, revision, atMs, payload }`, where `atMs` is the move time on the server clock. The client sends the log with `POST /api/sessions/:id/offline-actions` and `{ actions }` using the player token as soon as the server is reachable again, and the response is `{ session }`.

The server replays the log on its own copy of the round with its own seed, so a result is never taken on trust. Moves it already has are skipped, so sending the same log twice is safe. A move that does not fit the round, or a round that has already been solved, lost on strikes or abandoned, is rejected with `409 CONFLICT`; a move dated more than 30 seconds in the future is rejected with `INVALID_INPUT`. If the server had already ended the round because its timer ran out, the moves made before the deadline are replayed and the result row is updated.

If the round ends while the phone is still offline, the phone shows the result on screen: player, outcome, score, time, strikes, cleared modules, attempt number and the time the round ended. Booth staff can record it by hand from that screen. When the connection comes back, the phone sends the moves itself and the server result replaces the local one.

## Spectator and admin

`GET /api/spectator/sessions` lists waiting and playing rounds and `GET /api/spectator/sessions/:id` returns one. Both are public and read-only.

`POST /api/admin/login` with `{ password }` returns `{ token, expiresAtMs }`. Tokens last two hours. After five wrong passwords from one address within 15 minutes, login answers `429`. `POST /api/admin/sessions/:id/reset` with the admin token marks a round as abandoned. Abandoned rounds don't produce a result.

Request bodies and socket messages are limited to 16 KB.

## Socket.IO

Every event takes an acknowledgement callback that receives `{ ok: true, ... }` or `{ ok: false, error, message }`.

| Client sends | Payload | Reply |
|---|---|---|
| `session:join` | `{ sessionId, token }` | `{ session }`; also used after a reconnect |
| `session:start` | `{ sessionId }` | `{ session, events }` |
| `module:action` | `{ sessionId, actionId, moduleId, revision, payload }` | same as the REST action response |
| `spectator:join` | `{ sessionId }`, or nothing for all rounds | `{ session }` or `{ sessions }` |
| `spectator:leave` | `{ sessionId }`, or nothing | `{}` |

A socket must `session:join` with the player token before it can start or act. The server then pushes these events to the player and to spectators of that round, and to spectators who joined without a `sessionId`. Each event carries `sessionId`:

- `game:snapshot` with `session` after every change
- `game:started`
- `module:action` with `moduleId` and `hit`
- `module:solved` with `moduleId`
- `game:strike` with `strikes`
- `game:finished` with `status`, `reason` and `scoreMs`
