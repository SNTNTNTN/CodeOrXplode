# Mobile player flow

Start at `/`. Use `/play` to enter a nickname and choose Solo or Duo. Join a Duo session through `/join` or `/join/:code`. The lobby at `/lobby/:sessionId` shows participants, the Duo join code, and readiness. The Solo player or Defuser can start when everyone is ready. Starting takes the player to `/game`, where engine integration belongs to F04.

F02 uses the in-memory mock in `apps/web/src/game/session/active-session-adapter.ts`. Duo can simulate a partner, and an unknown valid join code can create a mock room for the join flow. These sessions are local to the running app and are lost on refresh. To connect the backend, implement the frontend `SessionAdapter` against the [sessions API](sessions-api.md) and supply it through the existing adapter provider.

## Module container

Import `ModuleContainer` from `@codeorxplode/ui`. Put the Canvas or SVG in `children` and sliders or action buttons in `controls`. Use `stageAspectRatio` for a fixed-ratio stage, and `title`, `status` or `label` for module identification and feedback. Direct stage media is constrained to the stage width. Buttons and range controls provide 44 px touch sizing.

`disabled` dims the stage and controls and suppresses pointer interaction. Set the native `disabled` state on interactive children when they must also reject keyboard input. The module and engine remain responsible for accepting or rejecting game actions.

Run `npm run test -w @codeorxplode/web` and `npm run test -w @codeorxplode/ui` to exercise navigation, readiness, the mock adapter and the container.
