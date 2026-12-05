# Running the booth server

This page is for developers. The step-by-step guide for whoever runs the booth is `deployment/operator-guide.md`.

One laptop runs everything: `npm start` builds every workspace and then starts `apps/server`, which serves the built web app from `apps/web/dist`, the API, Socket.IO and `/health` on one port. All assets are bundled locally, so the booth works without internet.

```bash
npm ci
npm start
```

On startup the server prints the database path, `http://localhost:3000` and one `http://<lan-ip>:3000` line per network interface. Phones on the same Wi-Fi or hotspot open that LAN address.

To restart without rebuilding, run `npm run start -w @codeorxplode/server`. During development, `npm run dev` runs the server with `tsx watch` next to the Vite dev server.

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Port to listen on |
| `HOST` | `0.0.0.0` | Interface to bind; `0.0.0.0` makes the server reachable from the LAN |
| `DB_PATH` | `apps/server/data/codeorxplode.db` | SQLite file; the folder is created if missing and is git-ignored |
| `TLS_CERT`, `TLS_KEY` | unset | Paths to a PEM certificate and key; when both are set the server uses HTTPS |
| `ADMIN_PASSWORD` | unset | Password for `POST /api/admin/login`; admin login is disabled while it is unset |
| `ADMIN_SECRET` | random per start | Key that signs admin tokens; set it so admin logins survive a server restart |
| `BACKUP_DIR` | `apps/server/data/backups` | Where database backups go |
| `BACKUP_INTERVAL_MS` | `300000` | Automatic backup interval; `0` turns the timer off (the shutdown backup still runs) |
| `BACKUP_KEEP` | `48` | How many backups to keep; older ones are deleted |

## Database

SQLite runs through `better-sqlite3` in WAL mode with foreign keys on. On every start `runMigrations` in `apps/server/src/database/index.ts` applies any `apps/server/migrations/NNN_name.sql` file not yet listed in the `schema_migrations` table, each inside its own transaction, so restarts are safe and a broken migration leaves nothing half-applied. Add schema changes as a new numbered file; never edit one that has already shipped to a booth laptop.

`sessions.session_id`, `actions.action_id`, `results.session_id` and `claims.session_id` are unique, so a replayed action or a second result or claim for the same session is rejected by the database. Use `withTransaction(db, fn)` for writes that touch more than one table, and `isUniqueConstraintError` to turn duplicates into an idempotent response.

To reset the event data, stop the server and delete the `apps/server/data/` folder. To start a new event while keeping history, use the event reset in the admin API instead (`docs/booth-api.md`).

## Backups

While the server runs it copies the database every five minutes and once more on shutdown (Ctrl+C), using SQLite's online backup, so a copy is always consistent even mid-round. Backups land in `BACKUP_DIR` as `codeorxplode-<time>.db`, and only the newest `BACKUP_KEEP` are kept. The code is in `apps/server/src/database/backup.ts`.

```bash
npm run backup -w @codeorxplode/server
npm run backup -w @codeorxplode/server -- --list
npm run restore -w @codeorxplode/server
npm run restore -w @codeorxplode/server -- path/to/file.db
```

`backup` works while the server is running. `restore` without a file takes the newest backup. It refuses to run while something answers on `PORT`, checks the file's integrity first, and saves the current database as `codeorxplode-<time>-before-restore.db`, which is never pruned automatically. All four commands read `DB_PATH`, `BACKUP_DIR` and `PORT` like the server, and need a build (`npm start` or `npm run build`) first.

## QA harness

`npm run qa -w @codeorxplode/server` starts real servers on temporary databases and drives them over HTTP and Socket.IO. It checks 20 concurrent rounds (`QA_SESSIONS=50` for more), duplicate and stale actions, reconnect, concurrent reward claims, duplicate offline QR imports, payload limits, LAN reachability and that the web build loads nothing from the internet, backup and restore, restarts with running rounds, and deadline expiry. It prints PASS or FAIL per scenario and writes a JSON report to `apps/server/data/qa-reports/`. It does not touch the booth database. Run `npm run build` first so the web build check has something to look at. Results from the last recorded run are in `deployment/qa-results.md`.

`GET /health` returns `{ "status": "ok", "db": "ok", "uptimeMs": 1234 }`, or status `503` with `"error"` if the database can't be queried.

## LAN and hotspot

- The laptop and phones must be on the same network. Many venue and guest Wi-Fi networks block traffic between clients ("client isolation"), so phones can't reach the laptop even though both are online. A phone or laptop hotspot avoids this.
- Allow incoming connections on the port in the laptop firewall (`sudo ufw allow 3000/tcp` on Ubuntu; macOS asks on first start).
- The LAN IP can change when you switch networks. Check the startup output and regenerate any QR codes that point to it.

## HTTPS limitations

Over plain HTTP, browsers treat `localhost` as secure but not a LAN address like `http://192.168.1.20:3000`. On phones this means the service worker doesn't register (no offline PWA, no install prompt) and camera access for QR scanning is blocked.

To get HTTPS on the LAN, create a certificate for the laptop's IP with [mkcert](https://github.com/FiloSottile/mkcert) and start with `TLS_CERT`/`TLS_KEY`:

```bash
mkcert -install
mkcert -cert-file deployment/certs/booth.pem -key-file deployment/certs/booth-key.pem 192.168.1.20 localhost
TLS_CERT=deployment/certs/booth.pem TLS_KEY=deployment/certs/booth-key.pem npm start
```

Phones only trust this certificate after the mkcert root CA (`mkcert -CAROOT`) is installed on them: on iOS through a profile plus enabling full trust under Settings › General › About › Certificate Trust Settings, on Android under Security › Encryption & credentials. Without that, the phone shows a certificate warning, and even after the visitor clicks through it, service workers stay disabled. For visitors' own phones that's not practical, so plan for HTTP with no offline mode on visitor devices and use HTTPS with a trusted CA on booth-owned devices. Never commit the key; keep certificates outside git or in a git-ignored folder.

## Phone checklist

This has to be checked by hand on real devices before the event:

- [ ] Android Chrome and iOS Safari load `http://<lan-ip>:3000` over the booth hotspot
- [ ] `/health` returns `ok` from a phone
- [ ] Socket.IO stays connected while the phone screen locks and unlocks
- [ ] Server restart: sessions and results are still there afterwards
- [ ] HTTPS with mkcert on a booth-owned phone: no warning, service worker registers
