// The README is what a stranger reads first, and it is the one file in the repository whose
// numbers nothing else checks. These tests settle each of them against the thing it describes,
// so a figure that was true in December cannot quietly stay in the page after the code moves on.
//
// They match a few phrases by their wording. If a sentence is rewritten the test fails and says
// so: change the pattern here in the same commit, and the number stays checked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { repo, counts } from './page.mjs';
import { take, constant } from './script.mjs';

const readme = fs.readFileSync(path.join(repo, 'README.md'), 'utf8');
const workflow = fs.readFileSync(path.join(repo, '.github', 'workflows', 'check.yml'), 'utf8');
const site = take('level', 'landArea');

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// The first match of a pattern, with a message that says what to do when the wording has moved on.
function said(re, what) {
  const found = re.exec(readme);
  assert.ok(found, `the README no longer says ${what}, so this test cannot check it any more`);
  return found;
}

test('the picture at the top is a real file, the right size, and described', () => {
  const [, alt, src] = said(/!\[([\s\S]*?)\]\(([^)]+)\)/, 'a picture near the top');
  const file = path.join(repo, src);
  assert.ok(fs.existsSync(file), `the README shows ${src}, which is not in the repository`);
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.subarray(1, 4).toString('latin1'), 'PNG', `${src} is not a PNG`);
  assert.ok(bytes.length < 500 * 1024, `${src} is ${Math.round(bytes.length / 1024)} KB; keep it under 500`);
  const width = bytes.readUInt32BE(16);
  assert.ok(width >= 900 && width <= 1600, `${src} is ${width} px wide; the README wants about 1200`);
  assert.ok(alt.replace(/\s+/g, ' ').trim().length > 80,
    'the alt text has to say what one sees, for a reader who cannot see it');
});

test('every file the README points at is in the repository', () => {
  const links = [...readme.matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1]);
  const local = links.filter(href => !/^(#|https?:|mailto:)/.test(href));
  assert.ok(local.length >= 2, 'expected at least the picture and the design contract');
  const missing = local.filter(href => !fs.existsSync(path.join(repo, decodeURIComponent(href))));
  assert.deepEqual(missing, []);
});

test('the land areas the README quotes are the ones the chart measures', () => {
  const first = site.landArea(counts[0]), last = site.landArea(counts[counts.length - 1]);
  assert.equal(said(/([\d.]+)\s+after\s+one\s+iteration/, 'the land area after one iteration')[1], first.toFixed(1));
  assert.equal(said(/([\d.]+)\s+after\s+eighty/, 'the land area after eighty iterations')[1], last.toFixed(2));
});

test('the README counts the entries the page holds', () => {
  assert.equal(counts[counts.length - 1], 80,
    'the README says "after eighty"; the record now holds a different number of lines');
});

test('how much closer the page ends up is the number the script dives to', () => {
  const quoted = Number(said(/about\s+([\d,]+)\s+times\s+closer/, 'how much closer the page ends')[1].replace(/,/g, ''));
  assert.equal(quoted, constant('DEEP'));
});

test('the size the README quotes is the size of the three files', () => {
  const quoted = Number(said(/([\d.]+)\s+KB\s+together/, 'how big the site is')[1]);
  const bytes = ['index.html', 'css/styles.css', 'js/site.js']
    .reduce((n, f) => n + fs.statSync(path.join(repo, f)).size, 0);
  assert.ok(Math.abs(quoted - bytes / 1000) < 1.5,
    `the README says ${quoted} KB, the three files are ${(bytes / 1000).toFixed(1)} KB`);
});

test('the README counts the papers that are in the repository', () => {
  const word = said(/`papers\/`\s+has\s+(\w+)\s+accepted\s+papers/, 'how many papers are in papers/')[1];
  assert.ok(word in WORDS, `"${word}" is not a number word this test knows`);
  const pdfs = fs.readdirSync(path.join(repo, 'papers')).filter(f => f.endsWith('.pdf'));
  assert.equal(WORDS[word], pdfs.length);
});

test('the README and the workflow run the same tests on the same Node', () => {
  const quoted = said(/Node\s+(\d+)/, 'which Node it needs')[1];
  const pinned = /node-version: '(\d+)/.exec(workflow);
  assert.ok(pinned, '.github/workflows/check.yml no longer pins a Node version');
  assert.equal(quoted, pinned[1]);
  const command = said(/```bash\n(node --test)/, 'the command that runs the tests')[1];
  assert.ok(workflow.includes(`run: ${command}`), `the workflow does not run \`${command}\``);
});

test('the live link and the clone link name the same repository', () => {
  const [, owner, name] = said(/([\w-]+)\.github\.io\/([\w-]+)/, 'where the site is live');
  const clone = said(/github\.com\/([\w-]+)\/([\w-]+)\.git/, 'how to clone it');
  assert.equal(owner.toLowerCase(), clone[1].toLowerCase());
  assert.equal(name.toLowerCase(), clone[2].toLowerCase());
});
