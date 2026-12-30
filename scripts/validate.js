#!/usr/bin/env node
'use strict';

/**
 * Validates the repository: skills, subagents, manifests, hooks, links, the
 * README catalog, and a scan for secrets and machine-specific paths.
 *
 * Usage: node scripts/validate.js [repository-path]
 * Exit code 0 when everything passes, 1 otherwise.
 */

const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('./lib/frontmatter');
const { renderCatalog, updateReadme } = require('./build-catalog');

const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NAME_MAX = 64;
const DESCRIPTION_MAX = 1024;
const SKILL_MAX_LINES = 500;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const MAX_SCAN_BYTES = 1024 * 1024;

// Fields from the Agent Skills specification, then the ones Claude Code adds.
const SKILL_KEYS = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
  'when_to_use',
  'argument-hint',
  'arguments',
  'disable-model-invocation',
  'user-invocable',
  'disallowed-tools',
  'model',
  'effort',
  'context',
  'agent',
  'background',
  'hooks',
  'paths',
  'shell',
]);

const AGENT_KEYS = new Set([
  'name',
  'description',
  'tools',
  'disallowedTools',
  'model',
  'maxTurns',
  'autoCompactWindow',
  'skills',
  'memory',
  'background',
  'omitClaudeMd',
  'effort',
  'isolation',
  'color',
  'experimental',
]);

// Claude Code ignores these on subagents that ship inside a plugin.
const AGENT_IGNORED_KEYS = new Set(['hooks', 'mcpServers', 'permissionMode', 'initialPrompt']);

const RESERVED_PLUGIN_NAMES = new Set(['claude', 'anthropic', 'claude-code', 'claude-mods']);
const RESERVED_PLUGIN_PREFIXES = ['claude-', 'anthropic-', 'anthropics-', 'cc-plugin-'];

const SKIP_DIRECTORIES = new Set(['.git', 'node_modules']);
const SKIP_PATHS = new Set(['evals/results']);

const SECRET_PATTERNS = [
  { label: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: 'an AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: 'a GitHub token', pattern: /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})\b/ },
  { label: 'a Slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { label: 'an API key', pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { label: 'a Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: 'a path from someone\'s machine', pattern: /(?:\/Users\/|\/home\/)[A-Za-z0-9._-]+\// },
  { label: 'a path from someone\'s machine', pattern: /\b[A-Za-z]:\\Users\\[^\\\s]+\\/ },
];

function toPosix(file) {
  return file.split(path.sep).join('/');
}

function createReport(root) {
  const errors = [];
  return {
    errors,
    add(file, message) {
      errors.push({ file: toPosix(path.relative(root, file)) || '.', message });
    },
  };
}

function readText(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

function readJson(file, report) {
  if (!fs.existsSync(file)) {
    report.add(file, 'the file is missing');
    return null;
  }
  try {
    return JSON.parse(readText(file));
  } catch (error) {
    report.add(file, `invalid JSON: ${error.message}`);
    return null;
  }
}

function walk(root, visit, dir = root) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const relative = toPosix(path.relative(root, full));
    if (entry.isDirectory()) {
      if (SKIP_DIRECTORIES.has(entry.name) || SKIP_PATHS.has(relative)) continue;
      walk(root, visit, full);
    } else if (entry.isFile()) {
      visit(full, relative);
    }
  }
}

function listFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  walk(dir, (full) => files.push(full));
  return files;
}

function parseFrontmatterFile(file, report) {
  try {
    return parse(readText(file));
  } catch (error) {
    report.add(file, `frontmatter: ${error.message}`);
    return null;
  }
}

function checkDescription(file, description, report, triggerPattern, triggerHint) {
  if (typeof description !== 'string' || description.trim() === '') {
    report.add(file, 'the frontmatter needs a "description"');
    return;
  }
  if (description.length > DESCRIPTION_MAX) {
    report.add(file, `the description is ${description.length} characters; the limit is ${DESCRIPTION_MAX}`);
  }
  if (!triggerPattern.test(description)) {
    report.add(file, triggerHint);
  }
}

/* ---------------------------------------------------------------- skills */

