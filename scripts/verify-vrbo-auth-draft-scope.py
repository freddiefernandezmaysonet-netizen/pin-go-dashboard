"""Pin the one combined, already-reviewed Vrbo Dashboard draft to exact trees."""
import json
import os
import re
import subprocess

REPO = "freddiefernandezmaysonet-netizen/pin-go-dashboard"
BRANCH = "codex/vrbo-contact-notice-dashboard-1208"
BASE = "2baf13012ad90522f65efd68262c6bc6026b0e4e"
REVIEWED = "9620ba60eb0d3c4665147cc7c6c9a489c3796643"
REVIEWED_TREE = "6b2997e044565057c97489e4be55786e0470d927"
RUNTIME_PATHS = {
    ".github/workflows/vrbo-contact-notice-dashboard.yml",
    "src/auth/RequireAuth.tsx",
    "src/auth/enterprise-auth-e8b-ui.contract.test.js",
    "src/auth/public-route-session-isolation.contract.test.js",
    "src/auth/sessionExpiry.ts",
    "src/pages/LoginPage.tsx",
    "src/pages/TeamPage.tsx",
    "tests/vrbo-contact-notice-dashboard.test.mjs",
    "vercel.json",
}
CONTROLS = {
    ".github/workflows/enterprise-auth-e6-canary-ui.yml",
    ".github/workflows/enterprise-auth-e8b-session-enforcement-ui.yml",
    "scripts/verify-vrbo-auth-draft-scope.py",
}


def git(*args):
    return subprocess.check_output(("git", *args), text=True).strip()


def paths(a, b):
    return set(filter(None, git("diff", "--name-only", "--no-renames", "-z", a, b).split("\0")))


def parents(sha):
    return git("show", "-s", "--format=%P", sha).split()


def verify(event_name, event):
    assert event_name == "pull_request" and event["number"] == 267
    pr = event["pull_request"]
    assert pr["draft"] is True
    assert pr["base"]["repo"]["full_name"] == pr["head"]["repo"]["full_name"] == REPO
    assert pr["base"]["ref"] == "main" and pr["head"]["ref"] == BRANCH
    assert pr["base"]["sha"] == BASE
    sha = pr["head"]["sha"]
    assert re.fullmatch(r"[a-f0-9]{40}", sha)
    assert git("merge-base", BASE, sha) == BASE
    assert parents(sha) == [REVIEWED]
    assert git("rev-parse", REVIEWED + "^{tree}") == REVIEWED_TREE
    assert paths(BASE, REVIEWED) == RUNTIME_PATHS
    assert paths(REVIEWED, sha) == CONTROLS
    assert paths(BASE, sha) == RUNTIME_PATHS | CONTROLS
    checkout = git("rev-parse", "HEAD")
    assert checkout == sha or parents(checkout) == [BASE, sha]
    assert git("rev-parse", checkout + "^{tree}") == git("rev-parse", sha + "^{tree}")
    prev = json.loads(git("show", f"{BASE}:vercel.json"))
    after = json.loads(git("show", f"{sha}:vercel.json"))
    prev["git"]["deploymentEnabled"][BRANCH] = False
    assert after == prev
    print("Exact #267 candidate and branch-only preview suppression verified.")


if __name__ == "__main__":
    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as event:
        verify(os.environ["GITHUB_EVENT_NAME"], json.load(event))
