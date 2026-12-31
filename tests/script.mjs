// js/site.js is written for a browser, so a test cannot import it. This lifts a named function
// out of the file as text and hands it to Node, which is how the tests measure the chart with
// the same code the page runs instead of a copy that can drift from it.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export const repo = path.join(import.meta.dirname, '..');
export const source = fs.readFileSync(path.join(repo, 'js', 'site.js'), 'utf8');

// The text of a function in js/site.js, from its name to the brace that closes it.
export function body(name) {
  const at = source.indexOf(`function ${name}(`);
  assert.ok(at >= 0, `js/site.js no longer has a function called ${name}`);
  let depth = 0;
  for (let i = source.indexOf('{', at); i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(at, i + 1);
  }
  throw new Error(`${name} does not close`);
}

// Those functions, built into something Node can call. They are pure arithmetic and touch no
// part of the browser, which is the only reason this works.
export function take(...names) {
  const made = names.map(body).join('\n');
  return new Function('LN2', `${made}\nreturn { ${names.join(', ')} };`)(Math.LN2);
}

// A number set at the top of js/site.js, like `var NEAR = 45;`.
export function constant(name) {
  const found = new RegExp(`var ${name} = (\\d+)`).exec(source);
  assert.ok(found, `js/site.js no longer sets ${name}`);
  return Number(found[1]);
}
