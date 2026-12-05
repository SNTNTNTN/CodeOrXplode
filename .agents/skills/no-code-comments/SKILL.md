---
name: no-code-comments
description: Enforces writing clean, self-documenting code with no explanatory comments, JSDoc blocks, TODOs, or commented-out code, allowing only required tooling directives. Use whenever writing, editing, generating, or refactoring code in any language.
---

# No Code Comments

Write clean, self-documenting code only. Do not write comments in code.

## Rules

1. **No explanatory comments**:
   - Do not add inline comments (`// ...`), block comments (`/* ... */`), JSX comments (`{/* ... */}`), HTML comments (`<!-- ... -->`), or shell/YAML comments (`# ...`) to explain what code does or why it exists.
   - Do not add JSDoc / TSDoc docblocks (`/** ... */`).
   - Do not add section headers or divider comments (e.g., `// --- Helpers ---`).
   - Do not add `TODO`, `FIXME`, or `NOTE` comments.
   - Do not leave commented-out code behind; delete unused code instead.
2. **Self-documenting code instead of comments**:
   - Use clear, descriptive names for variables, functions, types, and files so the code reads clearly on its own.
   - Extract small, well-named helper functions when logic would otherwise feel tempted to need an explanation.
3. **Allowed exception — required tooling directives**:
   - Comments required by compilers, linters, formatters, or test/coverage tools are allowed **only when strictly necessary** (e.g., `// @ts-expect-error`, `// eslint-disable-next-line ...`, `// prettier-ignore`, `/* v8 ignore next */`, `/// <reference ... />`).
   - Never add a tooling directive if the underlying issue can be fixed cleanly in code.
4. **Editing existing files**:
   - Never add new comments when modifying existing files.
   - Leave unrelated pre-existing comments outside your diff untouched unless asked to clean them up.

## Examples

### Good

```ts
export function calculateRemainingTimeMs(startedAtMs: number, durationMs: number, nowMs: number): number {
  const elapsedMs = nowMs - startedAtMs;
  return Math.max(0, durationMs - elapsedMs);
}
```

```ts
// @ts-expect-error verifying invalid runtime input handling
handleWireCut(null);
```

### Bad

```ts
// Calculate the remaining time on the bomb timer
export function calculateRemainingTimeMs(startedAtMs: number, durationMs: number, nowMs: number): number {
  // Subtract start time from current time
  const elapsedMs = nowMs - startedAtMs;
  // Clamp to zero so the timer never goes negative
  return Math.max(0, durationMs - elapsedMs);
}
```
