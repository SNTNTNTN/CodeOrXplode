# CodeOrXplode

A booth game for the JetBrains BoothBait hackathon. A stylized device is about to fail, and players have a few minutes to stabilize it by solving short mini-games on its faces before the timer runs out. Visitors join by scanning a QR code at the booth, play on their own phone and land on a shared leaderboard. Every puzzle is built around programming knowledge and JetBrains tools: IDE inspections, keyboard shortcuts, product logos and reading code output.

Rounds are short (about three minutes), use a fresh random seed each time and draw a random set of modules, so a second round never looks like the first.

## Getting started

Requires **Node 20 LTS** (see [`.nvmrc`](./.nvmrc); `better-sqlite3` compiles native bindings against Node 20).

```bash
npm ci
npm start
```

`npm start` builds every workspace (`shared`, `game-engine`, `ui`, `server`, `web`) and starts `apps/server` on port `3000`. It serves the built PWA, API, Socket.IO and `/health` from one process and prints both `http://localhost:3000` and your LAN address `http://<lan-ip>:3000` (with `/admin`, `/leaderboard` and `/spectator` on the same port).

- Restart without rebuilding: `npm run start -w @codeorxplode/server`
- Development mode with hot reload (server on `3000`, Vite on `5173`): `npm run dev`
- Type check and tests across all workspaces: `npm run lint` and `npm test` (run `npm run build` once first so internal `.d.ts` files exist)

For `.env` settings (`ADMIN_PASSWORD`, `PORT`, `TLS_CERT`/`TLS_KEY`), SQLite backups and running the booth on LAN/hotspot, see [deployment/README.md](./deployment/README.md) and [deployment/operator-guide.md](./deployment/operator-guide.md).

## Architecture

The repository is an npm workspaces monorepo written in strict TypeScript. One Node server owns the game state, and every screen is a route of a single React PWA.

```mermaid
flowchart TB
  subgraph clients["apps/web · React PWA"]
    direction LR
    player["📱 Player phone<br/>/play · /game · /result"]
    display["🖥️ Booth display<br/>/leaderboard · /spectator"]
    admin["🛠️ Booth staff<br/>/admin"]
  end

  subgraph local["On the phone"]
    direction LR
    sw["Service worker<br/>offline cache"]
    idb[("IndexedDB<br/>local rounds, queued moves")]
  end

  subgraph server["apps/server · Express + Socket.IO"]
    direction LR
    sessions["Sessions<br/>authoritative rounds"]
    booth["Events · Rewards<br/>Leaderboard · Stats"]
  end

  engine{{"packages/game-engine<br/>pure TypeScript rules, seeded PRNG, scoring"}}
  db[("SQLite<br/>better-sqlite3")]

  player -- "REST: moves" --> sessions
  sessions -- "Socket.IO: live state" --> display
  admin -- "REST: settings, rewards" --> booth
  player -.-> sw
  player -.-> idb
  sessions --> db
  booth --> db
  sessions --- engine
  player -. "offline play" .-> engine
```

The server is authoritative. It creates each session, generates the modules from a server-side seed, validates every move with the game engine, enforces the deadline and computes the score. The phone only sends intents (`actionId`, `moduleId`, `revision`, `payload`) and renders the state it gets back. Spectator and leaderboard screens receive live updates over Socket.IO.

The game engine is pure TypeScript with no React, DOM or network code, so the server and the browser run exactly the same rules. That is what makes offline play possible: if the connection drops mid-round, the phone rebuilds the round from the last session view and keeps playing locally with the same engine. When the connection comes back, it sends the logged moves, and the server replays them on its own copy before accepting the result. If the round ends while the phone is still offline, the result is shown on screen so staff can record it.

Each event (a booth day or session) has its own settings: difficulty, round duration, strikes, strike penalty, active modules and module count. Results, rewards and statistics are scoped to the event. A player's rounds are numbered as attempts within an event, and only the first attempt counts for rewards and the leaderboard.

