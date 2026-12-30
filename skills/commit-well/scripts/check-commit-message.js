#!/usr/bin/env node
'use strict';

/**
 * Checks a commit message against the format in the commit-well skill.
 *
 * It only reads the message. It runs nothing and makes no network requests.
 *
 * Usage: node check-commit-message.js <message-file>
 *        node check-commit-message.js < message-file
 *
 * Exit code 0 when there are no errors (warnings are allowed), 1 otherwise,
 * 2 when the message could not be read.
 */

const fs = require('node:fs');

const SUBJECT_LIMIT = 72;
const SUBJECT_AIM = 50;
const BODY_LIMIT = 72;

// Subjects that tell the reader nothing about the change.
const EMPTY_SUBJECTS = new Set([
  'fix',
  'fixes',
  'fix bug',
  'fix bugs',
  'bug fix',
  'bugfix',
  'update',
  'updates',
  'update files',
  'update code',
  'change',
  'changes',
  'minor changes',
  'more changes',
  'misc',
  'stuff',
  'wip',
  'tmp',
  'temp',
  'cleanup',
  'clean up',
  'refactor',
  'address review comments',
  'review comments',
  'review fixes',
  'final',
  'done',
]);

const NOT_IMPERATIVE = new Set([
  'added',
  'adding',
  'adds',
  'changed',
  'changing',
  'changes',
  'fixed',
  'fixing',
  'fixes',
  'removed',
  'removing',
  'removes',
  'updated',
  'updating',
  'updates',
  'implemented',
  'implementing',
  'implements',
  'refactored',
  'refactoring',
  'renamed',
  'renaming',
]);

// "type(scope)!: " at the start of a Conventional Commits subject.
const CONVENTIONAL_PREFIX = /^[a-z]+(\([^)]*\))?!?:\s+/;
const TRAILER = /^[A-Za-z][A-Za-z-]*: \S/;

function check(message) {
  const errors = [];
  const warnings = [];

  const lines = message
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.startsWith('#'));

  while (lines.length > 0 && lines[lines.length - 1].trim() === '') lines.pop();

  const subject = lines.length > 0 ? lines[0] : '';
  if (subject.trim() === '') {
    errors.push('The subject line is empty.');
    return { errors, warnings };
  }

  if (subject !== subject.trim()) {
    errors.push('The subject line has leading or trailing spaces.');
  }
  if (subject.length > SUBJECT_LIMIT) {
    errors.push(`The subject is ${subject.length} characters; the limit is ${SUBJECT_LIMIT}.`);
  } else if (subject.length > SUBJECT_AIM) {
    warnings.push(`The subject is ${subject.length} characters; aim for ${SUBJECT_AIM} or fewer.`);
  }
  if (/\.$/.test(subject.trim()) && !/\.\.\.$/.test(subject.trim())) {
    errors.push('The subject ends with a full stop.');
  }

  const bare = subject.trim().replace(CONVENTIONAL_PREFIX, '');
  if (EMPTY_SUBJECTS.has(bare.toLowerCase().replace(/[.!]+$/, ''))) {
    errors.push(`The subject "${subject.trim()}" does not say what changed.`);
  }

  const firstWord = bare.split(/\s+/)[0].toLowerCase();
  if (NOT_IMPERATIVE.has(firstWord)) {
    warnings.push(`Use the imperative mood: "${firstWord}" reads as a report, not an instruction.`);
  }

  if (lines.length > 1 && lines[1].trim() !== '') {
    errors.push('The second line must be blank, to separate the subject from the body.');
  }

  for (let i = 2; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.length <= BODY_LIMIT) continue;
    const unbreakable = !/\s/.test(line.trim());
    const quoted = /^( {4}|\t|>)/.test(line);
    if (unbreakable || quoted || TRAILER.test(line)) continue;
    warnings.push(`Body line ${i + 1} is ${line.length} characters; wrap at ${BODY_LIMIT}.`);
  }

  return { errors, warnings };
}

function readMessage(argv) {
  const file = argv[2];
  if (file && file !== '-') return fs.readFileSync(file, 'utf8');
  return fs.readFileSync(0, 'utf8');
}

function main(argv) {
  let message;
  try {
    message = readMessage(argv);
  } catch (error) {
    process.stderr.write(`check-commit-message: cannot read the message: ${error.message}\n`);
    return 2;
  }

  const { errors, warnings } = check(message);
  for (const error of errors) process.stdout.write(`error: ${error}\n`);
  for (const warning of warnings) process.stdout.write(`warning: ${warning}\n`);
  if (errors.length === 0 && warnings.length === 0) process.stdout.write('ok\n');
  return errors.length > 0 ? 1 : 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv);
}

module.exports = { check };
