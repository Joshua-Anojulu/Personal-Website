// The chart is the page. tests/browser looks at it. Two things about it can be settled here, in
// arithmetic: that the escape test is the one it claims to be, and that the rectangle the island
// is fitted into really holds the island. If the second one slips, a visitor gets a cropped
// coast or a dot in the middle of the window.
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

// The level of a point, worked out another way: follow z until it is astronomically large, and then
// count the doublings back. The script stops at 256, because the shader has no room for such numbers.
function slowLevel(re, im, most) {
  let x = 0, y = 0;
  for (let i = 1; i <= most; i++) {
    [x, y] = [x * x - y * y + re, 2 * x * y + im];
    const size = Math.hypot(x, y);
    if (size > 1e150) return i - Math.log2(Math.log2(size));
  }
  return Infinity;
}

test('the level of a point is right, all over the chart and between the whole numbers', () => {
  let compared = 0;
  for (let re = -2.4; re < 1.4; re += 0.05) {
    for (let im = -1.6; im < 1.6; im += 0.05) {
      const want = slowLevel(re, im, 400), got = site.level(re, im, 300);
      if (want > 290) { assert.ok(got > 250, `${re}, ${im} is land for hundreds of iterations`); continue; }
      assert.ok(Math.abs(got - want) < 1e-3, `${re}, ${im} runs away after ${want}, the script says ${got}`);
      compared++;
    }
  }
  assert.ok(compared > 3000, `${compared} points`);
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
