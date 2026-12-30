'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { renderCatalog, updateReadme, START, END } = require('../../scripts/build-catalog');

const SAMPLE_SKILL = `---
name: sample-skill
description: Does a sample thing. Use when a sample is needed.
---

# Sample

Do the sample thing.
`;

function baseFiles() {
  return {
    '.claude-plugin/plugin.json': JSON.stringify({
      name: 'demo',
      version: '1.0.0',
      description: 'A demo plugin.',
    }),
    '.claude-plugin/marketplace.json': JSON.stringify({
      name: 'demo',
      owner: { name: 'someone' },
      plugins: [{ name: 'demo', source: './', version: '1.0.0' }],
    }),
    'package.json': JSON.stringify({ name: 'demo', version: '1.0.0' }),
    'CHANGELOG.md': '# Changelog\n\n## [1.0.0] - 2026-01-01\n\n- First release.\n',
    'README.md': `# Demo\n\n${START}\n${END}\n`,
    'skills/sample-skill/SKILL.md': SAMPLE_SKILL,
  };
}

function write(root, relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function refreshReadme(root) {
  const file = path.join(root, 'README.md');
  fs.writeFileSync(file, updateReadme(fs.readFileSync(file, 'utf8'), renderCatalog(root)));
}

/**
 * Creates a small valid repository in a temporary folder.
 * `files` adds or replaces files; a null value leaves that file out.
 * The README catalog is brought up to date unless `staleReadme` is set.
 */
function makeRepo(files = {}, { staleReadme = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'craftskills-test-'));
  const all = { ...baseFiles(), ...files };
  for (const [relative, content] of Object.entries(all)) {
    if (content !== null) write(root, relative, content);
  }
  if (!staleReadme && all['README.md'] !== null) refreshReadme(root);
  return root;
}

function removeRepo(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

module.exports = { makeRepo, removeRepo, write, refreshReadme, SAMPLE_SKILL };
