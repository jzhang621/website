/* lt-board.js: the coordinate board shared by the linear transformations lesson.
   Everything on the board is drawn from one plain state object, so the lesson kit can morph it between
   slides (see "Morphing" in lesson-kit.js) and in-slide animations use the same code path (LTBoard.play).

   LTBoard.make(el, state, ms?)  add a board to a slide visual; returns the .board element (data-o="board")
   LTBoard.play(b, to, ms, delay?, done?)  animate a board on screen to a new state
   LTBoard.state(over)  a full state with defaults; pass only what differs
   State (all numbers blend; strings switch at the end):
     vb [x,y,w,h] camera   look {...} line widths and sizes   shape [[x,y]...] the F   f/fe F opacity and its orange vector
     orig/origE dashed outline of the F and its orange vector   basis/o the two arrows' opacity and the orange arrow
     vl/oLabel/vlAt arrow labels ('tip' or 'side')   ch[] arrow chains {p, op, e, home, fade}
     pt[] points {p, op, e, ly, lx?, anchor?, r?, size?, sw?, lop? (label opacity), link, pink}   q[] markers {p, op, kind?: '?' or 'dot'}
   General mode (opt-in; leave V out and nothing above changes):
     V [[gx,gy],[ox,oy]] both arrows move: the F, arrows and labels follow V, and the grid fills the camera
     origV the dashed outline's matrix   tg faint transformed grid opacity   hit [0|1, 0|1] invisible drag circles at the tips
     look.origW / look.origDash outline line   look.labelSW label halo
     look.labelAt [dx, dy]  labels centered beyond each tip (tip + unit direction * [dx, dy]); default: beside the tip
     look.gridBox [x0, x1, y0, y1]  grid extent in grid units; default: the whole camera
     c0  where the origin sits in drawing coordinates (default 180; 0 puts it at the drawing's 0, 0)
     marks[]  small drawings in grid units, drawn over everything else, each with an opacity op:
       {k:'arrow', a, b, c:'g'|'o'}  {k:'dot', p}  {k:'ring', p}  {k:'trail', a, b}  {k:'text', p, dx, dy, c:'e3'|'e7'|..., t}  (dx, dy are in pixels)
   LTBoard.matrix(host, vals, cls?)  a bracketed 2x2 (vals row-major [a, b, c, d]); first column green, second orange; returns the cells
   LTBoard.column(host, vals, cls?)  a bracketed 2x1 with blue cells; cls 'vp' blue brackets, 'vr' pink brackets and cells
   LTBoard.matrixChoice(parent, vals)  a button holding a small matrix (class "mo")
   LTBoard.timeline(owner)  timed steps that stop when the owner leaves the page or a newer timeline starts on it:
     .at(ms, fn)  .tween(ms, step(e), done?, delay?)  .alive()  .stop() */
