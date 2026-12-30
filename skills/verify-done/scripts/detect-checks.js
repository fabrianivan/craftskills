#!/usr/bin/env node
'use strict';

/**
 * Lists the check commands a repository defines: tests, lint, type-check,
 * build, and whatever its CI workflows run.
 *
 * It only reads files. It runs nothing and makes no network requests.
 *
 * Usage: node detect-checks.js [repository-path] [--json]
 */

const fs = require('node:fs');
const path = require('node:path');

const MAX_CI_COMMANDS = 40;

function readIfExists(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function exists(file) {
  return fs.existsSync(file);
}

function nodePackageManager(root) {
  if (exists(path.join(root, 'pnpm-lock.yaml'))) return 'pnpm';
  if (exists(path.join(root, 'yarn.lock'))) return 'yarn';
  if (exists(path.join(root, 'bun.lock')) || exists(path.join(root, 'bun.lockb'))) return 'bun';
  return 'npm';
}

function kindOf(name) {
  const n = name.toLowerCase();
  if (/^(test|tests|spec|e2e|unit|integration)([:._-]|$)/.test(n)) return 'test';
  if (/^(lint|eslint|stylelint)([:._-]|$)/.test(n)) return 'lint';
  if (/^(typecheck|type-check|types|tsc)([:._-]|$)/.test(n)) return 'types';
  if (/^(format|fmt|prettier)([:._-]|$)/.test(n)) return 'format';
  if (/^(build|compile)([:._-]|$)/.test(n)) return 'build';
  if (/^(check|validate|verify|ci)([:._-]|$)/.test(n)) return 'check';
  return null;
}

function fromPackageJson(root) {
  const text = readIfExists(path.join(root, 'package.json'));
  if (!text) return [];
  let pkg;
  try {
    pkg = JSON.parse(text);
  } catch {
    return [];
  }
  const scripts = pkg && typeof pkg.scripts === 'object' && pkg.scripts ? pkg.scripts : {};
  const pm = nodePackageManager(root);
  const found = [];
  for (const name of Object.keys(scripts)) {
    const kind = kindOf(name);
    if (!kind) continue;
    const command = name === 'test' ? `${pm} test` : `${pm} run ${name}`;
    found.push({ kind, command, source: 'package.json' });
  }
  return found;
}

function fromMakefile(root) {
  const text = readIfExists(path.join(root, 'Makefile'));
  if (!text) return [];
  const found = [];
  const seen = new Set();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Za-z0-9_.-]+)\s*:(?!=)/.exec(line);
    if (!match) continue;
    const target = match[1];
    const kind = kindOf(target);
    if (!kind || seen.has(target)) continue;
    seen.add(target);
    found.push({ kind, command: `make ${target}`, source: 'Makefile' });
  }
  return found;
}

function pythonRunner(root) {
  if (exists(path.join(root, 'uv.lock'))) return 'uv run ';
  if (exists(path.join(root, 'poetry.lock'))) return 'poetry run ';
  return '';
}

