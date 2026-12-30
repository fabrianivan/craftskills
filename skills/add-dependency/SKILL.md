---
name: add-dependency
description: Add, upgrade or remove a third-party package with care. Confirm it is needed, verify the exact package exists and is the one intended, check its maintenance, licence and install scripts, install with the project's own package manager, and verify the lockfile and build. Use when about to run npm install, pip install, cargo add, go get or similar, when suggesting a library, when bumping a version, or when resolving a dependency or lockfile conflict.
---

# Add a dependency

Installing a package runs someone else's code on the user's machine and ships
it in their product. Two risks are specific to an agent doing it:

- **Names recalled from memory can be wrong.** A name that is one character
  off, or that never existed, may have been registered by someone who
  expected that mistake.
- **APIs recalled from memory can be out of date.** The installed version is
  the only authority on what the package offers.

## Adding a package

1. **Confirm the need.**
   - Does the language or runtime already do this?
   - Does the project already depend on something that does? Search the
     manifest before adding a second HTTP client or date library.
   - Is the part you need under about thirty lines? Then write it.

2. **Verify the package before installing it.** Ask the registry, through
   the package manager, without installing:

   | Ecosystem | Read-only lookup |
   | --- | --- |
   | npm | `npm view <name> name version license repository.url time.created time.modified` |
   | Python | `pip index versions <name>` |
   | Rust | `cargo search <name> --limit 5` |
   | Go | `go list -m -versions <module>` |

   Check that the spelling is exact, that the repository link leads to the
   project you mean, that it has a release history, and when it was last
   published. A name that came from your memory, and not from the project's
   documentation or the user, is unverified until the registry entry and its
   repository agree.

3. **Stop and ask the user when you see a warning sign.**
   - The package does not exist. Do not try variations until one installs.
   - The name differs from a well-known package by a character, a hyphen or
     a scope.
   - It was first published days ago, or has a single version.
   - There is no repository link, or the repository is archived.
   - It runs an install script and is not a well-known native module.

4. **Check the licence** against the project's own licence and any stated
   policy. A copyleft licence going into a permissive or closed project is
   a question for the user, not a detail.

5. **Install with the project's package manager.** The lockfile says which:

   | Lockfile | Use |
   | --- | --- |
   | `package-lock.json` | npm |
   | `pnpm-lock.yaml` | pnpm |
   | `yarn.lock` | yarn |
   | `bun.lock`, `bun.lockb` | bun |
   | `uv.lock` | uv |
   | `poetry.lock` | poetry |
   | `Cargo.lock` | cargo |
   | `go.sum` | go |

   Never create a second lockfile. Put the package in the right group
   (runtime or development), and follow the project's pinning style.

6. **Read what changed.** `git diff --stat` should show the manifest and
   one lockfile. Look at how many packages the lockfile gained. Two hundred
   new transitive packages for one helper is worth reporting.

7. **Read the installed version's interface** before writing code against
   it: its bundled README, type definitions or docstrings. Do not rely on
   what you remember of an older version.

8. **Build and run the tests.**

9. **Tell the user** what was added, the version, why, its licence, and how
   many packages came with it.

## Upgrading

1. Note the current and target versions and what the jump means under
   semantic versioning.
2. **Read the changelog or release notes for every version in between.**
   Read the real file; do not recall it.
3. Upgrade one package, or one closely related group, per commit. A break
   can then be bisected to a single bump.
4. For a major version, search the codebase for each changed or removed API.
5. Build and run the tests.

## Removing

Search for every use first: imports, configuration files, scripts, CI
workflows and documentation. Remove with the package manager so the lockfile
follows. Build and run the tests.

## Lockfile conflicts

Do not merge a lockfile by hand. Resolve the manifest, take either side's
lockfile whole, then run the package manager's install so it regenerates the
rest. Check the result with `git diff --stat`.

## Not without the user's say-so

- Installing through a script piped from the network into a shell.
- Forcing past a resolution or peer-dependency error (`--force`,
  `--legacy-peer-deps`, overrides). The error is information; find out what
  conflicts and report it.
- Adding a registry, an index URL or a git dependency.
- Global or system-wide installs, or anything needing elevated rights.
- Turning off install-script or signature protections.

## Pitfalls

- **Installing to try something, then leaving it in.** Remove what you did
  not end up using.
- **`npm install` when you meant to install what is locked.** It may rewrite
  the lockfile. `npm ci` installs exactly what is recorded.
- **Floating versions** such as `latest` or `*`. The build changes without
  a commit.
- **Fixing a failed install by switching package manager.** That produces a
  second lockfile and two versions of the truth.