function checkSkills(root, report) {
  const skillsDir = path.join(root, 'skills');
  if (!fs.existsSync(skillsDir)) {
    report.add(skillsDir, 'the skills/ folder is missing');
    return;
  }

  const seen = new Map();

  for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const skillDir = path.join(skillsDir, entry.name);

    if (!entry.isDirectory()) {
      report.add(skillDir, 'skills/ holds one folder per skill; move this file into a skill folder');
      continue;
    }
    if (!NAME_PATTERN.test(entry.name) || entry.name.length > NAME_MAX) {
      report.add(
        skillDir,
        `the folder name must be lowercase letters, digits and single hyphens, at most ${NAME_MAX} characters`,
      );
    }

    const skillFile = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(skillFile)) {
      report.add(skillDir, 'the skill folder has no SKILL.md');
      continue;
    }

    const parsed = parseFrontmatterFile(skillFile, report);
    if (!parsed) continue;
    const { data, body } = parsed;

    for (const key of Object.keys(data)) {
      if (!SKILL_KEYS.has(key)) report.add(skillFile, `unknown frontmatter field "${key}"`);
    }

    if (typeof data.name !== 'string' || data.name === '') {
      report.add(skillFile, 'the frontmatter needs a "name"');
    } else {
      if (data.name !== entry.name) {
        report.add(skillFile, `the name "${data.name}" must match the folder name "${entry.name}"`);
      }
      const previous = seen.get(data.name);
      if (previous) {
        report.add(skillFile, `the name "${data.name}" is already used by skills/${previous}`);
      } else {
        seen.set(data.name, entry.name);
      }
    }

    checkDescription(
      skillFile,
      data.description,
      report,
      /\buse (this |it )?when\b/i,
      'the description must say when to use the skill; add a sentence starting "Use when"',
    );

    if (body.trim() === '') {
      report.add(skillFile, 'the skill has no instructions after the frontmatter');
    }
    const lineCount = readText(skillFile).split('\n').length;
    if (lineCount > SKILL_MAX_LINES) {
      report.add(
        skillFile,
        `the file is ${lineCount} lines; keep it under ${SKILL_MAX_LINES} and move detail into references/`,
      );
    }

    checkSkillFiles(skillDir, skillFile, body, report);
  }
}

/** Bundled files must exist where SKILL.md points, and SKILL.md must point at each one. */
function checkSkillFiles(skillDir, skillFile, body, report) {
  const mentioned = new Set();
  const pattern = /(?:^|[\s`("'/}])((?:scripts|references|assets)\/[A-Za-z0-9._/-]*[A-Za-z0-9_-])/gm;
  let match;
  while ((match = pattern.exec(body)) !== null) {
    mentioned.add(match[1]);
  }

  for (const relative of mentioned) {
    if (!fs.existsSync(path.join(skillDir, relative))) {
      report.add(skillFile, `refers to ${relative}, which does not exist in the skill folder`);
    }
  }

  for (const folder of ['scripts', 'references', 'assets']) {
    for (const file of listFiles(path.join(skillDir, folder))) {
      const relative = toPosix(path.relative(skillDir, file));
      if (!mentioned.has(relative)) {
        report.add(file, 'is never mentioned in SKILL.md, so an agent will not find it');
      }
    }
  }
}

/* ---------------------------------------------------------------- agents */

function checkAgents(root, report) {
  const agentsDir = path.join(root, 'agents');
  if (!fs.existsSync(agentsDir)) return;

  for (const entry of fs.readdirSync(agentsDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const file = path.join(agentsDir, entry.name);
    if (!entry.isFile() || !entry.name.endsWith('.md')) {
      report.add(file, 'agents/ holds one Markdown file per subagent');
      continue;
    }

    const parsed = parseFrontmatterFile(file, report);
    if (!parsed) continue;
    const { data, body } = parsed;
    const expected = entry.name.replace(/\.md$/, '');

    for (const key of Object.keys(data)) {
      if (AGENT_IGNORED_KEYS.has(key)) {
        report.add(file, `"${key}" is ignored for subagents that ship in a plugin; remove it`);
      } else if (!AGENT_KEYS.has(key)) {
        report.add(file, `unknown frontmatter field "${key}"`);
      }
    }

    if (typeof data.name !== 'string' || data.name === '') {
      report.add(file, 'the frontmatter needs a "name"');
    } else if (data.name !== expected) {
      report.add(file, `the name "${data.name}" must match the file name "${expected}"`);
    } else if (!NAME_PATTERN.test(data.name)) {
      report.add(file, 'the name must be lowercase letters, digits and single hyphens');
    }

    checkDescription(
      file,
      data.description,
      report,
      /\buse (this |it )?(when|after|before|for)\b/i,
      'the description must say when to delegate to the subagent; add a sentence starting "Use when"',
    );

    if (body.trim() === '') {
      report.add(file, 'the subagent has no instructions after the frontmatter');
    }
  }
}

/* ----------------------------------------------------------------- links */

/** Blanks out fenced code blocks and inline code, keeping line numbers intact. */
function withoutCode(text) {
  const lines = text.split('\n');
  let fence = null;
  return lines
    .map((line) => {
      const marker = /^\s*(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
        return '';
      }
      if (marker) {
        fence = marker[1];
        return '';
      }
      return line.replace(/`[^`]*`/g, '');
    })
    .join('\n');
}

