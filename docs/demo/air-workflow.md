# How We Used JetBrains Air

CodeOrXplode was built in about 18 hours by three people. Each of us ran coding agents in JetBrains Air, usually several at once. Agents did the implementation work. Humans split up the tasks, wrote the rules, reviewed every diff and decided what got merged.

## The setup

The work was split into four ownership areas: Frontend (`F`), Engine (`G`), Backend (`B`) and Booth (`A`). Each area has a task list in `project_plan/Member_*_tasks.md`. Every task there is written as a self-contained **Agent prompt**, with its allowed folders and the tasks it depends on. Starting a task meant pasting the shared rules, the kickoff prompt from `docs/project-context.md` and the task block into a new Air session.

Every task got its own feature branch and usually its own git worktree. That is what let several Air sessions run side by side: one agent could build a module in `packages/game-engine/modules` while another worked on the booth admin in `apps/web/src/admin`, each in its own checkout.

Agents followed the same rules as people, from `AGENTS.md`:

- Read the existing code first, then propose a plan before editing.
- Change only the folders the task owns. `packages/shared` needs whole-team agreement.
- Keep `packages/game-engine` pure TypeScript, with no React, DOM or networking.
- Report the diff, the commands that were run and their results.

Shared project skills in `.agents/skills` (`branch-naming`, `commit-style`, `no-code-comments`, `docs-writing`) kept branch names, commit messages, code style and docs consistent no matter which agent or person wrote them.

## Human review

Agents never committed, pushed or merged on their own. The task owner read the diff in the IDE, ran the build and tests, fixed or redirected the agent when it drifted, then committed and opened a pull request titled with the task ID (for example `G16: wires module`). When a blocking task was merged, dependent branches merged `main` before their agent continued.

## What it produced

59 pull requests were merged between 5 Dec 15:42 and 6 Dec 09:16 (UTC). Each one covers a single task or fix, and most titles start with the task ID from the task lists.

The parallel work shows up in the PR timeline. Between 22:32 and 00:38 UTC on the first night, all three of us merged 14 PRs (#24 to #37) touching different areas. Those included the booth admin API and spectator redesign (A06, A04), the letter lock, IDE keypad, hold button, code output and whack-an-ide modules (G08 to G14), and the restyle of function shooter and product pool (G04, G05).

Air also shows up in the game itself. One letter lock puzzle asks for "the JetBrains agentic development environment where several coding agents work on tasks side by side", and the answer is `AIR` (`packages/game-engine/modules/letter-lock/questions.ts`).

## Demo talk track

This is the last part of the live demo, after gameplay, offline import and admin settings. It takes about two minutes.

1. Open Air with two or three agent sessions running on different worktrees, for example an engine module and a UI change.
2. Show where a prompt comes from: a task block in `project_plan/`, then `AGENTS.md` and `.agents/skills`.
3. Let one agent show its plan and a diff that stays inside its folders.
4. Review that diff in the IDE, run the tests, and show the matching task-ID pull request on GitHub.
5. Show the merged PR list to make the parallel work visible, and end with the `AIR` letter lock puzzle.

## Evidence to keep

Only show real work. Before the demo, collect:

- Screenshots of Air with several sessions running at once
- At least one example where the reviewer corrected or rejected agent output
- Test and build output from a reviewed change
- The GitHub pull request list (`gh pr list --state merged --limit 100`)
