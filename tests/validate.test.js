'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { validate, withoutCode } = require('../scripts/validate');
const { makeRepo, removeRepo, SAMPLE_SKILL } = require('./helpers/repo');

function problems(files, options) {
  const root = makeRepo(files, options);
  try {
    return validate(root).errors.map(({ file, message }) => `${file}: ${message}`);
  } finally {
    removeRepo(root);
  }
}

function assertProblem(list, pattern) {
  assert.ok(
    list.some((line) => pattern.test(line)),
    `expected a problem matching ${pattern}, got:\n${list.join('\n') || '(none)'}`,
  );
}

function skill(frontmatter, body = '# Title\n\nInstructions.\n') {
  return `---\n${frontmatter}\n---\n\n${body}`;
}

test('a valid repository has no problems', () => {
  assert.deepEqual(problems(), []);
});

test('this repository passes its own validator', () => {
  const { errors } = validate(path.join(__dirname, '..'));
  assert.deepEqual(errors, []);
});

test('a skill folder without SKILL.md is reported', () => {
  const list = problems({ 'skills/empty-skill/notes.txt': 'nothing' });
  assertProblem(list, /skills\/empty-skill: the skill folder has no SKILL\.md/);
});

test('a name that differs from the folder is reported', () => {
  const list = problems({
    'skills/other-name/SKILL.md': skill('name: wrong-name\ndescription: Does it. Use when needed.'),
  });
  assertProblem(list, /must match the folder name "other-name"/);
});

test('a folder name that is not kebab-case is reported', () => {
  const list = problems({
    'skills/Bad_Name/SKILL.md': skill('name: Bad_Name\ndescription: Does it. Use when needed.'),
  });
  assertProblem(list, /folder name must be lowercase/);
});

test('a missing description is reported', () => {
  const list = problems({ 'skills/no-desc/SKILL.md': skill('name: no-desc') });
  assertProblem(list, /needs a "description"/);
});

test('a description that does not say when to use the skill is reported', () => {
  const list = problems({
    'skills/no-trigger/SKILL.md': skill('name: no-trigger\ndescription: Does a thing very well.'),
  });
  assertProblem(list, /must say when to use the skill/);
});

test('a description over the limit is reported', () => {
  const long = `${'word '.repeat(220)}Use when needed.`;
  const list = problems({
    'skills/long-desc/SKILL.md': skill(`name: long-desc\ndescription: ${long}`),
  });
  assertProblem(list, /the limit is 1024/);
});

test('an unknown frontmatter field is reported', () => {
  const list = problems({
    'skills/extra-field/SKILL.md': skill(
      'name: extra-field\ndescription: Does it. Use when needed.\ncolour: blue',
    ),
  });
  assertProblem(list, /unknown frontmatter field "colour"/);
});

test('invalid frontmatter is reported with the reason', () => {
  const list = problems({
    'skills/bad-yaml/SKILL.md': skill('name: bad-yaml\ndescription: Note: this breaks. Use when needed.'),
  });
  assertProblem(list, /frontmatter: line 3: an unquoted value cannot contain/);
});

test('a skill with no body is reported', () => {
  const list = problems({
    'skills/no-body/SKILL.md': '---\nname: no-body\ndescription: Does it. Use when needed.\n---\n',
  });
  assertProblem(list, /has no instructions/);
});

test('a SKILL.md over 500 lines is reported', () => {
  const body = `${'A line of instructions.\n'.repeat(520)}`;
  const list = problems({
    'skills/too-long/SKILL.md': skill('name: too-long\ndescription: Does it. Use when needed.', body),
  });
  assertProblem(list, /keep it under 500/);
});

test('a reference to a bundled file that does not exist is reported', () => {
  const list = problems({
    'skills/missing-script/SKILL.md': skill(
      'name: missing-script\ndescription: Does it. Use when needed.',
      'Run `node scripts/run.js` first.\n',
    ),
  });
  assertProblem(list, /refers to scripts\/run\.js, which does not exist/);
});

test('a bundled file that SKILL.md never mentions is reported', () => {
  const list = problems({ 'skills/sample-skill/references/forgotten.md': '# Forgotten\n' });
  assertProblem(list, /references\/forgotten\.md: is never mentioned in SKILL\.md/);
});

test('a bundled file that is mentioned passes', () => {
  const list = problems({
    'skills/sample-skill/SKILL.md': `${SAMPLE_SKILL}\nSee [the guide](references/guide.md).\n`,
    'skills/sample-skill/references/guide.md': '# Guide\n',
  });
  assert.deepEqual(list, []);
});

test('a broken relative link is reported with its line', () => {
  const list = problems({ 'docs/page.md': '# Page\n\nSee [the other page](missing.md).\n' });
  assertProblem(list, /docs\/page\.md: line 3: the link to "missing\.md" points at nothing/);
});

test('links inside code and links to the web are not checked', () => {
  const list = problems({
    'docs/page.md': [
      '# Page',
      '',
      'Write `[text](not-a-file.md)` to make a link.',
      '',
      '```markdown',
      '[text](also-not-a-file.md)',
      '```',
      '',
      'See [the site](https://example.com/page) and [a section](#page).',
      '',
    ].join('\n'),
  });
  assert.deepEqual(list, []);
});

