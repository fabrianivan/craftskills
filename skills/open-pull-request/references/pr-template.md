# Pull request description template

Use this when the repository has no template of its own. Delete a section
only when it truly does not apply; "None known" is a better answer than a
missing heading.

```markdown
## What and why

<The problem in one or two sentences. What this change does about it.>

Fixes #<issue>

## How it works

<Only if the approach is not obvious from the diff. The decision you made,
and the alternative you rejected and why.>

## How to test

<Exact commands or steps, with the expected result.>

Ran: <the checks you ran and their outcome>

## Risk

<What could break. Migrations, feature flags, compatibility. How to roll
back. Or: None known.>

## Not included

<What was deliberately left out. Follow-up issues.>
```

## For larger changes, add

```markdown
## Reading order

1. <file or commit to start with, and what it sets up>
2. <the core of the change>
3. <the mechanical remainder, which can be skimmed>
```

## For visible changes, add

```markdown
## Screenshots

| Before | After |
| --- | --- |
| <image> | <image> |
```
