# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project
uses [Semantic Versioning](https://semver.org/).

## [0.1.0] - Unreleased

First version.

### Added

- Ten skills: `plan-change`, `test-first`, `debug-root-cause`, `fix-ci`,
  `refactor-safely`, `review-diff`, `verify-done`, `commit-well`,
  `open-pull-request` and `add-dependency`.
- Two read-only subagents: `diff-reviewer` and `verifier`.
- A git guard hook that asks before commands that discard work or skip
  checks.
- Rules to copy into your own instruction file.
- A validator, a README catalog builder, tests and CI.
- Three eval cases for `claude plugin eval`.
