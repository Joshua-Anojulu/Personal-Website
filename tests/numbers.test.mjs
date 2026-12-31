// The numbers printed in index.html are the ones a reader without JavaScript sees, and the
// script overwrites them with what it measures. They must agree. These tests take the
// measuring code out of js/site.js and run it, so if the chart changes the page has to follow.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { parse, withAttr, byTag } from './html.mjs';

const repo = path.join(import.meta.dirname, '..');
const script = fs.readFileSync(path.join(repo, 'js', 'site.js'), 'utf8');
const styles = fs.readFileSync(path.join(repo, 'css', 'styles.css'), 'utf8');
const { root } = parse(fs.readFileSync(path.join(repo, 'index.html'), 'utf8'));

// The text of a function in js/site.js, from its name to the brace that closes it.
function fn(name) {
  const at = script.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `js/site.js no longer has a function called ${name}`);
  let depth = 0;
  for (let i = script.indexOf('{', at); i < script.length; i++) {
    if (script[i] === '{') depth++;
    else if (script[i] === '}' && --depth === 0) return script.slice(at, i + 1);
  }
  throw new Error(`${name} does not close`);
}

const site = new Function('LN2', `${fn('level')}\n${fn('landArea')}\nreturn { level: level, landArea: landArea };`)(Math.LN2);

// What a reader without JavaScript sees in a <span data-m="…">, from every place it appears.
const page = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
function text(key) {
  assert.ok(withAttr(root, 'data-m', key).length > 0, `index.html has no span for data-m="${key}"`);
  const found = [...page.matchAll(new RegExp(`data-m="${key}"[^>]*>([^<]*)<`, 'g'))].map(m => m[1].trim());
  assert.equal(new Set(found).size, 1, `the spans for ${key} print different numbers: ${found.join(', ')}`);
  return found[0];
}

const counts = [
  withAttr(withAttr(root, 'data-pass', '0')[0], 'data-node').length,
  withAttr(withAttr(root, 'data-pass', '1')[0], 'data-node').length,
  withAttr(withAttr(root, 'data-pass', '2')[0], 'data-node').length,
  withAttr(withAttr(root, 'data-pass', '3')[0], 'data-of')
    .reduce((n, block) => n + byTag(block, 'li').length, 0),
];

test('the iteration counts printed in the page are the number of entries in it', () => {
  counts.forEach((n, i) => {
    assert.equal(text('n' + i), String(n),
      `the page says ${text('n' + i)} iterations by the end of pass ${i}, but it holds ${n} entries`);
  });
});

test('the land areas printed in the page are what the chart measures', () => {
  counts.forEach((n, i) => {
    const a = site.landArea(n);
    const asShown = a >= 10 ? a.toFixed(1) : a.toFixed(2);   // the rounding fillNumbers() uses
    assert.equal(text('area' + i), asShown,
      `after ${n} iterations the script measures ${asShown}, the page prints ${text('area' + i)}`);
  });
});

test('the land keeps shrinking, and settles near the known area of the set', () => {
  const areas = counts.map(n => site.landArea(n));
  for (let i = 1; i < areas.length; i++) assert.ok(areas[i] < areas[i - 1]);
  assert.ok(Math.abs(areas[areas.length - 1] - 1.506) < 0.1,
    `after ${counts[3]} iterations the chart measures ${areas[3].toFixed(3)}; the set covers about 1.506`);
});

test('how much closer the chart gets is the same number in the page and in the script', () => {
  const near = /var NEAR = (\d+)/.exec(script);
  assert.ok(near, 'js/site.js no longer sets NEAR');
  assert.equal(text('near'), near[1]);
});

// The text between the braces that follow a marker in the stylesheet.
function cssBlock(marker) {
  const at = styles.indexOf(marker);
  assert.ok(at >= 0, `css/styles.css no longer has a block for ${marker.trim()}`);
  let depth = 0;
  for (let i = styles.indexOf('{', at); i < styles.length; i++) {
    if (styles[i] === '{') depth++;
    else if (styles[i] === '}' && --depth === 0) return styles.slice(at, i + 1);
  }
  throw new Error(`${marker} does not close`);
}

test('every palette sets every colour the chart reads', () => {
  const list = /\[([^\]]*)\]\.forEach\(function \(name\) \{\s*var hex = css\.getPropertyValue/.exec(script);
  assert.ok(list, 'readColours() in js/site.js no longer looks like a list of colour names');
  const names = list[1].match(/'([a-z-]+)'/g).map(s => s.replace(/'/g, ''));
  assert.ok(names.length >= 5);
  // the day chart, the night chart, and the night chart chosen by hand
  for (const marker of [':root {', ':root:not([data-theme="light"]) {', ':root[data-theme="dark"] {']) {
    const block = cssBlock(marker);
    for (const name of names) {
      assert.ok(new RegExp(`--${name}\\s*:`).test(block),
        `the chart reads --${name}, which ${marker.trim()} does not set: the chart would draw it white`);
    }
  }
});

test('js/site.js parses', () => {
  assert.doesNotThrow(() => new vm.Script(script, { filename: 'site.js' }));
});

test('the rules the chart depends on are still in the stylesheet', () => {
  for (const rule of ['.no-gl', '.still', '--paper']) {
    assert.ok(styles.includes(rule), `css/styles.css no longer mentions ${rule}`);
  }
});
