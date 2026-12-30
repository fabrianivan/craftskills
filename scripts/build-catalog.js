#!/usr/bin/env node
'use strict';

/**
 * Generates the skill and subagent tables in README.md from the frontmatter
 * of the files themselves, so the README cannot drift from what ships.
 *
 * Usage: node scripts/build-catalog.js           rewrite README.md
 *        node scripts/build-catalog.js --check   exit 1 if README.md is stale
 */

const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('./lib/frontmatter');

const START = '<!-- catalog:start -->';
const END = '<!-- catalog:end -->';

/** The first sentence of a description: what the skill does, without the triggers. */
function firstSentence(text) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  const match = /^(.*?[.!?])(\s|$)/.exec(clean);
  const sentence = match ? match[1] : clean;
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}

function cell(text) {
  return String(text).replace(/\|/g, '\\|');
}

function readFrontmatter(file) {
  try {
    return parse(fs.readFileSync(file, 'utf8')).data;
  } catch {
    // The validator reports files that do not parse; the catalog skips them.
    return null;
  }
}

function loadSkills(root) {
  const dir = path.join(root, 'skills');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const data = readFrontmatter(path.join(dir, entry.name, 'SKILL.md'));
      if (!data || typeof data.description !== 'string') return null;
      return { name: entry.name, summary: firstSentence(data.description) };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function loadAgents(root) {
  const dir = path.join(root, 'agents');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => {
      const data = readFrontmatter(path.join(dir, entry.name));
      if (!data || typeof data.description !== 'string') return null;
      return { name: entry.name.replace(/\.md$/, ''), summary: firstSentence(data.description) };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function renderCatalog(root) {
  const skills = loadSkills(root);
  const agents = loadAgents(root);
  const out = [];

  out.push('| Skill | What it does |');
  out.push('| --- | --- |');
  for (const skill of skills) {
    out.push(`| [\`${skill.name}\`](skills/${skill.name}/SKILL.md) | ${cell(skill.summary)} |`);
  }

  if (agents.length > 0) {
    out.push('');
    out.push('| Subagent | What it does |');
    out.push('| --- | --- |');
    for (const agent of agents) {
      out.push(`| [\`${agent.name}\`](agents/${agent.name}.md) | ${cell(agent.summary)} |`);
    }
  }

  return out.join('\n');
}

/** Returns the README text with the catalog between the markers replaced. */
function updateReadme(readme, catalog) {
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`README.md must contain "${START}" followed by "${END}"`);
  }
  return `${readme.slice(0, start + START.length)}\n${catalog}\n${readme.slice(end)}`;
}

function main(argv) {
  const root = path.resolve(__dirname, '..');
  const readmePath = path.join(root, 'README.md');
  const current = fs.readFileSync(readmePath, 'utf8').replace(/\r\n/g, '\n');
  const updated = updateReadme(current, renderCatalog(root));

  if (argv.includes('--check')) {
    if (current !== updated) {
      process.stderr.write('README.md is out of date. Run: npm run catalog\n');
      return 1;
    }
    process.stdout.write('README.md catalog is up to date.\n');
    return 0;
  }

  if (current !== updated) {
    fs.writeFileSync(readmePath, updated);
    process.stdout.write('README.md catalog updated.\n');
  } else {
    process.stdout.write('README.md catalog already up to date.\n');
  }
  return 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { firstSentence, loadSkills, loadAgents, renderCatalog, updateReadme, START, END };
