---
name: docs-writing
description: Guidelines for writing clear, concise, human-readable documentation in the docs/ folder for completed work, avoiding unnecessary headers, tables, and boilerplate. Use whenever documenting features, modules, APIs, architecture, or changes in docs/.
---

# Writing Documentation

Document completed work in the `docs/` folder so teammates can quickly understand what was built and how to use it.

## Where to Write

- Put documentation in `docs/` using clear lowercase kebab-case filenames (for example, `docs/game-loop.md` or `docs/offline-sync.md`).
- Update an existing file (such as `docs/contracts.md`) when your work extends something already documented instead of creating a duplicate page.
- Respect folder ownership in `AGENTS.md` (for example, `docs/demo/` is owned by Member 4).

## Writing Style

1. **Human-readable first**: Write in plain, natural English as if explaining the change directly to a teammate. Avoid corporate filler, AI-sounding boilerplate, and vague summaries.
2. **Concise**: Cover only what matters—what the feature/module does, where the main code lives, how to use or run it, and any important edge cases or constraints. Do not narrate code line by line.
3. **Keep formatting light**:
   - Do not over-structure with excessive headers, deep subheading trees, callout boxes, or giant tables.
   - Prefer short, clear paragraphs.
   - Use headings, bullet lists, or tables **only when they genuinely improve readability** (for example, a short list of commands, env vars, or API routes).
4. **Stay accurate to the code**:
   - Reference real file paths, symbol names, endpoints, and commands from the repository.
   - Remove or update outdated statements when modifying existing docs.
   - Keep code snippets short and free of explanatory comments.

## Example

### Good

```markdown
# Bomb Timer

The countdown timer runs in `packages/game-engine/src/timer.ts` and tracks remaining time in milliseconds based on elapsed ticks rather than wall-clock intervals.

Start a timer by calling `createTimer(durationMs)` and advance it on each game tick with `tickTimer(state, deltaMs)`. When remaining time hits `0`, the timer sets `expired: true` and stops decrementing.

Strikes speed up the countdown by applying a multiplier (`1.0` at 0 strikes, `1.25` at 1 strike, `1.5` at 2 strikes). The multiplier is applied inside `tickTimer` so callers always pass raw `deltaMs`.
```

### Bad

- Splitting a 10-line feature into 8 sections (`Overview`, `Motivation`, `Architecture`, `Components`, `Data Flow`, `API Reference`, `Edge Cases`, `Future Work`) with empty or repetitive text.
- Turning every 2–3 items into a wide Markdown table when a single sentence or short bullet list reads better.
- Repeating every function signature and line of code verbatim instead of explaining how the pieces fit together.
