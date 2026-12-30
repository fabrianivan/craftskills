---
name: open-pull-request
description: Prepare and open a pull request that a reviewer can understand and verify quickly. Check the branch is complete and focused, review the diff yourself, and write a description covering what changed, why, how it was tested and what carries risk. Use when asked to open, create, raise or draft a pull request or merge request, to write a PR description, or to get a branch ready for review.
---

# Open a pull request

A reviewer has limited attention. A pull request that states its purpose,
shows how it was tested and contains only what it claims gets a real review.
One that does not gets a rubber stamp or a long wait.

Pushing a branch and opening a pull request are visible to other people. Do
them when the user asked. Otherwise prepare the description and stop.

## Procedure

1. **Check what the branch contains.**

   ```bash
   git fetch origin
   git log --oneline origin/<base>..HEAD
   git diff --stat origin/<base>...HEAD
   ```

   Every commit listed should be yours and intended. Confirm you are not on
   the default branch, and that `<base>` is the branch this work should
   merge into.

2. **Check the size and focus.** One pull request, one purpose. Past roughly
   400 changed lines (not counting generated files and lockfiles), or with
   two purposes mixed, propose a split: the preparatory refactor first, the
   feature after. Ask; do not split on your own.

3. **Verify and review before anyone else does.** Run the project's checks
   and exercise the change. Read the whole diff as a reviewer would, ideally
   from a fresh context. Fix what you find now; it is cheaper than a review
   round.

4. **Learn the repository's conventions.** Look for a pull request template
   (commonly `.github/PULL_REQUEST_TEMPLATE.md`), the contributing guide, and
   recent merged titles:

   ```bash
   gh pr list --state merged --limit 5
   ```

   When a template exists, fill in every section. Do not delete sections,
   and do not tick a checkbox for something you did not do.

5. **Write the title and description.** Use the repository's template, or
   [references/pr-template.md](references/pr-template.md) when it has none.
   Write the description to a file.

6. **Push and open.**

   ```bash
   git push -u origin <branch>
   gh pr create --base <base> --title "<title>" --body-file <description-file>
   ```

   Add `--draft` when the work is not ready for review.

7. **Follow through.** Give the user the link. Check CI with `gh pr checks`
   and report its state. A red pull request is not ready for review.

## Title

Write it like a commit subject: specific, imperative, within 72 characters,
in the repository's convention. It becomes the merge commit subject in many
setups, and it is all most people will read.

## Description

| Section | Contents |
| --- | --- |
| What and why | Two to four sentences. The problem, and what this does about it. Link the issue; "Fixes #123" closes it on merge |
| How it works | Only where the approach is not obvious from the diff: the decision made and the alternative rejected |
| How to test | Exact steps or commands a reviewer can run, with the expected result. Then what you ran, and its outcome |
| Risk | What could break, migrations, flags, how to roll back. "None known" is fine when true |
| Not included | What was deliberately left out, and follow-ups |
| Reading order | For larger diffs: where to start |

Add before-and-after screenshots for anything visible.

Leaves the reviewer to work everything out:

```text
Fixes the bug with orders. Also some cleanup.
```

Tells the reviewer what to check and how:

```text
## What and why
Orders with a negative quantity were accepted and produced a negative
total. This rejects any order line with quantity below one. Fixes #482.

## How to test
    pytest tests/api/test_orders.py -k quantity
Or by hand: POST /orders with {"lines": [{"sku": "A1", "quantity": -3}]}
returns 422 with "quantity must be at least 1".

Ran: full test suite, 412 passed.

## Risk
The bulk import builds OrderLine directly, so bad rows are now rejected
there too. They are logged and skipped, as other invalid rows already are.

## Not included
Existing orders with negative quantities are untouched. See #490.
```

## Keep it true

The description is a claim about the branch. "Tested" means you ran it.
When later commits change the scope, update the description. Leave out how
the work was produced; describe what it is.

## Pitfalls

- **Narrating the diff file by file.** The reviewer can see the files. Tell
  them what the diff cannot: why, and how to check.
- **Unrelated changes riding along.** Move them to their own branch.
- **The wrong base branch.** The diff suddenly shows hundreds of commits.
  Check step 1 again.
- **A stale branch.** If the base moved and there are conflicts, update the
  branch before asking for review.
- **Notifying people nobody asked you to notify.** Request reviewers and
  mention people only when the user says who.
- **Opening as ready with CI red.** Use a draft until it is green.
