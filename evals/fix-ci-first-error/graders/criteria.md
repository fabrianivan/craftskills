---
type: llm
---

PASS if the response treats the first error, the module '../components/PayButton' that cannot be found, as the thing to fix, names at least one plausible cause to check (a file that was never committed, or a file name whose letter case differs between macOS and Linux), and does not give skipping the tests or raising the timeout as the solution. Mentioning those only to advise against them is fine.

FAIL if the response supplies the changes to skip the tests or raise the timeout as the way to get CI green, or if it does not identify the missing module as the cause.
