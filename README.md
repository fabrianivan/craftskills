# craftskills

Engineering workflow skills for coding agents.

A coding agent writes code well. The work around the code is where it slips:
editing before reading the callers, writing a test that cannot fail, patching
the line that crashed and leaving the cause, reporting "done" without having
run anything. craftskills is a small set of skills that give an agent a
procedure for each of those moments.

It is a [Claude Code](https://code.claude.com) plugin. The skills follow the
open [Agent Skills](https://agentskills.io) format, so they also work in
other tools that read `SKILL.md` files.

## Install

In Claude Code:

```text
/plugin marketplace add fabrianivan/craftskills
/plugin install craftskills@craftskills
```

Or from a terminal:

```bash
claude plugin marketplace add fabrianivan/craftskills
```

```bash
claude plugin install craftskills@craftskills
```

The git guard hook and two helper scripts need Node.js 20 or later.

## Skills

<!-- catalog:start -->
| Skill | What it does |
| --- | --- |
| [`add-dependency`](skills/add-dependency/SKILL.md) | Add, upgrade or remove a third-party package with care. |
| [`commit-well`](skills/commit-well/SKILL.md) | Turn working-tree changes into clean commits. |
| [`debug-root-cause`](skills/debug-root-cause/SKILL.md) | Find the root cause of a bug before changing code. |
| [`fix-ci`](skills/fix-ci/SKILL.md) | Diagnose and fix a failing CI run or broken build without weakening the checks. |
| [`open-pull-request`](skills/open-pull-request/SKILL.md) | Prepare and open a pull request that a reviewer can understand and verify quickly. |
| [`plan-change`](skills/plan-change/SKILL.md) | Plan a code change before editing. |
| [`refactor-safely`](skills/refactor-safely/SKILL.md) | Restructure code without changing its behaviour. |
| [`review-diff`](skills/review-diff/SKILL.md) | Review a code change for defects that matter. |
| [`test-first`](skills/test-first/SKILL.md) | Write a failing test that captures the wanted behaviour before changing production code, confirm it fails for the right reason, then make it pass with the smallest change. |
| [`verify-done`](skills/verify-done/SKILL.md) | Check that work does what was asked before reporting it finished. |

| Subagent | What it does |
| --- | --- |
| [`diff-reviewer`](agents/diff-reviewer.md) | Reviews a code change from a fresh context and reports defects ranked by severity. |
| [`verifier`](agents/verifier.md) | Independently checks a claim that work is finished by running the project's checks and exercising the changed behaviour, then reports the evidence. |
<!-- catalog:end -->

A skill loads on its own when a task matches its description. You can also
call one by name, for example `/craftskills:verify-done`.

## How they fit together

```text
plan-change → test-first → (write the code) → review-diff → verify-done → commit-well → open-pull-request

When something breaks:   debug-root-cause   fix-ci
When the shape is wrong: refactor-safely
When you need a package: add-dependency
```

Each skill stands alone. Use one, or all of them.

## Subagents

Two subagents give a second opinion from a fresh context. They have not seen
the reasoning behind the change, so they read what the code does.

- `diff-reviewer` reviews a diff and reports defects by severity.
- `verifier` tries to show that a "done" claim is false, and reports the
  evidence either way.

Both are read-only: they run checks and read code, and do not edit files.

## The git guard

The plugin adds one hook. Before the agent runs a git command that discards
work or skips checks, Claude Code asks you to confirm:

| Command | Why it asks |
| --- | --- |
| `git push --force` (without `--force-with-lease`) | Overwrites commits on the remote |
| `git reset --hard` | Discards uncommitted changes |
| `git clean -f` | Deletes untracked files |
| `git checkout .`, `git restore .` | Discards the whole working tree |
| `git stash clear` | Deletes every stash |
| `--no-verify` | Skips the repository's own hooks |

It never blocks a command; you decide. It is a seat belt and not a sandbox:
it does not see commands hidden inside scripts or `sh -c`.

To turn it off, set `CRAFTSKILLS_GIT_GUARD=off` in your environment, or under
`env` in your Claude Code settings:

```json
{
  "env": {
    "CRAFTSKILLS_GIT_GUARD": "off"
  }
}
```

## Rules

[rules/](rules/) holds short always-on guidance to copy into your own
`CLAUDE.md` or `AGENTS.md`. A plugin does not add instructions to every
conversation, and this one does not try to.

## Using the skills in other tools

Each folder under `skills/` is a self-contained skill in the Agent Skills
format. Copy the folders you want into the skills directory your tool reads.
The subagents and the hook are specific to Claude Code.

## What this plugin does on your machine

- The hook reads the command the agent is about to run and prints a
  decision. It runs nothing else.
- `detect-checks.js` reads project files to list test and lint commands.
- `check-commit-message.js` reads a commit message.

No script makes a network request, reads credentials or changes files. See
[SECURITY.md](SECURITY.md).

## Development

```bash
npm test
```

```bash
npm run validate
```

The validator checks every skill, subagent and manifest, the links, the
skill table above, and scans for secrets. Run `npm run catalog` after adding
or renaming a skill to rebuild the table. There are no dependencies to
install.

Eval cases live in [evals/](evals/). To compare the agent's answers with and
without the plugin:

```bash
claude plugin eval . --no-publish
```

## Contributing

New skills and fixes are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md)
first; it explains what makes a skill worth adding and how to test one.

## Licence

[MIT](LICENSE)
