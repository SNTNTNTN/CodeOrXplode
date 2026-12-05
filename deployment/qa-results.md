# B06 network and restart QA results

Recorded on 2026-12-05 with `npm run qa -w @codeorxplode/server` on the development laptop (Linux x64, Node 20, one Wi-Fi interface on a home router). All clients were Node processes on the same laptop talking to the server over real HTTP and WebSocket connections. No phones were involved in this run.

| Scenario | Result |
|---|---|
| 20 concurrent sessions over Socket.IO | 20/20 solved, 20 result rows, spectator got all 20 `game:finished`, action round trip p50 12 ms, p95 15 ms |
| 50 concurrent sessions (`QA_SESSIONS=50`) | 50/50 solved, p50 9 ms, p95 13 ms |
| Duplicate and stale actions | same `actionId` sent 3 times over socket and REST: 1 accepted, 2 `DUPLICATE_ACTION`, 1 stored row; old revision gets `STALE_REVISION` |
| Reconnect | new socket after disconnect gets the same deadline and keeps playing; actions without `session:join` and joins with a wrong token are rejected |
| Concurrent reward claims | 20 parallel claims on stock 5: 5 issued, 15 `REWARD_UNAVAILABLE`, stock 0, never negative; repeat claims return the same claim; second session of the same participant gets `DUPLICATE_CLAIM` |
| Duplicate offline QR | tampered payload is `rejected`, never auto-approved; second scan is `duplicate`; forged token gets 401; no extra rows |
| Payload limits | 20 KB REST body gets 413; 20 KB socket message closes that socket; server stays healthy |
| LAN and offline assets | `/health` reachable on the LAN address; the web build references no external URLs |
| Backup and restore | online backup during play restores with identical result and claim counts |
| Restart | 22 results and 5 claims before and after; running round keeps its deadline; waiting round stays waiting; round whose deadline passed while the server was down ends `failed`/`expired` with a result on start |
| Deadline timeout | round ends at its deadline with no requests, spectator gets `game:finished`, late action gets `ROUND_NOT_ACTIVE` |

Errors: none. No confirmed result or claim was lost, and no reward was issued twice.

I also checked the real start path by hand: automatic backups every second with `BACKUP_KEEP=3` kept exactly three files, Ctrl+C wrote a final `-shutdown` backup, `restore` refused while the server was up, restored the newest backup after shutdown, and saved the previous database as `-before-restore`.

## Still to do on real devices

These need people and hardware, so the harness can't cover them. Fill in the table at the booth rehearsal.

- WAN cable unplugged on the booth router while phones play over its Wi-Fi
- Total disconnect: phone in airplane mode mid-round, then back (offline PWA, see `docs/offline.md`)
- Phone screen lock and unlock during a round
- Laptop restart in the middle of several rounds
- 20 real phones at the same time over the booth hotspot
- Admin claim confirmation and CSV export in the admin screen. The screen still uses the mock adapter until A05 is wired to `docs/booth-api.md`.

| Date | Devices (model, OS, browser) | Network | Sessions | Errors | Results lost / duplicate rewards |
|---|---|---|---|---|---|
| | | | | | |
