import tempfile
import unittest
from pathlib import Path
from subprocess import CompletedProcess
from unittest.mock import patch

import orchestrator


class TaskTests(unittest.TestCase):
    def test_g02_requires_g01_evidence(self):
        with self.assertRaisesRegex(orchestrator.FlowError, "G01"):
            orchestrator.read_task('{"task":"G02","request":"round","acceptance":"expiry"}')

    def test_rejects_dependency_outside_main(self):
        task = {"task": "G02", "merged": {"G01": "a" * 40}}
        responses = [CompletedProcess([], 0, stdout=f"{'b' * 40}\trefs/heads/main"),
                     CompletedProcess([], 0), CompletedProcess([], 1)]
        with patch.object(orchestrator, "git", side_effect=responses) as git:
            with self.assertRaisesRegex(orchestrator.FlowError, "not on origin/main"):
                orchestrator.main_revision(Path.cwd(), task)
        self.assertEqual(git.call_args.args[1:], ("merge-base", "--is-ancestor", "a" * 40, "b" * 40))

    def test_rejects_out_of_scope_changes(self):
        responses = [CompletedProcess([], 0, stdout="base"),
                     CompletedProcess([], 0, stdout="feature/g02"),
                     CompletedProcess([], 0), CompletedProcess([], 0, stdout="package.json\0"),
                     CompletedProcess([], 0, stdout="")]
        with patch.object(orchestrator, "git", side_effect=responses):
            with self.assertRaisesRegex(orchestrator.FlowError, "outside task scope"):
                orchestrator.review_diff(Path.cwd(), "base", "feature/g02",
                                         orchestrator.SCOPES["G02"], Path("review.patch"))


class WorkflowTests(unittest.TestCase):
    def run_workflow(self, qa_passes, test_codes, expect_success):
        task = {"task": "G02", "request": "round", "acceptance": "expiry"}
        test_results = iter(test_codes)
        messages = []

        def fake_run(args, cwd, *, log, **options):
            log.write_text("expiry regression", encoding="utf-8")
            code = next(test_results) if args[-1] == "test" else 0
            return CompletedProcess(args, code)

        def fake_agent(exe, cwd, model, sandbox, prompt, log, schema=None):
            messages.append((sandbox, prompt))
            if schema:
                verdict = '{"passed": true, "findings": "verified"}' if next(qa_passes) else (
                    '{"passed": false, "findings": "expiry needs a fix"}'
                )
                log.with_suffix(".json").write_text(verdict, encoding="utf-8")

        with tempfile.TemporaryDirectory(prefix="codeorxplode-g02-") as directory:
            with (patch.object(orchestrator.tempfile, "mkdtemp", return_value=directory),
                  patch.object(orchestrator, "executable", side_effect=lambda name: name),
                  patch.object(orchestrator, "git") as git,
                  patch.object(orchestrator, "run", side_effect=fake_run),
                  patch.object(orchestrator, "agent", side_effect=fake_agent),
                  patch.object(orchestrator, "review_diff", return_value="patch")):
                if expect_success:
                    orchestrator.workflow(Path.cwd(), "base", task, 2, "model")
                else:
                    with self.assertRaisesRegex(orchestrator.FlowError, "QA did not pass"):
                        orchestrator.workflow(Path.cwd(), "base", task, 2, "model")
                git.assert_called_once()
                self.assertEqual(git.call_args.args[1:4], ("worktree", "add", "-b"))
        return messages

    def test_failing_tests_trigger_fix_even_if_qa_passes(self):
        messages = self.run_workflow(iter([True, True]), [1, 0], True)
        self.assertEqual([mode for mode, _ in messages],
                         ["workspace-write", "read-only", "workspace-write", "read-only"])
        self.assertIn("expiry regression", messages[2][1])

    def test_stops_after_bounded_qa_failures(self):
        messages = self.run_workflow(iter([False, False]), [0, 0], False)
        self.assertIn("expiry needs a fix", messages[2][1])


if __name__ == "__main__":
    unittest.main()
