# Git rules

Short, always-on guidance for working in a shared repository. Copy what
suits you into your own `CLAUDE.md` or `AGENTS.md`.

- Commit and push only when asked. Work left in the tree is easy to review;
  a surprise commit is not.
- On the default branch of a repository that uses pull requests, create a
  branch before committing.
- Read `git status` before staging. Stage by path, so local configuration,
  logs and build output stay out.
- One commit, one reason to change. Keep refactoring apart from behaviour
  changes so a reviewer can tell them apart.
- Write the subject in the imperative, within 72 characters, and say why in
  the body. Follow the repository's existing convention where it has one.
- Never commit secrets. If one was committed, say so at once: it has to be
  rotated, not only deleted.
- Do not rewrite history that exists anywhere but your machine, unless
  asked. When a force push is needed, use `--force-with-lease`, and never on
  the default branch.
- Do not bypass hooks. A failing hook is reporting a problem; fix it.
- Do not change git configuration, including the author identity.
- Before `reset --hard`, `clean`, or discarding the working tree, check what
  would be lost and confirm with the user.
