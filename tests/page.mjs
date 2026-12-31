// index.html, read and parsed once for every test that needs it, with the few things about it
// that more than one test asks for: the four passes, and how many entries each one holds. The
// chart turns those counts into iterations, so they are the page's own measure of itself.

import fs from 'node:fs';
import path from 'node:path';
import { parse, withAttr, byTag } from './html.mjs';

export const repo = path.join(import.meta.dirname, '..');
export const html = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');

const read = parse(html);
export const root = read.root;
export const errors = read.errors;

export const pass = n => withAttr(root, 'data-pass', String(n))[0];

// One line, three sentences, every project, then every line of the record.
export const counts = [
  withAttr(pass(0), 'data-node').length,
  withAttr(pass(1), 'data-node').length,
  withAttr(pass(2), 'data-node').length,
  withAttr(pass(3), 'data-of').reduce((n, block) => n + byTag(block, 'li').length, 0),
];
