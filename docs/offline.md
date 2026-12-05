# Offline mode

The web app is a PWA. `vite-plugin-pwa` in `apps/web/vite.config.ts` generates `sw.js` at build time and registers it through `registerSW.js`, which is injected into `index.html`. The service worker precaches the whole build: the app shell, scripts, styles, fonts, images, 3D models (`glb`, `gltf`, `bin`, `ktx2`), manual files and module assets, up to 20 MB per file. Navigation requests fall back to the cached `index.html`, except `/api`, `/socket.io` and `/health`, which always go to the server.

A device has to load the app once over the network before it can work offline. A brand new phone can't open the PWA in airplane mode. The intended booth setup is the local server on the booth Wi-Fi or hotspot: if only the internet drops, phones still reach the LAN server and play online as usual.

Call `getOfflineReadiness()` before a round to check the device. It returns `ready` once the service worker controls the page and the precache exists, `installing` before that, `insecure-context` when the page isn't served over HTTPS or from `localhost`, and `unsupported` when the browser has no service worker. `requestPersistentStorage()` asks the browser not to evict the cache and IndexedDB.

## Local rounds

The code lives in `apps/web/src/offline`. An offline round runs on the same `@codeorxplode/game-engine` build as the server. `createOfflineRound({ sessionId, seed, difficulty })` picks modules with `generateLayout` and generates them with `generate`, the same way `apps/server/src/sessions/service.ts` does. `startOfflineRound`, `applyOfflineMove` and `syncOfflineClock` wrap the engine's `reduceRound`. Every accepted move is added to `actionLog` with its `actionId`, revision and timestamp, which B04 will use for the QR replay.

The round stores an absolute `deadline` in Unix milliseconds, so the timer never pauses. After a refresh, `resumeActiveOfflineRound(storage, Date.now())` loads the round and ticks it to the current time. If the deadline passed while the page was closed, the round comes back as `failed` with reason `expired`. A round saved by a different engine version throws `OfflineEngineVersionError` instead of being resumed with different rules.

`openOfflineStorage()` opens the `codeorxplode-offline` IndexedDB database with three stores: `rounds` (snapshot, settings, deadline, action log), `pendingActions` (online moves waiting for a connection) and `config` (key/value, including the active round id).

## Reconnecting

During an online round, a move made while the socket is down goes into `pendingActions` with a fresh `actionId`, and the same `actionId` is ignored if queued twice. On reconnect, `reconcilePendingActions(storage, transport, sessionId)` fetches the session, then sends each pending move in order at the server's current revision. `DUPLICATE_ACTION` counts as already done, `STALE_REVISION` is retried once with the revision from the response, and any other rejection drops the move. Once the server reports the round as finished, the remaining moves are dropped. A network error stops the sync and leaves the unsent moves queued for the next attempt. The transport is passed in, so it works with REST or Socket.IO.

## HTTPS

Service workers need a secure context, so the precache and offline start only work there. `http://localhost` counts as secure, but `http://192.168.x.x` on the booth LAN does not, and there the service worker never installs. The options are serving the booth server over HTTPS with a certificate the phones trust, or accepting that phones on plain-HTTP LAN play online only. This has not been tested on real Android or iOS devices yet, so check it before the demo.

## Offline results and QR import

A fully offline round needs a ticket taken while the phone is still online, for example during preload. `requestOfflineTicket({ nickname, moduleId })` calls `POST /api/offline/tickets` and returns `sessionId`, `seed`, `token`, `engineVersion`, `moduleId` and the frozen round `settings`. Store it with `saveOfflineTicket`. The server picks the seed, so a player can't shop for an easy puzzle, and keeps only a hash of the token. Tickets exist for the two replayable modules, `function-shooter` (default) and `product-pool`, because the G07 replay covers one-module rounds.

