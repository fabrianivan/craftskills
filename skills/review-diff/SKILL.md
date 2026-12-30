---
name: review-diff
description: Review a code change for defects that matter. Understand what the change is meant to do, read the code around the diff as well as the diff, check correctness, edge cases, security and tests, and report findings ranked by severity with evidence. Use when asked to review code, a diff, a branch, a commit or a pull request, to "look over my changes", or before opening a pull request for your own work.
---

# Review a diff

Three things go wrong in a default review: only the changed lines get read,
although the bug is in a caller the diff never touched; a real defect is
buried under style remarks; and findings are too vague to act on ("consider
adding error handling").

## Procedure

1. **Get the intent.** Read the pull request description, commit messages or
   task. Write one sentence: "This change is supposed to …". If you cannot,
   that is the first finding.

2. **Get the diff and its shape.**

   ```bash
   git diff --stat <base>...HEAD
   git diff <base>...HEAD
   ```

   Three dots compare against the point where the branch forked, which is
   what a pull request shows. For a pull request: `gh pr diff <number>`.

3. **Read the tests first.** They state the intended behaviour more plainly
   than the implementation does.

4. **Read around every hunk.** Open the file and read the whole function, not
   only the changed lines. Then search for its callers: does each one still
   work with the new behaviour, signature, return value and errors?

5. **Check in this order.**

   1. *Does it do what it says?* Compare intent to implementation. Look for
      the part that was promised and is not there.
   2. *Correctness.* Boundaries: empty, one, many, the maximum, missing,
      negative, duplicate, non-ASCII. Failure paths: what happens when the
      call fails, and is half-finished state left behind? Shared state:
      check-then-act, two writers. Inverted conditions, off-by-one, a pasted
      block with one name left unchanged, resources never released.
   3. *Data and compatibility.* Can the migration be undone? Do old rows, old
      clients and old configuration still work?
   4. *Security.* Untrusted input reaching a query, a shell, a file path,
      HTML or a deserialiser. New endpoints: is there a permission check, not
      only a login check? Secrets in code or logs. New dependencies.
   5. *Tests.* Would they fail without the change? Do they cover the edge
      cases above or only the happy path?
   6. *Upkeep.* Only what will cost someone later: a name that misleads,
      logic that duplicates an existing helper, dead code, a comment that
      contradicts the code.

6. **Ask what is missing.** A diff shows what was added. Ask what should have
   changed and did not: the other call site, the documentation, the
   migration, the test for the failure path, removal of the old code.

7. **Confirm each finding before reporting it.** Trace the path in the code or
   run something. A finding you could not confirm is a question, and is
   labelled as one.

## Severity

| Level | Meaning |
| --- | --- |
| Blocking | Wrong results, data loss, a security hole, a crash on plausible input, or existing callers broken |
| Should fix | A likely bug on a less common path, risky logic with no test, an error swallowed |
| Question | Something you could not confirm either way |
| Nit | Optional polish. At most three, grouped at the end. Nothing a formatter or linter would catch |

## Finding format

```text
[Level] path/to/file:line — what is wrong, in one sentence
Why: the concrete input or sequence, and the wrong result it gives
Fix: a specific suggestion
```

Vague, and impossible to act on:

```text
Consider adding validation here.
```

Specific, and checkable:

```text
[Blocking] api/orders.py:88 — quantity from the request body reaches the
price calculation with no lower bound.
Why: {"quantity": -3} gives a negative total and the order is accepted.
Fix: reject quantity < 1 in OrderRequest, next to the existing sku check.
```

## Report format

```text
Intent: <the one sentence>
Verdict: ready | ready after fixes | needs rework

<findings, most severe first>

Not reviewed: <generated files, parts too large to read, tests not run>
```

When you find nothing, say so plainly and list what you checked. Do not
invent findings to look thorough, and do not pad the report with praise.

## Reviewing your own change

You know what you meant to write, so you will read that instead of what is
there. Get a fresh pair of eyes: hand the diff and the task statement, without
your reasoning, to a reviewer that has not seen the work. This plugin ships a
`diff-reviewer` subagent for that purpose.

## Pitfalls

- **Large diffs.** Past roughly 400 changed lines, review commit by commit or
  by file group. Say so when a change is too large to review well, and
  suggest how to split it.
- **Preferences reported as defects.** "I would have written it differently"
  is not a finding.
- **Trusting the description over the code.** Review what the code does.
- **Blaming the change for old problems.** When a defect was there before,
  mark it "pre-existing" so the author knows it is not theirs to fix here.
- **Stopping at the first blocking finding.** The author needs the full list
  to fix it in one round.
