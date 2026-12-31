// The page is written four times over, each time in more detail, and the chart counts the
// entries. These tests hold the markup to the contract in DESIGN.md, so a new project cannot
// be half added: a project without its block in the record, or a status that disagrees
// between the two, fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse, withAttr, byTag, all, textOf } from './html.mjs';

const repo = path.join(import.meta.dirname, '..');
const { root } = parse(fs.readFileSync(path.join(repo, 'index.html'), 'utf8'));
const pass = n => withAttr(root, 'data-pass', String(n))[0];
const sentences = withAttr(pass(1), 'data-node');
const projects = withAttr(pass(2), 'data-node');
const blocks = withAttr(pass(3), 'data-of');

test('the first pass is one line', () => {
  assert.equal(withAttr(pass(0), 'data-node').length, 1);
});

test('every project belongs under one of the three sentences', () => {
  const names = new Set(sentences.map(el => el.attrs['data-node']));
  assert.equal(names.size, 3);
  for (const p of projects) {
    assert.ok(names.has(p.attrs['data-in']),
      `line ${p.line}: ${p.attrs['data-label']} sits under "${p.attrs['data-in']}", which is not one of ${[...names].join(', ')}`);
  }
});

test('every project has a name for the chart', () => {
  for (const p of projects) {
    assert.ok((p.attrs['data-label'] || '').length > 1, `line ${p.line}: a project without data-label`);
  }
});

test('each project has exactly one block in the record, and in the same order', () => {
  const ids = projects.map(el => el.attrs['data-node']);
  const of = blocks.map(el => el.attrs['data-of']);
  assert.deepEqual(of, ids, 'the record must list the same projects, in the order they were introduced');
});

test('a block in the record carries at least one line', () => {
  for (const b of blocks) {
    assert.ok(byTag(b, 'li').length > 0, `${b.attrs['data-of']} has a heading in the record but no lines`);
  }
});

test('work that is not finished is marked as such in both places', () => {
  for (const p of projects) {
    const id = p.attrs['data-node'];
    const block = blocks.find(b => b.attrs['data-of'] === id);
    assert.equal('data-status' in p.attrs, 'data-status' in block.attrs,
      `${p.attrs['data-label']}: the project and its record disagree about whether the work is finished`);
    if ('data-status' in p.attrs) assert.equal(p.attrs['data-status'], 'open');
  }
});

test('every id the chart hands out is unique', () => {
  const ids = projects.map(el => el.attrs['data-node']);
  assert.equal(new Set(ids).size, ids.length);
});

// DESIGN.md: every pass has to be true on its own. A reader who stops after the short version
// should not be told a number that the record does not back up.
const WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20,
};

function counted(el) {
  const word = textOf(el).toLowerCase().match(/\b([a-z]+)\b/g).find(w => w in WORDS);
  assert.ok(word, `no number word in "${textOf(el).trim()}"`);
  return WORDS[word];
}

test('the page lists as many papers as it says it has', () => {
  const summary = byTag(projects.find(p => p.attrs['data-node'] === 'r0'), 'p')[0];
  const listed = all(root, el => (el.attrs.class || '') === 'pub-set')
    .reduce((n, set) => n + byTag(set, 'li').length, 0);
  assert.equal(counted(summary), listed,
    `"${textOf(summary).trim()}" above, ${listed} papers listed in the record`);
});

test('the page lists as many honours as it says it has', () => {
  const summary = all(projects.find(p => p.attrs['data-node'] === 't7'), el => (el.attrs.class || '') === 'what')[0];
  const listed = byTag(blocks.find(b => b.attrs['data-of'] === 't7'), 'li').length;
  assert.equal(counted(summary), listed,
    `"${textOf(summary).trim()}" above, ${listed} honours listed in the record`);
});

test('the page lists as many open-source tools as it says it has', () => {
  const summary = all(projects.find(p => p.attrs['data-node'] === 's6'), el => (el.attrs.class || '') === 'where')[0];
  const listed = byTag(blocks.find(b => b.attrs['data-of'] === 's6'), 'li').length;
  assert.equal(counted(summary), listed,
    `"${textOf(summary).trim()}" above, ${listed} tools listed in the record`);
});
