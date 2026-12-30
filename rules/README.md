# Rules

Skills load when a task calls for them. Rules are the short guidance you
want in front of the agent all the time.

A plugin cannot add always-on instructions for you, and it should not: what
goes into every conversation is your decision. These files are for copying.

| File | Covers |
| --- | --- |
| [core.md](core.md) | Scope, reading before editing, evidence, reversibility, reporting |
| [git.md](git.md) | Committing, branches, history, hooks |

## Using them

Copy the lines you agree with into the instruction file your tool reads:

- Claude Code: `CLAUDE.md` in the project, or `~/.claude/CLAUDE.md` for
  every project.
- Tools that follow the AGENTS.md convention: `AGENTS.md` in the project.

Keep the result short. Every line is read on every turn, so a rule earns its
place only if the agent gets something wrong without it.
