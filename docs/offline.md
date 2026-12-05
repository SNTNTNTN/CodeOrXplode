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
