"""Verify the reviewed hotel delivery without widening the authentication scope.

Product bytes and Git modes come from immutable reviewed commits, never from a
generated candidate allowlist. The only additional files are these two verifier
scripts and two workflows with exact, fixed insertions. All existing runtime
contracts and the security assertions after the workflow hook still execute.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

BASE = "8ff7262f6a6887e962af66d5d0c76fe7630a8ee3"
REVIEWED = "17720a3bcbc7115c7341924e9e2de78185dfb728"
REPOSITORY = "freddiefernandezmaysonet-netizen/pin-go-dashboard"
DEPLOYMENT_BRANCH = "feat/managed-hotel-setup-foundation"
REVIEWED_PATHS = frozenset({
    ".github/workflows/admin-haas.yml",
    ".github/workflows/admin-hotel-setups.yml",
    ".github/workflows/connection-center-certified-full-sync-restore.yml",
    "src/api/adminHotelSetups.ts",
    "src/api/auth.ts",
    "src/api/hotels.ts",
    "src/api/organizationInvitations.ts",
    "src/app/layout/AppShell.tsx",
    "src/app/routes/router.tsx",
    "src/pages/LoginPage.tsx",
    "src/pages/admin/AdminHotelSetupsPage.css",
    "src/pages/admin/AdminHotelSetupsPage.tsx",
    "src/pages/admin/HotelOwnerAccessPanel.tsx",
    "src/pages/admin/hotelSetups.interaction.test.mjs",
    "src/pages/auth/OrganizationInvitationPage.tsx",
    "src/pages/hotels/HotelsPage.css",
    "src/pages/hotels/HotelsPage.tsx",
    "src/pages/hotels/hotelOwnerEntry.interaction.test.mjs",
    "tests/admin-hotel-setups.browser.mjs",
    "tests/hotel-owner-entry.browser.mjs",
    "vercel.json",
})
WORKFLOWS = frozenset({
    ".github/workflows/enterprise-auth-e6-canary-ui.yml",
    ".github/workflows/enterprise-auth-e8b-session-enforcement-ui.yml",
})
SCRIPTS = frozenset({
    "scripts/verify-managed-hotel-scope.py",
    "scripts/verify-managed-hotel-scope.test.py",
})
PATH_ANCHOR = '      - ".github/workflows/enterprise-auth-e8b-session-enforcement-ui.yml"\n'
PATH_INSERTION = (
    '      - "scripts/verify-managed-hotel-scope.py"\n'
    '      - "scripts/verify-managed-hotel-scope.test.py"\n'
)
HOOK_ANCHOR = '          test -z "$unexpected"\n'
HOOK = '''          # BEGIN managed hotel scope: exact reviewed content
          if ! git diff --quiet origin/main...HEAD -- src/pages/hotels/HotelsPage.tsx scripts/verify-managed-hotel-scope.py scripts/verify-managed-hotel-scope.test.py; then
            python3 -B scripts/verify-managed-hotel-scope.test.py
            python3 -B scripts/verify-managed-hotel-scope.py
            unexpected=""
          fi
          # END managed hotel scope: exact reviewed content
'''


class ScopeError(ValueError):
    """A candidate differs from the reviewed delivery or executed checkout."""


def require(condition, message):
    if not condition:
        raise ScopeError(message)


def git(root, *arguments):
    return subprocess.check_output(
        ["git", "-C", str(root), *arguments], stderr=subprocess.PIPE
    )


def commit(root, ref):
    require(bool(re.fullmatch(r"[0-9a-f]{40}", ref)), "Expected an exact commit SHA")
    resolved = git(root, "rev-parse", "--verify", f"{ref}^{{commit}}").decode().strip()
    require(resolved == ref, "Commit reference did not resolve exactly")
    return resolved


def tree(root, ref):
    entries = {}
    for record in git(root, "ls-tree", "-r", "-z", "--full-tree", ref).split(b"\0"):
        if record:
            metadata, path = record.split(b"\t", 1)
            entries[path.decode()] = tuple(metadata.decode().split())
    return entries


def changed_paths(before, after):
    return {path for path in before.keys() | after.keys() if before.get(path) != after.get(path)}


def expected_workflow(original):
    """Construct the entire permitted workflow; markers alone grant no exemption."""
    require(original.count(PATH_ANCHOR) == 1, "Workflow path anchor changed")
    require(original.count(HOOK_ANCHOR) == 1, "Workflow security anchor changed")
    return original.replace(PATH_ANCHOR, PATH_ANCHOR + PATH_INSERTION).replace(
        HOOK_ANCHOR, HOOK + HOOK_ANCHOR
    )


def verify_worktree(root, candidate_tree):
    # Check actual bytes even if Git's index marks a file assume-unchanged.
    for name, (mode, kind, object_id) in candidate_tree.items():
        path = root / name
        require(kind == "blob", f"Unexpected submodule or object type: {name}")
        require(path.exists() or path.is_symlink(), f"Missing executed file: {name}")
        info = path.lstat()
        if mode == "120000":
            require(stat.S_ISLNK(info.st_mode), f"Executed symlink mode changed: {name}")
            content = os.readlink(path).encode()
        else:
            require(mode in {"100644", "100755"} and stat.S_ISREG(info.st_mode),
                    f"Executed file mode changed: {name}")
            actual_mode = "100755" if info.st_mode & 0o111 else "100644"
            require(actual_mode == mode, f"Executed executable bit changed: {name}")
            content = path.read_bytes()
        actual_id = hashlib.sha1(f"blob {len(content)}\0".encode() + content).hexdigest()
        require(actual_id == object_id, f"Executed bytes differ from candidate: {name}")
    require(not git(root, "diff", "--cached", "--name-only", "--no-ext-diff", "HEAD", "--") and
            not git(root, "diff", "--name-only", "--no-ext-diff", "HEAD", "--"),
            "Index or worktree differs from executed HEAD")
    require(not git(root, "ls-files", "--others", "--exclude-standard", "-z"),
            "Untracked source files are outside the reviewed checkout")


def verify_repository(root, candidate, expected_checkout=None):
    root = Path(root).resolve()
    candidate = commit(root, candidate)
    commit(root, BASE)
    commit(root, REVIEWED)
    require(git(root, "rev-parse", "origin/main").decode().strip() == BASE,
            "Main changed; integrate and review the new base before certification")
    git(root, "merge-base", "--is-ancestor", BASE, candidate)
    git(root, "merge-base", "--is-ancestor", REVIEWED, candidate)

    checkout = git(root, "rev-parse", "HEAD").decode().strip()
    if expected_checkout is not None:
        require(checkout == commit(root, expected_checkout), "Checkout does not match the Actions SHA")
    if checkout != candidate:
        parents = git(root, "rev-list", "--parents", "-n", "1", checkout).decode().split()[1:]
        require(parents == [BASE, candidate], "Checkout is not the exact base/candidate PR merge")
    require(git(root, "rev-parse", f"{checkout}^{{tree}}") ==
            git(root, "rev-parse", f"{candidate}^{{tree}}"),
            "Executed merge tree differs from the reviewed candidate tree")

    baseline, reviewed, current = (tree(root, ref) for ref in (BASE, REVIEWED, candidate))
    require(changed_paths(baseline, reviewed) == REVIEWED_PATHS,
            "Pinned snapshot no longer describes the exact 21-file hotel delivery")
    expected_paths = REVIEWED_PATHS | WORKFLOWS | SCRIPTS
    actual_paths = changed_paths(baseline, current)
    require(actual_paths == expected_paths,
            f"Exact file scope mismatch; unexpected={sorted(actual_paths - expected_paths)}, "
            f"missing={sorted(expected_paths - actual_paths)}")
    for name in REVIEWED_PATHS:
        require(current.get(name) == reviewed.get(name), f"Reviewed content or mode changed: {name}")
        require(current[name][:2] == ("100644", "blob"), f"Unexpected reviewed file mode: {name}")
    for name in SCRIPTS:
        require(name not in baseline and current[name][:2] == ("100644", "blob"),
                f"Verifier must be an added regular, non-executable file: {name}")
    for name in WORKFLOWS:
        require(current[name][:2] == baseline[name][:2] == ("100644", "blob"),
                f"Workflow type or mode changed: {name}")
        original = git(root, "show", f"{BASE}:{name}").decode()
        actual = git(root, "show", f"{candidate}:{name}").decode()
        require(actual == expected_workflow(original), f"Unreviewed workflow insertion or change: {name}")

    deployment = json.loads(git(root, "show", f"{BASE}:vercel.json"))
    deployment["git"]["deploymentEnabled"][DEPLOYMENT_BRANCH] = False
    require(json.loads(git(root, "show", f"{candidate}:vercel.json")) == deployment,
            "Only the exact false deployment flag may differ from the base")
    git(root, "diff", "--check", BASE, candidate)
    verify_worktree(root, current)
    return len(actual_paths)


def actions_candidate(environment, event):
    """Bind validation to the event's commits, never to a branch or PR number."""
    require(environment.get("GITHUB_REPOSITORY") == REPOSITORY, "Unexpected Actions repository")
    kind = environment.get("GITHUB_EVENT_NAME")
    if kind == "pull_request":
        pr = event.get("pull_request", {})
        base, head = pr.get("base", {}), pr.get("head", {})
        require(base.get("repo", {}).get("full_name") == REPOSITORY and
                head.get("repo", {}).get("full_name") == REPOSITORY,
                "Expected the reviewed repository for both PR commits")
        require(base.get("sha") == BASE and base.get("ref") == "main",
                "PR base differs from the reviewed main commit")
        return head.get("sha", "")
    require(kind == "workflow_dispatch", "Unsupported Actions event")
    return environment.get("GITHUB_SHA", "")


def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    candidate = actions_candidate(os.environ, event)
    count = verify_repository(Path(__file__).resolve().parents[1], candidate,
                              os.environ.get("GITHUB_SHA", ""))
    print(f"PASS: exact {count}-file hotel scope; reviewed product, auth, OTA and deployment bytes preserved")


if __name__ == "__main__":
    try:
        main()
    except (ScopeError, KeyError, OSError, subprocess.CalledProcessError, json.JSONDecodeError) as error:
        print(f"Managed hotel scope rejected: {error}", file=sys.stderr)
        sys.exit(1)
