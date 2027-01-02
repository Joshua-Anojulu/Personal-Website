// What a visitor would notice if it broke: dead links, missing files, a page that stops parsing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { all, byTag, walk, withAttr } from './html.mjs';
import { repo, root, errors } from './page.mjs';

test('every tag in index.html closes, and closes in order', () => {
  assert.deepEqual(errors, []);
});

test('no two elements share an id', () => {
  const ids = all(root, el => 'id' in el.attrs).map(el => el.attrs.id);
  const twice = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(twice, [], 'an id used twice makes "jump to" links land in the wrong place');
});

test('every link to a part of the page finds it', () => {
  const ids = new Set(all(root, el => 'id' in el.attrs).map(el => el.attrs.id));
  const dead = all(root, el => (el.attrs.href || '').startsWith('#'))
    .map(el => el.attrs.href)
    .filter(href => !ids.has(href.slice(1)));
  assert.deepEqual(dead, []);
});

test('every file the page asks for is in the repository', () => {
  const refs = [];
  walk(root, el => {
    for (const name of ['href', 'src', 'srcset']) {
      const v = el.attrs[name];
      if (v && !/^(#|https?:|mailto:|data:|\/\/)/.test(v)) refs.push(v.split(/\s+/)[0]);
    }
  });
  assert.ok(refs.length >= 5, 'expected the stylesheet, the script and the papers');
  const missing = refs.filter(r => !fs.existsSync(path.join(repo, decodeURIComponent(r))));
  assert.deepEqual(missing, []);
});

test('GitHub serves the files as they are', () => {
  // Without this file it would turn README.md and DESIGN.md into pages of the site.
  assert.ok(fs.existsSync(path.join(repo, '.nojekyll')));
});

test('a fork is called a fork, in the short text and in the long one', () => {
  const html = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
  assert.match(html, /two for AI coding agents, one of them a fork,/);
  assert.match(html, /plan-hardening<\/a>: my fork of Claudex Loop/);
});

test('nothing is fetched over plain http', () => {
  const insecure = all(root, el => /^http:/.test(el.attrs.href || '') || /^http:/.test(el.attrs.src || ''));
  assert.deepEqual(insecure.map(el => el.attrs.href || el.attrs.src), []);
});

test('the papers that are linked are real PDF files', () => {
  const papers = all(root, el => (el.attrs.href || '').startsWith('papers/')).map(el => el.attrs.href);
  assert.ok(papers.length > 0, 'the record links at least one paper');
  for (const p of new Set(papers)) {
    const head = fs.readFileSync(path.join(repo, p)).subarray(0, 5).toString('latin1');
    assert.equal(head, '%PDF-', `${p} does not start like a PDF`);
  }
});

test('the page says what it is and has one first heading', () => {
  assert.equal(byTag(root, 'html')[0].attrs.lang, 'en');
  assert.equal(byTag(root, 'title').length, 1);
  assert.equal(byTag(root, 'h1').length, 1);
  assert.ok(all(root, el => el.attrs.name === 'description')[0].attrs.content.length > 40);
});

test('the skip link, the main landmark and the chart label are in place', () => {
  const skip = all(root, el => el.attrs.class === 'skip')[0];
  assert.ok(skip, 'the keyboard skip link is gone');
  const target = skip.attrs.href.slice(1);
  assert.ok(all(root, el => el.attrs.id === target && el.name === 'main')[0], 'the skip link misses <main>');
  const canvas = byTag(root, 'canvas')[0];
  assert.equal(canvas.attrs.role, 'img');
  assert.ok((canvas.attrs['aria-label'] || '').length > 20, 'the chart needs a label for a screen reader');
});

test('every picture has alt text', () => {
  for (const img of byTag(root, 'img')) {
    assert.ok((img.attrs.alt || '').length > 10, `line ${img.line}: an image without alt text`);
  }
});

test('the still of the island, for browsers without WebGL, is there in both palettes', () => {
  const still = all(root, el => el.attrs.class === 'still')[0];
  assert.ok(still, 'the fallback figure is gone');
  const img = byTag(still, 'img')[0];
  const dark = byTag(still, 'source').find(source => /dark/.test(source.attrs.media));
  assert.ok(fs.existsSync(path.join(repo, img.attrs.src)));
  assert.ok(dark, 'the night still is no longer chosen by prefers-color-scheme');
  assert.ok(fs.existsSync(path.join(repo, dark.attrs.srcset)));
});

test('the headings a reader jumps to are still in the page', () => {
  const wanted = ['projects', 'publications', 'record', 'contact'];
  const ids = new Set(all(root, el => 'id' in el.attrs).map(el => el.attrs.id));
  for (const id of wanted) assert.ok(ids.has(id), `#${id} is gone, and the hero links to it`);
});

test('the sections the script needs are marked up', () => {
  for (const n of ['0', '1', '2', '3']) {
    assert.equal(withAttr(root, 'data-pass', n).length, 1, `one section must carry data-pass="${n}"`);
  }
  assert.equal(withAttr(root, 'data-after-passes').length, 1);
});
