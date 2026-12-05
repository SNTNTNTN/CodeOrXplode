# AGENTS.md

Rules for humans and AI agents working in this repository. Read this file before changing anything.

## Folder ownership

| Owner | Paths |
|---|---|
| Member 1 (Frontend) | `apps/web/src/game`, `apps/web/src/scene`, `apps/web/src/routes`, `apps/web/src/manual`, `packages/ui` |
| Member 2 (Engine) | `packages/game-engine`, `apps/web/src/modules` |
| Member 3 (Backend) | `apps/server`, `apps/web/src/offline`, `deployment` |
| Member 4 (Booth) | `apps/web/src/admin`, `apps/web/src/leaderboard`, `apps/web/src/spectator`, `docs/demo` |
| Whole team | `packages/shared` — may only be changed with agreement of the whole team |

Root config (`package.json`, `tsconfig.base.json`, CI, this file) affects everyone: treat changes there like changes to `packages/shared`.

## Agent rules

1. First read the existing code in the affected area and this `AGENTS.md`.
2. Give a plan before making changes.
3. Change only the scope you are allowed to (the task's folders, per the ownership table above).
4. Write tests for what you change (Vitest).
5. Return the diff, the commands you ran, and their results.
6. A human reviews the change before anything is committed.
7. `packages/game-engine` stays pure TypeScript: no imports of React, the DOM or networking (no `fetch`, sockets, `window`, `document`).

## Git workflow

- Work on feature branches, never directly on `main`.
- Pull request title starts with the task ID, e.g. `F01: monorepo skeleton`.
- After a blocking task is merged, update your branch:

```bash
git switch main
git pull --ff-only origin main
git switch <branch>
git merge main
```
