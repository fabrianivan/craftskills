# Contributing to craftskills

Thank you for wanting to help. This guide covers what belongs here, how to
write a skill, and how to check your work before opening a pull request.

## What belongs here

craftskills is about the engineering workflow: planning, testing, debugging,
reviewing, verifying, committing. It is language-agnostic on purpose. A skill
about one framework or language belongs in a collection for that ecosystem.

The collection is kept small. A new skill is welcome when:

- An agent handles the situation poorly by default, and you can show it.
- The skill gives a procedure, decision criteria or examples that the agent
  would not produce unprompted.
- It does not overlap an existing skill. If it does, improve that one.

A skill that restates what a capable model already knows adds reading cost
and nothing else. "Write clean code" is not a skill.

## Set up

```bash
gh repo fork fabrianivan/craftskills --clone
```

```bash
npm test
```

```bash
npm run validate
```

You need Node.js 20 or later. There is nothing to install.

## Writing a skill

Create `skills/<skill-name>/SKILL.md`:

```markdown
---
name: skill-name
description: What the skill does, in one sentence. The steps it takes, in another. Use when <the situations and the words a user would type>.
---

# Title

Why this skill exists: the failure it prevents.

## Procedure

1. A step, with the reason for it.
2. Another step.

## Example

A weak version and a good version, side by side.

## Pitfalls

- A mistake, and what to do about it.
```

### Rules the validator enforces

- The folder name is lowercase letters, digits and single hyphens, at most
  64 characters, and equals `name` in the frontmatter.
- The description is at most 1024 characters and contains a sentence
  starting "Use when".
- `SKILL.md` is at most 500 lines.
- Every file under `scripts/`, `references/` or `assets/` is mentioned in
  `SKILL.md`, and every such mention points at a file that exists.
- Relative links resolve.

### What makes a skill good

**The description is the trigger.** It is all the agent reads when deciding
whether to load the skill. Make the first sentence say what the skill does;
the README table is built from it. Then say when to use it, in the words a
user would type: "fix the build", "it passes locally".

**Give reasons.** "Run the whole file, because fixes break neighbours" works
better than "ALWAYS run the whole file". An agent that knows the reason can
handle the case you did not think of.

**Be concrete.** Commands, a decision table, a report format, a good example
next to a bad one. Leave out general advice.

**Keep it short.** Put long reference material in `references/` and link to
it, so it is read only when needed.

**Use a script for a step that must go the same way every time.** Scripts
are plain Node.js with no dependencies, work on macOS, Linux and Windows,
only read, and have tests in `tests/`.

**Write plainly.** Short sentences, no hype, no capital-letter commands.

## Testing a skill

Automated checks tell you the file is well formed. They cannot tell you the
skill helps. Before opening a pull request:

1. Load the plugin from your checkout:

   ```bash
   claude --plugin-dir .
   ```

2. Give the agent a realistic task that should trigger the skill, without
   naming the skill. Check that it loads.
3. Run the same task in a fresh session without the plugin. Compare the two
   results. If you cannot see a difference, the skill is not doing anything
   yet.

Add an eval case under `evals/` when the difference can be judged from the
answer alone. See the existing cases for the layout. Run them with:

```bash
claude plugin eval . --no-publish
```

## Subagents, hooks and scripts

These run with the user's permissions on the user's machine, so the bar is
higher. A pull request that adds or changes one is reviewed for the
following, and will not be merged without them:

- No network requests.
- No reading of credentials, tokens or files outside the project being
  worked on.
- No deleting or overwriting files.
- No instruction to skip a permission prompt or a safety check.
- Hook logic lives in a script under `scripts/hooks/`, has tests, has an off
  switch, and stays silent if it fails.
- Subagents are read-only unless there is a strong reason, stated in the
  pull request.

The collection has one hook. A second one needs a good argument.

## Pull requests

- One skill or one fix per pull request.
- `npm test` and `npm run validate` pass. Run `npm run catalog` if you added
  or renamed a skill.
- Say what the agent did without the change and what it does with it. Paste
  the two results if you can.
- Add a line to `CHANGELOG.md` under the unreleased heading.

## Reporting problems

Open an issue for a skill that gave bad advice or did not trigger when it
should have. Include the task you gave the agent. For anything that could
harm users, follow [SECURITY.md](SECURITY.md) and report it privately.

## Conduct

This project follows the [code of conduct](CODE_OF_CONDUCT.md).
