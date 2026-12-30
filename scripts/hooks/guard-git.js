#!/usr/bin/env node
'use strict';

/**
 * PreToolUse hook for the Bash tool.
 *
 * Asks the user to confirm git commands that discard work or skip checks:
 * a force push without a lease, `reset --hard`, `clean -f`, discarding the
 * whole working tree, `stash clear`, and `--no-verify`.
 *
 * It never blocks outright; the user decides. It reads the hook input from
 * standard input, runs nothing, and makes no network requests. On any
 * internal error it stays silent, so a fault here cannot stop every shell
 * command.
 *
 * This is a seat belt, not a sandbox. It does not see commands hidden inside
 * `sh -c "..."`, scripts, or aliases.
 *
 * Turn it off by setting CRAFTSKILLS_GIT_GUARD=off in the environment.
 */

const WRAPPERS_WITH_VALUE = new Set([
  '-C',
  '-c',
  '--git-dir',
  '--work-tree',
  '--namespace',
  '--config-env',
  '--exec-path',
]);

/**
 * Splits a shell command line into simple commands, each a list of words.
 * Quotes are respected, so text inside a quoted commit message is one word
 * and is never mistaken for a command.
 */
function splitCommands(input) {
  const commands = [];
  let words = [];
  let current = '';
  let inWord = false;
  let quote = null;

  const endWord = () => {
    if (inWord) {
      words.push(current);
      current = '';
      inWord = false;
    }
  };
  const endCommand = () => {
    endWord();
    if (words.length > 0) commands.push(words);
    words = [];
  };

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (quote) {
      if (ch === quote) {
        quote = null;
      } else if (ch === '\\' && quote === '"' && i + 1 < input.length) {
        i += 1;
        current += input[i];
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      inWord = true;
    } else if (ch === '\\' && i + 1 < input.length) {
      i += 1;
      if (input[i] !== '\n') {
        current += input[i];
        inWord = true;
      }
    } else if (ch === ' ' || ch === '\t') {
      endWord();
    } else if ('\n;|&()`'.includes(ch)) {
      endCommand();
    } else {
      current += ch;
      inWord = true;
    }
  }
  endCommand();
  return commands;
}

/** Finds a git invocation in a simple command: its subcommand and arguments. */
function parseGit(words) {
  const at = words.findIndex((word) => word === 'git' || /[\\/]git(\.exe)?$/.test(word));
  if (at === -1) return null;

  let i = at + 1;
  while (i < words.length && words[i].startsWith('-')) {
    i += WRAPPERS_WITH_VALUE.has(words[i]) ? 2 : 1;
  }
  if (i >= words.length) return null;
  return { sub: words[i], args: words.slice(i + 1) };
}

/** Arguments before a bare `--`, which ends option parsing. */
function options(args) {
  const end = args.indexOf('--');
  return end === -1 ? args : args.slice(0, end);
}

function hasLong(args, name) {
  return options(args).some((arg) => arg === name || arg.startsWith(`${name}=`));
}

/**
 * Whether a short flag is set, reading clusters such as `-fd`. A letter in
 * `takesValue` ends the cluster, because the rest is that flag's value:
 * in `-mnote` the letters after `m` are a message, not flags.
 */
function hasShort(args, letter, takesValue = '') {
  for (const arg of options(args)) {
    if (!/^-[A-Za-z]/.test(arg) || arg.startsWith('--')) continue;
    for (const ch of arg.slice(1)) {
      if (ch === letter) return true;
      if (takesValue.includes(ch)) break;
    }
  }
  return false;
}

function hasWholeTreePath(args) {
  return args.some((arg) => arg === '.' || arg === './' || arg === ':/');
}

const RULES = [
  {
    id: 'force-push',
    applies: ({ sub, args }) =>
      sub === 'push' &&
      (hasLong(args, '--force') ||
        hasShort(args, 'f', 'o') ||
        options(args).some((arg) => /^\+\S/.test(arg))),
    reason:
      'A force push overwrites the remote branch, including commits other people pushed. ' +
      'Prefer --force-with-lease, which refuses if the remote moved.',
  },
  {
    id: 'reset-hard',
    applies: ({ sub, args }) => sub === 'reset' && hasLong(args, '--hard'),
    reason: 'git reset --hard discards uncommitted changes to tracked files, and git cannot bring them back.',
  },
  {
    id: 'clean',
    applies: ({ sub, args }) =>
      sub === 'clean' &&
      (hasShort(args, 'f', 'e') || hasLong(args, '--force')) &&
      !(hasShort(args, 'n', 'e') || hasLong(args, '--dry-run')),
    reason: 'git clean deletes untracked files, and git cannot bring them back. Run it with -n first to see the list.',
  },
  {
    id: 'discard-tree',
    applies: ({ sub, args }) => {
      if (!hasWholeTreePath(args)) return false;
      if (sub === 'checkout') return true;
      if (sub === 'restore') {
        const staged = hasLong(args, '--staged') || hasShort(args, 'S', 's');
        const worktree = hasLong(args, '--worktree') || hasShort(args, 'W', 's');
        return !staged || worktree;
      }
      return false;
    },
    reason: 'This discards every uncommitted change in the working tree, and git cannot bring them back.',
  },
  {
    id: 'stash-clear',
    applies: ({ sub, args }) => sub === 'stash' && args[0] === 'clear',
    reason: 'git stash clear deletes every stash entry.',
  },
  {
    id: 'no-verify',
    applies: ({ sub, args }) =>
      (['commit', 'push', 'merge', 'rebase', 'am'].includes(sub) && hasLong(args, '--no-verify')) ||
      (sub === 'commit' && hasShort(args, 'n', 'mFCct')),
    reason:
      'This skips the repository hooks that check commits and pushes. ' +
      'Fix what the hook reports, or confirm that skipping it is intended.',
  },
];

/** Returns the rules a command line triggers, without duplicates. */
function evaluate(commandLine) {
  const hits = [];
  for (const words of splitCommands(String(commandLine || ''))) {
    const git = parseGit(words);
    if (!git) continue;
    for (const rule of RULES) {
      if (rule.applies(git) && !hits.some((hit) => hit.id === rule.id)) hits.push(rule);
    }
  }
  return hits;
}

function isOff(env) {
  const value = String(env.CRAFTSKILLS_GIT_GUARD || '').trim().toLowerCase();
  return ['off', '0', 'false', 'no'].includes(value);
}

/** Builds the hook's JSON reply, or null when the command needs no question. */
function decide(input, env) {
  if (isOff(env)) return null;
  if (!input || input.tool_name !== 'Bash') return null;
  const command = input.tool_input && input.tool_input.command;
  if (typeof command !== 'string') return null;

  const hits = evaluate(command);
  if (hits.length === 0) return null;

  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',
      permissionDecisionReason: `craftskills git guard: ${hits.map((hit) => hit.reason).join(' ')}`,
    },
  };
}

function main() {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    raw += chunk;
  });
  process.stdin.on('end', () => {
    try {
      const reply = decide(JSON.parse(raw), process.env);
      if (reply) process.stdout.write(`${JSON.stringify(reply)}\n`);
    } catch {
      // Stay silent: a broken guard must not block the user's shell commands.
    }
  });
}

if (require.main === module) {
  main();
}

module.exports = { splitCommands, parseGit, evaluate, decide };
