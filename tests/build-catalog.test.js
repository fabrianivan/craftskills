'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { firstSentence, renderCatalog, updateReadme, START, END } = require('../scripts/build-catalog');
const { makeRepo, removeRepo } = require('./helpers/repo');

test('firstSentence keeps what the skill does and drops the triggers', () => {
  assert.equal(firstSentence('Plan a change before editing. Use when a task is large.'), 'Plan a change before editing.');
});

test('firstSentence adds a full stop when there is none', () => {
  assert.equal(firstSentence('Plan a change'), 'Plan a change.');
});

test('firstSentence does not stop at a dot inside a word', () => {
  assert.equal(firstSentence('Reads package.json first. Use when needed.'), 'Reads package.json first.');
});

test('renderCatalog lists skills and subagents alphabetically', () => {
  const root = makeRepo({
    'skills/alpha-skill/SKILL.md': '---\nname: alpha-skill\ndescription: Comes first. Use when needed.\n---\n\nBody.\n',
    'agents/helper.md': '---\nname: helper\ndescription: Helps out. Use when help is needed.\n---\n\nBody.\n',
  });
  try {
    assert.equal(
      renderCatalog(root),
      [
        '| Skill | What it does |',
        '| --- | --- |',
        '| [`alpha-skill`](skills/alpha-skill/SKILL.md) | Comes first. |',
        '| [`sample-skill`](skills/sample-skill/SKILL.md) | Does a sample thing. |',
        '',
        '| Subagent | What it does |',
        '| --- | --- |',
        '| [`helper`](agents/helper.md) | Helps out. |',
      ].join('\n'),
    );
  } finally {
    removeRepo(root);
  }
});

test('renderCatalog escapes table separators in descriptions', () => {
  const root = makeRepo({
    'skills/sample-skill/SKILL.md':
      '---\nname: sample-skill\ndescription: Chooses a | b. Use when needed.\n---\n\nBody.\n',
  });
  try {
    assert.match(renderCatalog(root), /Chooses a \\\| b\./);
  } finally {
    removeRepo(root);
  }
});

test('updateReadme replaces only what is between the markers', () => {
  const readme = `# Title\n\nIntro.\n\n${START}\nold table\n${END}\n\nOutro.\n`;
  assert.equal(updateReadme(readme, 'new table'), `# Title\n\nIntro.\n\n${START}\nnew table\n${END}\n\nOutro.\n`);
});

test('updateReadme is stable when run twice', () => {
  const readme = `${START}\n${END}\n`;
  const once = updateReadme(readme, 'table');
  assert.equal(updateReadme(once, 'table'), once);
});

test('updateReadme fails clearly when the markers are missing', () => {
  assert.throws(() => updateReadme('# Title\n', 'table'), /must contain/);
});
