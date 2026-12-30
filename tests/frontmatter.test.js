'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parse, FrontmatterError } = require('../scripts/lib/frontmatter');

function doc(frontmatter, body = 'Body.\n') {
  return `---\n${frontmatter}\n---\n${body}`;
}

test('parses plain values and returns the body', () => {
  const result = parse(doc('name: my-skill\ndescription: Does a thing. Use when needed.', '\n# Title\n'));
  assert.deepEqual(result.data, { name: 'my-skill', description: 'Does a thing. Use when needed.' });
  assert.equal(result.body, '\n# Title\n');
  assert.equal(result.bodyLine, 5);
});

test('parses quoted values, including ones with a colon and space', () => {
  const result = parse(doc('a: "Note: quoted"\nb: \'it\'\'s fine\''));
  assert.deepEqual(result.data, { a: 'Note: quoted', b: "it's fine" });
});

test('parses booleans, numbers and null', () => {
  const result = parse(doc('a: true\nb: false\nc: 3\nd: null'));
  assert.deepEqual(result.data, { a: true, b: false, c: 3, d: null });
});

test('parses a literal block scalar', () => {
  const result = parse(doc('text: |\n  first line\n  second line\nnext: yes'));
  assert.equal(result.data.text, 'first line\nsecond line');
  assert.equal(result.data.next, 'yes');
});

test('parses a folded block scalar', () => {
  const result = parse(doc('text: >\n  one\n  two\n\n  three'));
  assert.equal(result.data.text, 'one two\nthree');
});

test('parses a list of values', () => {
  const result = parse(doc('tools:\n  - Read\n  - Grep'));
  assert.deepEqual(result.data.tools, ['Read', 'Grep']);
});

test('parses an inline list', () => {
  const result = parse(doc('tools: [Read, Grep]'));
  assert.deepEqual(result.data.tools, ['Read', 'Grep']);
});

test('parses one level of nested mapping', () => {
  const result = parse(doc('metadata:\n  origin: here\n  version: "1.0"'));
  assert.deepEqual(result.data.metadata, { origin: 'here', version: '1.0' });
});

test('accepts Windows line endings', () => {
  const result = parse('---\r\nname: my-skill\r\n---\r\nBody.\r\n');
  assert.equal(result.data.name, 'my-skill');
  assert.equal(result.body, 'Body.\n');
});

test('ignores comments and blank lines in the frontmatter', () => {
  const result = parse(doc('# a comment\n\nname: my-skill'));
  assert.deepEqual(result.data, { name: 'my-skill' });
});

test('rejects a file that does not start with the marker', () => {
  assert.throws(() => parse('name: my-skill\n'), FrontmatterError);
});

test('rejects frontmatter that is never closed', () => {
  assert.throws(() => parse('---\nname: my-skill\n'), /not closed/);
});

test('rejects an unquoted value containing a colon and a space', () => {
  assert.throws(() => parse(doc('description: Note: this would be misread')), /line 2: .*put the value in quotes/);
});

test('rejects an unquoted value containing a comment marker', () => {
  assert.throws(() => parse(doc('description: issue #12 is fine but this #comment is not')), /comment/);
});

test('rejects a value that starts with a special character', () => {
  assert.throws(() => parse(doc('pattern: *.js')), /special meaning/);
});

test('rejects a repeated key', () => {
  assert.throws(() => parse(doc('name: one\nname: two')), /appears twice/);
});

test('rejects a line that is not a key and value', () => {
  assert.throws(() => parse(doc('just some text')), /expected "key: value"/);
});