test('withoutCode keeps the line count', () => {
  const text = 'a\n```\ncode\n```\nb `inline` c\n';
  assert.equal(withoutCode(text).split('\n').length, text.split('\n').length);
});

test('a manifest that is not valid JSON is reported', () => {
  const list = problems({ '.claude-plugin/plugin.json': '{ "name": "demo", ' });
  assertProblem(list, /\.claude-plugin\/plugin\.json: invalid JSON/);
});

test('a reserved plugin name is reported', () => {
  const list = problems({
    '.claude-plugin/plugin.json': JSON.stringify({
      name: 'claude-helpers',
      version: '1.0.0',
      description: 'A demo plugin.',
    }),
  });
  assertProblem(list, /plugin name "claude-helpers" is reserved/);
});

test('version numbers that disagree are reported', () => {
  const list = problems({
    'package.json': JSON.stringify({ name: 'demo', version: '1.0.1' }),
    'CHANGELOG.md': '# Changelog\n\n## [0.9.0] - 2025-12-01\n',
    '.claude-plugin/marketplace.json': JSON.stringify({
      name: 'demo',
      owner: { name: 'someone' },
      plugins: [{ name: 'demo', source: './', version: '2.0.0' }],
    }),
  });
  assertProblem(list, /package\.json: version 1\.0\.1 does not match/);
  assertProblem(list, /CHANGELOG\.md: the latest release 0\.9\.0 does not match/);
  assertProblem(list, /marketplace\.json: version 2\.0\.0 does not match/);
});

test('a marketplace without an entry for the plugin is reported', () => {
  const list = problems({
    '.claude-plugin/marketplace.json': JSON.stringify({
      name: 'demo',
      owner: { name: 'someone' },
      plugins: [{ name: 'another', source: './' }],
    }),
  });
  assertProblem(list, /no entry in "plugins" is named "demo"/);
});

test('a stale README catalog is reported', () => {
  const list = problems({}, { staleReadme: true });
  assertProblem(list, /README\.md: the skill table is out of date/);
});

test('a README without catalog markers is reported', () => {
  const list = problems({ 'README.md': '# Demo\n' }, { staleReadme: true });
  assertProblem(list, /README\.md must contain/);
});

test('a secret is reported without being printed', () => {
  const key = `${'AK'}${'IA'}ABCDEFGHIJKLMNOP`;
  const list = problems({ 'docs/setup.md': `# Setup\n\nkey = ${key}\n` });
  assertProblem(list, /docs\/setup\.md: line 3: looks like an AWS access key/);
  assert.ok(!list.join('\n').includes(key), 'the report must not repeat the secret');
});

test('a path from a personal machine is reported', () => {
  const personal = `${'/Us'}${'ers'}/someone/project/file.txt`;
  const list = problems({ 'docs/setup.md': `# Setup\n\nOpen ${personal}\n` });
  assertProblem(list, /looks like a path from someone's machine/);
});

test('a subagent whose name differs from its file is reported', () => {
  const list = problems({
    'agents/helper.md': skill('name: assistant\ndescription: Helps. Use when help is needed.'),
  });
  assertProblem(list, /agents\/helper\.md: the name "assistant" must match the file name "helper"/);
});

test('a subagent field that plugins ignore is reported', () => {
  const list = problems({
    'agents/helper.md': skill(
      'name: helper\ndescription: Helps. Use when help is needed.\npermissionMode: bypassPermissions',
    ),
  });
  assertProblem(list, /"permissionMode" is ignored for subagents that ship in a plugin/);
});

test('a valid subagent passes', () => {
  const list = problems({
    'agents/helper.md': skill(
      'name: helper\ndescription: Helps. Use after finishing a change.\ntools: Read, Grep\nmodel: inherit',
    ),
  });
  assert.deepEqual(list, []);
});

test('a hook that calls a missing script is reported', () => {
  const list = problems({
    'hooks/hooks.json': JSON.stringify({
      hooks: {
        PreToolUse: [
          {
            matcher: 'Bash',
            hooks: [
              { type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/scripts/hooks/gone.js'] },
            ],
          },
        ],
      },
    }),
  });
  assertProblem(list, /hook calls scripts\/hooks\/gone\.js, which does not exist/);
});

test('a hook with inline logic is reported', () => {
  const list = problems({
    'hooks/hooks.json': JSON.stringify({
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: 'node -e "process.exit(0)"' }] }],
      },
    }),
  });
  assertProblem(list, /hook has inline logic/);
});

test('a hook that calls an existing script passes', () => {
  const list = problems({
    'scripts/hooks/ok.js': 'process.exit(0);\n',
    'hooks/hooks.json': JSON.stringify({
      hooks: {
        PreToolUse: [
          {
            matcher: 'Bash',
            hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/scripts/hooks/ok.js'] }],
          },
        ],
      },
    }),
  });
  assert.deepEqual(list, []);
});
