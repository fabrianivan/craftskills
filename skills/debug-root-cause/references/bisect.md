# Bisecting history

Use this when something worked at an earlier commit and fails now. Bisecting
finds the commit that introduced the change in about log2(n) steps: ten steps
cover a thousand commits.

## Before you start

- The working tree is clean (`git status`). Stash or commit first.
- You have a check that exits 0 when the behaviour is good and non-zero when
  it is bad. A single test is ideal.
- You know one good commit and one bad commit. If you do not know a good one,
  try a release tag or a commit from a few weeks back and run the check there.

## Automatic bisect

```bash
git bisect start
git bisect bad HEAD
git bisect good <known-good-commit>
git bisect run <command that exits 0 when good>
git bisect reset
```

`git bisect run` checks out each candidate, runs the command, and marks the
commit from its exit code. At the end it prints the first bad commit.

Exit codes the command can use:

| Exit code | Meaning |
| --- | --- |
| 0 | Good |
| 1 to 124, 126, 127 | Bad |
| 125 | Skip this commit (for example, it does not build) |

Wrap the check in a small script when a commit needs a build step first:

```bash
#!/bin/sh
npm ci --silent || exit 125
npm test -- tests/orders.test.js
```

Save the script outside the repository, or it will change as commits are
checked out.

## When the test did not exist back then

Copy the new test to a path outside the repository and have the script copy it
in before running. Otherwise old commits will fail for lack of the test, not
because of the bug.

## Reading the result

The first bad commit tells you where to look, not what is wrong. Read its diff
with the symptom in mind. If the commit is large, the cause is somewhere in
it; narrow further by applying its hunks one group at a time.

If bisect lands on a merge commit or a dependency bump, the cause is in what
was merged or upgraded. Compare the lockfile before and after.

## Always finish

Run `git bisect reset` when done or when giving up. It returns the repository
to the branch you started on. A forgotten bisect leaves the user on a detached
commit in the middle of history.
