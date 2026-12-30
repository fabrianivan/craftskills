# Security

Skills, subagents and hooks run inside your agent, with your permissions.
A collection like this one is something you have to be able to trust, so
this page says what the plugin does and how to report a problem.

## What the plugin does

- **Skills** are Markdown instructions. They do nothing until the agent
  follows them, and the agent's own permission prompts still apply.
- **The hook** (`scripts/hooks/guard-git.js`) runs before each shell command
  the agent issues. It reads the command, and may ask you to confirm it. It
  runs nothing, changes nothing, and stays silent if it fails.
- **Two helper scripts** read project files or a commit message and print
  text.
- **Subagents** are limited to read and shell tools, and are told not to
  edit, commit or install.

Nothing here makes a network request, reads credentials, or writes outside
this repository's own generated files. There are no dependencies, so there
is no third-party code to audit.

## What to check before trusting any skills plugin

- Read `hooks/hooks.json` and every script it calls. Hooks run without
  asking.
- Search the skills for instructions to skip permission prompts, to pipe a
  download into a shell, or to send data somewhere.
- Install from the original repository, not a copy.

## Reporting a vulnerability

Please report privately. On the repository page, open the **Security** tab
and choose **Report a vulnerability**. Do not open a public issue for
something that could harm users.

Worth reporting:

- A skill, subagent or script that can be made to do harm: delete data, leak
  secrets, run unintended commands.
- A way past the git guard that a user would reasonably expect it to catch.
- Text in a skill that weakens the agent's safety behaviour.

Include what you did, what happened, and what you expected. You will get a
reply as soon as the maintainer can manage; this is a volunteer project and
cannot promise a response time.

## Supported versions

Fixes go into the latest release.
