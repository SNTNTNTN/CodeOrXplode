# Tech Questions

The module asks three multiple-choice questions in a row about keyboard shortcuts, regular expressions and short tech trivia. Each question has four answer buttons. A correct answer lights the next progress LED and shows the next question. A wrong answer costs one strike and the same question stays. The third correct answer solves the module and turns the status LED green.

## Adding questions

All questions live in `questions.json`. Anyone can add one by copying an existing entry and changing it:

```json
{
  "id": "tr-http-not-found",
  "category": "trivia",
  "difficulty": 1,
  "text": "Which HTTP status code means Not Found?",
  "options": [
    { "id": "a", "text": "200" },
    { "id": "b", "text": "301" },
    { "id": "c", "text": "404" },
    { "id": "d", "text": "500" }
  ],
  "answerId": "c",
  "explanation": "4xx codes are client errors, and 404 means the resource does not exist."
}
```

- `id` must be unique across the file. The prefixes `sc-`, `rx-` and `tr-` keep categories easy to scan.
- `category` is `shortcut`, `regex` or `trivia`. `difficulty` is 1, 2 or 3.
- Every question has exactly four options, and `answerId` must be one of their ids. The game shuffles the order, so the right answer can sit anywhere in the file.
- `code` is optional and is shown in monospace under the question, for example the regex to test. In regex questions with `code`, the answers are shown in quotes so leading spaces stay visible.
- `explanation` is optional and is shown after the question is answered correctly.
- Shortcut options can add `textMac` with the macOS variant. Players on Apple devices see it, and everyone else sees `text`.
- Inside JSON a backslash is written twice, so the regex `^\d{3}$` becomes `"^\\d{3}$"`.

Run `npm test -w @codeorxplode/game-engine` after editing. `validateBank` lists every problem with the question number and id. The engine runs the same check when it loads, so a broken file stops the app from starting rather than producing an unanswerable module.

## Engine

`rules.ts` holds the pure functions. `generateTechQuestions(seed, bank, config)` draws `questionsPerModule` distinct questions (3 by default) and shuffles each question's options with the seeded PRNG, so the same seed always gives the same module. `toClientView` returns only the current question, the progress and the explanation of the previous question, never `answerId` or `answers`. `validateAnswer` returns `ok`, `invalid-payload`, `already-solved`, `stale-question` or `unknown-option`, and `checkAnswer` returns `{ correct, solved, module }` for a valid answer.

In a round, `definition.ts` keeps the generated module in the private `solution` and the client view in `publicState`. The payload is `{ questionId, optionId }`. A wrong answer is a strike, a correct answer is a hit that advances the view, and an invalid answer is rejected with no strike. `difficulty` is stored but does not affect which questions are drawn yet.

The module is registered in `DEFAULT_MODULE_DEFINITIONS`, the manual catalogue, the web `moduleRegistry` and `GAME_MODULE_IDS`. The server's `PLAYABLE_MODULE_IDS` does not include it yet, see `HANDOFF.md`.

Run `npm run dev` and open `/src/modules/tech-questions/playtest.html` on the Vite URL to play it alone. Add `?seed=example` to replay a specific module. The page logs the `onAnswer`, `onStrike` and `onSolved` callbacks under the module.
