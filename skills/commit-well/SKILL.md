---
name: commit-well
description: Turn working-tree changes into clean commits. Review what changed, split unrelated changes into separate commits, stage only what belongs, and write messages that say what changed and why in the repository's own style. Use when asked to commit, save work, write a commit message, split or tidy commits, or prepare a branch history for review.
---

# Commit well

A commit is a unit someone will later read, revert or bisect across. Commits
made by staging everything and writing "update files" fail at all three.

Commit when the user asked for it or the task plainly includes it. Otherwise
leave the changes in the working tree and say so.

## Procedure

1. **Look at everything.**

   ```bash
   git status
   git diff
   git diff --staged
   ```

   Read the full output. `git status` also shows untracked files, which
   `git diff` leaves out.

2. **Learn the repository's style.** `git log --oneline -15` shows the
   prefix convention, capitalisation and ticket references in use. Check for
   a commit lint configuration and the contributing guide. Their rules win
   over the defaults here.

3. **Group the changes.** One commit, one reason to change. Two tests:
   can you describe it without "and"? Could it be reverted alone and leave
   the build working? Refactoring, behaviour change, formatting, dependency
   bumps and generated files usually belong in separate commits.

4. **Stage precisely.** Add by path. Read `git status` before any
   `git add -A` or `git add .`; that is how local configuration, logs and
   build output get committed. When one file holds two unrelated changes,
   see "Splitting one file" below.

5. **Check what is staged.** `git diff --staged` once more. Nothing in the
   list under "Keep out of commits" should be there.

6. **Write the message** in the format below, and check it with the bundled
   script. From this skill's folder:

   ```bash
   node scripts/check-commit-message.js <message-file>
   ```

   In Claude Code the full path is
   `${CLAUDE_SKILL_DIR}/scripts/check-commit-message.js`. It also reads the
   message from standard input.

7. **Commit from a file**, `git commit -F <message-file>`, rather than with
   several `-m` flags. Line breaks and quotes survive intact.

8. **Confirm.** `git log -1 --stat` shows what went in. `git status` shows
   what is left.

## Message format

```text
<subject: imperative mood, 50 characters is the aim, 72 the limit, no full stop>

<body: why the change was needed and what it does at a high level.
Mention anything surprising. Wrap at 72 characters.>

<trailers, for example Refs: #482>
```

The subject says what the commit does to the code's behaviour, specifically
enough to find it in a log. The body says why; the diff already shows how.
A change that needs no explanation needs no body.

Says nothing:

```text
fix bug
```

Says what and why:

```text
Reject order lines with a quantity below one

Orders with a negative quantity were accepted and produced a negative
total (#482). Validate in OrderLine so the API and the bulk import
share the check.
```

## Keep out of commits

- Secrets: keys, tokens, passwords, private key files, local environment
  files. If one is staged, unstage it and tell the user. If one was already
  committed, tell the user at once: it must be rotated, not only removed.
- Build output, dependency folders, logs, editor and operating-system files.
- Debug output and commented-out code.
- Changes unrelated to the task that you made in passing.

## Splitting one file

Interactive staging (`git add -p`) needs a terminal, so it does not work for
an agent. Two ways that do:

- **Patch file.** Save the file's diff, keep only the hunks for the first
  commit, and apply that to the index:

  ```bash
  git diff -- <path> > first.patch     # then edit: keep the hunks you want
  git apply --cached first.patch
  ```

- **When the changes are tangled** within the same lines, commit them
  together and say so in the body. An honest combined commit beats a split
  that does not build.

## Safety rules

- **A failed hook means no commit happened.** Fix what the hook reported,
  stage again, and make a new commit. Do not bypass hooks, and do not reach
  for `--amend`: with no new commit made, it would rewrite the previous one.
- **Do not rewrite shared history.** Amend, rebase and force-push only
  commits that exist nowhere but locally, unless the user asks. When a force
  push is wanted, use `--force-with-lease`, and never on the default branch.
- **Branch first** when the repository works through pull requests and you
  are on the default branch.
- **Leave git configuration alone.** Do not set the author name or email.

## Pitfalls

- **One large commit with a refactor hidden in it.** The reviewer cannot see
  which lines change behaviour.
- **A message about the journey.** "Tried X, then switched to Y" belongs in
  the pull request discussion. The log records the result.
- **Claims the commit cannot back.** Do not write "all tests pass" unless
  they ran on this exact tree.
- **Lockfile churn.** A lockfile diff far larger than the dependency change
  explains usually means the wrong package manager or version ran.
