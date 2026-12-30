# Working on this repository

This file is for coding agents (and people) changing craftskills itself. To
use the skills, see [README.md](README.md).

## What this is

A Claude Code plugin: ten workflow skills, two subagents and one hook. The
skills are also usable on their own in any tool that reads the Agent Skills
format.

## Layout

| Path | Contents |
| --- | --- |
| `.claude-plugin/` | `plugin.json` and `marketplace.json` |
| `skills/<name>/SKILL.md` | One folder per skill, with optional `scripts/` and `references/` |
| `agents/` | Subagents, one Markdown file each |
| `hooks/hooks.json` | Hook registration. The logic is in `scripts/hooks/` |
| `rules/` | Guidance for users to copy. Not loaded by the plugin |
| `scripts/` | Validator, catalog builder, hook script |
| `tests/` | Tests for everything under `scripts/` and the skill scripts |
| `evals/` | Eval cases for `claude plugin eval` |

## Commands

```bash
npm test            # run the tests
npm run validate    # check skills, manifests, links, catalog, secrets
npm run catalog     # rebuild the skill table in README.md
```

Run all three before saying a change is finished.

## Rules for changes

- **No dependencies.** Scripts use Node.js built-ins only, so the plugin
  works without an install step and has no supply chain of its own.
- **Scripts only read.** No network requests, no writing outside the
  repository's own generated files, no credentials.
- **Cross-platform.** Build paths with `node:path`. Do not assume a POSIX
  shell.
- **Skill names equal folder names**, lowercase with hyphens.
- **A skill's first sentence says what it does.** The README table is built
  from it. Then a sentence starting "Use when".
- **Versions move together**: `plugin.json`, `marketplace.json`,
  `package.json` and the latest heading in `CHANGELOG.md`. The validator
  fails when they disagree.
- **Do not add a root `CLAUDE.md`.** Claude Code does not load one from a
  plugin, and its validator warns about it. This file is the place for
  repository guidance.
- **Write plainly.** Reasons over commands; no capital-letter emphasis.

## Adding a skill

1. Create `skills/<name>/SKILL.md`. [CONTRIBUTING.md](CONTRIBUTING.md) has
   the template and the standard a skill must meet.
2. Run `npm run catalog`, then `npm run validate` and `npm test`.
3. Try it: `claude --plugin-dir .`, give a task that should trigger it, and
   compare with a session that does not have the plugin.
4. Add a line to `CHANGELOG.md`.