The offline game plays the round with `createFunctionShooterRound` or `createProductPoolRound` using the ticket's seed, session ID and settings, and records the round start and each accepted move as `{ revision, at, payload }`. When the round ends, `createOfflineResultExport(ticket, recording)` runs the G07 replay on the phone to build the claimed result, then encodes a compact payload:

```json
["cxr",1,"<sessionId>","<token>","1.0.0",1796500566880,null,["solved",9000,1,24000],[[4000,0,{"type":"quadratic","params":{"a":0,"p":4.5,"q":5.5}}],[9000,1,{"type":"quadratic","params":{"a":-0.25,"p":4.5,"q":5.5}}]]]
```

The fields are tag, payload version, session, token, engine version, round start, optional end offset, claim (`status`, elapsed ms, strikes, score ms) and the moves as `[atMs, revision, payload]`. Seed, module and settings stay on the server. Save the export with `saveOfflineResult` so it survives a refresh until staff confirm it, and render it with `OfflineResultExportView`.

Payloads up to `MAX_QR_PAYLOAD_BYTES` (1000 bytes) are shown as a QR code, drawn with `uqr` at error correction level L. Above that, the view hides the QR and offers copy and download, and staff paste the text into the same import. A Function Shooter round is about 280 bytes (QR version 12). Product Pool costs about 37 bytes per shot, so roughly 25 shots fit in a QR code and longer rounds fall back to text. Anything over 12,000 characters is refused by both sides. Check on booth phones that a version 20 or higher code still scans from a phone screen, and lower the limit if it doesn't.

Staff import with `POST /api/admin/offline-results/import` and `{ payload }`, using the admin token. The server rejects payloads that are oversized or malformed (`413`/`400`), whose session has no ticket (`404`) or whose token is wrong (`401`). A second scan of the same session returns the stored record with status `duplicate`. Otherwise the server replays the moves with the ticket's seed and settings and stores the import with every problem found in `validationErrors`: engine mismatch, a start before the ticket was issued or an end in the future (5 minutes of clock skew allowed), an unfinished round, a move the engine refuses, or a claimed status, time, strikes or score that differs from the replay. A clean import is `pending` and any error makes it `rejected`. Nothing is approved automatically, because offline time can't be proven.

`GET /api/admin/offline-results` lists imports with the claim next to the `replayed` outcome. `POST /api/admin/offline-results/:id/approve` writes the session and a `results` row with `source = 'offline'`, using the replayed score rather than the claimed one, so approving a tampered claim can't inflate it. Staff can approve a `rejected` import if its replay reached a finished round. `POST /api/admin/offline-results/:id/reject` with `{ reason }` rejects it. An approved result can't be approved twice or rejected afterwards.

The code is in `apps/web/src/offline` (`offline-ticket.ts`, `result-payload.ts`, `result-qr.ts`, `OfflineResultExportView.tsx`) and `apps/server/src/results`, with the tables in `apps/server/migrations/003_offline_results.sql`. Approved results aren't linked to an event yet (`eventId` is `null`).

## Game screen

`/game` decides how to play when it loads. It first resumes the active online round or the active offline round from IndexedDB. A new round from the lobby creates an online session through `POST /api/sessions`. While online, the game requests an offline ticket in the background if the phone has none, for the module in the `offlineModule` query parameter (`function-shooter` or `product-pool`) or the server default. If the server can't be reached, the game starts a ticket round with the saved ticket. Without a ticket it starts a practice round that isn't recorded. `/game?seed=<seed>` always starts or resumes a practice round with that seed.

During an online round, every move goes into `pendingActions` with a new `actionId` before it is sent through `reconcilePendingActions`. The module waits for the confirmed outcome. When the connection drops, the status line shows the number of moves waiting to sync, and the queue is retried on the `online` event and every few seconds with the same `actionId`. The last confirmed session is stored, so a refresh restores the state and the original deadline even without a connection. When a ticket round ends, the result screen shows `OfflineResultExportView` and a note that the result is waiting for import and approval.
