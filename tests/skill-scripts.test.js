'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const DETECT = path.join(__dirname, '..', 'skills', 'verify-done', 'scripts', 'detect-checks.js');
const CHECK_MESSAGE = path.join(__dirname, '..', 'skills', 'commit-well', 'scripts', 'check-commit-message.js');

const { detect, format, runStepsFromWorkflow } = require(DETECT);
const { check } = require(CHECK_MESSAGE);

function project(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craftskills-project-'));
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return root;
}

function commands(root) {
  return detect(root).map((item) => item.command);
}

/* ------------------------------------------------------- detect-checks */

test('detect-checks reads package.json scripts with the right package manager', () => {
  const root = project({
    'package.json': JSON.stringify({
      scripts: { test: 'vitest', lint: 'eslint .', build: 'tsc', start: 'node server.js', 'test:e2e': 'x' },
    }),
    'pnpm-lock.yaml': '',
  });
  try {
    assert.deepEqual(commands(root), ['pnpm test', 'pnpm run lint', 'pnpm run build', 'pnpm run test:e2e']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks falls back to npm without a lockfile', () => {
  const root = project({ 'package.json': JSON.stringify({ scripts: { test: 'node --test' } }) });
  try {
    assert.deepEqual(commands(root), ['npm test']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks reads check targets from a Makefile and skips the rest', () => {
  const root = project({ Makefile: 'VERSION := 1\n\ntest: build\n\tgo test ./...\n\nbuild:\n\tgo build\n\ndeploy:\n\t./deploy\n' });
  try {
    assert.deepEqual(commands(root), ['make test', 'make build']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks knows Go, Rust and Python projects', () => {
  const go = project({ 'go.mod': 'module example\n' });
  const rust = project({ 'Cargo.toml': '[package]\nname = "x"\n' });
  const python = project({
    'pyproject.toml': '[tool.ruff]\nline-length = 100\n\n[tool.pytest.ini_options]\n\n[tool.mypy]\n',
    'uv.lock': '',
  });
  try {
    assert.deepEqual(commands(go), ['go build ./...', 'go vet ./...', 'go test ./...']);
    assert.deepEqual(commands(rust), ['cargo fmt --check', 'cargo check', 'cargo clippy', 'cargo test']);
    assert.deepEqual(commands(python), [
      'uv run ruff check .',
      'uv run ruff format --check .',
      'uv run mypy .',
      'uv run pytest',
    ]);
  } finally {
    for (const root of [go, rust, python]) fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks lists the commands CI runs', () => {
  const workflow = [
    'jobs:',
    '  check:',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - run: npm ci',
    '      - name: Test',
    '        run: |',
    '          npm run lint',
    '          npm test',
    '      - run: "npm run build"',
    '',
  ].join('\n');
  assert.deepEqual(runStepsFromWorkflow(workflow), ['npm ci', 'npm run lint', 'npm test', 'npm run build']);

  const root = project({ '.github/workflows/ci.yml': workflow });
  try {
    const found = detect(root);
    assert.equal(found.length, 4);
    assert.ok(found.every((item) => item.kind === 'ci' && item.source === '.github/workflows/ci.yml'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks says so when it finds nothing', () => {
  const root = project({ 'notes.txt': 'nothing here' });
  try {
    assert.deepEqual(detect(root), []);
    assert.match(format([]), /No check commands found/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks runs from the command line, as text and as JSON', () => {
  const root = project({ 'go.mod': 'module example\n' });
  try {
    const text = spawnSync(process.execPath, [DETECT, root], { encoding: 'utf8' });
    assert.equal(text.status, 0);
    assert.match(text.stdout, /\[test\] go test \.\/\.\.\./);

    const json = spawnSync(process.execPath, [DETECT, root, '--json'], { encoding: 'utf8' });
    assert.equal(json.status, 0);
    assert.equal(JSON.parse(json.stdout).length, 3);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('detect-checks exits 2 for a path that is not a directory', () => {
  const result = spawnSync(process.execPath, [DETECT, path.join(os.tmpdir(), 'craftskills-no-such-dir')], {
    encoding: 'utf8',
  });
  assert.equal(result.status, 2);
});

/* ------------------------------------------------- check-commit-message */

test('check-commit-message accepts a well-formed message', () => {
  const message = [
    'Reject order lines with a quantity below one',
    '',
    'Orders with a negative quantity were accepted and produced a negative',
    'total (#482). Validate in OrderLine so the API and the bulk import',
    'share the check.',
    '',
    'Refs: #482',
    '',
  ].join('\n');
  assert.deepEqual(check(message), { errors: [], warnings: [] });
});

test('check-commit-message accepts a conventional-commit subject', () => {
  assert.deepEqual(check('fix(orders): reject negative quantities\n').errors, []);
});

test('check-commit-message rejects an empty message', () => {
  assert.match(check('\n\n').errors[0], /subject line is empty/);
});

test('check-commit-message rejects subjects that say nothing', () => {
  for (const subject of ['fix bug', 'Update', 'WIP', 'chore: changes', 'address review comments']) {
    assert.ok(
      check(subject).errors.some((error) => /does not say what changed/.test(error)),
      `expected "${subject}" to be rejected`,
    );
  }
});

test('check-commit-message rejects a subject over 72 characters and warns over 50', () => {
  assert.match(check('A'.repeat(73)).errors[0], /limit is 72/);
  const result = check(`Add ${'a'.repeat(56)}`);
  assert.deepEqual(result.errors, []);
  assert.match(result.warnings[0], /aim for 50/);
});

test('check-commit-message rejects a trailing full stop', () => {
  assert.ok(check('Add the thing.').errors.some((error) => /full stop/.test(error)));
});

test('check-commit-message requires a blank second line', () => {
  assert.ok(check('Add the thing\nand more text').errors.some((error) => /second line must be blank/.test(error)));
});

test('check-commit-message warns about past tense and long body lines', () => {
  const result = check(`Added the thing\n\n${'word '.repeat(20)}\n`);
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((warning) => /imperative/.test(warning)));
  assert.ok(result.warnings.some((warning) => /wrap at 72/.test(warning)));
});

test('check-commit-message leaves long links and git comment lines alone', () => {
  const message = `Add the thing\n\nhttps://example.com/${'a'.repeat(90)}\n# ${'comment '.repeat(20)}\n`;
  assert.deepEqual(check(message), { errors: [], warnings: [] });
});

test('check-commit-message runs from the command line and reads standard input', () => {
  const good = spawnSync(process.execPath, [CHECK_MESSAGE], { input: 'Add the thing\n', encoding: 'utf8' });
  assert.equal(good.status, 0);
  assert.equal(good.stdout, 'ok\n');

  const bad = spawnSync(process.execPath, [CHECK_MESSAGE, '-'], { input: 'fix bug\n', encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /error: /);
});
