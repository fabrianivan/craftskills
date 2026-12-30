---
name: fix-ci
description: Diagnose and fix a failing CI run or broken build without weakening the checks. Read the first real error, reproduce it locally with the same command CI uses, decide whether the code or the check is wrong, and fix the cause. Use when CI is red, a build, lint, type-check or test job fails, a pipeline or GitHub Actions run breaks, or the user says "fix the build", "tests are failing in CI" or "it passes locally".
---

# Fix a failing CI run

The goal is a passing check that still checks something. The easy way to turn
red into green is to skip the test, loosen the assertion or silence the
linter. That removes the signal and keeps the fault.

## Procedure

1. **Get the failing log.** Find which job and which step failed. On GitHub:

   ```bash
   gh pr checks
   gh run view <run-id> --log-failed
   ```

2. **Find the first error.** Scroll up from the summary at the bottom. Errors
   after the first are usually consequences of it. Ignore warnings unless the
   job is set to fail on them.

3. **Classify it.**

   | Kind | Typical sign | Where to look |
   | --- | --- | --- |
   | Compile or type error | File and line with an expected/actual type | The named line and what changed near it |
   | Lint or format | A rule name | Run the project's own fixer, then read what is left |
   | Test assertion | Expected and actual values | The test, then the code path it exercises |
   | Dependency install | Resolution or checksum error | Manifest and lockfile, in step with each other? |
   | Environment | Missing variable, secret, service or file | The workflow file and its setup steps |
   | Resource limit | Timeout, killed, out of memory | What grew: data, loops, parallelism |
   | Infrastructure | Network error fetching something, runner lost | Rerun once; if it passes, report it as infrastructure |

4. **Reproduce locally with CI's exact command.** Read the workflow file for
   the command; do not assume it. Match the runtime version it pins, install
   from the lockfile (`npm ci`, not `npm install`), and set the same
   environment variables, including `CI=true`.

5. **Decide: is the code wrong, or is the check wrong?** Assume the code. The
   check is wrong only when you can state why, for example a test that asserts
   behaviour this change replaced on purpose. In that case update the test and
   say so in the pull request.

6. **Fix the cause, rerun the same command locally, then push.** The work is
   finished when the CI run itself is green, not when it passes on your
   machine.

## Passes locally, fails in CI

Check these in order; the early ones are the most common.

1. A file the code needs is not committed. Look at `git status` for untracked
   files and at `.gitignore` for a pattern that catches it.
2. The lockfile is missing or out of step with the manifest.
3. File name case. macOS and Windows ignore it; Linux runners do not.
   `import "./Button"` will not find `button.tsx` there.
4. Runtime or tool version differs from the one CI pins.
5. Stale local build output or caches hide the error. Try a clean checkout:
   `git worktree add ../clean-check HEAD`.
6. Tests depend on order, on each other's leftovers, or on running alone.
7. Time zone, locale or the current date. CI usually runs in UTC.
8. A secret or variable is missing. Pull requests from forks do not receive
   secrets.

## Not without the user's say-so

Each of these makes the check pass by making it weaker:

- Skipping, deleting or disabling a test (`.skip`, `xfail`, `@Ignore`).
- Loosening an assertion or replacing an exact value with "anything".
- Ignore comments for the type checker or linter.
- Lowering a coverage or quality threshold.
- `continue-on-error: true`, `|| true`, or removing the job.
- Retry loops added to get past an intermittent failure.
- Committing or pushing with hooks bypassed.

If one of these is truly the right call, stop and propose it with the reason.
The user decides.

## Was it already broken?

Before fixing something that looks unrelated to the change, check the default
branch:

```bash
gh run list --branch main --workflow <workflow-name> --limit 5
```

If the same job is red there, the failure is not from this branch. Tell the
user, and do not bury an unrelated fix in this pull request.

## Intermittent failures

Calling a failure intermittent needs evidence: the same commit both passed and
failed. Rerun once to get that evidence. Then either find the cause (shared
state, timing, network) or report it with the two run links. Do not rerun
quietly until it goes green.

## Report format

```text
Failed: <job> / <step>
First error: <the line>
Cause: <why it failed>
Fix: <what changed>
Local check: <command> → <result>
CI: <green run link, or "pushed, run in progress">
```

## Pitfalls

- **Fixing the last error in the log.** It is usually the first error's echo.
- **Running a different command locally** and concluding "works for me".
- **Fixing five lint errors by hand** when the project has a fix command.
- **Pushing guesses** and using CI as the test loop. Each round trip costs
  minutes; a local reproduction costs seconds.