## Tech stack

| Area | Technology |
|---|---|
| Language | TypeScript 5.7 (strict), Node 20+ |
| Web | React 18, React Router 7, Vite 5, `vite-plugin-pwa` (service worker, offline cache), IndexedDB for local rounds |
| 3D device | Custom WebGL renderer in `apps/web/src/scene`, with a 2D fallback when WebGL is unavailable |
| Server | Express 4, Socket.IO 4, better-sqlite3 (WAL, SQL migrations in `apps/server/migrations`) |
| Tests | Vitest |
| Tooling | npm workspaces, JetBrains IDEs and JetBrains Air for parallel coding-agent work |

## Repository layout

| Path | What lives there |
|---|---|
| `apps/web` | The PWA: player flow (`src/game`, `src/routes`), device scene (`src/scene`), module UIs (`src/modules`), manual (`src/manual`), offline layer (`src/offline`), admin, leaderboard and spectator screens |
| `apps/server` | REST API, Socket.IO handlers, sessions, events, rewards, leaderboard, offline tickets and database backups |
| `packages/game-engine` | Round reducer, seeded PRNG, scoring and the rules of every module in `modules/` |
| `packages/shared` | Types shared across the whole repo; changes need agreement from the whole team |
| `packages/ui` | Shared React components |
| `docs` | Feature and API documentation |
| `deployment` | Booth setup, operator guide and QA results |
| `project_plan` | Task lists per team member |

The current modules are `code-output`, `function-shooter`, `hold-button`, `ide-inspection`, `ide-keypad`, `letter-lock`, `product-pool`, `tech-questions`, `whack-an-ide` and `wires`. Each one is a folder in `packages/game-engine/modules` with its generator and rules, plus a matching UI in `apps/web/src/modules` and a manual page.

## How we work

The game was built by a team of three. The work is split into four ownership areas, and every folder belongs to one of them:

```mermaid
flowchart LR
  team(["👥 Team of three"])
  fe["🎨 Frontend<br/>game, scene, routes, manual, ui"]
  en["⚙️ Engine<br/>game-engine, modules"]
  be["🗄️ Backend<br/>server, offline, deployment"]
  bo["🏁 Booth<br/>admin, leaderboard, spectator, demo"]
  shared(["packages/shared<br/>whole-team agreement"])
  team --> fe & en & be & bo
  fe & en & be & bo --- shared
```

The ownership table and the rules for humans and AI agents are in [AGENTS.md](./AGENTS.md). In short:

- Every task gets its own feature branch, and usually its own git worktree. That way several coding agents in JetBrains Air can work on independent tasks in parallel without stepping on each other's checkout.
- Agents read the affected code first, propose a plan before changing anything and stay inside the folders their task owns. A human reviews every change before it is committed.
- Commits are single-line conventional commits in English. Pull request titles start with the task ID, for example `G21: offline result screen and first-attempt rewards`.
- After a blocking task is merged, the dependent branch merges the latest `main` before continuing.
- Code is self-documenting: no explanatory comments, JSDoc or TODOs.

## Further reading

- [docs/project-context.md](./docs/project-context.md) — product vision, player journey and judging criteria
- [docs/project-decisions.md](./docs/project-decisions.md) — agreed direction and open questions
- [docs/contracts.md](./docs/contracts.md) — shared interfaces between workspaces
- [docs/sessions-api.md](./docs/sessions-api.md) — rounds, offline continuation, attempts and Socket.IO events
- [docs/booth-api.md](./docs/booth-api.md) — events, rewards, leaderboard and admin API
- [docs/offline.md](./docs/offline.md) — PWA caching, local rounds and reconnecting
- [docs/mobile-player-flow.md](./docs/mobile-player-flow.md) — the player screens on a phone
- [deployment/operator-guide.md](./deployment/operator-guide.md) — running the booth
