'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { test } = require('node:test');
const { splitCommands, evaluate, decide } = require('../scripts/hooks/guard-git');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'hooks', 'guard-git.js');

function ids(command) {
  return evaluate(command).map((rule) => rule.id);
}

const FLAGGED = [
  ['git push --force', 'force-push'],
  ['git push -f origin main', 'force-push'],
  ['git push -uf origin feature', 'force-push'],
  ['git push origin +main', 'force-push'],
  ['git -C some/repo push --force', 'force-push'],
  ['npm test && git push --force', 'force-push'],
  ['git reset --hard HEAD~1', 'reset-hard'],
  ['git fetch; git reset --hard origin/main', 'reset-hard'],
  ['git clean -fd', 'clean'],
  ['git clean -xdf', 'clean'],
  ['git clean --force', 'clean'],
  ['git checkout -- .', 'discard-tree'],
  ['git checkout .', 'discard-tree'],
  ['git restore .', 'discard-tree'],
  ['git restore --staged --worktree .', 'discard-tree'],
  ['git stash clear', 'stash-clear'],
  ['git commit --no-verify -m "message"', 'no-verify'],
  ['git commit -nm "message"', 'no-verify'],
  ['git push --no-verify', 'no-verify'],
];

const ALLOWED = [
  'git push',
  'git push origin main',
  'git push -u origin feature',
  'git push --force-with-lease',
  'git push --force-with-lease=main origin main',
  'git push -n',
  'git reset --soft HEAD~1',
  'git reset HEAD file.txt',
  'git clean -n',
  'git clean -fdn',
  'git clean --dry-run -fd',
  'git checkout main',
  'git checkout -b feature',
  'git checkout -- src/file.js',
  'git restore --staged .',
  'git restore src/file.js',
  'git stash',
  'git stash pop',
  'git add . && git commit -m "message"',
  'git commit -am "message"',
  'git commit -mnote',
  'git log -n 5',
  'git status',
  'ls -la',
  'echo "git push --force"',
  'git commit -m "explain why git reset --hard is dangerous"',
  'git commit -m "docs: mention git push --force && git clean -fd"',
  "git commit -m 'never run: git stash clear'",
];

for (const [command, id] of FLAGGED) {
  test(`asks before: ${command}`, () => {
    assert.ok(ids(command).includes(id), `expected "${id}", got [${ids(command).join(', ')}]`);
  });
}

for (const command of ALLOWED) {
  test(`stays quiet for: ${command}`, () => {
    assert.deepEqual(ids(command), []);
  });
}

test('reports each rule once when several commands trigger it', () => {
  assert.deepEqual(ids('git reset --hard && git reset --hard HEAD~2'), ['reset-hard']);
});

test('reports every rule a command line triggers', () => {
  assert.deepEqual(ids('git reset --hard && git clean -fd'), ['reset-hard', 'clean']);
});

test('splitCommands keeps quoted text as one word', () => {
  assert.deepEqual(splitCommands('git commit -m "a && b; c" && ls'), [
    ['git', 'commit', '-m', 'a && b; c'],
    ['ls'],
  ]);
});

test('decide asks, with a reason, for a risky command', () => {
  const reply = decide({ tool_name: 'Bash', tool_input: { command: 'git push --force' } }, {});
  assert.equal(reply.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(reply.hookSpecificOutput.permissionDecision, 'ask');
  assert.match(reply.hookSpecificOutput.permissionDecisionReason, /force push/i);
});

test('decide stays out of the way for other tools and safe commands', () => {
  assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: 'a' } }, {}), null);
  assert.equal(decide({ tool_name: 'Bash', tool_input: { command: 'git status' } }, {}), null);
  assert.equal(decide({ tool_name: 'Bash', tool_input: {} }, {}), null);
  assert.equal(decide(null, {}), null);
});

test('decide does nothing when the guard is switched off', () => {
  const input = { tool_name: 'Bash', tool_input: { command: 'git push --force' } };
  for (const value of ['off', 'OFF', '0', 'false']) {
    assert.equal(decide(input, { CRAFTSKILLS_GIT_GUARD: value }), null);
  }
});

function runHook(stdin, env = {}) {
  return spawnSync(process.execPath, [SCRIPT], {
    input: stdin,
    encoding: 'utf8',
    env: { ...process.env, CRAFTSKILLS_GIT_GUARD: '', ...env },
  });
}

test('the hook script prints an "ask" decision as JSON', () => {
  const result = runHook(
    JSON.stringify({
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'git reset --hard' },
    }),
  );
  assert.equal(result.status, 0);
  const reply = JSON.parse(result.stdout);
  assert.equal(reply.hookSpecificOutput.permissionDecision, 'ask');
});

test('the hook script prints nothing for a safe command', () => {
  const result = runHook(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git status' } }));
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
});

test('the hook script stays silent on input it cannot read', () => {
  const result = runHook('this is not JSON');
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
});

test('the hook script honours the off switch', () => {
  const result = runHook(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git reset --hard' } }), {
    CRAFTSKILLS_GIT_GUARD: 'off',
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
});
