---
name: test-first
description: Write a failing test that captures the wanted behaviour before changing production code, confirm it fails for the right reason, then make it pass with the smallest change. Use when fixing a bug, adding a feature with clear inputs and outputs, changing behaviour that tests cover, or when the user mentions TDD, red-green, a regression test, or "write a test first".
---

# Test first

A test written after the code tends to assert what the code does, not what it
should do. It has also never been seen failing, so nobody knows whether it can.
Writing the test first fixes both.

## Procedure

1. **Learn how this repository tests.** Find the existing test closest to the
   code you will change. Copy its structure, runner, fixtures and naming. Run
   that file before touching anything, to confirm you can run tests and that
   they pass now.

2. **Write one test for one behaviour.** Name it after the behaviour. Assert on
   outputs and observable effects, not on which internal functions were called.

3. **Run it and read the failure.**

   | Result | Meaning | Next |
   | --- | --- | --- |
   | Assertion fails, showing the wrong value or the missing behaviour | Right reason | Go to step 4 |
   | Import error, syntax error, fixture error, timeout | Wrong reason | Fix the test until the failure is about the behaviour |
   | Test passes | The behaviour already exists, or the test does not test what you think | Find out which before writing any code |

   A test that passes straight away is most often asserting on a mock, using
   the wrong input, or not being collected by the runner at all.

4. **Make it pass with the smallest change.** Resist adding behaviour that no
   test asks for.

5. **Run the surrounding tests**, not only the new one. Run the whole file at
   least, and the suite when it is quick.

6. **Tidy up while green.** Rename, remove duplication, then run again.

7. **Repeat for the next behaviour.** One test at a time. Ten tests written up
   front lose the signal of which behaviour broke.

## Bug fixes

The test should reproduce the bug as reported: same input, same path through
the code. Keep the failing output. "Failed before, passes after" is the
strongest evidence a fix can have, and it belongs in the pull request.

## When the test was written after the code

Prove it can fail. Break the production line it should protect (or stash the
fix), run the test, watch it go red, then restore. If it stays green, it is not
protecting anything.

## Example

Asserts on wiring. Passes even when the total is wrong:

```python
def test_discount():
    pricing = Mock()
    cart = Cart(pricing)
    cart.apply_discount("SAVE10")
    pricing.apply.assert_called_once()
```

Asserts on behaviour. Fails when the total is wrong, whatever the internals:

```python
def test_discount_code_takes_ten_percent_off_the_total():
    cart = Cart(items=[Item(price=200)])
    cart.apply_discount("SAVE10")
    assert cart.total == 180
```

## What to replace with a fake

Replace only what is slow, random or outside the process: network calls, the
clock, randomness, third-party services. Use the real thing for your own code.
A test where everything is mocked tests the mocks.

## When test-first does not fit

- **Exploring an approach.** Spike freely, throw the spike away, then build
  the kept version test-first.
- **Pure layout or styling.** Check it by looking at it.
- **No test setup in the repository.** Say so. Do not build a test framework
  unasked. Offer the smallest check that works, such as a script that exits
  non-zero on failure.

## Pitfalls

- **Changing an existing test's expected value to get back to green.** That
  changes the specification. Do it only when the behaviour change is the goal,
  and say so in the report.
- **Testing private helpers.** Test through the public entry point so the
  internals stay free to change.
- **Snapshot tests for logic.** Reviewers approve snapshot updates without
  reading them. Assert the specific values that matter.
- **Sleeping to wait for something.** Wait on the condition, or control the
  clock.
- **Reporting "tests pass" from the new test alone.** Step 5 exists because
  fixes break neighbours.
