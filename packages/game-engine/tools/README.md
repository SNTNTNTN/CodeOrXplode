# CodeOrXplode DEV and QA flow

Run from the repository with Python 3.10+, Git, npm, and a logged-in Codex CLI. On Windows use `py` and make `codex.cmd` and `npm.cmd` available on PATH. On other platforms use `python3`.

In the PROMPT session, ask for a JSON object with the task ID, full implementation brief, and acceptance criteria. Copy it to a UTF-8 file outside the repository. JSON in a fenced `json` block also works.

```json
{
  "task": "G02",
  "request": "Paste the complete G02 implementation brief here.",
  "acceptance": "Paste the complete G02 acceptance criteria here.",
  "merged": {
    "G01": "replace with the full 40-character SHA from origin/main"
  }
}
```

Use the SHA that actually landed on `origin/main`, including for a squash merge. The orchestrator checks commit ancestry. Confirm that the SHA belongs to the named dependency before pasting it. G01 accepts an empty `merged` object. G06 also requires `"g06_approved": true` after P0 passes and the team approves the module.

```powershell
py packages/game-engine/tools/orchestrator.py C:/path/to/g02.json --check-only
py packages/game-engine/tools/orchestrator.py C:/path/to/g02.json
```

Use `-` to read JSON from stdin. The CLI opens an isolated feature worktree at the checked remote main SHA, installs dependencies, and runs DEV with workspace-write access and QA with read-only access. Each repair starts a fresh DEV CLI session in the same worktree and receives the previous findings. DEV and QA default to GPT-6.2 Sol at medium effort. `--model` overrides the model for both. The default budget is one implementation and two repair attempts.

The flow runs the full repository build and Vitest suite. Success requires both commands to exit successfully and QA to pass. The terminal prints the worktree, log directory, and `review.patch`. The patch includes new tracked-scope files as well as edits and deletions. Review all changes in the worktree before committing. The flow stops before staging, commit, push, or PR. On failure the worktree and logs stay available for inspection. Air sessions remain separate from the CLI sessions.

Run the orchestrator tests with:

```powershell
py -B -m unittest discover -s packages/game-engine/tools -v
```
