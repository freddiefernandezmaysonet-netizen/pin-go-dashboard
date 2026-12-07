"""Exercise the real Git scope guard against isolated candidate/merge checkouts."""
import importlib.util
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
SOURCE = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("hotel_scope", SOURCE / "scripts/verify-managed-hotel-scope.py")
scope = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scope)


def git(root, *arguments):
    return subprocess.check_output([
        "git", "-C", str(root), "-c", "user.name=Scope fixture",
        "-c", "user.email=scope-fixture@example.invalid", *arguments,
    ], stderr=subprocess.PIPE).decode().strip()


class ScopeGitTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.storage = tempfile.TemporaryDirectory(prefix="hotel-scope-tests-")
        cls.seed = Path(cls.storage.name) / "seed"
        # Local shared clones read existing objects; the source repository is never written.
        git(SOURCE, "clone", "--quiet", "--shared", "--no-checkout", str(SOURCE), str(cls.seed))
        git(cls.seed, "checkout", "--quiet", "--detach", scope.REVIEWED)
        git(cls.seed, "update-ref", "refs/remotes/origin/main", scope.BASE)
        for name in scope.SCRIPTS | scope.WORKFLOWS:
            target = cls.seed / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(SOURCE / name, target)
            target.chmod(0o644)
        git(cls.seed, "add", "--all")
        git(cls.seed, "commit", "--quiet", "-m", "Synthetic reviewed hotel scope candidate")
        cls.candidate = git(cls.seed, "rev-parse", "HEAD")

    @classmethod
    def tearDownClass(cls):
        cls.storage.cleanup()

    def setUp(self):
        self.storage_case = tempfile.TemporaryDirectory(dir=self.storage.name, prefix="case-")
        self.root = Path(self.storage_case.name) / "repo"
        git(self.seed, "clone", "--quiet", "--shared", "--no-checkout", str(self.seed), str(self.root))
        git(self.root, "checkout", "--quiet", "--detach", self.candidate)
        git(self.root, "update-ref", "refs/remotes/origin/main", scope.BASE)
        self.addCleanup(self.storage_case.cleanup)

    def restore(self):
        git(self.root, "reset", "--quiet", "--hard", self.candidate)
        git(self.root, "clean", "-fdq")

    def commit_change(self):
        git(self.root, "add", "--all")
        git(self.root, "commit", "--quiet", "--allow-empty", "-m", "Synthetic negative scope case")
        return git(self.root, "rev-parse", "HEAD")

    def alter(self, name):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes((path.read_bytes() if path.exists() else b"") + b"\nUNREVIEWED CHANGE\n")

    def assert_rejected(self, candidate, pattern):
        with self.assertRaisesRegex(scope.ScopeError, pattern):
            scope.verify_repository(self.root, candidate)

    def test_accepts_exact_reviewed_candidate(self):
        self.assertEqual(scope.verify_repository(self.root, self.candidate, self.candidate), 25)

    def test_accepts_exact_actions_merge_with_identical_candidate_tree(self):
        git(self.root, "checkout", "--quiet", "--detach", scope.BASE)
        git(self.root, "merge", "--quiet", "--no-ff", self.candidate, "-m", "Synthetic Actions merge")
        merge = git(self.root, "rev-parse", "HEAD")
        self.assertNotEqual(merge, self.candidate)
        self.assertEqual(scope.verify_repository(self.root, self.candidate, merge), 25)

    def test_cli_verifies_pr_head_and_the_executed_actions_merge(self):
        git(self.root, "checkout", "--quiet", "--detach", scope.BASE)
        git(self.root, "merge", "--quiet", "--no-ff", self.candidate, "-m", "Synthetic CLI merge")
        event_file = Path(self.storage_case.name) / "event.json"
        event_file.write_text(json.dumps({"pull_request": {
            "base": {"sha": scope.BASE, "ref": "main", "repo": {"full_name": scope.REPOSITORY}},
            "head": {"sha": self.candidate, "repo": {"full_name": scope.REPOSITORY}},
        }}))
        environment = dict(os.environ, GITHUB_EVENT_PATH=str(event_file), GITHUB_EVENT_NAME="pull_request",
                           GITHUB_REPOSITORY=scope.REPOSITORY, GITHUB_SHA=git(self.root, "rev-parse", "HEAD"))
        result = subprocess.run([sys.executable, "-B", "scripts/verify-managed-hotel-scope.py"],
                                cwd=self.root, env=environment, text=True, capture_output=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("PASS: exact 25-file hotel scope", result.stdout)

    def test_rejects_additional_auth_ota_and_dependency_changes(self):
        for name in ["src/auth/AuthProvider.tsx", "src/api/client.ts", "src/api/distribution.ts", "package-lock.json"]:
            with self.subTest(path=name):
                self.restore()
                self.alter(name)
                self.assert_rejected(self.commit_change(), "Exact file scope mismatch")

    def test_rejects_unreviewed_bytes_in_allowed_product_and_test_paths(self):
        for name in ["src/api/auth.ts", "src/pages/LoginPage.tsx", "src/app/layout/AppShell.tsx",
                     "src/app/routes/router.tsx", "src/pages/auth/OrganizationInvitationPage.tsx",
                     "src/pages/hotels/hotelOwnerEntry.interaction.test.mjs"]:
            with self.subTest(path=name):
                self.restore()
                self.alter(name)
                self.assert_rejected(self.commit_change(), "Reviewed content or mode changed")

    def test_rejects_deleted_or_renamed_reviewed_files(self):
        name = "src/pages/hotels/HotelsPage.tsx"
        for rename in [False, True]:
            with self.subTest(rename=rename):
                self.restore()
                path = self.root / name
                if rename:
                    path.rename(path.with_name("OtherHotelsPage.tsx"))
                else:
                    path.unlink()
                self.assert_rejected(self.commit_change(), "Exact file scope mismatch")

    def test_rejects_mode_changes_for_product_workflow_and_verifier(self):
        for name in ["src/pages/hotels/HotelsPage.tsx", sorted(scope.WORKFLOWS)[0], sorted(scope.SCRIPTS)[0]]:
            with self.subTest(path=name):
                self.restore()
                (self.root / name).chmod(0o755)
                self.assert_rejected(self.commit_change(), "mode changed|non-executable file")

    def test_rejects_symlink_replacing_a_reviewed_file(self):
        name = "src/pages/hotels/HotelsPage.tsx"
        path = self.root / name
        path.unlink()
        path.symlink_to("../../LoginPage.tsx")
        self.assert_rejected(self.commit_change(), "Reviewed content or mode changed")

    def test_rejects_arbitrary_content_inside_hook_markers(self):
        for name in scope.WORKFLOWS:
            with self.subTest(workflow=name):
                self.restore()
                path = self.root / name
                path.write_text(path.read_text().replace('            unexpected=""\n',
                                                        '            unexpected=""\n            exit 0\n'))
                self.assert_rejected(self.commit_change(), "Unreviewed workflow insertion or change")

    def test_rejects_removed_security_assertions_and_disabled_steps(self):
        for name in scope.WORKFLOWS:
            for alteration in ["assertion", "skip"]:
                with self.subTest(workflow=name, alteration=alteration):
                    self.restore()
                    path = self.root / name
                    original = path.read_text()
                    changed = (original.replace("          grep -q 'Trust this device for 30 days' src/pages/LoginPage.tsx\n", "")
                               if alteration == "assertion" else original.replace("    steps:\n", "    if: false\n    steps:\n"))
                    self.assertNotEqual(original, changed)
                    path.write_text(changed)
                    self.assert_rejected(self.commit_change(), "Unreviewed workflow insertion or change")

    def test_rejects_removed_verifier_paths_or_modified_certification_commands(self):
        name = sorted(scope.WORKFLOWS)[0]
        for alteration in ["paths", "command"]:
            with self.subTest(alteration=alteration):
                self.restore()
                path = self.root / name
                original = path.read_text()
                changed = (original.replace(scope.PATH_INSERTION, "") if alteration == "paths"
                           else original.replace("          node --test\n", "          node --test --test-skip-pattern=.*\n"))
                self.assertNotEqual(original, changed)
                path.write_text(changed)
                self.assert_rejected(self.commit_change(), "Unreviewed workflow insertion or change")

    def test_rejects_enabling_deployment(self):
        path = self.root / "vercel.json"
        deployment = json.loads(path.read_text())
        deployment["git"]["deploymentEnabled"][scope.DEPLOYMENT_BRANCH] = True
        path.write_text(json.dumps(deployment))
        self.assert_rejected(self.commit_change(), "Reviewed content or mode changed")

    def test_rejects_main_advance(self):
        git(self.root, "update-ref", "refs/remotes/origin/main", scope.REVIEWED)
        self.assert_rejected(self.candidate, "Main changed")

    def test_rejects_actions_sha_that_is_not_checked_out(self):
        with self.assertRaisesRegex(scope.ScopeError, "Checkout does not match the Actions SHA"):
            scope.verify_repository(self.root, self.candidate, scope.REVIEWED)

    def test_rejects_non_candidate_checkout_even_with_identical_tree(self):
        self.commit_change()
        self.assert_rejected(self.candidate, "not the exact base/candidate PR merge")

    def test_rejects_merge_with_correct_parents_but_altered_tree(self):
        self.alter("src/api/auth.ts")
        self.commit_change()
        altered_tree = git(self.root, "rev-parse", "HEAD^{tree}")
        merge = git(self.root, "commit-tree", altered_tree, "-p", scope.BASE, "-p", self.candidate,
                    "-m", "Synthetic altered merge tree")
        git(self.root, "checkout", "--quiet", "--detach", merge)
        self.assert_rejected(self.candidate, "Executed merge tree differs")

    def test_rejects_dirty_executed_bytes_hidden_from_git_status(self):
        git(self.root, "update-index", "--assume-unchanged", "src/api/auth.ts")
        self.alter("src/api/auth.ts")
        self.assertEqual(git(self.root, "status", "--porcelain"), "")
        self.assert_rejected(self.candidate, "Executed bytes differ from candidate")

    def test_rejects_staged_changes_even_when_working_bytes_match_candidate(self):
        path = self.root / "src/api/auth.ts"
        original = path.read_bytes()
        self.alter("src/api/auth.ts")
        git(self.root, "add", "src/api/auth.ts")
        path.write_bytes(original)
        self.assert_rejected(self.candidate, "Index or worktree differs")

    def test_rejects_untracked_source(self):
        self.alter("src/auth/unreviewed-session.ts")
        self.assert_rejected(self.candidate, "Untracked source files")

    def test_actions_context_is_bound_to_commits_not_pr_number_or_branch(self):
        environment = {"GITHUB_REPOSITORY": scope.REPOSITORY, "GITHUB_EVENT_NAME": "pull_request",
                       "GITHUB_SHA": self.candidate, "GITHUB_HEAD_REF": "an-unlisted-branch"}
        event = {"number": 999999, "pull_request": {
            "base": {"sha": scope.BASE, "ref": "main", "repo": {"full_name": scope.REPOSITORY}},
            "head": {"sha": self.candidate, "ref": "an-unlisted-branch", "repo": {"full_name": scope.REPOSITORY}},
        }}
        candidate = scope.actions_candidate(environment, event)
        self.assertEqual(scope.verify_repository(self.root, candidate, environment["GITHUB_SHA"]), 25)
        event["pull_request"]["base"]["sha"] = scope.REVIEWED
        with self.assertRaisesRegex(scope.ScopeError, "PR base differs"):
            scope.actions_candidate(environment, event)

    def test_rejects_wrong_repository_event_or_missing_candidate(self):
        environment = {"GITHUB_REPOSITORY": "someone/else", "GITHUB_EVENT_NAME": "pull_request"}
        with self.assertRaisesRegex(scope.ScopeError, "Unexpected Actions repository"):
            scope.actions_candidate(environment, {})
        environment["GITHUB_REPOSITORY"] = scope.REPOSITORY
        environment["GITHUB_EVENT_NAME"] = "pull_request_target"
        with self.assertRaisesRegex(scope.ScopeError, "Unsupported Actions event"):
            scope.actions_candidate(environment, {})
        with self.assertRaisesRegex(scope.ScopeError, "exact commit SHA"):
            scope.verify_repository(self.root, "")


if __name__ == "__main__":
    unittest.main(verbosity=2)
