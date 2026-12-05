# CodeOrXplode

Monorepo (npm workspaces, TypeScript strict, Node 20).

| Workspace | Package | What |
|---|---|---|
| `apps/web` | `@codeorxplode/web` | React + Vite PWA (player, admin, leaderboard, spectator) |
| `apps/server` | `@codeorxplode/server` | Express + Socket.IO + better-sqlite3; serves `apps/web/dist` |
| `packages/shared` | `@codeorxplode/shared` | Shared TS types (team-wide agreement required to change) |
| `packages/ui` | `@codeorxplode/ui` | Shared React components |
| `packages/game-engine` | `@codeorxplode/game-engine` | Pure TS game engine (no React/DOM/network) |

## Commands

```bash
npm install
npm run dev     # server (http://localhost:3000) + web (http://localhost:5173)
npm run build   # shared -> game-engine -> ui -> server -> web
npm test        # vitest in every workspace
npm run lint    # tsc --noEmit type check in every workspace
```

`npm run lint` and the web typecheck rely on the built `.d.ts` of the internal packages, so run `npm run build` once after a fresh install.

See [AGENTS.md](./AGENTS.md) for folder ownership and working rules, and [docs/contracts.md](./docs/contracts.md) for shared contracts.
