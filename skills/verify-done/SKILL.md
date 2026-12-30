---
name: verify-done
description: Check that work does what was asked before reporting it finished. Run the project's own checks, exercise the changed behaviour end to end, re-read the diff against the request, and report what was and was not verified. Use when about to say a task is done, fixed, working or ready, before committing or opening a pull request, and whenever the user asks "does it work", "did you test it" or "are you sure".
---

# Verify before saying done

"Done" is a claim about the world. It is easy to make on the strength of
having written the code, without having seen it work. The usual false claims:
"tests pass" (a subset ran, or none did), "fixed" (the error message changed),
and "this should work".

**Rule:** every claim in the final report rests on something observed in this
session: a command and its output. Anything else is reported as not verified.

## Procedure

1. **Re-read the original request.** List each thing that was asked. Work
   drifts, and three of four items delivered is common.

2. **Find the project's checks.** The bundled script lists the test, lint,
   type-check and build commands a repository defines, and the commands its
   CI runs. It only reads files. From this skill's folder:

   ```bash
   node scripts/detect-checks.js <path-to-repository>
   ```

   In Claude Code the full path is `${CLAUDE_SKILL_DIR}/scripts/detect-checks.js`.
   The CI configuration is the authority on what must pass; the contributing
   guide may add more.

3. **Run them.** Format and lint, type-check or build, then tests. Run the
   whole suite when it is reasonably quick; otherwise run what covers the
   change and say what you left out. Read the output: the exit code, and the
   number of tests that ran. Zero tests run is not a pass.

4. **Exercise the change itself.** Passing tests do not prove the feature
   works. Call the endpoint, run the command, load the page, or call the
   function with the real input from the report. For a bug, rerun the
   original reproduction.

5. **Check one neighbour.** Pick something close to the change that should
   behave as before, and confirm that it does.

6. **Re-read your whole diff.** `git status` first, for untracked files, then
   `git diff`. Look for: debug output, commented-out code, notes to yourself,
   edits unrelated to the task, files that should not be there (logs, local
   configuration, build output), and new files that are still untracked and
   would be left out of the commit.

7. **Report**, using the format below.

## Evidence each claim needs

| Claim | Minimum evidence |
| --- | --- |
| "Tests pass" | The test command ran after the last edit, exited 0, and ran more than zero tests |
| "The bug is fixed" | The original reproduction now gives the right result, and a test that failed before passes now |
| "The feature works" | It was exercised through its real entry point at least once |
| "Nothing else broke" | The full suite ran, or the report names the subset that did |
| "It builds" | The build command exited 0 after the last edit |
| "Works on platform X" | It ran on X. Otherwise: not verified |

**After the last edit** matters. Any edit made after a check ran, however
small, makes that check stale. Run it again.

## When you cannot verify

Missing credentials, a production-only path, a physical device, a job that
takes an hour: these happen. Say exactly what is unverified and give the user
the command or steps to check it themselves. Do not round it up to "done".

## Report format

```text
Done: <what changed, in one or two sentences>

Verified:
- <command> → <result>
- <what you exercised> → <what you saw>

Not verified:
- <what> — <why> — <how to check>

Left out: <anything asked for and not delivered, or follow-ups noticed>
```

Wording follows evidence. "Should work" and "this should fix it" mean no one
looked. Replace them with what you observed, or with "not verified".

## When a check fails

Report the failure with its output. Do not describe the work as done.

If you believe the check was failing before your change, show it: run the
same command on the base commit (`git stash`, run, `git stash pop`, or a
separate worktree) and report both results.

## An independent check

You are inclined to believe your own work. For changes that matter, have
someone who has not seen the work try to break the claim. This plugin ships a
`verifier` subagent for that: give it the request and the claim, not your
reasoning.

## Pitfalls

- **One small tweak after the tests ran.** The most common way a broken
  change gets reported as working.
- **Running only the new test.** The neighbours are where a fix breaks things.
- **Truncated output.** If you saw only the last lines, you may have missed
  the failures above them. Check the exit code and the summary line.
- **Cached results.** Some runners skip unchanged tests. Know whether yours
  ran them.
- **The wrong place.** Checks run in another directory, branch or environment
  verify nothing about this one.
- **Counting the type checker as a test.** It proves the code is consistent,
  not that it is right.
