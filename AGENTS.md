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
8. Write self-documenting code with no explanatory comments, JSDoc blocks, or `TODO`s; only strictly required tooling directives are allowed (see `.agents/skills/no-code-comments`).

## TypeScript naming conventions

| Construct | Convention | Example |
|---|---|---|
| Variables & parameters | `camelCase` | `const userProfile = ...` |
| Functions & methods | `camelCase` | `function getUserData() {}` |
| Global constants | `UPPER_SNAKE_CASE` | `const MAX_RETRIES = 3;` |
| Classes | `PascalCase` | `class DatabaseConnection {}` |
| Interfaces & type aliases | `PascalCase` | `interface UserProfile {}`, `type Status = 'ok' \| 'error'` |
| Enums & enum members | `PascalCase` | `enum HttpStatus { Ok = 200, NotFound = 404 }` |
| Generics | Single uppercase letter or `PascalCase` | `T`, `TData`, `TResponse` |
| React components (`.tsx` files & functions) | `PascalCase` | `AdminPage.tsx`, `function AdminPage() {}` |
| Files & directories (non-component) | `kebab-case` (or `camelCase` for hooks) | `user-service.ts`, `useAuth.ts`, `product-pool/` |

## Git workflow

- Work on feature branches, never directly on `main` (see `.agents/skills/branch-naming`).
- Use single-line conventional commits in English with no body and no AI attribution (see `.agents/skills/commit-style`).
- Pull request title starts with the task ID, e.g. `F01: monorepo skeleton`.
- After a blocking task is merged, update your branch:

```bash
git switch main
git pull --ff-only origin main
git switch <branch>
git merge main
```
