---
name: plan-change
description: Plan a code change before editing. Locate the code that must change, read its callers and tests, choose the smallest design that fits the existing patterns, and write a short plan with a verification step for each part. Use when a task touches more than one file, changes a public interface or data shape, lands in unfamiliar code, or when the user asks to plan, design, scope or "think before coding".
---

# Plan a change

Most wasted work comes from editing before understanding. The change lands in the
wrong layer, duplicates a helper that already exists, or breaks a caller nobody
read. A ten-minute plan built from the code itself prevents all three.

Skip this skill for a typo, a one-line fix, or an edit the user spelled out exactly.

## Procedure

1. **State the goal as observable behaviour.** Write one sentence of the form
   "After this change, X does Y when Z." If you cannot write it, ask the user one
   question: the one whose answer would change the design. Do not ask what the
   code can tell you.

2. **Find where the behaviour lives.** Search for something the user can see: the
   error message, route, command name, label or log line. Follow the calls inward
   until you reach the function that makes the decision you need to change.
   File names are hints, not answers; open the file.

3. **Read outward from the change site.**
   - Every caller of what you will modify (search for the symbol).
   - The tests that cover it. They show which behaviour is relied upon.
   - The nearest feature that already does something similar. That is your
     pattern to follow.

4. **List what changes, by file.** Also list what must stay the same: public
   signatures, stored data, output formats other code parses.

5. **Choose the smallest design that works.** Use the table below.

6. **Decide how each step will be verified before starting it.** Name the test,
   the command or the output you will look at. A step with no check is a guess.

7. **Order the steps so the code works after each one.** You can then stop, commit
   or hand over at any point.

## Choosing the design

| Situation | Do this |
| --- | --- |
| An existing pattern covers the case | Follow it, even if you would design it differently |
| The logic already exists somewhere | Reuse or extend it; do not write a second copy |
| You want a new abstraction | Wait until there are three concrete uses; two is a coincidence |
| A public interface or stored data shape must change | Plan compatibility or migration, and tell the user before starting |
| Two designs look equal | Pick the one with the smaller diff and say which you rejected |

## Plan format

Keep it under about fifteen lines.

```text
Goal: After this change, <X does Y when Z>.
Not doing: <nearby things deliberately left alone>

Steps:
1. <file>: <change> — verify: <test or command>
2. <file>: <change> — verify: <test or command>

Risks: <what could break, who calls this>
Open question: <only if the code could not answer it>
```

A plan much longer than the diff it describes usually means a bigger change is
hiding inside the task. Say so instead of planning it quietly.

## Example

Task: "Orders with a negative quantity should be rejected."

Weak plan:

```text
1. Add validation to the order code.
2. Add tests.
```

Useful plan:

```text
Goal: POST /orders returns 422 when any line has quantity < 1.
Not doing: changing how existing negative-quantity orders are stored.

Steps:
1. api/schemas.py: add a lower bound to OrderLine.quantity, next to the sku
   check — verify: new test in tests/api/test_orders.py fails, then passes.
2. api/orders.py: no change needed; create_order already returns 422 on
   schema errors — verify: curl with quantity -3 returns 422.

Risks: the bulk import in jobs/import_orders.py builds OrderLine directly and
would now raise. Checked: it catches schema errors and logs the row.
```

The second plan names files, shows the pattern being followed, and found a
caller that the first plan would have broken.

## Signs the plan is wrong

Stop and plan again when any of these happens:

- You are editing a file that is not in the plan for the third time.
- A test you did not expect to touch needs a new expected value.
- You find a second place that implements the same logic.
- A step turns out to need a change to a public interface.

## Pitfalls

- **Planning from memory of similar projects.** This repository has its own
  conventions; read them.
- **"Refactor first" steps the goal does not need.** Restructuring is separate
  work with its own risks. Propose it; do not fold it in.
- **Plans with no "not doing" line.** Scope grows where nothing marks the edge.
- **Asking permission for every step.** One plan, one approval when the user
  wants to see it, then carry it out.
