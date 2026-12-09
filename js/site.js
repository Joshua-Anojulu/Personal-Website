// Joshua Anojulu, personal site: the chart behind the page.
//
// The chart is the Mandelbrot set, drawn as an island. For each point c, start at zero and
// repeat z -> z*z + c. A point whose z never runs away is land. One repetition can tell very
// little, so the island starts as a smooth egg, and its coast gains detail with every
// repetition after that. Every earlier coast stays on the chart as a depth contour.
//
// The page opens on the finished island. Scrolling winds it back to one iteration, and from
// there it gains one iteration for every entry the reader reads: by the end of each section it
// has had as many iterations as the page has had entries.
//
// New iterations only change the coast at a finer scale than the last ones did. So through the
// record the chart also moves in on one stretch of coast, and after the record it keeps going
// to a spiral more than a thousand times closer than the whole island.
//
// One button plays the whole page as a short preview: the island grows, then the chart moves in.
//
// The page is complete without this file; the script only draws the chart.
(function () {
  'use strict';

  var doc = document, root = doc.documentElement;
  var canvas = doc.getElementById('sea');
  if (!canvas || !window.requestAnimationFrame || !window.matchMedia) return;

  var DEPTH = 3;                               // sections after the first line
  var CORE = 160;                              // iterations tried before ground counts as the set itself
  var TARGET = [-0.77568377, 0.13646737];      // where the chart ends up: the centre of a spiral on the coast
  var NEAR = 45;                               // how many times closer the chart is by the end of the record
  var DEEP = 1200;                             // and at the very end of the page
  var LAST = 260;                              // iterations at the very end of the page
  var INTRO = 4200;                            // milliseconds the island takes to grow when the page opens
  var GROW = 4000, DIVE = 6500, HOLD = 1500;   // the preview: the island grows, the chart moves in, the last frame stays
  var LN2 = Math.LN2;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var wide = window.matchMedia('(min-width: 62rem)');
  var dark = window.matchMedia('(prefers-color-scheme: dark)');

  function each(selector, fn, scope) {
    var list = (scope || doc).querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) fn(list[i], i);
  }
  function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
  function ease(t) { return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function blend(a, b, t) {   // between two rectangles
    return { x0: mix(a.x0, b.x0, t), x1: mix(a.x1, b.x1, t), y0: mix(a.y0, b.y0, t), y1: mix(a.y1, b.y1, t) };
  }
  function now() { return window.performance.now(); }

  /* ---------- 1. read the outline from the page ---------- */

  function makeNode(id, el, label) { return { id: id, el: el, label: label || '', kids: [], up: null }; }

  function readOutline() {
    var first = doc.querySelector('[data-pass="0"] [data-node]');
    if (!first) return null;
    var byId = {}, levels = [[], [], [], []];
    var rootNode = makeNode('root', first, '');
    levels[0].push(rootNode);
    function add(parent, node, depth) { node.up = parent; parent.kids.push(node); byId[node.id] = node; levels[depth].push(node); }

    each('[data-pass="1"] [data-node]', function (el) {
      add(rootNode, makeNode(el.getAttribute('data-node'), el, el.getAttribute('data-label')), 1);
    });
    each('[data-pass="2"] [data-node]', function (el) {
      var parent = byId[el.getAttribute('data-in')];
      if (parent) add(parent, makeNode(el.getAttribute('data-node'), el, el.getAttribute('data-label')), 2);
    });
    each('[data-pass="3"] [data-of]', function (group) {
      var parent = byId[group.getAttribute('data-of')];
      if (!parent) return;
      each('li', function (li, i) { add(parent, makeNode(parent.id + '.' + i, li, ''), 3); }, group);
    });
    return levels;
  }

  /* ---------- 2. the island itself ---------- */

  // The smooth level of a point: about n where the point runs away on the nth repetition,
  // and Infinity where it has not run away after `cap` repetitions.
  function level(re, im, cap) {
    var q = (re - 0.25) * (re - 0.25) + im * im;
    if (q * (q + (re - 0.25)) < 0.25 * im * im || (re + 1) * (re + 1) + im * im < 0.0625) return Infinity;
    var x = 0, y = 0;
    for (var i = 1; i <= cap; i++) {
      var t = x * x - y * y + re;
      y = 2 * x * y + im; x = t;
      var m = x * x + y * y;
      if (m > 65536) return i - Math.log(0.5 * Math.log(m) / LN2) / LN2;
    }
    return Infinity;
  }

  // Land area after n iterations, counted on a grid over the upper half and doubled.
  function landArea(n) {
    var G = 480, x0 = -3, x1 = 2, y1 = 2.2, hits = 0, cap = Math.ceil(n) + 6;
    for (var a = 0; a < G; a++) {
      for (var b = 0; b < G / 2; b++) {
        if (level(x0 + (a + 0.5) * (x1 - x0) / G, (b + 0.5) * y1 / (G / 2), cap) > n) hits++;
      }
    }
    return 2 * hits * ((x1 - x0) / G) * (y1 / (G / 2));
  }

  // The part of the plane the coast of n iterations occupies (measured once, then fitted).
  function extent(n) {
    var k = Math.max(0, n - 1);
    var left = -2 - 0.64 * Math.pow(2, -2 * k);
    var right = 0.46 + 1.05 * Math.pow(2, -1.25 * k);
    return { re: (left + right) / 2, halfRe: (right - left) / 2, halfIm: 1.13 + 0.82 * Math.pow(2, -1.6 * k) };
  }

  var VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }';
  var FRAG = [
    'precision highp float;',
    'uniform vec2 uOrigin, uCenter;',
    'uniform vec4 uMask;',
    'uniform float uUpp, uN, uCap, uDpr;',
    'uniform vec3 uPaper, uShallows, uLand, uLow, uTidal, uInk, uGhost;',
    'void main() {',
    // during the preview the chart stops short of the name: nothing on one side of a line, everything on the other
    '  float keep = smoothstep(uMask.z, uMask.w, dot(gl_FragCoord.xy, uMask.xy));',
    '  if (keep <= 0.0) { gl_FragColor = vec4(uPaper, 1.0); return; }',
    '  vec2 p = (gl_FragCoord.xy - uOrigin) * uUpp;',
    '  vec2 c = vec2(uCenter.x - p.y, uCenter.y + p.x);',            // the real axis runs up the screen
    '  float s = 1.0e4, w = 1.0e-6, core = 1.0;',
    '  float q = (c.x - 0.25) * (c.x - 0.25) + c.y * c.y;',
    '  bool inside = q * (q + (c.x - 0.25)) < 0.25 * c.y * c.y || (c.x + 1.0) * (c.x + 1.0) + c.y * c.y < 0.0625;',
    '  if (!inside) {',
    '    vec2 z = vec2(0.0), dz = vec2(0.0);',
    '    for (int i = 0; i < 400; i++) {',
    '      if (float(i) >= uCap) break;',
    '      dz = 2.0 * vec2(z.x * dz.x - z.y * dz.y, z.x * dz.y + z.y * dz.x) + vec2(1.0, 0.0);',
    '      z = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + c;',
    '      float m = dot(z, z);',
    '      if (m > 65536.0) {',
    '        float lz = 0.5 * log(m);',
    '        s = float(i + 1) - log2(lz / 0.6931472);',
    '        w = max(uUpp * length(dz) / (sqrt(m) * lz * 0.6931472), 1.0e-6);',   // change in s per pixel
    '        core = 0.0;',
    '        break;',
    '      }',
    '    }',
    '  }',
    '  float px = 1.0 / w;',                                         // pixels per unit of s
    '  float sea = clamp(s / max(uN, 1.0), 0.0, 1.0);',
    '  vec3 col = mix(uPaper, uShallows, sea * sea * 0.95);',        // water shoals toward the coast
    // whole levels: earlier coasts out at sea, and the next few coasts sketched on the land
    '  float f = abs(fract(s - 0.5) - 0.5) * px;',                   // pixels to the nearest whole level
    '  float crowd = clamp((px - 2.5 * uDpr) / (5.0 * uDpr), 0.0, 1.0);',
    '  float hair = (1.0 - smoothstep(0.45 * uDpr - 0.5, 0.45 * uDpr + 0.5, f)) * crowd;',
    '  col = mix(col, uGhost, hair * 0.6 * step(s, uN - 0.5));',
    // the present coast and the ground inside it
    '  float far = step(uN + 2.0, s);',                              // well inside the present coast
    '  float d = mix((s - uN) * px, 1.0e6, far);',                   // signed pixels to the coast, land positive
    '  float land = smoothstep(-0.6, 0.6, d);',
    '  float tidal = pow(clamp(1.0 - (s - uN), 0.0, 1.0), 0.8);',     // strongest at the coast, gone by the next one
    '  vec3 ground = mix(uLow, uTidal, tidal);',
    '  float ahead = clamp(1.0 - (s - uN) / 5.0, 0.0, 1.0) * step(uN + 0.5, s) * (1.0 - core);',
    '  ground = mix(ground, uGhost, hair * ahead * 0.5);',
    '  ground = mix(ground, uLand, core);',                          // ground that survives every repetition tried
    '  col = mix(col, ground, land);',
    '  float coast = (1.0 - smoothstep(0.8 * uDpr - 0.6, 0.8 * uDpr + 0.6, abs(d))) * (1.0 - core);',
    // The finished set lies about 1.4 * px pixels away. Where the coast has passed and the set
    // still comes within a pixel, ink the pixel, so the finest threads stay unbroken.
    '  float reached = 1.0 - smoothstep(uN, uN + 1.0, s);',
    '  float lace = (1.0 - smoothstep(0.3 * uDpr, 0.85 * uDpr, px)) * (1.0 - core) * reached;',
    '  col = mix(col, uInk, max(coast, lace * 0.94));',
    '  gl_FragColor = vec4(mix(uPaper, col, keep), 1.0);',
    '}'
  ].join('\n');

  function Island(canvas) {
    var gl = null, loc = {}, lost = false;
    try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return null;
    var hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    if (!hp || !hp.precision) return null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh);
      return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
    }
    function setup() {
      var vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
      if (!vs || !fs) return false;
      var prog = gl.createProgram();
      gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      var at = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      ['uOrigin', 'uCenter', 'uMask', 'uUpp', 'uN', 'uCap', 'uDpr', 'uPaper', 'uShallows', 'uLand', 'uLow', 'uTidal', 'uInk', 'uGhost']
        .forEach(function (name) { loc[name] = gl.getUniformLocation(prog, name); });
      return true;
    }
    if (!setup()) return null;

    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; });
    canvas.addEventListener('webglcontextrestored', function () { lost = !setup(); force = true; request(); });

    return {
      // v: { w, h (css px of the canvas), cx, cy (css px of the chart centre), upp (plane units per css px),
      //      re, im, n, cap, res (pixels per css px),
      //      mask: null, or { axis: 'x' | 'y', from, to } in css px: nothing is drawn before `from`
      //            (left of it, or above it), everything after `to` }
      draw: function (v) {
        if (lost) return;
        var res = v.res;
        var W = Math.max(1, Math.round(v.w * res)), H = Math.max(1, Math.round(v.h * res));
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        var paper = colours.paper, m = v.mask;
        gl.viewport(0, 0, W, H);
        gl.disable(gl.SCISSOR_TEST);
        if (m && m.axis === 'x' && m.from > 0) {   // no work is spent on the part that stays clear
          var from = Math.min(W, Math.floor(m.from * res));
          gl.clearColor(paper[0], paper[1], paper[2], 1);
          gl.clear(gl.COLOR_BUFFER_BIT);
          if (from >= W) return;
          gl.enable(gl.SCISSOR_TEST);
          gl.scissor(from, 0, W - from, H);
        }
        if (!m) gl.uniform4f(loc.uMask, 1, 0, -2, -1);
        else if (m.axis === 'x') gl.uniform4f(loc.uMask, 1, 0, m.from * res, m.to * res);
        else gl.uniform4f(loc.uMask, 0, -1, -(v.h - m.from) * res, -(v.h - m.to) * res);
        gl.uniform2f(loc.uOrigin, v.cx * res, (v.h - v.cy) * res);
        gl.uniform2f(loc.uCenter, v.re, v.im);
        gl.uniform1f(loc.uUpp, v.upp / res);
        gl.uniform1f(loc.uN, v.n);
        gl.uniform1f(loc.uCap, Math.min(400, v.cap));
        gl.uniform1f(loc.uDpr, Math.max(1, res));
        ['Paper', 'Shallows', 'Land', 'Low', 'Tidal', 'Ink', 'Ghost'].forEach(function (k) {
          var c = colours[k.toLowerCase()];
          gl.uniform3f(loc['u' + k], c[0], c[1], c[2]);
        });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
  }

  // The chart takes its colours from the stylesheet, so day and night stay in one place.
  var colours = {};
  function readColours() {
    var css = window.getComputedStyle(root);
    ['paper', 'shallows', 'land', 'low', 'tidal', 'ink', 'ghost'].forEach(function (name) {
      var hex = css.getPropertyValue('--' + name).trim().replace('#', '');
      if (hex.length === 3) hex = hex.replace(/(.)/g, '$1$1');
      var n = parseInt(hex, 16);
      colours[name] = isNaN(n) ? [1, 1, 1] : [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    });
  }

  /* ---------- 3. where the reader is ---------- */

  var levels, counts = [], passEls = [], tops = [], endTop = Infinity, pageEnd = 0;
  var plates = [], stage = null, isWide = false;
  var ENTRY = ['[data-node]', '[data-node]', '[data-node]', '[data-of] li'];
  var stageEl = doc.getElementById('stage'), readout = doc.getElementById('readout');

  // The first entry under a heading also answers for the heading above it.
  function claim(el, passEl, n) {
    var top = el;
    while (top.parentElement && top.parentElement !== passEl && passEl.contains(top.parentElement) &&
           top.parentElement.querySelector(ENTRY[n]) === el) {
      top = top.parentElement;
    }
    return top;
  }

  function measurePage() {
    var sy = window.pageYOffset;
    tops = passEls.map(function (el, i) {
      return i ? (el.querySelector('h2') || el).getBoundingClientRect().top + sy : 0;
    });
    var after = doc.querySelector('[data-after-passes]');
    endTop = after ? after.getBoundingClientRect().top + sy : Infinity;
    pageEnd = Math.max(endTop + 1, root.scrollHeight - window.innerHeight + readLine());
    levels.forEach(function (nodes, n) {
      nodes.tops = nodes.map(function (node) { return claim(node.el, passEls[n], n).getBoundingClientRect().top + sy; });
    });
    plates = [];
    each('.plate', function (el) {
      var r = el.getBoundingClientRect();
      if (r.height) plates.push({ top: r.top + sy, bottom: r.bottom + sy });
    });
    var s = stageEl && stageEl.offsetHeight ? stageEl.getBoundingClientRect() : null;
    stage = s ? { left: s.left, right: s.right, top: s.top + sy, bottom: s.bottom + sy } : null;
  }

  // The line an entry has to cross to count as read: a little below where a link target lands.
  function readLine() { return window.innerHeight * (isWide ? 0.34 : 0.4); }

  function hereAt(y) {
    if (y >= endTop) return { pass: DEPTH, node: null, done: true, index: 0, within: 0 };
    var pass = 0, n;
    for (n = 1; n <= DEPTH; n++) if (y >= tops[n]) pass = n;
    var nodes = levels[pass], pick = 0;
    for (var i = 0; i < nodes.length; i++) { if (nodes.tops[i] <= y + 6) pick = i; }
    var from = nodes.tops[pick], to = pick + 1 < nodes.length ? nodes.tops[pick + 1] : (pass < DEPTH ? tops[pass + 1] : endTop);
    return { pass: pass, node: nodes[pick], done: false, index: pick, within: to > from ? clamp((y - from) / (to - from)) : 0 };
  }

  // Iterations at this point of the page. The first screen shows the finished island and winds back
  // to one iteration as it scrolls away. After that: one iteration per entry read. Through the record
  // the chart also moves in on the coast, and after the record it keeps going on its own. Readers who
  // ask for less motion get the whole island throughout, one whole iteration at a time.
  function iterationsAt(here, y, open) {
    var still = reduce.matches, all = counts[DEPTH];
    if (here.done) {
      if (still) return { n: all, zoom: 1 };
      var g = clamp((y - endTop) / (pageEnd - endTop));
      return { n: all + (LAST - all) * g, zoom: NEAR * Math.pow(DEEP / NEAR, g) };
    }
    if (here.pass === 0) {
      var left = Math.min(open, clamp((tops[1] - y) / (window.innerHeight * 0.3)));
      if (still) return { n: left > 0.5 ? all : counts[0], zoom: 1 };
      return { n: counts[0] * Math.exp(Math.log(all / counts[0]) * left), zoom: 1 };
    }
    var read = (still ? here.index + 1 : here.index + here.within) / levels[here.pass].length;
    var before = counts[here.pass - 1], after = counts[here.pass];
    return {
      n: before + (after - before) * read,
      zoom: here.pass === DEPTH && !still ? Math.pow(NEAR, read * read) : 1
    };
  }

  // How much of the window a stretch without text covers: 0 while text is about, 1 when the
  // chart has the screen to itself.
  function clearAt(sy) {
    if (reduce.matches) return 0;
    var H = window.innerHeight, most = 0;
    for (var i = 0; i < plates.length; i++) {
      var top = plates[i].top - sy, bottom = plates[i].bottom - sy;
      most = Math.max(most, (Math.min(bottom, H) - Math.max(top, 0)) / H);
    }
    return ease(clamp((most - 0.45) / 0.4));
  }

  /* ---------- 4. where the island sits ---------- */

  var state = { n: -1, zoom: 1, pass: -1, node: undefined, done: false, open: -1, clear: 0 };
  var moving = false, rest = 0;
  var intro = null;                                   // the island growing when the page opens
  var film = null, filming = false, frozen = false;   // the preview, while it plays

  // Wide: the island keeps to the right of the text, large beside the name at the top of the page.
  // Narrow: it opens in the space under the first line, rides up with the page to the middle of the
  // window, and stays there behind the text. Where the page leaves a stretch without text, it takes
  // the middle of the window at any width.
  function place(sy, W, H) {
    var open = state.open, rect;
    if (isWide) {
      var sheet = doc.querySelector('.sheet'), edge = sheet ? sheet.getBoundingClientRect().right : W * 0.45;
      var side = { x0: edge + 34, x1: W - 16, y0: 22, y1: H - 22 };
      var lede = doc.querySelector('.lede'), ledeRight = lede ? lede.getBoundingClientRect().right : edge;
      rect = blend(side, { x0: Math.min(side.x0, ledeRight + 8), x1: W - 18, y0: H * 0.045, y1: H * 0.955 }, open);
    } else {
      rect = { x0: 8, x1: W - 8, y0: 14, y1: H - (readout ? readout.offsetHeight : 0) - 12 };
      if (stage) {
        var box = { x0: stage.left + 2, x1: stage.right - 2, y0: stage.top - sy, y1: stage.bottom - sy };
        var sized = blend(rect, box, open);
        var cy = Math.max((rect.y0 + rect.y1) / 2, (box.y0 + box.y1) / 2), half = (sized.y1 - sized.y0) / 2;
        rect = { x0: sized.x0, x1: sized.x1, y0: cy - half, y1: cy + half };
      }
    }
    if (state.clear > 0) rect = blend(rect, { x0: W * 0.03, x1: W * 0.97, y0: H * 0.03, y1: H * 0.97 }, state.clear);
    return rect;
  }

  // The view that fits the island of n iterations into a rectangle, then moves in on the target.
  function viewFor(rect, w, h, n, zoom) {
    var e = extent(Math.min(n, counts[DEPTH]));
    var rw = rect.x1 - rect.x0, rh = rect.y1 - rect.y0;
    var upp = Math.max(2 * e.halfRe * 1.08 / rh, 2 * e.halfIm * 1.08 / rw) / zoom;
    var k = 1 / zoom;   // the target keeps its place on the screen and everything else slides away from it
    return {
      w: w, h: h, cx: (rect.x0 + rect.x1) / 2, cy: (rect.y0 + rect.y1) / 2, upp: upp,
      re: TARGET[0] + (e.re - TARGET[0]) * k, im: TARGET[1] * (1 - k),
      n: n, cap: Math.max(CORE, n + (zoom > 1 ? 80 : 6))
    };
  }

  // The name and the first line have no patch of their own. The only time the chart could run
  // under them is when the preview moves in while they are on screen, so it stops short of them then.
  function maskFor(sy, zoom) {
    if (!film || zoom <= 1) return null;
    var k = clamp((zoom - 1) / 0.6), name = doc.getElementById('one-line');
    var nb = name ? name.getBoundingClientRect() : null;
    if (!nb || nb.bottom <= 0) return null;
    if (isWide) { var x = mix(-400, nb.right + 4, k); return { axis: 'x', from: x, to: x + 110 }; }
    if (!stage) return null;
    var y = mix(-400, stage.top - sy - 24, k);
    return { axis: 'y', from: y, to: y + 60 };
  }

  var sea = null;

  function draw() {
    var n = state.n, zoom = state.zoom, sy = window.pageYOffset;
    var box = canvas.getBoundingClientRect();
    var v = viewFor(place(sy, box.width, window.innerHeight), box.width, box.height, n, zoom);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    // close in, every pixel costs hundreds of repetitions: draw a draft while things move, then the fair copy
    v.res = (moving || filming) && (zoom > 1.5 || n > 100) ? Math.max(0.75, dpr * 0.5) : dpr;
    v.mask = maskFor(sy, zoom);
    sea.draw(v);
  }

  /* ---------- 5. the readout ---------- */

  var nowPlace = doc.getElementById('now-place');
  var nowCount = doc.getElementById('now-count');
  var nowScale = doc.getElementById('now-scale');

  function describe() {
    var node = state.node;
    if (film) return 'A preview of the whole page';
    if (intro) return 'Growing from one iteration';
    if (state.done || !node) return 'Past the record, into the coast';
    if (!node.up) return 'The first line';
    var words = [], chain = [];
    for (var x = node; x.up; x = x.up) chain.unshift(x);
    words.push(chain[0].label);
    if (chain[1]) words.push(chain[1].label);
    if (chain[2]) words.push((chain[1].kids.indexOf(chain[2]) + 1) + ' of ' + chain[1].kids.length);
    return words.join(', ');
  }

  function closer(zoom) {
    if (zoom < 1.15) return 'The whole island';
    var z = zoom < 10 ? Math.round(zoom * 10) / 10 : zoom < 100 ? Math.round(zoom) : Math.round(zoom / 10) * 10;
    return String(z).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' times closer';
  }

  function report() {
    var shown = Math.round(state.n);
    if (nowCount) nowCount.textContent = shown + (shown === 1 ? ' iteration' : ' iterations');
    if (nowPlace) nowPlace.textContent = describe();
    if (nowScale) nowScale.textContent = closer(state.zoom);
    each('[data-row]', function (row) {
      var k = +row.getAttribute('data-row');
      row.classList.toggle('here', !state.done && k === state.pass);
    });
  }

  function fillNumbers() {
    function put(key, value) { each('[data-m="' + key + '"]', function (el) { el.textContent = value; }); }
    counts.forEach(function (c, i) { put('n' + i, c); });
    put('near', NEAR);
    // counting the land takes a moment, so it waits until the page has been drawn
    window.setTimeout(function () {
      counts.forEach(function (c, i) {
        var a = landArea(c);
        put('area' + i, a >= 10 ? a.toFixed(1) : a.toFixed(2));
      });
    }, 60);
  }

  /* ---------- 6. the preview: the whole page in a few seconds ---------- */

  var play = doc.getElementById('play'), playLabel = play ? play.textContent : '';

  function filmAt(ms) {
    var all = counts[DEPTH];
    if (ms < GROW) return { n: Math.exp(Math.log(all) * ms / GROW), zoom: 1, busy: true };
    var v = clamp((ms - GROW) / DIVE);
    var zoom = Math.exp(Math.log(DEEP) * ease(v));
    return {
      n: zoom <= NEAR ? all : all + (LAST - all) * Math.log(zoom / NEAR) / Math.log(DEEP / NEAR),
      zoom: zoom, busy: v < 1, over: ms > GROW + DIVE + HOLD
    };
  }

  function startFilm() {
    if (film || frozen || reduce.matches) return;
    endIntro();
    film = { start: now(), sy: null };
    root.classList.add('playing');
    if (play) play.textContent = 'Stop the preview';
    if (!isWide && stage) {   // narrow: bring the island into view if the space it plays in is cut off above
      var top = stage.top - window.pageYOffset;
      if (top < 0 && stage.bottom - window.pageYOffset > 0) window.scrollTo({ top: stage.top - 12, behavior: 'smooth' });
    }
    request();
  }

  // The chart fades out, goes back to where the reader is, and fades in.
  function endFilm() {
    if (!film) return;
    film = null; filming = false; frozen = true;
    root.classList.remove('playing');
    root.classList.add('cut');
    if (play) play.textContent = playLabel;
    window.setTimeout(function () { frozen = false; force = true; update(); root.classList.remove('cut'); }, 300);
  }

  function endIntro() {
    if (!intro) return;
    intro = null;
    root.classList.remove('counting');
    force = true;
  }

  /* ---------- 7. run ---------- */

  var queued = false, force = true;

  function update() {
    queued = false;
    if (frozen) return;
    var sy = window.pageYOffset, y = sy + readLine();
    // 1 while the chart is still at its opening size, 0 once it has settled behind or beside the text
    var open = 1 - ease(clamp(sy / (window.innerHeight * 0.6)));
    var here = hereAt(y), it, ms;
    if (film) {
      ms = now() - film.start;
      if (ms > 1100 && film.sy === null) film.sy = sy;   // after that, scrolling away ends the preview
      it = filmAt(ms);
      if (it.over || (film.sy !== null && Math.abs(sy - film.sy) > 40)) { endFilm(); return; }
      if (filming && !it.busy) force = true;             // it has arrived: draw the fair copy
      filming = it.busy;
      request();
    } else {
      it = iterationsAt(here, y, open);
      if (intro) {   // the page opens with the island growing to what this point of the page calls for
        if (intro.start === null) intro.start = now() + 250;
        ms = now() - intro.start;
        it.n = Math.min(it.n, Math.exp(Math.log(counts[DEPTH]) * clamp(ms / INTRO)));
        if (ms > INTRO + 1200 || here.pass > 0) endIntro(); else request();
      }
    }
    var clear = clearAt(sy);
    var moved = Math.abs(it.n - state.n) > 0.002 || Math.abs(it.zoom / state.zoom - 1) > 0.0005 ||
                Math.abs(open - state.open) > 0.0005 || Math.abs(clear - state.clear) > 0.0005 || (!isWide && open > 0);
    var said = Math.round(it.zoom * 10) !== Math.round(state.zoom * 10);
    var told = here.node !== state.node || here.done !== state.done || Math.round(it.n) !== Math.round(state.n) || said;
    if (!force && !moved && !told) return;
    var redraw = force || moved, retell = force || told;
    force = false;
    state.n = it.n; state.zoom = it.zoom; state.open = open; state.clear = clear;
    state.node = here.node; state.pass = here.pass; state.done = here.done;
    root.classList.toggle('settled', open < 0.35);
    if (redraw) draw();
    if (retell) report();
  }
  function request() { if (!queued) { queued = true; window.requestAnimationFrame(update); } }

  function onScroll() {
    moving = true;
    window.clearTimeout(rest);
    rest = window.setTimeout(function () { moving = false; force = true; request(); }, 170);
    request();
  }

  function relayout() {
    isWide = wide.matches;
    if (play) play.hidden = reduce.matches;
    if (reduce.matches) { endFilm(); endIntro(); }
    readColours(); measurePage();
    force = true; request();
  }

  levels = readOutline();
  if (!levels || !levels[1].length) return;
  for (var p = 0; p <= DEPTH; p++) passEls.push(doc.querySelector('[data-pass="' + p + '"]'));
  if (passEls.some(function (el) { return !el; })) return;
  counts = levels.map(function (nodes) { return nodes.length; });

  sea = Island(canvas);
  if (!sea) { root.classList.add('no-gl'); return; }   // the stylesheet falls back to a plain page with a still

  isWide = wide.matches;
  if (play) play.hidden = reduce.matches;
  readColours();
  fillNumbers();
  measurePage();
  if (!reduce.matches && window.pageYOffset < 8) { intro = { start: null }; root.classList.add('counting'); }
  update();

  if (play) play.addEventListener('click', function () { if (film) endFilm(); else startFilm(); });
  doc.addEventListener('keydown', function (e) { if (film && e.key === 'Escape') endFilm(); });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', relayout);
  window.addEventListener('load', relayout);
  if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(relayout);
  [wide, reduce, dark].forEach(function (q) { if (q.addEventListener) q.addEventListener('change', relayout); });
  if (window.MutationObserver) {
    new MutationObserver(relayout).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
  if (window.ResizeObserver) {
    new ResizeObserver(function () { measurePage(); force = true; request(); }).observe(doc.getElementById('main') || doc.body);
  }
})();
