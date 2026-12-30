---
name: debug-root-cause
description: Find the root cause of a bug before changing code. Reproduce it, narrow down where it happens, test one hypothesis at a time, and confirm the cause explains every symptom. Use when something is broken, flaky, slow or behaving unexpectedly, when an error or stack trace is pasted, when a first fix did not work, or when the user says debug, investigate, "why is this happening" or "it worked before".
---

# Debug to the root cause

The failure this skill prevents: read the stack trace, find a plausible line,
add a null check, watch the error disappear, and leave the bug in place.

**Rule:** no fix until you can say "X happens because Y" and point to an
observation that would have been different if Y were false.

## Procedure

1. **Reproduce it.** Get the exact command, input and environment, run it, and
   capture the real output. If you cannot reproduce it, that is the first
   finding: the difference between your setup and the reporter's (version,
   data, configuration, timing) is the lead to follow.

2. **Make the reproduction small and fast.** One test or one command that takes
   seconds. You will run it many times.

3. **Read the whole error.** Start from the first error, not the last; later
   ones are often consequences. In a stack trace, find the frame in project
   code nearest the failure. Search the codebase for the exact message text.

4. **Narrow down where it happens.** Pick the method that matches the
   situation:

   | Situation | Method |
   | --- | --- |
   | It worked before | Bisect the history. See [references/bisect.md](references/bisect.md) |
   | One input works, another fails | Shrink the failing input by halves until it is minimal |
   | A long pipeline gives a wrong result | Inspect the value at the midpoint, then halve again |
   | Works on one machine, fails on another | Compare versions, environment variables, configuration and data |
   | Fails only sometimes | Suspect shared state, ordering, time or concurrency. Run it 30 times to get a failure rate, then try a fixed seed, a single worker, or the test alone |

5. **State a hypothesis you can test.** Write it down: "I think X because Y.
   If that is true, doing Z will show W." Then do Z. Change one thing at a
   time, and undo experiments that did not confirm anything.

6. **Look at real values.** Print or log what the suspected code actually
   receives, or use a debugger. Do not reason about what the value "must" be.
   Remove the instrumentation afterwards.

7. **Confirm the cause.** It must explain every symptom, including "why now"
   and "why only sometimes". Then ask why once more: the value is null here,
   but why was it null? Stop at the level where a fix prevents this kind of
   bug, not only this instance.

8. **Fix at the cause.** Turn the reproduction into a failing test, fix where
   the bad state is produced rather than where it crashes, and search for the
   same mistake in sibling code.

## After three failed hypotheses

Stop. Your picture of the system is wrong somewhere. List your assumptions and
check each, cheapest first. The most common false one: **the code you are
editing is not the code that is running.** Check for a stale build, a cached
artefact, the wrong branch, a different service version, or a feature flag.

## Symptom patch or cause fix

| Symptom patch | Cause fix |
| --- | --- |
| Return early when the value is missing at the crash site | Find where the value should have been set and fix that |
| Wrap the call in a catch-all and log | Handle the specific failure where something useful can be done |
| Raise the timeout, add a retry, add a sleep | Find what is slow, or which two things race |
| Mark the test as flaky or rerun until green | Find the state the tests share |
| Special-case the reported input | Find the rule the input broke |

A symptom patch is sometimes the right call, for example to stop the bleeding
in production. Label it as one and keep looking.

## Report format

```text
Symptom: <what was observed>
Reproduction: <command or test>
Root cause: <X happens because Y>
Evidence: <the observation that confirms it>
Fix: <what changed and where>
Verified by: <reproduction now passes, plus tests run>
Not verified: <anything you could not check>
```

## Pitfalls

- **Fixing a bug you never reproduced.** When reproduction is truly impossible
  (it only happens in production), say plainly that the fix is unverified.
- **Changing several things at once.** When it starts working you will not
  know which change mattered, and the others stay in as noise.
- **Trusting names, comments or docs over the code.** They describe what
  someone meant. Read what it does.
- **Calling a failure "flaky" without evidence.** Flaky means the same commit
  passed and failed. Until you have seen both, it is just failing.
- **Leaving the tree dirty.** Before fixing, the diff should contain nothing
  but instrumentation you are about to remove.
