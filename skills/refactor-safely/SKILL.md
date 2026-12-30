---
name: refactor-safely
description: Restructure code without changing its behaviour. Pin the current behaviour with tests first, change structure in small steps that each keep the tests green, and keep refactoring separate from behaviour changes. Use when asked to refactor, clean up, simplify, rename, extract, move, split a large file or function, remove duplication or reduce tech debt, or before adding a feature to code that is hard to change.
---

# Refactor safely

Refactoring changes structure and keeps observable behaviour the same. If
behaviour changes, it is not a refactor: it needs its own commit, its own test
and a mention to the user.

## Procedure

1. **Name what will be easier afterwards.** "Adding a second payment provider
   will touch one file instead of five." If the only answer is "cleaner", do
   not start.

2. **Check the safety net.** Run the tests that cover the code. Then prove
   they exercise it: break one line on purpose, see a test fail, restore the
   line. If nothing fails, you have no net yet.

3. **Add characterisation tests where the net is missing.** Call the code with
   representative inputs and assert whatever it returns today, including
   results that look wrong. Do not fix bugs you find; write them down and
   report them.

4. **Take one small step of one kind.** Rename, extract, inline, move, or
   change a signature. Run the tests. Commit when green. Repeat.

5. **Use tools for mechanical changes.** A language server rename, a codemod
   or the compiler's error list is more reliable than search and replace.
   After a rename, still search for the old name in strings, comments,
   documentation, configuration and anything that looks names up dynamically.

6. **Read the whole diff at the end.** Every hunk should be explainable as
   "structure only".

## Changing a signature without a big bang

1. Add the new form next to the old one.
2. Make the old one call the new one.
3. Move callers over, a few at a time, tests green after each batch.
4. Delete the old form when nothing uses it.

The code works at every step, so you can stop anywhere.

## Behaviour that is easy to change by accident

These are all observable, even when no test covers them:

- Error types and messages that callers match on.
- Log lines and metric names that dashboards and alerts parse.
- The order of side effects, and the order of returned collections.
- Names that leave the process: JSON fields, database columns, environment
  variables, command-line flags, URL paths, event names.
- A package's public exports.
- Timing and laziness: computing eagerly what was lazy, or one query becoming
  many.
- Defaults, and the handling of empty and missing values.

## When a test has to change

A test that breaks during a refactor means one of two things.

| The test was checking | What it means | Do this |
| --- | --- | --- |
| Internal details: which helper was called, a private name | The test was coupled to structure | Update it in its own step and say so |
| A result or an effect | You changed behaviour | Undo the step and find out how |

## When to stop

Stop when the change you actually needed has become easy. Make the change
easy, then make the easy change. Everything beyond that is a separate
proposal.

## Pitfalls

- **Refactor and feature in one commit.** The reviewer cannot tell which
  lines change behaviour.
- **The big rewrite.** An hour with failing tests means the steps were too
  large. Go back to green and take smaller ones.
- **Removing "dead" code without proof.** Search for dynamic use: names in
  strings, reflection, configuration, templates, and callers outside this
  repository.
- **Merging two similar blocks that are about to diverge.** Duplication is
  cheaper than the wrong abstraction.
- **Reformatting files you pass through.** It buries the real change in
  noise. Leave formatting to the formatter and its own commit.
- **Fixing bugs you notice along the way.** That changes behaviour. Note
  them; fix them separately.