function checkLinks(root, report) {
  walk(root, (file, relative) => {
    if (!relative.endsWith('.md')) return;
    const lines = withoutCode(readText(file)).split('\n');

    lines.forEach((line, index) => {
      const pattern = /\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
      let match;
      while ((match = pattern.exec(line)) !== null) {
        const target = match[1];
        if (/^([a-z][a-z0-9+.-]*:|#)/i.test(target)) continue;

        let clean = target.split('#')[0].split('?')[0];
        if (clean === '') continue;
        try {
          clean = decodeURIComponent(clean);
        } catch {
          // Keep the raw text; the existence check below will report it.
        }
        const resolved = clean.startsWith('/')
          ? path.join(root, clean)
          : path.resolve(path.dirname(file), clean);
        if (!fs.existsSync(resolved)) {
          report.add(file, `line ${index + 1}: the link to "${target}" points at nothing`);
        }
      }
    });
  });
}

/* ------------------------------------------------------------- manifests */

function checkManifests(root, report) {
  const pluginFile = path.join(root, '.claude-plugin', 'plugin.json');
  const marketFile = path.join(root, '.claude-plugin', 'marketplace.json');
  const packageFile = path.join(root, 'package.json');
  const changelogFile = path.join(root, 'CHANGELOG.md');

  const plugin = readJson(pluginFile, report);
  const market = readJson(marketFile, report);
  const pkg = readJson(packageFile, report);

  if (plugin) {
    if (typeof plugin.name !== 'string' || !NAME_PATTERN.test(plugin.name)) {
      report.add(pluginFile, 'the plugin "name" must be lowercase letters, digits and single hyphens');
    } else if (
      RESERVED_PLUGIN_NAMES.has(plugin.name) ||
      RESERVED_PLUGIN_PREFIXES.some((prefix) => plugin.name.startsWith(prefix))
    ) {
      report.add(pluginFile, `the plugin name "${plugin.name}" is reserved`);
    }
    if (typeof plugin.version !== 'string' || !VERSION_PATTERN.test(plugin.version)) {
      report.add(pluginFile, 'the plugin needs a "version" such as 1.2.3');
    }
    if (typeof plugin.description !== 'string' || plugin.description.trim() === '') {
      report.add(pluginFile, 'the plugin needs a "description"');
    }
  }

  if (market) {
    if (typeof market.name !== 'string' || market.name === '') {
      report.add(marketFile, 'the marketplace needs a "name"');
    }
    if (!market.owner || typeof market.owner.name !== 'string' || market.owner.name === '') {
      report.add(marketFile, 'the marketplace needs an "owner" with a "name"');
    }
    if (!Array.isArray(market.plugins) || market.plugins.length === 0) {
      report.add(marketFile, 'the marketplace needs at least one entry in "plugins"');
    } else if (plugin) {
      const entry = market.plugins.find((item) => item && item.name === plugin.name);
      if (!entry) {
        report.add(marketFile, `no entry in "plugins" is named "${plugin.name}"`);
      } else {
        if (!entry.source) report.add(marketFile, `the entry "${plugin.name}" needs a "source"`);
        if (entry.version !== undefined && entry.version !== plugin.version) {
          report.add(
            marketFile,
            `version ${entry.version} does not match plugin.json version ${plugin.version}`,
          );
        }
      }
    }
  }

  if (plugin && pkg && pkg.version !== plugin.version) {
    report.add(packageFile, `version ${pkg.version} does not match plugin.json version ${plugin.version}`);
  }

  if (!fs.existsSync(changelogFile)) {
    report.add(changelogFile, 'the file is missing');
  } else if (plugin) {
    const heading = /^## \[?(\d+\.\d+\.\d+[^\]\s]*)\]?/m.exec(readText(changelogFile));
    if (!heading) {
      report.add(changelogFile, 'no release heading such as "## [1.2.3]" found');
    } else if (heading[1] !== plugin.version) {
      report.add(
        changelogFile,
        `the latest release ${heading[1]} does not match plugin.json version ${plugin.version}`,
      );
    }
  }
}

/* ----------------------------------------------------------------- hooks */

function checkHooks(root, report) {
  const hooksFile = path.join(root, 'hooks', 'hooks.json');
  if (!fs.existsSync(hooksFile)) return;

  const config = readJson(hooksFile, report);
  if (!config) return;
  if (!config.hooks || typeof config.hooks !== 'object' || Array.isArray(config.hooks)) {
    report.add(hooksFile, 'the file needs a top-level "hooks" object');
    return;
  }

  for (const [event, groups] of Object.entries(config.hooks)) {
    if (!Array.isArray(groups)) {
      report.add(hooksFile, `"${event}" must be a list`);
      continue;
    }
    for (const group of groups) {
      const handlers = group && Array.isArray(group.hooks) ? group.hooks : null;
      if (!handlers) {
        report.add(hooksFile, `each entry under "${event}" needs a "hooks" list`);
        continue;
      }
      for (const handler of handlers) {
        if (!handler || handler.type !== 'command') continue;
        const parts = [handler.command, ...(Array.isArray(handler.args) ? handler.args : [])].filter(
          (part) => typeof part === 'string',
        );
        const scripts = parts
          .join('\n')
          .match(/\$\{CLAUDE_PLUGIN_ROOT\}[\\/"']*([A-Za-z0-9._/\\-]+)/g);
        if (!scripts) {
          report.add(
            hooksFile,
            `a "${event}" hook has inline logic; put it in a script and call it through \${CLAUDE_PLUGIN_ROOT}`,
          );
          continue;
        }
        for (const reference of scripts) {
          const relative = reference.replace(/\$\{CLAUDE_PLUGIN_ROOT\}[\\/"']*/, '');
          if (!fs.existsSync(path.join(root, relative))) {
            report.add(hooksFile, `a "${event}" hook calls ${relative}, which does not exist`);
          }
        }
      }
    }
  }
}

/* --------------------------------------------------------------- catalog */

function checkCatalog(root, report) {
  const readmeFile = path.join(root, 'README.md');
  if (!fs.existsSync(readmeFile)) {
    report.add(readmeFile, 'the file is missing');
    return;
  }
  const current = readText(readmeFile);
  let expected;
  try {
    expected = updateReadme(current, renderCatalog(root));
  } catch (error) {
    report.add(readmeFile, error.message);
    return;
  }
  if (current !== expected) {
    report.add(readmeFile, 'the skill table is out of date; run "npm run catalog"');
  }
}

/* ------------------------------------------------------ secrets and paths */

function checkSecrets(root, report) {
  walk(root, (file) => {
    const stat = fs.statSync(file);
    if (stat.size > MAX_SCAN_BYTES) return;
    const buffer = fs.readFileSync(file);
    if (buffer.includes(0)) return;

    buffer
      .toString('utf8')
      .split('\n')
      .forEach((line, index) => {
        for (const { label, pattern } of SECRET_PATTERNS) {
          if (pattern.test(line)) {
            report.add(file, `line ${index + 1}: looks like ${label}; remove it`);
          }
        }
      });
  });
}

/* ------------------------------------------------------------------ main */

function validate(root) {
  const report = createReport(root);
  checkSkills(root, report);
  checkAgents(root, report);
  checkManifests(root, report);
  checkHooks(root, report);
  checkLinks(root, report);
  checkCatalog(root, report);
  checkSecrets(root, report);
  return { errors: report.errors };
}

function main(argv) {
  const root = path.resolve(argv[0] || path.join(__dirname, '..'));
  const { errors } = validate(root);

  if (errors.length === 0) {
    process.stdout.write('Validation passed.\n');
    return 0;
  }
  for (const { file, message } of errors) {
    process.stderr.write(`${file}: ${message}\n`);
  }
  process.stderr.write(`\nValidation failed: ${errors.length} problem${errors.length === 1 ? '' : 's'}.\n`);
  return 1;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { validate, withoutCode };