function fromPython(root) {
  const pyproject = readIfExists(path.join(root, 'pyproject.toml')) || '';
  const hasPytestIni = exists(path.join(root, 'pytest.ini'));
  const isPython =
    pyproject !== '' ||
    hasPytestIni ||
    exists(path.join(root, 'setup.py')) ||
    exists(path.join(root, 'requirements.txt'));
  if (!isPython) return [];

  const run = pythonRunner(root);
  const found = [];
  const source = pyproject ? 'pyproject.toml' : 'python project files';

  if (exists(path.join(root, 'tox.ini'))) {
    found.push({ kind: 'check', command: 'tox', source: 'tox.ini' });
  }
  if (exists(path.join(root, 'noxfile.py'))) {
    found.push({ kind: 'check', command: 'nox', source: 'noxfile.py' });
  }
  if (/\[tool\.ruff/.test(pyproject) || exists(path.join(root, 'ruff.toml'))) {
    found.push({ kind: 'lint', command: `${run}ruff check .`, source });
    found.push({ kind: 'format', command: `${run}ruff format --check .`, source });
  }
  if (/\[tool\.black/.test(pyproject)) {
    found.push({ kind: 'format', command: `${run}black --check .`, source });
  }
  if (/\[tool\.mypy/.test(pyproject) || exists(path.join(root, 'mypy.ini'))) {
    found.push({ kind: 'types', command: `${run}mypy .`, source });
  }
  if (/\[tool\.pyright/.test(pyproject) || exists(path.join(root, 'pyrightconfig.json'))) {
    found.push({ kind: 'types', command: `${run}pyright`, source });
  }
  if (/\[tool\.pytest/.test(pyproject) || /\bpytest\b/.test(pyproject) || hasPytestIni) {
    found.push({ kind: 'test', command: `${run}pytest`, source });
  }
  return found;
}

function fromGo(root) {
  if (!exists(path.join(root, 'go.mod'))) return [];
  return [
    { kind: 'build', command: 'go build ./...', source: 'go.mod' },
    { kind: 'lint', command: 'go vet ./...', source: 'go.mod' },
    { kind: 'test', command: 'go test ./...', source: 'go.mod' },
  ];
}

function fromRust(root) {
  if (!exists(path.join(root, 'Cargo.toml'))) return [];
  return [
    { kind: 'format', command: 'cargo fmt --check', source: 'Cargo.toml' },
    { kind: 'build', command: 'cargo check', source: 'Cargo.toml' },
    { kind: 'lint', command: 'cargo clippy', source: 'Cargo.toml' },
    { kind: 'test', command: 'cargo test', source: 'Cargo.toml' },
  ];
}

/**
 * Pulls the text of every `run:` step out of a workflow file. This is a line
 * scanner, not a YAML parser: enough to show what CI executes.
 */
function runStepsFromWorkflow(text) {
  const lines = text.split(/\r?\n/);
  const commands = [];
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(lines[i]);
    if (!match) continue;
    const value = match[2].trim();
    if (/^[|>][+-]?$/.test(value)) {
      const keyIndent = lines[i].search(/\S/);
      for (let j = i + 1; j < lines.length; j += 1) {
        const line = lines[j];
        if (line.trim() === '') continue;
        if (line.search(/\S/) <= keyIndent) break;
        commands.push(line.trim());
        i = j;
      }
    } else if (value !== '') {
      commands.push(value.replace(/^(['"])(.*)\1$/, '$2'));
    }
  }
  return commands.filter((command) => !command.startsWith('#'));
}

function fromCi(root) {
  const dir = path.join(root, '.github', 'workflows');
  let files;
  try {
    files = fs.readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).sort();
  } catch {
    return [];
  }
  const found = [];
  for (const name of files) {
    const text = readIfExists(path.join(dir, name));
    if (!text) continue;
    for (const command of runStepsFromWorkflow(text)) {
      if (found.length >= MAX_CI_COMMANDS) return found;
      found.push({ kind: 'ci', command, source: `.github/workflows/${name}` });
    }
  }
  return found;
}

function detect(root) {
  return [
    ...fromPackageJson(root),
    ...fromMakefile(root),
    ...fromPython(root),
    ...fromGo(root),
    ...fromRust(root),
    ...fromCi(root),
  ];
}

function format(checks) {
  if (checks.length === 0) {
    return [
      'No check commands found.',
      'Look in the README, the contributing guide and any CI configuration',
      'for how this project is tested, and ask the user if none says.',
    ].join('\n');
  }
  const local = checks.filter((check) => check.kind !== 'ci');
  const ci = checks.filter((check) => check.kind === 'ci');
  const out = [];
  if (local.length > 0) {
    out.push('Checks this repository defines:');
    for (const check of local) {
      out.push(`  [${check.kind}] ${check.command}    (${check.source})`);
    }
  }
  if (ci.length > 0) {
    if (out.length > 0) out.push('');
    out.push('Commands its CI runs:');
    for (const check of ci) {
      out.push(`  ${check.command}    (${check.source})`);
    }
  }
  return out.join('\n');
}

function main(argv) {
  const args = argv.slice(2);
  const asJson = args.includes('--json');
  const target = args.find((arg) => !arg.startsWith('--')) || '.';
  const root = path.resolve(target);

  if (!exists(root) || !fs.statSync(root).isDirectory()) {
    process.stderr.write(`detect-checks: not a directory: ${target}\n`);
    return 2;
  }

  const checks = detect(root);
  process.stdout.write(asJson ? `${JSON.stringify(checks, null, 2)}\n` : `${format(checks)}\n`);
  return 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv);
}

module.exports = { detect, format, runStepsFromWorkflow, kindOf };
