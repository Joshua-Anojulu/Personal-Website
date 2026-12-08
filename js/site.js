// Joshua Anojulu, personal site: the coast.
//
// The coastline is generated from this page's own outline. Every entry marked up in index.html
// is one stretch of coast. Each survey pass replaces every stretch of the pass before it with one
// shorter stretch per entry beneath it, bent off the straight line, so the coast has exactly as
// many stretches as the page has entries at that depth. Scrolling moves between passes.
// The page is complete without this file; the script only draws the chart.
(function () {
  'use strict';

  var chart = document.getElementById('chart');
  var svg = document.getElementById('coast');
  var notes = document.getElementById('chart-notes');
  if (!chart || !svg || !window.requestAnimationFrame || !window.matchMedia) return;

  var NS = 'http://www.w3.org/2000/svg';
  var DEPTH = 3;      // survey passes after the first
  var BEND = 0.44;    // how far a new point may leave the line, as a share of its stretch
  var DAMP = 0.7;     // the more pieces a stretch is cut into, the smaller each bend
  var SEED = 'e';     // change this to draw a different coast from the same outline
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 62rem)');

  function each(selector, fn, scope) {
    var list = (scope || document).querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) fn(list[i], i);
  }
  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function ease(t) { return t * t * (3 - 2 * t); }

  /* ---------- 1. read the outline from the page ---------- */

  function makeNode(id, el, label) {
    return { id: id, el: el, label: label || '', kids: [], up: null, w: 1, open: false, range: [] };
  }

  function readOutline() {
    var first = document.querySelector('[data-pass="0"] [data-node]');
    if (!first) return null;
    var byId = {};
    var root = makeNode('root', first, first.getAttribute('data-label'));
    function add(parent, node) { node.up = parent; parent.kids.push(node); byId[node.id] = node; }

    each('[data-pass="1"] [data-node]', function (el) {
      add(root, makeNode(el.getAttribute('data-node'), el, el.getAttribute('data-label')));
    });
    each('[data-pass="2"] [data-node]', function (el) {
      var parent = byId[el.getAttribute('data-in')];
      if (!parent) return;
      var node = makeNode(el.getAttribute('data-node'), el, el.getAttribute('data-label'));
      node.open = el.getAttribute('data-status') === 'open';
      add(parent, node);
    });
    each('[data-pass="3"] [data-of]', function (group) {
      var parent = byId[group.getAttribute('data-of')];
      if (!parent) return;
      each('li', function (li, i) { add(parent, makeNode(parent.id + '.' + i, li, '')); }, group);
    });

    (function weigh(node) {
      if (!node.kids.length) { node.w = 1; return 1; }
      var sum = 0;
      for (var i = 0; i < node.kids.length; i++) sum += weigh(node.kids[i]);
      node.w = sum;
      return sum;
    })(root);
    return root;
  }

  /* ---------- 2. survey: turn the outline into a coast ---------- */

  function hash(text) {
    var h = 2166136261;
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function random(seed) {   // mulberry32: the same outline always gives the same coast
    var a = seed;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Coordinates: along the first straight survey (0 to 1), and across it (positive is inland).
  function survey(root) {
    var levels = [{ nodes: [root], pts: [[0, 0], [1, 0]], flat: [[0, 0], [1, 0]] }];
    for (var n = 0; n < DEPTH; n++) {
      var prev = levels[n];
      var nodes = [], pts = [prev.pts[0]], flat = [prev.pts[0]];
      for (var i = 0; i < prev.nodes.length; i++) {
        var node = prev.nodes[i], a = prev.pts[i], b = prev.pts[i + 1];
        var kids = node.kids.length ? node.kids : [node];
        var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.sqrt(dx * dx + dy * dy);
        var nx = -dy / len, ny = dx / len;
        var total = 0, k;
        for (k = 0; k < kids.length; k++) total += kids[k].w;
        var reach = len * BEND / Math.pow(kids.length, DAMP);
        var rnd = random(hash(SEED + '/' + node.id + '/' + n));
        var acc = 0, last = 0, run = 0;
        for (k = 0; k < kids.length; k++) {
          nodes.push(kids[k]);
          acc += kids[k].w;
          if (k === kids.length - 1) { pts.push(b); flat.push(b); break; }
          var f = acc / total, px = a[0] + dx * f, py = a[1] + dy * f;
          var side = rnd() < 0.5 ? -1 : 1;
          if (side === last) { run++; if (run > 1) { side = -side; run = 0; } } else { run = 0; }
          last = side;
          var pitch = len * Math.min(kids[k].w, kids[k + 1].w) / total;
          var d = side * Math.min(reach * (0.25 + 0.75 * rnd()), pitch * 0.8);
          flat.push([px, py]);
          pts.push([px + nx * d, py + ny * d]);
        }
      }
      levels.push({ nodes: nodes, pts: pts, flat: flat });
    }
    // which points each entry spans at each pass
    levels.forEach(function (level, m) {
      level.nodes.forEach(function (node, i) {
        for (var x = node; x; x = x.up) {
          var r = x.range[m];
          if (!r) { x.range[m] = [i, i + 1]; } else { if (i < r[0]) r[0] = i; if (i + 1 > r[1]) r[1] = i + 1; }
        }
      });
    });
    return levels;
  }

  /* ---------- 3. measure it ---------- */

  function lengthOf(pts) {
    var sum = 0;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1];
      sum += Math.sqrt(dx * dx + dy * dy);
    }
    return sum;
  }

  // Richardson's method: measured length ~ ruler^(1 - D). Fit the slope on the logs.
  function measure(levels) {
    var rows = levels.map(function (level) {
      var len = lengthOf(level.pts);
      return { n: level.nodes.length, length: len, ruler: len / level.nodes.length };
    });
    var mx = 0, my = 0, sxy = 0, sxx = 0;
    rows.forEach(function (r) { mx += Math.log(r.ruler); my += Math.log(r.length); });
    mx /= rows.length; my /= rows.length;
    rows.forEach(function (r) {
      var x = Math.log(r.ruler) - mx;
      sxy += x * (Math.log(r.length) - my); sxx += x * x;
    });
    rows.dimension = sxx ? 1 - sxy / sxx : 1;
    return rows;
  }

  function rulerAt(L) {   // between passes the ruler shrinks smoothly, on a log scale
    var lo = Math.min(DEPTH, Math.max(0, Math.floor(L))), hi = Math.min(DEPTH, lo + 1), t = L - lo;
    return Math.exp(Math.log(stats[lo].ruler) * (1 - t) + Math.log(stats[hi].ruler) * t);
  }

  function showRuler(value) { return value >= 0.995 ? '1.00' : value.toFixed(value < 0.1 ? 3 : 2); }

  function fillNumbers() {
    function put(key, value) { each('[data-m="' + key + '"]', function (el) { el.textContent = value; }); }
    stats.forEach(function (s, i) {
      put('n' + i, s.n);
      put('ruler' + i, showRuler(s.ruler));
      put('len' + i, s.length.toFixed(2));
    });
    put('dim', stats.dimension.toFixed(2));
  }

  /* ---------- 4. where the reader is ---------- */

  var passEls = [], tops = [], endTop = Infinity;

  function measurePage() {
    var sy = window.pageYOffset;
    tops = passEls.map(function (el, i) {
      var head = i ? (el.querySelector('h2') || el) : el;
      return i ? head.getBoundingClientRect().top + sy : 0;
    });
    var after = document.querySelector('[data-after-passes]');
    endTop = after ? after.getBoundingClientRect().top + sy : Infinity;
    levels.forEach(function (level, n) {
      level.tops = level.nodes.map(function (node) {
        return claim(node.el, passEls[n], n).getBoundingClientRect().top + sy;
      });
    });
  }

  // The first entry under a heading also answers for the heading above it, so the chart moves on
  // when the next heading reaches the reading line, not a few lines later.
  var ENTRY = ['[data-node]', '[data-node]', '[data-node]', '[data-of] li'];
  function claim(el, passEl, n) {
    var top = el;
    while (top.parentElement && top.parentElement !== passEl && passEl.contains(top.parentElement) &&
           top.parentElement.querySelector(ENTRY[n]) === el) {
      top = top.parentElement;
    }
    return top;
  }

  function readLine() {
    // a little below where a link target lands (scroll-padding-top in the stylesheet), so a jump selects its target
    return box.wide ? window.innerHeight * 0.34 : chart.offsetHeight + (window.innerHeight - chart.offsetHeight) * 0.3;
  }

  function levelAt(y) {
    var n;
    if (reduce.matches) {
      var whole = 0;
      for (n = 1; n <= DEPTH; n++) if (y >= tops[n]) whole = n;
      return whole;
    }
    var vh = window.innerHeight, L = 0;
    for (n = 1; n <= DEPTH; n++) {
      var end = tops[n];
      var begin = Math.max(end - vh * 0.6, tops[n - 1] + (end - tops[n - 1]) * 0.35);
      if (n === 1) begin = Math.max(begin, readLine());   // the top of the page is always the first survey
      if (begin > end - 1) begin = end - 1;
      L += ease(clamp((y - begin) / (end - begin)));
    }
    return L;
  }

  function hereAt(y) {
    if (y >= endTop) return { pass: DEPTH, node: null, done: true };
    var pass = 0, n;
    for (n = 1; n <= DEPTH; n++) if (y >= tops[n]) pass = n;
    var level = levels[pass], pick = 0;
    for (var i = 0; i < level.tops.length; i++) { if (level.tops[i] <= y + 6) pick = i; }
    return { pass: pass, node: level.nodes[pick], done: false };
  }

  /* ---------- 5. draw ---------- */

  var ui = {}, box = {}, hover = null;
  var state = { L: -1, node: undefined, pass: -1, done: false };

  function make(name, cls, parent) {
    var e = document.createElementNS(NS, name);
    if (cls) e.setAttribute('class', cls);
    (parent || svg).appendChild(e);
    return e;
  }
  function show(e, on) { if (on) e.removeAttribute('display'); else e.setAttribute('display', 'none'); }

  function buildSvg() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);   // drop the static chart from the page source
    ui.shallows = make('path', 'c-shallows');
    ui.land = make('path', 'c-land');
    ui.beyond = make('path', 'c-beyond');
    ui.ghosts = [];
    for (var g = 0; g < DEPTH; g++) ui.ghosts.push(make('path', 'c-ghost'));
    ui.coast = make('path', 'c-coast');
    ui.coast.setAttribute('pathLength', '1');
    ui.here = make('path', 'c-here');
    ui.ruler = make('g', 'c-ruler');
    ui.rulerLine = make('line', '', ui.ruler);
    ui.rulerA = make('line', '', ui.ruler);
    ui.rulerB = make('line', '', ui.ruler);
    ui.rulerText = make('text', '', ui.ruler);
    ui.rulerText.setAttribute('text-anchor', 'end');
    ui.whole = make('text', 'c-whole');
    ui.whole.textContent = levels[0].nodes[0].label;
    ui.whole.setAttribute('text-anchor', 'middle');
    ui.branches = levels[1].nodes.map(function (node) {
      var text = make('text', 'c-branch');
      text.textContent = node.label;
      text.setAttribute('text-anchor', 'middle');
      return { node: node, text: text };
    });
    ui.labelBox = make('g', 'c-labels');
    ui.labels = levels[2].nodes.map(function (node) {
      var a = make('a', '', ui.labelBox);
      a.setAttribute('tabindex', '-1');   // the headings and the survey log are the keyboard route
      var lead = make('path', 'c-leader', a);
      var text = make('text', 'c-label' + (node.open ? ' open' : ''), a);
      text.textContent = node.label;
      text.setAttribute('dominant-baseline', 'middle');
      a.addEventListener('pointerenter', function () { hover = node; draw(); });
      a.addEventListener('pointerleave', function () { hover = null; draw(); });
      return { node: node, a: a, lead: lead, text: text, width: 0 };
    });
    ui.light = make('g', 'c-light');
    make('path', '', ui.light).setAttribute('d', 'M0 0L-17 -5.2A5.4 5.4 0 0 0 -17 5.2Z');
    make('circle', '', ui.light).setAttribute('r', '2.6');
  }

  function layout() {
    box.wide = wide.matches;
    chart.classList.toggle('strip', !box.wide);
    // hidden text measures as zero, so show every name while it is measured; draw() hides them again
    show(ui.labelBox, true);
    ui.branches.forEach(function (b) { show(b.text, true); });
    var lo = 0, hi = 0;
    levels[DEPTH].pts.forEach(function (p) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; });

    for (var turn = 0; turn < 2; turn++) {   // the notes block reflows once the coast has a position
      var r = svg.getBoundingClientRect();
      box.W = r.width; box.H = r.height;
      if (box.wide) {
        var notesH = notes ? notes.offsetHeight : 0;
        box.top = 44;
        box.S = Math.max(180, box.H - notesH - box.top - 56);
        box.sea = -lo * box.S;
        box.reach = hi * box.S;
        box.gap = Math.min(18, (box.S - 12) / Math.max(1, ui.labels.length - 1));
        box.font = Math.max(9.5, Math.min(13, box.gap - 3.5));
        box.labelW = 0;
        ui.labels.forEach(function (l) {
          l.text.style.fontSize = box.font + 'px';   // a style, because the stylesheet outranks an attribute
          l.width = l.text.getComputedTextLength();
          if (l.width > box.labelW) box.labelW = l.width;
        });
        var need = box.reach + 30 + box.labelW + 8;   // room the names need on the land side
        box.x0 = Math.round(Math.max(box.sea + 96, Math.min(box.W * 0.27, 190)));
        if (box.x0 + need > box.W) box.x0 = Math.round(Math.max(box.sea + 18, box.W - need));
        box.showRuler = box.x0 - box.sea >= 70;
        box.labelX = box.x0 + box.reach + 30;
        box.branchX = box.labelX + box.labelW + 24;
        box.showLabels = box.labelX + box.labelW + 4 <= box.W;
        box.showBranches = box.branchX + 8 <= box.W;
        fitBranches();
        chart.style.setProperty('--x0', box.x0 + 'px');
      } else {
        box.pad = 16;
        box.S = Math.max(40, box.W - 2 * box.pad);
        box.base = Math.round(box.H * 0.5);
        box.squash = Math.min(1, (box.H * 0.36) / (Math.max(hi, -lo) * box.S || 1));
      }
    }
    svg.setAttribute('viewBox', '0 0 ' + box.W + ' ' + box.H);
  }

  // the three stretch names run down the land; shrink them until each fits beside its own stretch
  function fitBranches() {
    var sizes = [[12.5, '0.22em'], [11.5, '0.16em'], [10.5, '0.1em'], [9.5, '0.06em']];
    box.branchesFit = false;
    for (var k = 0; k < sizes.length && !box.branchesFit; k++) {
      box.branchesFit = true;
      for (var i = 0; i < ui.branches.length; i++) {
        var b = ui.branches[i];
        b.text.style.fontSize = sizes[k][0] + 'px';
        b.text.style.letterSpacing = sizes[k][1];
        if (b.text.getComputedTextLength() > b.node.w / levels[0].nodes[0].w * box.S * 0.92) box.branchesFit = false;
      }
    }
  }

  function place(p) {
    return box.wide
      ? [box.x0 + p[1] * box.S, box.top + p[0] * box.S]
      : [box.pad + p[0] * box.S, box.base + p[1] * box.S * box.squash];
  }

  function coastAt(L) {
    var m = L <= 0 ? 0 : Math.min(DEPTH, Math.ceil(L));
    var t = m === 0 ? 1 : clamp(L - (m - 1));
    var level = levels[m], unit = [], px = [];
    for (var i = 0; i < level.pts.length; i++) {
      var p = level.pts[i], f = level.flat[i];
      var u = [f[0] + (p[0] - f[0]) * t, f[1] + (p[1] - f[1]) * t];
      unit.push(u); px.push(place(u));
    }
    return { m: m, unit: unit, px: px };
  }

  function line(pts) {
    var out = '';
    for (var i = 0; i < pts.length; i++) out += (i ? 'L' : 'M') + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1);
    return out;
  }
  function part(pts, range) { return range ? pts.slice(range[0], range[1] + 1) : null; }
  function middle(pts) {   // the point half way along a stretch
    var half = lengthOf(pts) / 2, run = 0;
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], step = Math.sqrt(dx * dx + dy * dy);
      if (run + step >= half && step > 0) {
        var f = (half - run) / step;
        return [pts[i - 1][0] + dx * f, pts[i - 1][1] + dy * f];
      }
      run += step;
    }
    return pts[pts.length - 1];
  }

  // least-squares positions that keep the order and leave at least `gap` between neighbours
  function spread(want, gap, lo, hi) {
    var blocks = [];
    want.forEach(function (y, i) {
      blocks.push({ sum: y - i * gap, n: 1 });
      while (blocks.length > 1) {
        var top = blocks[blocks.length - 1], under = blocks[blocks.length - 2];
        if (under.sum / under.n <= top.sum / top.n) break;
        under.sum += top.sum; under.n += top.n; blocks.pop();
      }
    });
    var out = [], i = 0;
    blocks.forEach(function (b) { for (var k = 0; k < b.n; k++, i++) out.push(b.sum / b.n + i * gap); });
    if (!out.length) return out;
    var shift = 0;
    if (out[0] < lo) shift = lo - out[0]; else if (out[out.length - 1] > hi) shift = hi - out[out.length - 1];
    return out.map(function (y) { return y + shift; });
  }

  function projectOf(node) {
    for (var x = node; x; x = x.up) if (x.up && x.up.up && !x.up.up.up) return x;
    return null;
  }
  function branchOf(node) {
    for (var x = node; x; x = x.up) if (x.up && !x.up.up) return x;
    return null;
  }

  function draw() {
    var c = coastAt(state.L), pts = c.px, m = c.m, W = box.W, H = box.H, d = line(pts), tail = d.slice(1);
    var lit = hover || state.node;
    var stretch = lit && lit.up ? part(pts, lit.range[m]) : null;
    var spot = state.node ? part(pts, state.node.range[m]) : null;
    var g, i;

    ui.coast.setAttribute('d', d);
    show(ui.here, !!stretch);
    if (stretch) ui.here.setAttribute('d', line(stretch));
    show(ui.light, !!spot);

    if (!box.wide) {
      var base = box.base;
      ui.shallows.setAttribute('d', 'M-20 ' + base + 'L' + tail + 'L' + (W + 20) + ' ' + base);
      ui.land.setAttribute('d', 'M0 ' + base + 'L' + tail + 'L' + W + ' ' + base + 'L' + W + ' ' + (H + 1) + 'L0 ' + (H + 1) + 'Z');
      ui.beyond.setAttribute('d', 'M0 ' + base + 'L' + box.pad + ' ' + base + 'M' + (W - box.pad) + ' ' + base + 'L' + W + ' ' + base);
      for (g = 0; g < DEPTH; g++) show(ui.ghosts[g], false);
      show(ui.ruler, false); show(ui.labelBox, false); show(ui.whole, false);
      ui.branches.forEach(function (b) { show(b.text, false); });
      if (spot) ui.light.setAttribute('transform', 'translate(' + middle(spot).join(' ') + ') rotate(90) scale(0.7)');
      return;
    }

    var x0 = box.x0, yA = box.top, yB = box.top + box.S;
    ui.shallows.setAttribute('d', 'M' + x0 + ' -20L' + tail + 'L' + x0 + ' ' + (H + 20));
    ui.land.setAttribute('d', 'M' + x0 + ' 0L' + tail + 'L' + x0 + ' ' + H + 'L' + W + ' ' + H + 'L' + W + ' 0Z');
    ui.beyond.setAttribute('d', 'M' + x0 + ' 0L' + x0 + ' ' + yA + 'M' + x0 + ' ' + yB + 'L' + x0 + ' ' + H);
    if (spot) ui.light.setAttribute('transform', 'translate(' + middle(spot).join(' ') + ')');

    // the earlier, coarser surveys stay on the chart
    for (g = 0; g < DEPTH; g++) {
      var seen = clamp(state.L - g);
      show(ui.ghosts[g], seen > 0.02);
      if (seen > 0.02) {
        ui.ghosts[g].setAttribute('d', line(levels[g].pts.map(place)));
        ui.ghosts[g].setAttribute('opacity', (seen * 0.9).toFixed(2));
      }
    }

    // the ruler shrinks as the coast lengthens
    var r = rulerAt(state.L), xr = Math.max(64, x0 - box.sea - 26), yR = yA + r * box.S;
    show(ui.ruler, box.showRuler);
    setLine(ui.rulerLine, xr, yA, xr, yR);
    setLine(ui.rulerA, xr - 5, yA, xr + 5, yA);
    setLine(ui.rulerB, xr - 5, yR, xr + 5, yR);
    ui.rulerText.setAttribute('x', xr + 5);
    ui.rulerText.setAttribute('y', Math.min(yR + 17, H - 8));
    ui.rulerText.textContent = 'ruler ' + showRuler(r);

    // names of the projects, set on the land
    var named = box.showLabels ? clamp((state.L - 1.25) / 0.6) : 0;
    show(ui.labelBox, named > 0.01 && m >= 2);
    if (named > 0.01 && m >= 2) {
      var mids = ui.labels.map(function (l) { return middle(part(pts, l.node.range[m])); });
      var ys = spread(mids.map(function (p) { return p[1]; }), box.gap, yA + 6, yB - 6);
      var mine = projectOf(lit);
      ui.labelBox.setAttribute('opacity', named.toFixed(2));
      ui.labels.forEach(function (l, k) {
        l.text.setAttribute('x', box.labelX);
        l.text.setAttribute('y', ys[k].toFixed(1));
        l.text.setAttribute('class', 'c-label' + (l.node.open ? ' open' : '') + (l.node === mine ? ' here' : ''));
        l.lead.setAttribute('d', 'M' + mids[k][0].toFixed(1) + ' ' + mids[k][1].toFixed(1) +
          'L' + (box.labelX - 16) + ' ' + ys[k].toFixed(1) + 'L' + (box.labelX - 5) + ' ' + ys[k].toFixed(1));
      });
    }

    // the first survey has one stretch, and it carries one name
    var alone = 1 - clamp(state.L / 0.3);
    show(ui.whole, alone > 0.01);
    if (alone > 0.01) {
      ui.whole.setAttribute('transform', 'translate(' + (x0 + 46) + ' ' + ((yA + yB) / 2).toFixed(1) + ') rotate(90)');
      ui.whole.setAttribute('opacity', alone.toFixed(2));
    }

    // names of the three stretches, set large and spaced the way a chart names a region
    var regional = box.branchesFit ? clamp((state.L - 0.4) / 0.5) * (box.showBranches ? 1 : 1 - named) : 0;
    var aside = box.showBranches ? ease(clamp((state.L - 0.95) / 0.3)) : 0;
    ui.branches.forEach(function (b) {
      var span = m >= 1 ? b.node.range[m] : null;
      show(b.text, !!span && regional > 0.01);
      if (!span || regional <= 0.01) return;
      var y = (pts[span[0]][1] + pts[span[1]][1]) / 2;
      var x = box.labelX + 6 + (box.branchX - box.labelX - 6) * aside;
      b.text.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(90)');
      b.text.setAttribute('opacity', regional.toFixed(2));
    });
  }

  function setLine(e, x1, y1, x2, y2) {
    e.setAttribute('x1', x1); e.setAttribute('y1', y1); e.setAttribute('x2', x2); e.setAttribute('y2', y2);
  }

  /* ---------- 6. the log beside the chart ---------- */

  var nowPass = document.getElementById('now-pass');
  var nowPlace = document.getElementById('now-place');
  var nowLength = document.getElementById('now-length');
  var marked = null;

  function describe() {
    var node = state.node;
    if (state.done || !node) return 'Fully surveyed';
    if (!node.up) return 'The whole coast';
    var branch = branchOf(node), project = projectOf(node), words = [branch.label];
    if (project) words.push(project.label);
    if (project && node !== project) words.push((project.kids.indexOf(node) + 1) + ' of ' + project.kids.length);
    return words.join(', ');
  }

  function report(c) {
    if (nowPass) nowPass.textContent = 'Pass ' + (state.pass + 1) + ' of ' + (DEPTH + 1);
    if (nowPlace) nowPlace.textContent = describe();
    if (nowLength) nowLength.textContent = 'length ' + lengthOf(c.unit).toFixed(2);
    each('[data-row]', function (row) {
      var n = +row.getAttribute('data-row');
      row.classList.toggle('here', !state.done && n === state.pass);
      row.classList.toggle('ahead', n > Math.floor(state.L + 0.001));
    });
    if (marked !== (state.node ? state.node.el : null)) {
      if (marked) marked.classList.remove('is-here');
      marked = state.node ? state.node.el : null;
      if (marked) marked.classList.add('is-here');
    }
    var deep = state.pass >= DEPTH;
    ui.labels.forEach(function (l) {
      var id = deep && document.getElementById('rec-' + l.node.id) ? 'rec-' + l.node.id : l.node.el.id;
      l.a.setAttribute('href', '#' + id);
    });
  }

  /* ---------- 7. run ---------- */

  var queued = false, force = true;

  function update() {
    queued = false;
    var y = window.pageYOffset + readLine();
    var L = levelAt(y), here = hereAt(y);
    if (!force && Math.abs(L - state.L) < 0.0005 && here.node === state.node && here.done === state.done) return;
    force = false;
    state.L = L; state.node = here.node; state.pass = here.pass; state.done = here.done;
    draw();
    report(coastAt(L));
  }
  function request() { if (!queued) { queued = true; window.requestAnimationFrame(update); } }
  function relayout() { layout(); measurePage(); force = true; request(); }

  var root = readOutline();
  if (!root || !root.kids.length) return;
  for (var p = 0; p <= DEPTH; p++) passEls.push(document.querySelector('[data-pass="' + p + '"]'));
  if (passEls.some(function (el) { return !el; })) return;

  var levels = survey(root);
  var stats = measure(levels);
  buildSvg();
  fillNumbers();
  layout();
  measurePage();
  update();

  if (!reduce.matches && window.pageYOffset < 8) {
    chart.classList.add('intro');
    window.setTimeout(function () { chart.classList.remove('intro'); }, 2400);
  }

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', relayout);
  window.addEventListener('load', relayout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  if (wide.addEventListener) wide.addEventListener('change', relayout);
  if (reduce.addEventListener) reduce.addEventListener('change', relayout);
  if (window.ResizeObserver) {
    new ResizeObserver(function () { measurePage(); force = true; request(); }).observe(document.getElementById('main') || document.body);
  }
})();