(function (global) {
  'use strict';
  var U = 32, C = 180;
  var LOOK = { grid: 0.9, axis: 1.3, fStroke: 2.1, basisW: 3.8, chainW: 3.2, label: 10.5, ptR: 5.2, ptLabel: 13.5, ptStroke: 3 };
  var calm = global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var css = [
    '.board{--bs:clamp(220px,calc(100vh - 390px),322px);--bs:clamp(220px,calc(100dvh - 390px),322px);position:relative;width:var(--bs);height:var(--bs);flex:none;background:var(--board);border:1.5px solid var(--trayline);border-radius:24px;padding:4px}',
    '@media (min-width:500px){.board{--bs:228px}}',
    '.board svg.plane{width:100%;height:100%;display:block;user-select:none;-webkit-user-select:none}',
    '.board text{font-family:Figtree,system-ui,sans-serif;font-weight:700;paint-order:stroke;stroke:var(--board)}',
    '.mvp{animation:mvp 1.5s ease-in-out infinite;pointer-events:none}@keyframes mvp{0%,100%{opacity:.45}50%{opacity:1}}',
    '.board.win{border-color:var(--e1);animation:winring .9s ease-out}',
    '@keyframes winring{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--e1) 50%,transparent)}100%{box-shadow:0 0 0 16px color-mix(in srgb,var(--e1) 0%,transparent)}}',
    '.board .badge{position:absolute;top:10px;right:10px;width:34px;height:34px;border-radius:50%;background:var(--e1);display:flex;align-items:center;justify-content:center;transform:scale(0);opacity:0;pointer-events:none}',
    '.board .badge path{stroke-dasharray:24;stroke-dashoffset:24}',
    '.win .badge{animation:winpop .45s cubic-bezier(.2,1.7,.4,1) .08s forwards}.win .badge path{animation:wincheck .35s ease-out .32s forwards}',
    '@keyframes winpop{from{transform:scale(0);opacity:0}to{transform:scale(1);opacity:1}}@keyframes wincheck{to{stroke-dashoffset:0}}',
    '@media (prefers-reduced-motion:reduce){.mvp,.win,.win .badge,.win .badge path{animation:none}.win .badge{transform:none;opacity:1}.win .badge path{stroke-dashoffset:0}}',
    /* the matrix and the matrix choice buttons, copied from the original lesson */
    '.mx{display:inline-flex;align-items:stretch;gap:3px}',
    '.mx .br{width:7px;height:auto;border:2.4px solid var(--fg);opacity:.55}.mx .br.l{border-right:none;border-radius:6px 0 0 6px}.mx .br.r{border-left:none;border-radius:0 6px 6px 0}',
    '.mx .cells{display:grid;grid-template-columns:auto auto;gap:6px 8px;padding:6px 3px}',
    '.mx .c{box-sizing:border-box;width:56px;height:38px;border-radius:10px;display:flex;align-items:center;justify-content:center;font:700 21px Figtree,system-ui,sans-serif;font-variant-numeric:tabular-nums}',
    '.mx .c.g{color:var(--e1);background:color-mix(in srgb,var(--e1) 12%,transparent)}.mx .c.o{color:var(--e2);background:color-mix(in srgb,var(--e2) 12%,transparent)}',
    '.mo{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:5px;border-radius:14px;border:2px solid var(--trayline);background:var(--card);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:opacity .3s,background .3s}',
    '.mo:active{background:color-mix(in srgb,var(--e4) 12%,var(--card))}.mo:focus-visible{outline:3px solid color-mix(in srgb,var(--e3) 50%,transparent);outline-offset:2px}',
    '.mo.bad{opacity:.3;pointer-events:none}.mo.good{border-color:var(--e4);background:color-mix(in srgb,var(--e4) 12%,var(--card))}.mo.lock{pointer-events:none}',
    '.mo .mx{pointer-events:none}.mo .mx .c{width:31px;height:28px;font-size:15px;border-radius:8px}.mo .mx .cells{gap:4px 5px;padding:4px 1px}.mo .mx .br{width:5px}',
    /* the column (a point's coordinates, or where it ends up) */
    '.mx.vc .cells{grid-template-columns:auto}',
    '.mx .c.l{color:var(--e3);background:color-mix(in srgb,var(--e3) 12%,transparent)}.mx.vp .br{border-color:var(--e3);opacity:.8}',
    '.mx.vr .br{border-color:var(--e7);opacity:.8}.mx.vr .c.l{color:var(--e7);background:color-mix(in srgb,var(--e7) 12%,transparent)}'
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function X(x) { return C + U * x; } function Y(y) { return C - U * y; } function S(v) { return [X(v[0]), Y(v[1])]; }
  function ap(e, p) { return [p[0] + p[1] * e[0], p[1] * e[1]]; }   // green stays [1,0]; e is the orange vector
  function nf(v) { return parseFloat(v.toFixed(2)); }
  function pair(v) { return '[' + nf(v[0]) + ', ' + nf(v[1]) + ']'; }
  function copy(s) { return JSON.parse(JSON.stringify(s)); }

  function state(over) {
    var s = { vb: [156, -60, 264, 264], look: Object.assign({}, LOOK), shape: [], o: [0, 1], oLabel: '[0, 1]', vlAt: 'tip', basis: 1, vl: 0,
      f: 1, fe: [0, 1], orig: 0, origE: [0, 1], ch: [], pt: [], q: [] };
    for (var k in over) s[k] = over[k];
    return s;
  }

  function line(a, b, attrs) { return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" ' + attrs + '/>'; }
  function arrow(a, b, col, w) {
    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if (L < 0.5) return '';
    var ux = dx / L, uy = dy / L, h = Math.min(w * 3, L * 0.7), bx = b[0] - ux * h, by = b[1] - uy * h, hw = h * 0.42;
    return '<g>' + line(a, [bx, by], 'stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round"') +
      '<polygon fill="' + col + '" points="' + b[0] + ',' + b[1] + ' ' + (bx - uy * hw) + ',' + (by + ux * hw) + ' ' + (bx + uy * hw) + ',' + (by - ux * hw) + '"/></g>';
  }
  function label(x, y, size, sw, col, text, extra) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" stroke-width="' + sw + '" fill="' + col + '" ' + (extra || '') + '>' + text + '</text>';
  }
  function group(op, inner) { return op > 0.005 ? '<g opacity="' + op + '">' + inner + '</g>' : ''; }
  // the row of copies that reaches a point; home 0..1 flies every copy back into its basis arrow
  function chain(p, e, home, o, w) {
    var out = '', x = 0, y = 0, k;
    function one(v, col) {
      var a = [x * (1 - home), y * (1 - home)], basis = v[0] === 1 && v[1] === 0 ? v : o;
      var d = [v[0] + (basis[0] - v[0]) * home, v[1] + (basis[1] - v[1]) * home];
      out += arrow(S(a), S([a[0] + d[0], a[1] + d[1]]), col, w + 0.6 * home); x += v[0]; y += v[1];
    }
    for (k = 0; k < p[0]; k++) one([1, 0], 'var(--e1)');
    for (k = 0; k < p[1]; k++) one(e, 'var(--e2)');
    return out;
  }
  function marker(p) {
    var a = S(p), arms = [[1,0],[0,-1],[-1,0],[0,1]].map(function (d) { return arrow([a[0] + d[0] * 11, a[1] + d[1] * 11], [a[0] + d[0] * 23, a[1] + d[1] * 23], 'var(--pt)', 2.1); }).join('');
    return '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="8.5" fill="var(--pt)" stroke="var(--board)" stroke-width="1.4"/>' +
      '<text x="' + a[0] + '" y="' + (a[1] + 0.5) + '" text-anchor="middle" dominant-baseline="central" font-size="9.5" style="fill:var(--qink);stroke:none">?</text><g class="mvp">' + arms + '</g>';
  }

  // general mode helpers
  function mul(V, p) { return [p[0] * V[0][0] + p[1] * V[1][0], p[0] * V[0][1] + p[1] * V[1][1]]; }
  function num(v) { return String(parseFloat(v.toFixed(2))).replace('-', '\u2212'); }
  function clip(a, b, vb) {   // the part of a line inside the camera (Liang-Barsky)
    var t0 = 0, t1 = 1, dx = b[0] - a[0], dy = b[1] - a[1], P = [-dx, dx, -dy, dy], Q = [a[0] - vb[0], vb[0] + vb[2] - a[0], a[1] - vb[1], vb[1] + vb[3] - a[1]], i;
    for (i = 0; i < 4; i++) {
      if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
      var t = Q[i] / P[i]; if (P[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    return t1 - t0 < 1e-9 ? null : [[a[0] + t0 * dx, a[1] + t0 * dy], [a[0] + t1 * dx, a[1] + t1 * dy]];
  }
  function faint(V, vb) {   // lines along each vector through every whole multiple of the other, cut to the camera
    var out = '', n = [Math.hypot(V[0][0], V[0][1]), Math.hypot(V[1][0], V[1][1])], k, a;
    for (k = 0; k < 2; k++) {
      var o = V[k], d = V[1 - k], no = Math.max(n[k], 0.05), nd = Math.max(n[1 - k], 0.05), am = Math.min(60, Math.floor(24 / no)), T = 24 / nd;
      for (a = -am; a <= am; a++) {
        var c = clip(S([a * o[0] - T * d[0], a * o[1] - T * d[1]]), S([a * o[0] + T * d[0], a * o[1] + T * d[1]]), vb);
        if (c) out += line(c[0], c[1], 'stroke="var(--e4)" stroke-width="0.9"');
      }
    }
    return out;
  }
  function mark(m, L) {
    var at = m.p && S(m.p);
    if (m.k === 'arrow') return arrow(S(m.a), S(m.b), 'var(--e' + (m.c === 'o' ? 2 : 1) + ')', L.basisW);
    if (m.k === 'dot') return '<circle cx="' + at[0] + '" cy="' + at[1] + '" r="' + (L.ptR || 5.2) + '" fill="var(--pt)" stroke="var(--board)" stroke-width="1.4"/>';
    if (m.k === 'ring') return '<circle cx="' + at[0] + '" cy="' + at[1] + '" r="' + (L.ptR || 5.2) + '" fill="none" stroke="var(--pt)" stroke-width="1.4" stroke-dasharray="2.5 2.2"/>';
    if (m.k === 'trail') return line(S(m.a), S(m.b), 'stroke="var(--pt)" stroke-width="1.7" stroke-dasharray="2 4" stroke-linecap="round"');
    return label(at[0] + (m.dx || 0), at[1] + (m.dy || 0), L.label, L.labelSW || 2.4, 'var(--' + m.c + ')', m.t, 'text-anchor="middle" dominant-baseline="central"');
  }
  function drawGeneral(s) {
    var v = s.vb, L = s.look, x0 = v[0], y0 = v[1], x1 = v[0] + v[2], y1 = v[1] + v[3], out = '', i, V = s.V;
    if (L.gridBox) { x0 = X(L.gridBox[0]); x1 = X(L.gridBox[1]); y0 = Y(L.gridBox[3]); y1 = Y(L.gridBox[2]); }
    for (i = Math.ceil((x0 - C) / U); i <= Math.floor((x1 - C) / U); i++) out += line([X(i), y0], [X(i), y1], 'stroke="var(--' + (i ? 'grid' : 'axis') + ')" stroke-width="' + (i ? L.grid : L.axis) + '"');
    for (i = Math.ceil((C - y1) / U); i <= Math.floor((C - y0) / U); i++) out += line([x0, Y(i)], [x1, Y(i)], 'stroke="var(--' + (i ? 'grid' : 'axis') + ')" stroke-width="' + (i ? L.grid : L.axis) + '"');
    out += group(s.tg || 0, faint(V, v));
    var poly = function (M) { return s.shape.map(function (p) { return S(mul(M, p)).join(','); }).join(' '); };
    if (s.shape.length) {
      out += group(s.orig, '<polygon points="' + poly(s.origV || [[1, 0], [0, 1]]) + '" fill="none" stroke="var(--e4)" stroke-width="' + (L.origW || 1.8) + '" stroke-dasharray="' + (L.origDash || '4 4') + '" stroke-linejoin="round"/>');
      out += group(s.f, '<polygon points="' + poly(V) + '" style="fill:color-mix(in srgb,var(--e4) 30%,transparent)" stroke="var(--e4)" stroke-width="' + L.fStroke + '" stroke-linejoin="round"/>');
    }
    var g = S(V[0]), o = S(V[1]);
    out += group(s.basis, arrow(S([0, 0]), g, 'var(--e1)', L.basisW) + arrow(S([0, 0]), o, 'var(--e2)', L.basisW));
    var txt = function (k) { return '[' + num(V[k][0]) + ', ' + num(V[k][1]) + ']'; };
    if (L.labelAt) out += group(s.vl, [g, o].map(function (t, k) {   // centered beyond the tip, along the arrow
      var dx = t[0] - C, dy = t[1] - C, n = Math.hypot(dx, dy) || 1;
      return label(t[0] + dx / n * L.labelAt[0], t[1] + dy / n * L.labelAt[1], L.label, L.labelSW || 2.4, k ? 'var(--e2)' : 'var(--e1)', txt(k), 'text-anchor="middle" dominant-baseline="central"');
    }).join(''));
    else out += group(s.vl, label(g[0] + 8, g[1] - 8, L.label, L.labelSW || 2.4, 'var(--e1)', txt(0), 'text-anchor="start"') +
      label(o[0] - 8, o[1] - 8, L.label, L.labelSW || 2.4, 'var(--e2)', txt(1), 'text-anchor="end"'));
    (s.marks || []).forEach(function (m) { out += group(m.op, mark(m, L)); });
    (s.hit || []).forEach(function (h, k) { if (h > 0.5) { var t = k ? o : g; out += '<circle cx="' + t[0] + '" cy="' + t[1] + '" r="20" fill="transparent" style="cursor:grab"/>'; } });
    return out;
  }

  function draw(node, s) {
    if (s.V) {
      var sv = node.querySelector('svg.plane'), keep = C; C = s.c0 == null ? 180 : s.c0;
      try { sv.setAttribute('viewBox', s.vb.join(' ')); sv.innerHTML = drawGeneral(s); } finally { C = keep; }
      return;
    }
    var v = s.vb, L = s.look, x0 = v[0], y0 = v[1], x1 = v[0] + v[2], y1 = v[1] + v[3], out = '', i;
    for (i = 0; i <= 7; i++) {   // grid and axes, cut to the camera
      var col = 'stroke="var(--' + (i ? 'grid' : 'axis') + ')" stroke-width="' + (i ? L.grid : L.axis) + '"';
      if (X(i) >= x0 && X(i) <= x1) out += line([X(i), y0], [X(i), Math.min(y1, 204)], col);
      if (Y(i) >= y0 && Y(i) <= y1) out += line([Math.max(x0, 156), Y(i)], [x1, Y(i)], col);
    }
    var poly = function (e) { return s.shape.map(function (p) { return S(ap(e, p)).join(','); }).join(' '); };
    if (s.shape.length) {
      out += group(s.orig, '<polygon points="' + poly(s.origE) + '" fill="none" stroke="var(--e4)" stroke-width="1.8" stroke-dasharray="4 4" stroke-linejoin="round"/>');
      out += group(s.f, '<polygon points="' + poly(s.fe) + '" style="fill:color-mix(in srgb,var(--e4) 30%,transparent)" stroke="var(--e4)" stroke-width="' + L.fStroke + '" stroke-linejoin="round"/>');
    }
    s.ch.forEach(function (c) { out += group(c.op, chain(c.p, c.e, c.home || 0, s.o, L.chainW)); });
    var g = S([1, 0]), o = S(s.o);
    out += group(s.basis, arrow(S([0, 0]), g, 'var(--e1)', L.basisW) + arrow(S([0, 0]), o, 'var(--e2)', L.basisW));
    if (s.vlAt === 'side') out += group(s.vl, label(g[0] + 7, Y(0) - 3, L.label, 2.4, 'var(--e1)', '[1, 0]', 'text-anchor="start"') +
      label(X(0) + 8, o[1] + 2, L.label, 2.4, 'var(--e2)', s.oLabel, 'text-anchor="start"'));
    else out += group(s.vl, label(g[0] + 7, g[1] - 6, L.label, 2.4, 'var(--e1)', '[1, 0]', 'dominant-baseline="central"') +
      label(o[0], o[1] - 12, L.label, 2.4, 'var(--e2)', s.oLabel, 'text-anchor="middle" dominant-baseline="central"'));
    s.pt.forEach(function (p) {
      var from = S(p.p), at = ap(p.e, p.p), now = S(at), moved = p.pink >= 0.999, r = p.r || L.ptR;
      out += group(p.link, line(from, now, 'stroke="var(--pt)" stroke-width="1.7" stroke-dasharray="2 4" stroke-linecap="round"'));
      out += group(p.link > 0 ? p.op * 0.8 : 0, '<circle cx="' + from[0] + '" cy="' + from[1] + '" r="' + r + '" fill="none" stroke="var(--pt)" stroke-width="1.4" stroke-dasharray="2.5 2.2"/>');
      out += group(p.op, '<circle cx="' + now[0] + '" cy="' + now[1] + '" r="' + r + '" fill="var(--pt)" stroke="var(--board)" stroke-width="1.4"/>');
      out += group(p.op * (p.lop == null ? 1 : p.lop), label(now[0] + (p.lx || 0), now[1] + p.ly, p.size || L.ptLabel, p.sw || L.ptStroke, moved ? 'var(--e7)' : 'var(--e3)', pair(moved ? at : p.p), 'text-anchor="' + (p.anchor || 'middle') + '"'));
    });
    s.q.forEach(function (m) {
      var a = S(m.p);
      out += group(m.op, m.kind === 'dot' ? '<circle cx="' + a[0] + '" cy="' + a[1] + '" r="5" fill="var(--pt)" stroke="var(--board)" stroke-width="1.4"/>' : marker(m.p));
    });
    var svg = node.querySelector('svg.plane'); svg.setAttribute('viewBox', v.join(' ')); svg.innerHTML = out;
  }

  // blend two states; things that are fading out stay where they were, and arrow copies fly home into the basis arrows
  function mix(a, b, t) {
    if (t >= 1) return b;
    var from = copy(a), to = copy(b);
    a.pt.forEach(function (p, k) { if (b.pt[k] && b.pt[k].op === 0 && p.op > 0) to.pt[k] = Object.assign({}, p, { op: 0, link: 0 }); });
    a.ch.forEach(function (c, k) { if (b.ch[k] && b.ch[k].op === 0 && c.op > 0) { from.ch[k].home = c.home || 0; to.ch[k] = Object.assign({}, c, { op: 0, home: c.fade ? 0 : 1 }); } });
    return LessonKit.mix(from, to, t);
  }

  function make(el, s, ms) {
    var b = document.createElement('div'); b.className = 'board'; b.setAttribute('data-o', 'board');
    b.innerHTML = '<svg class="plane" role="img" aria-label="Grid with an F shape and two vectors"></svg>' +
      '<div class="badge"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5"/></svg></div>';
    b.lkState = s; b.lkMorph = { draw: draw, mix: mix, ms: ms };
    el.appendChild(b); draw(b, s); return b;
  }
  // animate a board on screen; stops by itself if the slide is gone or a newer run starts
  function play(b, to, ms, delay, done) {
    var from = b.lkState, run = b.run = (b.run || 0) + 1, t0 = null;
    if (calm) { ms = 0; delay = 0; }
    function step(ts) {
      if (b.run !== run || !b.isConnected) return;
      if (t0 === null) t0 = ts + (delay || 0);
      var u = ms ? Math.max(0, Math.min(1, (ts - t0) / ms)) : 1, e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      b.lkState = mix(from, to, e); draw(b, b.lkState);
      if (u < 1) requestAnimationFrame(step); else if (done) done();
    }
    requestAnimationFrame(step);
  }
  function set(b, s) { b.run = (b.run || 0) + 1; b.lkState = s; draw(b, s); }

  function matrix(host, vals, cls) {
    var m = document.createElement('div'); m.className = 'mx' + (cls ? ' ' + cls : '');
    m.innerHTML = '<span class="br l"></span><div class="cells"></div><span class="br r"></span>';
    var cs = m.querySelector('.cells'), cells = [];
    for (var i = 0; i < 4; i++) { var c = document.createElement('span'); c.className = 'c ' + (i % 2 ? 'o' : 'g'); c.textContent = num(vals[i]); cs.appendChild(c); cells.push(c); }
    host.appendChild(m); m.cells = cells; return m;
  }
  function column(host, vals, cls) {
    var m = document.createElement('div'); m.className = 'mx vc' + (cls ? ' ' + cls : '');
    m.innerHTML = '<span class="br l"></span><div class="cells"></div><span class="br r"></span>';
    var cs = m.querySelector('.cells'), cells = [];
    for (var i = 0; i < 2; i++) { var c = document.createElement('span'); c.className = 'c l'; c.textContent = num(vals[i]); cs.appendChild(c); cells.push(c); }
    host.appendChild(m); m.cells = cells; return m;
  }
  function matrixChoice(parent, vals) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'mo';
    b.setAttribute('aria-label', 'Matrix ' + vals.map(num).join(' '));
    matrix(b, vals); parent.appendChild(b); return b;
  }
  function timeline(owner) {
    var run = owner.tl = (owner.tl || 0) + 1, alive = function () { return owner.tl === run && owner.isConnected; };
    return {
      alive: alive,
      stop: function () { if (owner.tl === run) owner.tl++; },
      at: function (ms, fn) { setTimeout(function () { if (alive()) fn(); }, calm ? 0 : ms); },
      tween: function (ms, step, done, delay) {   // eased in and out, like the boards
        var t0 = null;
        if (calm) { ms = 0; delay = 0; }
        (function tick(ts) {
          if (!alive()) return;
          if (ts !== undefined) {
            if (t0 === null) t0 = ts + (delay || 0);
            var u = ms ? Math.max(0, Math.min(1, (ts - t0) / ms)) : 1;
            step(u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
            if (u >= 1) { if (done) done(); return; }
          }
          requestAnimationFrame(tick);
        })();
      }
    };
  }

  global.LTBoard = { matrix: matrix, column: column, matrixChoice: matrixChoice, timeline: timeline, num: num, mul: mul, make: make, play: play, set: set, state: state, draw: draw, mix: mix, copy: copy, ap: ap, pair: pair, S: S, LOOK: LOOK };
})(window);
