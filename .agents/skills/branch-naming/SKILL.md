---
name: branch-naming
description: Guidelines for naming Git branches using conventional category prefixes (feature/, bugfix/, hotfix/, refactor/, docs/, test/, chore/, release/) and lowercase kebab-case descriptions. Use whenever creating, renaming, or suggesting Git branches.
---

# Branch Naming

Follow these rules whenever creating, renaming, or suggesting a Git branch.

## Format

```text
<prefix>/<short-description>
```

When the branch corresponds to a task or issue ID, include it in lowercase at the start of the description:

```text
<prefix>/<task-id>-<short-description>
```

## Standard Prefixes

| Prefix | Purpose | Example |
|---|---|---|
| `feature/` | Adding new functionality or features | `feature/bomb-timer-hud` |
| `bugfix/` (or `fix/`) | Fixing a bug found during development | `bugfix/wire-cut-double-strike` |
| `hotfix/` | Urgent fixes applied directly to production | `hotfix/session-crash` |
| `refactor/` | Code restructuring without changing behavior | `refactor/timer-state-machine` |
| `docs/` | Documentation updates only | `docs/api-endpoints` |
| `test/` | Adding or updating tests | `test/wire-module-solver` |
| `chore/` | Maintenance, dependencies, or build tasks | `chore/upgrade-node-version` |
| `release/` | Preparing a new production release | `release/v1.0.0` |

## Naming Rules

1. **Lowercase kebab-case only**:
   - Use lowercase ASCII letters, digits, and hyphens (`-`) to separate words.
   - Do not use uppercase letters, spaces, underscores (`_`), or special characters (except `.` for version numbers in `release/` branches).
2. **Single slash after the prefix**:
   - Use exactly one `/` separating the prefix from the description (e.g., `feature/user-auth`, not `feature/auth/login`).
3. **Short and descriptive**:
   - Keep descriptions concise (typically 2–5 words) and in clear English.
   - Describe what the branch changes, not who is working on it (avoid author names or vague labels like `wip`, `temp`, `misc`, or `stuff`).
4. **No leading, trailing, or consecutive hyphens**:
   - Write `bugfix/login-timeout`, never `bugfix/-login--timeout-`.
5. **Never work directly on `main`**:
   - Always create a properly named branch from an up-to-date `main` before starting work.

## Examples

### Good

- `feature/user-authentication`
- `feature/f02-bomb-timer`
- `bugfix/login-timeout-error`
- `fix/double-strike-race`
- `hotfix/payment-crash`
- `refactor/database-pooling`
- `docs/api-endpoints`
- `test/checkout-flow`
- `chore/upgrade-node-version`
- `release/v2.1.0`

### Bad

- `UserAuth` (missing prefix, uppercase)
- `feature/fix_login_bug` (wrong prefix for a bug fix, underscores instead of hyphens)
- `fix/stuff` (too vague)
- `feature/john-wip` (uses author name and vague `wip`)
- `feature/add-new-leaderboard-screen-and-refactor-all-styles` (too long, mixes unrelated changes)
