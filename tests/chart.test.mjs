// The chart is the page. Nobody here can look at it, but two things about it can be settled in
// arithmetic: that the escape test is the one it claims to be, and that the rectangle the island
// is fitted into really holds the island. If the second one slips, a visitor gets a cropped
// coast or a dot in the middle of the window, and no other test would say a word.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { take, constant } from './script.mjs';
import { counts as COUNTS } from './page.mjs';

const site = take('level', 'extent');

// viewFor() in js/site.js leaves this much room around the rectangle extent() returns.
const MARGIN = 1.08;

test('a point that stays bounded is land, and one that runs away is not', () => {
  assert.equal(site.level(0, 0, 200), Infinity, '0 is in the set');
  assert.equal(site.level(-1, 0, 200), Infinity, '-1 is in the set');
  assert.equal(site.level(-2, 0, 200), Infinity, '-2 is the far end of the antenna');
  assert.ok(site.level(1, 1, 200) < 3, '1 + i runs away at once');
  assert.ok(site.level(0.4, 0.3, 200) > 5, 'just outside the coast it takes a while to run away');
});

test('the coast gains detail: land at a higher count is land at a lower one', () => {
  for (const [re, im] of [[0.27, 0.0], [-0.1, 0.9], [0.35, 0.35], [-1.78, 0.02]]) {
    const s = site.level(re, im, 300);
    for (let i = 1; i < COUNTS.length; i++) {
      if (s > COUNTS[i]) assert.ok(s > COUNTS[i - 1], `${re}, ${im} is land at ${COUNTS[i]} but not at ${COUNTS[i - 1]}`);
    }
  }
});

// Where the land actually lies after n iterations, found on a grid over the upper half.
const known = new Map();
function bounds(n) {
  if (!known.has(n)) known.set(n, measure(n));
  return known.get(n);
}
function measure(n) {
  const G = 180, x0 = -2.9, x1 = 1.9, y1 = 2.3, cap = Math.ceil(n) + 6;
  let left = Infinity, right = -Infinity, top = -Infinity;
  for (let a = 0; a < G; a++) {
    for (let b = 0; b < G / 2; b++) {
      const re = x0 + (a + 0.5) * (x1 - x0) / G, im = (b + 0.5) * y1 / (G / 2);
      if (site.level(re, im, cap) > n) {
        if (re < left) left = re;
        if (re > right) right = re;
        if (im > top) top = im;
      }
    }
  }
  return { left, right, top };
}

test('the rectangle the island is fitted into holds the whole island', () => {
  for (const n of COUNTS) {
    const e = site.extent(n), b = bounds(n);
    assert.ok(e.re + e.halfRe * MARGIN >= b.right,
      `after ${n} iterations the land reaches ${b.right.toFixed(3)}, the view stops at ${(e.re + e.halfRe * MARGIN).toFixed(3)}`);
    assert.ok(e.re - e.halfRe * MARGIN <= b.left,
      `after ${n} iterations the land reaches ${b.left.toFixed(3)}, the view stops at ${(e.re - e.halfRe * MARGIN).toFixed(3)}`);
    assert.ok(e.halfIm * MARGIN >= b.top,
      `after ${n} iterations the land reaches ${b.top.toFixed(3)} across, the view stops at ${(e.halfIm * MARGIN).toFixed(3)}`);
  }
});

test('and does not leave the island small in the middle of it', () => {
  for (const n of COUNTS) {
    const e = site.extent(n), b = bounds(n);
    assert.ok(e.halfRe < (b.right - b.left) / 2 * 1.6,
      `after ${n} iterations the view is ${(e.halfRe / ((b.right - b.left) / 2)).toFixed(2)} times the island it draws`);
    assert.ok(e.halfIm < b.top * 1.6,
      `after ${n} iterations the view is ${(e.halfIm / b.top).toFixed(2)} times the island it draws`);
  }
});

test('the chart moves in by the end of the record, and further by the end of the page', () => {
  const near = constant('NEAR'), deep = constant('DEEP'), last = constant('LAST'), core = constant('CORE');
  assert.ok(near > 1, 'NEAR is how many times closer the chart is at the last line of the record');
  assert.ok(deep > near, `the page ends ${deep} times closer, which has to be past the ${near} of the record`);
  assert.ok(last > COUNTS[COUNTS.length - 1],
    `the page ends at ${last} iterations, which has to be past the ${COUNTS[COUNTS.length - 1]} the record counts`);
  assert.ok(core >= COUNTS[COUNTS.length - 1],
    `ground counts as the set itself after ${core} iterations, which cannot be fewer than the ${COUNTS[COUNTS.length - 1]} the page asks for`);
});
