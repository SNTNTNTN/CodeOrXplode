# Tech Questions handoff for Backend (Member 3)

The engine and web sides are done. Nothing in `apps/server` was changed.

## What the server needs

Add `'tech-questions'` to `PLAYABLE_MODULE_IDS` in `apps/server/src/sessions/service.ts`. That is the only change needed for online rounds. The module already goes through the generic engine, so `generateLayout` can place it, `engine.generate` creates it, and `POST /api/sessions/:sessionId/actions` with `payload: { questionId, optionId }` resolves answers:

- A correct answer is accepted as a hit. The session view's `publicState` for the module then holds the next question.
- A wrong answer is accepted with a strike, and `publicState` keeps the same question.
- A malformed payload, an unknown option or a question that is no longer current is rejected as `INVALID_ACTION` with no strike.
- An answer after the module is solved is rejected as `MODULE_ALREADY_SOLVED`.

`publicState` is `toClientView(module)`: `questionCount`, `currentIndex`, `solved`, `question` (`id`, `category`, `text`, optional `code`, `options`) and optional `lastExplanation`. The answers stay in the instance's `solution`, which `getPublicState` already strips.

## If you want the dedicated routes from the spec

The spec asks for a create route that returns the client view and `POST answer { questionId, optionId }` returning `{ correct, solved, strike, next }`, with `400` for an invalid payload and `409` for a solved module. The session action route answers `200` with `accepted: false` and a `rejectionReason` instead. Either keep that, or map the reasons in the action handler or a dedicated route using the helpers:

```ts
import { checkAnswer, toClientView, validateAnswer } from '@codeorxplode/game-engine/tech-questions';
```

1. Call `validateAnswer(module, body)`. Respond `409` for `already-solved`. Respond `400` for `invalid-payload`, `unknown-option` and `stale-question`, with the code in `error`.
2. Otherwise call `checkAnswer(module, body.questionId, body.optionId)`, store `result.module`, and respond `{ correct, solved, strike: !correct, next: toClientView(result.module) }`. `next.question` is `null` once solved.

`module` is the full `TechQuestionsModule` from the instance's `solution` with `currentIndex` taken from its `publicState`, as `definition.ts` does. `QUESTION_BANK` is validated when the engine loads, so the server fails at startup if someone breaks `questions.json`.

## Route tests still missing on the server

- A new session that draws the module returns a `publicState` with one question, four options and no `answerId` or `answers`. The session view, spectator view and socket events never contain `solution`.
- A wrong answer adds one strike and the same `question.id` comes back.
- Three correct answers in a row solve the module, with `currentIndex` going 1, 2, 3 and `question: null` at the end.
- A payload without `questionId` or `optionId`, or with non-string values, is rejected (or returns `400`) with no strike.
- An answer to an earlier question after advancing, and an unknown `optionId`, are rejected (or return `400`) with no strike.
- An answer after the module is solved is rejected as `MODULE_ALREADY_SOLVED` (or returns `409`).
- A duplicate `actionId` and a stale `revision` are rejected without changing the question.
- Another player's token returns `401`.
