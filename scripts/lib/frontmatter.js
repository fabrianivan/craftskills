'use strict';

/**
 * A small parser for the YAML frontmatter used in SKILL.md and agent files.
 *
 * It supports the subset those files need: plain and quoted scalars, block
 * scalars (| and >), lists of scalars, and one level of nested mapping. It is
 * deliberately strict: a value that a full YAML parser would read differently
 * from how it looks is rejected with a message saying how to fix it, so a
 * file that passes here loads the same way everywhere.
 */

class FrontmatterError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FrontmatterError';
  }
}

const KEY_LINE = /^([A-Za-z_][A-Za-z0-9_-]*):(?:[ \t]+(.*))?$/;

function parseScalar(raw, lineNumber) {
  const value = raw.trim();
  if (value === '') return '';

  const first = value[0];

  if (first === '"') {
    if (value.length < 2 || !value.endsWith('"')) {
      throw new FrontmatterError(`line ${lineNumber}: the double-quoted value is not closed`);
    }
    try {
      return JSON.parse(value);
    } catch {
      throw new FrontmatterError(`line ${lineNumber}: the double-quoted value has an invalid escape`);
    }
  }

  if (first === "'") {
    if (value.length < 2 || !value.endsWith("'")) {
      throw new FrontmatterError(`line ${lineNumber}: the single-quoted value is not closed`);
    }
    return value.slice(1, -1).replace(/''/g, "'");
  }

  if (first === '[') {
    if (!value.endsWith(']')) {
      throw new FrontmatterError(`line ${lineNumber}: the inline list is not closed`);
    }
    const inner = value.slice(1, -1).trim();
    if (inner === '') return [];
    return inner.split(',').map((item) => parseScalar(item, lineNumber));
  }

  if ('{*&!|>%@`'.includes(first)) {
    throw new FrontmatterError(
      `line ${lineNumber}: a value starting with "${first}" has a special meaning in YAML; put it in quotes`,
    );
  }

  if (/:\s/.test(value) || value.endsWith(':')) {
    throw new FrontmatterError(
      `line ${lineNumber}: an unquoted value cannot contain ": " (a colon followed by a space); put the value in quotes`,
    );
  }

  if (/\s#/.test(value)) {
    throw new FrontmatterError(
      `line ${lineNumber}: " #" starts a comment in YAML and would cut the value short; put the value in quotes`,
    );
  }

  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

function indentOf(line) {
  return line.length - line.trimStart().length;
}

function collectIndented(lines, start) {
  const block = [];
  let i = start;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() !== '' && indentOf(line) === 0) break;
    block.push(line);
    i += 1;
  }
  while (block.length > 0 && block[block.length - 1].trim() === '') block.pop();
  return { block, next: start + block.length };
}

function parseBlockScalar(block, style) {
  const indents = block.filter((line) => line.trim() !== '').map(indentOf);
  const indent = indents.length > 0 ? Math.min(...indents) : 0;
  const stripped = block.map((line) => (line.trim() === '' ? '' : line.slice(indent)));
  if (style === '|') return stripped.join('\n');

  // Folded: single line breaks become spaces, blank lines become line breaks.
  const paragraphs = [];
  let current = [];
  for (const line of stripped) {
    if (line === '') {
      if (current.length > 0) paragraphs.push(current.join(' '));
      current = [];
    } else {
      current.push(line.trim());
    }
  }
  if (current.length > 0) paragraphs.push(current.join(' '));
  return paragraphs.join('\n');
}

function parseNested(block, firstLineNumber) {
  const entries = block
    .map((line, offset) => ({ line, lineNumber: firstLineNumber + offset }))
    .filter(({ line }) => line.trim() !== '' && !line.trim().startsWith('#'));

  if (entries.length === 0) return null;

  if (entries[0].line.trim().startsWith('- ') || entries[0].line.trim() === '-') {
    return entries.map(({ line, lineNumber }) => {
      const text = line.trim();
      if (!text.startsWith('-')) {
        throw new FrontmatterError(`line ${lineNumber}: expected a list item starting with "- "`);
      }
      return parseScalar(text.slice(1), lineNumber);
    });
  }

  const map = {};
  for (const { line, lineNumber } of entries) {
    const match = KEY_LINE.exec(line.trim());
    if (!match) {
      throw new FrontmatterError(`line ${lineNumber}: expected "key: value"`);
    }
    if (Object.prototype.hasOwnProperty.call(map, match[1])) {
      throw new FrontmatterError(`line ${lineNumber}: the key "${match[1]}" appears twice`);
    }
    map[match[1]] = parseScalar(match[2] || '', lineNumber);
  }
  return map;
}

/**
 * Parses a document that starts with a frontmatter block.
 * Returns { data, body, bodyLine } where bodyLine is the 1-based line number
 * on which the body starts.
 */
function parse(text) {
  const normalised = String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = normalised.split('\n');

  if (lines[0] !== '---') {
    throw new FrontmatterError('line 1: the file must start with a line containing only "---"');
  }
  const close = lines.indexOf('---', 1);
  if (close === -1) {
    throw new FrontmatterError('the frontmatter is not closed; add a line containing only "---" after it');
  }

  const front = lines.slice(1, close);
  const data = {};
  let i = 0;

  while (i < front.length) {
    const line = front[i];
    const lineNumber = i + 2;

    if (line.trim() === '' || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }
    if (indentOf(line) !== 0) {
      throw new FrontmatterError(`line ${lineNumber}: unexpected indentation`);
    }

    const match = KEY_LINE.exec(line);
    if (!match) {
      throw new FrontmatterError(`line ${lineNumber}: expected "key: value"`);
    }
    const key = match[1];
    const rest = (match[2] || '').trim();
    if (Object.prototype.hasOwnProperty.call(data, key)) {
      throw new FrontmatterError(`line ${lineNumber}: the key "${key}" appears twice`);
    }

    if (/^[|>][+-]?$/.test(rest)) {
      const { block, next } = collectIndented(front, i + 1);
      data[key] = parseBlockScalar(block, rest[0]);
      i = next;
    } else if (rest === '') {
      const { block, next } = collectIndented(front, i + 1);
      data[key] = parseNested(block, lineNumber + 1);
      i = next;
    } else {
      data[key] = parseScalar(rest, lineNumber);
      i += 1;
    }
  }

  return {
    data,
    body: lines.slice(close + 1).join('\n'),
    bodyLine: close + 2,
  };
}

module.exports = { parse, FrontmatterError };
