// The page is written four times over, each time in more detail, and the chart counts the
// entries. These tests hold the markup to the contract in DESIGN.md, so a new project cannot
// be half added: a project without its block in the record, or a status that disagrees
// between the two, fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parse, withAttr, byTag } from './html.mjs';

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
