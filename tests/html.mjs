// A small reader for the page's markup, so the tests need nothing installed.
//
// It walks index.html, builds a tree of elements with their attributes, and complains about a
// tag that is never closed or closed in the wrong order. Every element on this page closes
// explicitly, which is what lets js/site.js read its outline, so the tests hold it to that.

const VOID = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr'
]);
const RAW = new Set(['script', 'style']);

const TAG = /<(\/)?([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>])*?)(\/)?>/g;
const ATTR = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s">]+)))?/g;

function attributes(text) {
  const out = {};
  ATTR.lastIndex = 0;
  let m;
  while ((m = ATTR.exec(text))) out[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  return out;
}

function lineOf(html, index) {
  let line = 1;
  for (let i = 0; i < index; i++) if (html.charCodeAt(i) === 10) line++;
  return line;
}

// Returns { root, errors }. root.children are the top-level elements.
export function parse(html) {
  const text = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!DOCTYPE[^>]*>/i, '');
  const root = { name: '#root', attrs: {}, children: [], parent: null };
  const stack = [root];
  const errors = [];
  TAG.lastIndex = 0;
  let m, after = 0;
  while ((m = TAG.exec(text))) {
    const [whole, closing, rawName, attrText, selfClosed] = m;
    const name = rawName.toLowerCase();
    const between = text.slice(after, m.index);
    if (between.trim()) stack[stack.length - 1].children.push({ name: '#text', attrs: {}, children: [], parent: stack[stack.length - 1], text: between });
    after = m.index + whole.length;
    if (closing) {
      const top = stack[stack.length - 1];
      if (top === root) errors.push(`line ${lineOf(text, m.index)}: </${name}> closes nothing`);
      else if (top.name !== name) {
        errors.push(`line ${lineOf(text, m.index)}: </${name}> found while <${top.name}> is open`);
        stack.pop();
      } else stack.pop();
      continue;
    }
    const el = { name, attrs: attributes(attrText), children: [], parent: stack[stack.length - 1], line: lineOf(text, m.index) };
    el.parent.children.push(el);
    if (VOID.has(name) || selfClosed) continue;
    if (RAW.has(name)) {
      const end = text.toLowerCase().indexOf(`</${name}>`, TAG.lastIndex);
      if (end < 0) { errors.push(`line ${el.line}: <${name}> is never closed`); break; }
      TAG.lastIndex = after = end + name.length + 3;
      continue;
    }
    stack.push(el);
  }
  for (let i = stack.length - 1; i > 0; i--) errors.push(`line ${stack[i].line}: <${stack[i].name}> is never closed`);
  return { root, errors };
}

export function walk(node, fn) {
  for (const kid of node.children) { fn(kid); walk(kid, fn); }
}

export function all(node, test) {
  const out = [];
  walk(node, el => { if (test(el)) out.push(el); });
  return out;
}

export function byTag(node, name) {
  return all(node, el => el.name === name);
}

export function withAttr(node, name, value) {
  return all(node, el => name in el.attrs && (value === undefined || el.attrs[name] === value));
}

// The words of an element, with the few entities this page uses turned back into characters.
export function textOf(node) {
  const raw = node.name === '#text' ? node.text : node.children.map(textOf).join('');
  return raw
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ');
}

export function inside(ancestor, el) {
  for (let p = el.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}
