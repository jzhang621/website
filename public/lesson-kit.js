/* lesson-kit.js: the shell and layout rules for phone-first lessons. New lessons start from lesson-template.html.

   The kit owns everything that must match across lessons:
     - the card shell (top margin, 24px bottom margin, height range), the 80px footer with Next and a quiet Back,
       the Home pill (public/lesson-home.js, loaded by the kit) and the chunked header progress bar;
     - the slots every slide fills: title, lead, visual, choices;
     - the 40/60 rule that places the visual under the text;
     - one transition engine: old content fades out (300ms), shared objects glide (650ms) and hand off at 0px.
   Every number lives in TOKENS below. CSS is generated from TOKENS, so nothing is typed twice.

   Slide kinds
     content  { title, lead, visual(el, ctx) }
     check    { title, lead, visual?(el, ctx), choices: [{ label, correct?, feedback }] }   lead max 3 lines
     tabs     { title, lead, tabs: [{ label, visual(el, ctx) }] }                          the unit is tab row + panel
     free     { title, lead, reason, build(el, ctx) }                                      opts out of the 40/60 rule only
   Common fields: id, section (progress chunk; a check without one joins the section before it), next (button label).
   Objects that should glide between slides carry the same data-o="name" on both slides.

   Morphing (opt-in). If the shared object can draw itself from numbers, the kit morphs it instead of cross-fading.
   On the data-o element set:
     node.lkState = { ...numbers, arrays, objects }      how the object looks now (keep it current if it changes)
     node.lkMorph = { draw(node, state), ms?, mix? }     draw any state into node (node may be a copy of the element,
                                                         so find parts inside node, never by id)
   The kit blends from the old slide's lkState to the new one's and calls draw on every frame.

   Add ?dev to the URL to run the self-check after every slide settles (see devCheck). */
(function (global) {
  'use strict';

  // ------------------------------------------------------------------ tokens: every number the rules use
  var TOKENS = {
    card: { width: 350, radius: 26, top: 32, topWide: 48, bottom: 24, bottomWide: 40, minH: 560, maxH: 780, wideAt: 500, edge: 12 },
    footer: { height: 80, border: 1, button: 46, buttonPadX: 40, buttonRadius: 14, buttonSize: 16, backLeft: 14, backSize: 13, backPad: 8 },
    pill: { clear: 24 },                         // text keeps at least this far below the Home pill (pill geometry: lesson-home.js)
    prog: { height: 8, gap: 4, fromPill: 12, radius: 4 },
    text: { top: 32, padX: 16, titleSize: 20, titleLine: 1.2, titleToLead: 12, leadSize: 16, leadLine: 1.4, leadMaxW: 320, leadMax: 4, leadMaxCheck: 3 },
    fit: { gapMin: 24, gapMax: 48, above: 0.4, footMin: 24, stack: 24, padX: 14 },
    choice: { gap: 8, minH: 40, radius: 10, padX: 12, padY: 8, border: 1.5, size: 14, line: 1.3, fbGap: 8, fbSize: 13, fbLine: 1.35 },
    tabs: { height: 32, radius: 16, padX: 14, gap: 6, border: 1.5, size: 14 },
    motion: { fade: 300, glide: 650, ease: 'cubic-bezier(.65,0,.35,1)', progress: 300, fontWait: 1500 },
    dev: { tol: 1, leadTol: 3, titleToLeadTol: 2, handoff: 0.5, still: 0.5 },
    z: { snapshot: 5, glide: 40, prog: 60, banner: 1000 },
    font: { body: 'Figtree,system-ui,-apple-system,"Segoe UI",sans-serif', mono: 'ui-monospace,SFMono-Regular,Menlo,monospace' },
    color: {
      light: { bg: '#F4F3ED', ink: '#22251F', muted: '#6B6C62', line: '#DAD8CB', card: '#FFFFFF', good: '#16A34A', bad: '#DC2626', accent: '#4F8A62' },
      dark: { bg: '#1A1B1E', ink: '#ECEBE4', muted: '#9A9B91', line: '#34362F', card: '#25262A', good: '#22C55E', bad: '#F87171', accent: '#6FB287' }
    }
  };

  var KINDS = { content: 1, check: 1, tabs: 1, free: 1 };
  var DEV = /[?&]dev\b/.test(location.search);
  var SELF = document.currentScript && document.currentScript.src;

  // ------------------------------------------------------------------ CSS, generated from TOKENS
  function px(n) { return n + 'px'; }
  function buildCss(T) {
    var c = T.card, f = T.footer, t = T.text, F = T.fit, ch = T.choice, tb = T.tabs, p = T.prog, M = T.motion;
    function vars(k) { var o = T.color[k]; return Object.keys(o).map(function (n) { return '--lk-' + n + ':' + o[n]; }).join(';'); }
    function phoneH(unit) { return 'max(' + px(c.minH) + ',min(calc(100' + unit + ' - ' + px(c.top) + ' - max(' + px(c.bottom) + ',env(safe-area-inset-bottom,0px))),' + px(c.maxH) + '))'; }
    return [
      ':root{' + vars('light') + '}',
      '@media (prefers-color-scheme:dark){:root:not([data-theme=light]){' + vars('dark') + ';color-scheme:dark}}',
      ':root[data-theme=dark]{' + vars('dark') + ';color-scheme:dark}',
      'html,body.lk{margin:0}',
      'body.lk{background:var(--lk-bg);color:var(--lk-ink);font-family:' + T.font.body + ';padding:' + px(c.topWide) + ' 0 ' + px(c.bottomWide) + ';display:flex;justify-content:center;-webkit-tap-highlight-color:transparent}',
      'body.lk *,body.lk *::before,body.lk *::after{box-sizing:border-box}',
      '.lk button{font-family:inherit;touch-action:manipulation;-webkit-tap-highlight-color:transparent}',
      '.lk-wrap{width:' + px(c.width) + '}',
      '.lk-card{position:relative;width:100%;height:' + px(c.minH) + ';border-radius:' + px(c.radius) + ';display:flex;flex-direction:column;overflow:hidden;background:var(--lk-bg)}',
      '@media (max-width:' + px(c.wideAt - 0.02) + '){body.lk{padding:' + px(c.top) + ' 0 max(' + px(c.bottom) + ',env(safe-area-inset-bottom,0px))}' +
        '.lk-wrap{width:min(' + px(c.width) + ',calc(100vw - ' + px(2 * c.edge) + '))}.lk-card{height:' + phoneH('vh') + ';height:' + phoneH('dvh') + '}}',
      '@media (min-width:' + px(c.wideAt) + '){#lesson-home{left:calc(50% - ' + px(c.width / 2) + ')!important}}',
      // text slots
      '.lk-head{flex:none;padding:' + px(t.top) + ' ' + px(t.padX) + ' 0;display:flex;flex-direction:column;align-items:center;gap:' + px(t.titleToLead) + ';text-align:center}',
      '.lk-title{font-weight:700;font-size:' + px(t.titleSize) + ';line-height:' + t.titleLine + ';margin:0}',
      '.lk-lead{font-size:' + px(t.leadSize) + ';line-height:' + t.leadLine + ';max-width:' + px(t.leadMaxW) + ';margin:0}',
      '.lk-lead b{font-weight:700}',
      // stage: the visual unit is placed with top (never translate), so glide copies need no offset
      '.lk-stage{flex:1;min-height:0;position:relative}',
      '.lk-unit{position:absolute;left:' + px(F.padX) + ';right:' + px(F.padX) + ';top:0;display:flex;flex-direction:column;align-items:center}',
      '.lk-free{position:absolute;inset:0}',
      '.lk-visual{width:100%;display:flex;flex-direction:column;align-items:center}',
      // check
      '.lk-choices{width:100%;display:flex;flex-direction:column;gap:' + px(ch.gap) + '}',
      '.lk-choice{min-height:' + px(ch.minH) + ';padding:' + px(ch.padY) + ' ' + px(ch.padX) + ';border-radius:' + px(ch.radius) + ';border:' + px(ch.border) + ' solid var(--lk-line);background:var(--lk-card);color:var(--lk-ink);font-size:' + px(ch.size) + ';line-height:' + ch.line + ';text-align:left;cursor:pointer;transition:border-color ' + M.fade + 'ms,opacity ' + M.fade + 'ms}',
      '.lk-choice.is-right{border-color:var(--lk-good)}.lk-choice.is-wrong{border-color:var(--lk-bad)}.lk-answered .lk-choice:not(.is-right):not(.is-wrong){opacity:.5}.lk-answered .lk-choice{cursor:default}',
      '.lk-fb{display:grid;margin-top:' + px(ch.fbGap - ch.gap) + '}',
      '.lk-fb>div{grid-area:1/1;font-size:' + px(ch.fbSize) + ';line-height:' + ch.fbLine + ';text-align:center;font-weight:500;visibility:hidden;opacity:0;transition:opacity ' + M.fade + 'ms}',
      '.lk-fb>div.on{visibility:visible;opacity:1}',
      // tabs: every panel shares one grid cell, so the unit keeps room for the tallest and switching moves nothing
      '.lk-tabrow{display:flex;gap:' + px(tb.gap) + ';justify-content:center}',
      '.lk-tab{height:' + px(tb.height) + ';padding:0 ' + px(tb.padX) + ';border-radius:' + px(tb.radius) + ';border:' + px(tb.border) + ' solid var(--lk-line);background:var(--lk-card);color:var(--lk-ink);font-size:' + px(tb.size) + ';font-weight:600;cursor:pointer}',
      '.lk-tab[aria-selected=true]{background:var(--lk-ink);border-color:var(--lk-ink);color:var(--lk-bg)}',
      '.lk-panels{display:grid;width:100%}',
      '.lk-panel{grid-area:1/1;display:flex;flex-direction:column;align-items:center;transition:opacity ' + M.fade + 'ms}',
      '.lk-panel.off{opacity:0;visibility:hidden;transition:opacity ' + M.fade + 'ms,visibility 0s linear ' + M.fade + 'ms}',
      // footer
      '.lk-foot{flex:none;height:' + px(f.height) + ';border-top:' + px(f.border) + ' solid var(--lk-line);display:flex;align-items:center;justify-content:center;position:relative}',
      '.lk-next{height:' + px(f.button) + ';padding:0 ' + px(f.buttonPadX) + ';border:0;border-radius:' + px(f.buttonRadius) + ';background:var(--lk-ink);color:var(--lk-bg);font-weight:700;font-size:' + px(f.buttonSize) + ';cursor:pointer}',
      '.lk-next[aria-disabled=true]{opacity:.35;cursor:default}',
      '.lk-back{position:absolute;left:' + px(f.backLeft) + ';top:50%;transform:translateY(-50%);border:0;background:transparent;color:var(--lk-muted);font-size:' + px(f.backSize) + ';cursor:pointer;padding:' + px(f.backPad) + '}',
      // header progress
      '#lk-prog{position:fixed;z-index:' + T.z.prog + ';height:' + px(p.height) + ';display:flex;gap:' + px(p.gap) + ';pointer-events:none}',
      '#lk-prog i{flex:1 1 0;position:relative;border-radius:' + px(p.radius) + ';background:var(--lk-line);overflow:hidden}',
      '#lk-prog b{position:absolute;left:0;top:0;bottom:0;width:0;background:var(--lk-ink);transition:width ' + M.progress + 'ms ease}',
      // dev banner
      '#lk-dev{position:fixed;left:0;right:0;bottom:0;z-index:' + T.z.banner + ';pointer-events:none;font:12px/1.4 ' + T.font.mono + ';padding:8px 10px;background:#B91C1C;color:#fff;white-space:pre-wrap;max-height:45vh;overflow:hidden}',
      '#lk-dev.ok{background:#374151}'
    ].join('\n');
  }

  // ------------------------------------------------------------------ small helpers
  function el(tag, cls, parent, html) {
    var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html;
    if (parent) parent.appendChild(n); return n;
  }
  function round1(x) { return Math.round(x * 10) / 10; }
  function painted(cs) {
    return cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0 || cs.boxShadow !== 'none';
  }
  // Everything drawn inside root, in viewport px: hidden (visibility) and faded-out parts count, so nothing moves when they appear.
  function drawn(root) {
    var t = Infinity, b = -Infinity, l = Infinity, r = -Infinity;
    [root].concat([].slice.call(root.querySelectorAll('*'))).forEach(function (n) {
      var tag = n.tagName.toLowerCase(); if (/^(defs|clippath|mask|marker|lineargradient|radialgradient|stop|title|desc|style|script)$/.test(tag)) return;
      if (n.closest('defs')) return;
      var cs = getComputedStyle(n); if (cs.display === 'none') return;
      var x = n.getBoundingClientRect(); if (x.width < 1 && x.height < 1) return;
      var leaf = !n.children.length || (n instanceof SVGElement && tag !== 'svg' && tag !== 'g') || /^(img|canvas|video|input)$/.test(tag);
      if (tag === 'svg' && !n.querySelector('*')) return;
      if (!leaf && !painted(cs)) return;
      if (leaf && !n.children.length && !(n instanceof SVGElement) && !/^(img|canvas|video|input)$/.test(tag) && !n.textContent.trim() && !painted(cs)) return; // an empty box draws nothing
      t = Math.min(t, x.top); b = Math.max(b, x.bottom); l = Math.min(l, x.left); r = Math.max(r, x.right);
    });
    return t < Infinity ? { top: t, bottom: b, left: l, right: r } : null;
  }
  // the lead's text, not its box (a lead may reserve extra height)
  function textRect(n) {
    if (!n || !n.textContent.trim()) return null;
    var rg = document.createRange(); rg.selectNodeContents(n); var rr = rg.getBoundingClientRect();
    return rr.height ? rr : n.getBoundingClientRect();
  }
  function reducedMotion() { return !!(global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // blend two states: numbers move smoothly, anything else switches at the end
  function mix(a, b, t) {
    if (t >= 1) return b;
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
      var o = Array.isArray(b) ? [] : {};
      Object.keys(b).forEach(function (k) { o[k] = k in a ? mix(a[k], b[k], t) : b[k]; });
      return o;
    }
    return a;
  }

  // ------------------------------------------------------------------ the kit
  function create(cfg) {
    var T = TOKENS, slides = (cfg && cfg.slides) || [];
    validate(slides);
    var sections = sectionGroups(slides);

    var style = el('style', null, document.head); style.id = 'lk-style'; style.textContent = buildCss(T);
    if (cfg.title) document.title = cfg.title;
    document.body.classList.add('lk');
    var wrap = el('div', 'lk-wrap'), card = el('div', 'lk-card', wrap);
    var head = el('div', 'lk-head', card), stage = el('div', 'lk-stage', card), foot = el('div', 'lk-foot', card);
    var back = el('button', 'lk-back', foot, 'Back'); back.type = 'button';
    var next = el('button', 'lk-next', foot, 'Next'); next.type = 'button';
    (cfg.mount || document.body).appendChild(wrap);
    var prog = el('div', null, document.body); prog.id = 'lk-prog'; prog.setAttribute('aria-hidden', 'true');
    sections.forEach(function () { el('b', null, el('i', null, prog)); });

    var cur = 0, busy = false, ready = false, ctx = null, answered = false, settleCount = 0;
    var report = { violations: [], free: [], settles: [], handoffs: 0, slides: slides.length, done: false };
    slides.forEach(function (s, i) { if (s.kind === 'free') report.free.push({ slide: i + 1, id: s.id || '', reason: s.reason }); });

    // ---------------- rendering
    function render(i) {
      var s = slides[i]; cur = i; answered = false; head.innerHTML = ''; stage.innerHTML = '';
      ctx = { slide: s, index: i, kit: api, card: card };
      if (s.title) { var ti = el('h2', 'lk-title', head, s.title); ti.setAttribute('data-o', 'lk-title'); }
      if (s.lead) { var ld = el('p', 'lk-lead', head, s.lead); if (s.holdLead) ld.setAttribute('data-o', 'lk-lead'); }
      if (s.kind === 'free') {
        var fr = el('div', 'lk-free', stage); s.build(fr, ctx);
      } else {
        var unit = el('div', 'lk-unit', stage);
        if (s.kind === 'content' && s.visual) s.visual(el('div', 'lk-visual', unit), ctx);
        if (s.kind === 'check') buildCheck(s, unit);
        if (s.kind === 'tabs') buildTabs(s, unit);
      }
      back.style.visibility = i ? '' : 'hidden';
      var last = i === slides.length - 1;
      next.textContent = s.next || (last ? (cfg.finish && cfg.finish.label) || 'Finish' : 'Next');
      setNextBlocked(s.kind === 'check');
      setProgress();
      try { history.replaceState(null, '', location.pathname + location.search + '#' + (i + 1)); } catch (e) {}
      layout();
    }
    function setNextBlocked(b) { if (b) next.setAttribute('aria-disabled', 'true'); else next.removeAttribute('aria-disabled'); }

    function buildCheck(s, unit) {
      var vis = s.visual ? el('div', 'lk-visual', unit) : null; if (vis) s.visual(vis, ctx);
      var box = el('div', 'lk-choices', unit), fb = el('div', 'lk-fb');
      s.choices.forEach(function (c, k) {
        var b = el('button', 'lk-choice', box, c.label); b.type = 'button'; if (c.correct) b.setAttribute('data-correct', '');
        el('div', null, fb, c.feedback || '');
        b.addEventListener('click', function () { answer(k); });
      });
      box.appendChild(fb);
    }
    function answer(k) {
      var s = slides[cur]; if (answered || busy) return; answered = true;
      var box = stage.querySelector('.lk-choices'), before = DEV ? rects(box.children) : null;
      box.classList.add('lk-answered');
      [].forEach.call(box.querySelectorAll('.lk-choice'), function (b, j) {
        if (s.choices[j].correct) b.classList.add('is-right'); else if (j === k) b.classList.add('is-wrong');
      });
      box.querySelector('.lk-fb').children[k].classList.add('on');
      setNextBlocked(false);
      if (s.onAnswer) s.onAnswer(k, !!s.choices[k].correct, ctx);
      if (DEV) setTimeout(function () { stillCheck('choices after an answer', before, rects(box.children)); }, T.motion.fade + 50);
    }
    function buildTabs(s, unit) {
      var row = el('div', 'lk-tabrow', unit), panels = el('div', 'lk-panels', unit); row.setAttribute('role', 'tablist');
      s.tabs.forEach(function (tab, k) {
        var b = el('button', 'lk-tab', row, tab.label); b.type = 'button'; b.setAttribute('role', 'tab');
        var p = el('div', 'lk-panel', panels); tab.visual(p, ctx);
        b.addEventListener('click', function () { selectTab(k); });
      });
      selectTab(0, true);
    }
    function selectTab(k, quiet) {
      var row = stage.querySelector('.lk-tabrow'), panels = stage.querySelector('.lk-panels');
      var before = DEV && !quiet ? rects([stage.querySelector('.lk-unit'), row, panels]) : null;
      [].forEach.call(row.children, function (b, j) { b.setAttribute('aria-selected', j === k ? 'true' : 'false'); });
      [].forEach.call(panels.children, function (p, j) { p.classList.toggle('off', j !== k); });
      if (before) setTimeout(function () { stillCheck('tab switch', before, rects([stage.querySelector('.lk-unit'), row, panels])); }, T.motion.fade + 50);
    }

    // ---------------- the 40/60 rule
    function textBottom() {
      var lead = head.querySelector('.lk-lead'), title = head.querySelector('.lk-title'), r = textRect(lead);
      return r ? r.bottom : title ? title.getBoundingClientRect().bottom : head.getBoundingClientRect().bottom;
    }
    // put lower's drawn top exactly `gap` under upper's drawn bottom
    function stack(upper, lower, gap) {
      lower.style.marginTop = '0px';
      var ub = upper.getBoundingClientRect(), ud = drawn(upper) || ub, lb = lower.getBoundingClientRect(), ld = drawn(lower) || lb;
      lower.style.marginTop = px(Math.round(gap - (ub.bottom - ud.bottom) - (ld.top - lb.top)));
    }
    function layout() {
      var s = slides[cur], unit = stage.querySelector('.lk-unit'); if (!unit) return null;
      unit.style.top = '0px';
      var vis = unit.querySelector(':scope > .lk-visual'), ch = unit.querySelector(':scope > .lk-choices');
      if (vis && ch) stack(vis, ch, T.fit.stack);
      if (s.kind === 'tabs') stack(unit.querySelector('.lk-tabrow'), unit.querySelector('.lk-panels'), T.fit.stack);
      var d = drawn(unit); if (!d) return null;
      var tb = textBottom(), footTop = foot.getBoundingClientRect().top, h = d.bottom - d.top;
      var spare = (footTop - T.fit.footMin) - (tb + T.fit.gapMin) - h;
      var gap = T.fit.gapMin + Math.max(0, Math.min(T.fit.gapMax - T.fit.gapMin, T.fit.above * spare));
      unit.style.top = px(Math.round(tb + gap - d.top));
      return { textBot: tb, gap: gap, spare: spare };
    }

    // ---------------- header progress: one chunk per section
    function fills() { return [].map.call(prog.children, function (c) { return parseFloat(c.firstChild.style.width) || 0; }); }
    function setProgress() {
      sections.forEach(function (g, k) {
        var f = cur < g.from ? 0 : cur >= g.to ? 1 : (cur - g.from + 1) / (g.to - g.from + 1);
        prog.children[k].firstChild.style.width = (f * 100) + '%';
      });
    }
    function placeProgress() {
      var pill = document.getElementById('lesson-home'), c = card.getBoundingClientRect();
      if (!pill) return;
      var pr = pill.getBoundingClientRect();
      prog.style.top = px(pr.top + (pr.height - T.prog.height) / 2);
      prog.style.left = px(pr.right + T.prog.fromPill);
      prog.style.right = px(document.documentElement.clientWidth - c.right);
    }

    // ---------------- transitions: fade 300ms, then shared objects glide 650ms and hand off at 0px
    function shared(root) {
      var m = {};
      [].forEach.call(root.querySelectorAll('[data-o]'), function (n) {
        if (n.parentElement.closest('[data-o]') && root.contains(n.parentElement.closest('[data-o]'))) return; // outermost only
        if (getComputedStyle(n).display === 'none') return;
        var r = n.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
        m[n.getAttribute('data-o')] = { n: n, r: r };
      });
      return m;
    }
    function ghost(n, r) {
      var g = n.cloneNode(true), cs = getComputedStyle(n); g.removeAttribute('id');
      // the copy lives outside the card, so carry over what it would inherit there
      ['color', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textAlign', 'whiteSpace'].forEach(function (k) { g.style[k] = cs[k]; });
      g.style.cssText += ';position:fixed;margin:0;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height +
        'px;box-sizing:border-box;translate:none;transform:none;rotate:none;scale:none;transform-origin:0 0;opacity:1;visibility:visible;transition:none;pointer-events:none';
      return g;
    }
    function snapshot() {
      var cr = card.getBoundingClientRect();
      return [head, stage].map(function (n) {
        var r = n.getBoundingClientRect(), c = n.cloneNode(true);
        c.style.cssText += ';position:absolute;margin:0;left:' + (r.left - cr.left) + 'px;top:' + (r.top - cr.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;pointer-events:none;z-index:' + T.z.snapshot + ';opacity:1;transition:none';
        [c].concat([].slice.call(c.querySelectorAll('[id],[data-o]'))).forEach(function (x) { x.removeAttribute('id'); x.removeAttribute('data-o'); });
        card.appendChild(c); return c;
      });
    }
    function go(i) {
      if (!ready || busy || i < 0 || i >= slides.length || i === cur) return;
      busy = true;
      var M = T.motion, from = cur, fillBefore = fills().reduce(function (a, b) { return a + b; }, 0);
      var calm = reducedMotion(), src = calm ? {} : shared(card), ov = el('div', null, document.body), gh = {};
      ov.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:' + T.z.glide + ';pointer-events:none';
      Object.keys(src).forEach(function (id) { gh[id] = ghost(src[id].n, src[id].r); ov.appendChild(gh[id]); src[id].n.style.visibility = 'hidden'; });
      var olds = snapshot();
      olds.forEach(function (c) { c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: M.fade, fill: 'forwards' }); });
      render(i);
      head.style.opacity = stage.style.opacity = '0';
      var tg = shared(card), pairs = [], anims = [], morphs = [];
      Object.keys(gh).forEach(function (id) {
        var g = gh[id], t = tg[id];
        if (t && id === 'lk-title' && t.n.textContent !== src[id].n.textContent) t = null; // different words: fade, don't glide
        if (!t) { anims.push(g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: M.fade, fill: 'forwards' })); return; }
        t.n.style.visibility = 'hidden';
        var spec = t.n.lkMorph, was = src[id].n.lkState;
        if (spec && was) {
          // morph: one copy of the new object, redrawn from the old state to the new one while its box moves
          var m = ghost(t.n, src[id].r); ov.appendChild(m); g.remove();
          var r0 = src[id].r, r1 = t.r;
          var anim = m.animate([{ left: r0.left + 'px', top: r0.top + 'px', width: r0.width + 'px', height: r0.height + 'px' }, { left: r1.left + 'px', top: r1.top + 'px', width: r1.width + 'px', height: r1.height + 'px' }],
            { duration: spec.ms || M.glide, delay: M.fade, easing: M.ease, fill: 'both' });
          spec.draw(m, was);
          morphs.push({ copy: m, spec: spec, from: was, node: t.n, anim: anim });
          anims.push(anim); pairs.push({ id: id, copy: m, target: t.n });
          return;
        }
        var a = src[id].r, b = t.r, same = Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5 &&
          src[id].n.textContent === t.n.textContent && src[id].n.className === t.n.className && src[id].n.innerHTML === t.n.innerHTML;
        var timing = { duration: M.glide, delay: M.fade, easing: M.ease, fill: 'both' };
        if (same) {
          anims.push(g.animate([{ transform: 'none' }, { transform: 'translate(' + (b.left - a.left) + 'px,' + (b.top - a.top) + 'px)' }], timing));
          pairs.push({ id: id, copy: g, target: t.n });
          return;
        }
        // size or look changes: move the box itself (no scale, so text and strokes never stretch) and crossfade to a copy of the new object
        var g2 = ghost(t.n, a); g2.style.opacity = '0'; ov.appendChild(g2);
        var box = [{ left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' }, { left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px' }];
        var xf = { duration: M.glide * 0.55, delay: M.fade + M.glide * 0.25, easing: 'ease-in-out', fill: 'both' };
        anims.push(g.animate(box, timing), g2.animate(box, timing), g.animate([{ opacity: 1 }, { opacity: 0 }], xf), g2.animate([{ opacity: 0 }, { opacity: 1 }], xf));
        pairs.push({ id: id, copy: g2, target: t.n });
      });
      var fadeIn = [head, stage].map(function (n) { return n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: M.fade, delay: M.fade, fill: 'backwards' }); });
      head.style.opacity = stage.style.opacity = '';
      (function frame() {
        if (!busy) return;
        morphs.forEach(function (m) {
          var p = m.anim.effect.getComputedTiming().progress;
          if (p != null) m.spec.draw(m.copy, (m.spec.mix || mix)(m.from, m.node.lkState, p));
        });
        if (morphs.length) requestAnimationFrame(frame);
      })();
      Promise.all(anims.concat(fadeIn).map(function (a) { return a.finished; })).then(function () {
        morphs.forEach(function (m) { m.spec.draw(m.copy, m.node.lkState); });
        // hand-off: the copy must sit exactly on the real element before it is swapped in
        var deltas = pairs.map(function (p) {
          var a = p.copy.getBoundingClientRect(), b = p.target.getBoundingClientRect();
          return { id: p.id, d: round1(Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height))) };
        });
        pairs.forEach(function (p) { p.target.style.visibility = ''; });
        ov.remove(); olds.forEach(function (c) { c.remove(); });
        busy = false;
        settle('nav', { from: from, fillBefore: fillBefore, handoffs: deltas });
      });
    }

    // ---------------- settle: a slide is in place and nothing is moving
    function settle(via, extra) {
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        placeProgress();
        var m = measure();
        report.settles.push({ slide: cur + 1, via: via, unitTop: m.unit ? round1(m.unit.top) : null, textBot: round1(m.textBot) });
        if (DEV) devCheck(via, m, extra || {});
        settleCount++;
        if (DEV && cur === slides.length - 1) summary();
      }); });
    }
    function relayout(via) { if (!ready || busy) return; layout(); settle(via); }

    // ---------------- ?dev self-check
    function measure() {
      var c = card.getBoundingClientRect(), title = head.querySelector('.lk-title'), lead = head.querySelector('.lk-lead');
      var tr = title && title.getBoundingClientRect(), lr = textRect(lead), lh = lead ? parseFloat(getComputedStyle(lead).lineHeight) : 0;
      var unit = stage.querySelector('.lk-unit') || stage.querySelector('.lk-free'), ud = unit ? drawn(unit) : null;
      var rel = function (r) { return r ? { top: r.top - c.top, bottom: r.bottom - c.top } : null; };
      var vis = stage.querySelector('.lk-unit > .lk-visual'), chs = stage.querySelector('.lk-choices'), row = stage.querySelector('.lk-tabrow'), pans = stage.querySelector('.lk-panels');
      var pill = document.getElementById('lesson-home');
      return {
        card: c, title: rel(tr), lead: rel(lr), leadLines: lr && lh ? Math.round(lr.height / lh) : 0, textBot: textBottom() - c.top,
        unit: rel(ud), foot: foot.getBoundingClientRect().top - c.top, footH: foot.getBoundingClientRect().height,
        vis: vis && rel(drawn(vis)), choices: chs && rel(drawn(chs)), tabrow: row && rel(drawn(row)), panels: pans && rel(drawn(pans)),
        pill: pill ? pill.getBoundingClientRect() : null
      };
    }
    function flag(rule, got, want) {
      var s = slides[cur], v = { slide: cur + 1, id: s.id || '', kind: s.kind, rule: rule, got: got, want: want, size: innerWidth + 'x' + innerHeight };
      report.violations.push(v);
      console.error('[lesson-kit] slide ' + v.slide + (v.id ? ' (' + v.id + ')' : '') + ' at ' + v.size + ': ' + rule + ' = ' + got + ', want ' + want);
      banner();
    }
    function devCheck(via, m, x) {
      var s = slides[cur], D = T.dev, tol = D.tol, F = T.fit, first = m.title || m.lead;
      // text
      var maxLines = s.kind === 'check' ? T.text.leadMaxCheck : T.text.leadMax;
      if (m.lead && m.leadLines > maxLines) flag('lead lines', m.leadLines, '<= ' + maxLines);
      if (first && Math.abs(first.top - T.text.top) > (m.title ? tol : D.leadTol)) flag('text starts at', round1(first.top), T.text.top);
      if (m.title && m.lead && Math.abs(m.lead.top - m.title.bottom - T.text.titleToLead) > D.titleToLeadTol) flag('title to lead', round1(m.lead.top - m.title.bottom), T.text.titleToLead);
      if (first && m.pill) { var clear = first.top + m.card.top - m.pill.bottom; if (clear < T.pill.clear - D.handoff) flag('text clearance below the Home pill', round1(clear), '>= ' + T.pill.clear); }
      // visual placement
      if (m.unit && s.kind !== 'free') {
        var h = m.unit.bottom - m.unit.top, spare = (m.foot - F.footMin) - (m.textBot + F.gapMin) - h;
        var want = F.gapMin + Math.max(0, Math.min(F.gapMax - F.gapMin, F.above * spare)), g = m.unit.top - m.textBot;
        if (g < F.gapMin - tol || g > F.gapMax + tol) flag('text to visual gap', round1(g), F.gapMin + '-' + F.gapMax);
        else if (Math.abs(g - want) > tol) flag('text to visual gap (40/60 rule)', round1(g), round1(want));
        if (m.vis && m.choices && Math.abs(m.choices.top - m.vis.bottom - F.stack) > tol) flag('visual to choices', round1(m.choices.top - m.vis.bottom), F.stack);
        if (m.tabrow && m.panels && Math.abs(m.panels.top - m.tabrow.bottom - F.stack) > tol) flag('tabs to panel', round1(m.panels.top - m.tabrow.bottom), F.stack);
      }
      if (m.unit && m.foot - m.unit.bottom < F.footMin - D.handoff) flag('visual clearance above the footer', round1(m.foot - m.unit.bottom), '>= ' + F.footMin);
      // shell
      if (Math.abs(m.footH - T.footer.height) > D.handoff) flag('footer height', round1(m.footH), T.footer.height);
      var wide = innerWidth >= T.card.wideAt, top = wide ? T.card.topWide : T.card.top;
      if (Math.abs(m.card.top - top) > D.handoff) flag('card top', round1(m.card.top), top);
      if (!wide && m.card.height > T.card.minH + 0.5 && m.card.height < T.card.maxH - 0.5 && Math.abs(innerHeight - m.card.bottom - T.card.bottom) > D.handoff) flag('card bottom margin', round1(innerHeight - m.card.bottom), T.card.bottom);
      // transitions
      if (via === 'nav') {
        (x.handoffs || []).forEach(function (h) { report.handoffs++; if (h.d > D.handoff) flag('glide hand-off delta (' + h.id + ')', h.d + 'px', '0px'); });
        var fillAfter = fills().reduce(function (a, b) { return a + b; }, 0);
        if (cur > x.from && !(fillAfter > x.fillBefore)) flag('progress bar moved forward', x.fillBefore + ' -> ' + fillAfter, 'more');
        if (cur < x.from && !(fillAfter < x.fillBefore)) flag('progress bar moved back', x.fillBefore + ' -> ' + fillAfter, 'less');
      }
    }
    function rects(list) { return [].map.call(list, function (n) { return n.getBoundingClientRect(); }); }
    function stillCheck(what, a, b) {
      var d = 0; a.forEach(function (r, k) { d = Math.max(d, Math.abs(r.top - b[k].top), Math.abs(r.left - b[k].left), Math.abs(r.height - b[k].height)); });
      if (d > T.dev.still) flag(what + ' moved', round1(d) + 'px', '0px');
    }
    var bannerEl = null;
    function banner(note) {
      if (!bannerEl) { bannerEl = el('div', null, document.body); bannerEl.id = 'lk-dev'; }
      var v = report.violations;
      bannerEl.className = v.length ? '' : 'ok';
      bannerEl.textContent = v.length
        ? 'lesson-kit: ' + v.length + ' rule violation' + (v.length > 1 ? 's' : '') + '\n' + v.slice(-6).map(function (x) { return 'slide ' + x.slide + ' ' + x.size + ': ' + x.rule + ' = ' + x.got + ', want ' + x.want; }).join('\n')
        : note || '';
    }
    function summary() {
      report.done = true;
      var free = report.free.map(function (f) { return 'slide ' + f.slide + (f.id ? ' (' + f.id + ')' : '') + ': ' + f.reason; });
      console.info('[lesson-kit] dev run reached the last slide: ' + report.violations.length + ' violation(s), ' + report.handoffs + ' glide hand-off(s) checked.\n' +
        '[lesson-kit] free slides (' + free.length + '):' + (free.length ? '\n  ' + free.join('\n  ') : ' none'));
      if (!report.violations.length) banner('lesson-kit: no rule violations so far. Free slides (' + free.length + '):' + (free.length ? '\n' + free.join('\n') : ' none'));
    }

    // ---------------- wiring
    next.addEventListener('click', function () {
      if (next.getAttribute('aria-disabled') === 'true') return;
      if (cur === slides.length - 1) { if (cfg.finish && cfg.finish.href) location.href = cfg.finish.href; else if (!cfg.finish) location.href = '/'; return; }
      go(cur + 1);
    });
    back.addEventListener('click', function () { go(cur - 1); });
    var raf = 0;
    function onResize() { cancelAnimationFrame(raf); raf = requestAnimationFrame(function () { placeProgress(); relayout('resize'); }); }
    addEventListener('resize', onResize);

    var api = {
      TOKENS: TOKENS, report: report, dev: DEV, slides: slides,
      go: go, next: function () { next.click(); },
      get state() { return { cur: cur, busy: busy, ready: ready, settled: settleCount, answered: answered, kind: slides[cur] && slides[cur].kind }; }
    };
    global.LessonKit.current = api;

    // start once the Home pill and fonts are in, so the first layout is the final one
    var h = parseInt((location.hash || '').slice(1), 10), start = h >= 1 && h <= slides.length ? h - 1 : 0;
    loadHome(function () {
      var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      var late = false;
      Promise.race([fontsReady, new Promise(function (r) { setTimeout(function () { late = true; r(); }, T.motion.fontWait); })]).then(function () {
        render(start); ready = true; settle('load');
        if (late) fontsReady.then(function () { relayout('fonts'); }); // fonts arrived after we gave up waiting: place again
      });
    });
    return api;
  }

  function loadHome(cb) {
    if (document.getElementById('lesson-home')) return cb();
    var s = document.createElement('script'); s.src = SELF ? new URL('lesson-home.js', SELF).href : '/lesson-home.js';
    s.onload = s.onerror = function () { cb(); }; document.head.appendChild(s);
  }

  function validate(slides) {
    if (!slides.length) throw new Error('[lesson-kit] no slides');
    slides.forEach(function (s, i) {
      var at = '[lesson-kit] slide ' + (i + 1) + (s.id ? ' (' + s.id + ')' : '') + ': ';
      if (!KINDS[s.kind]) throw new Error(at + 'kind must be one of content, check, tabs, free (got ' + s.kind + ')');
      if (s.kind === 'free' && !(typeof s.reason === 'string' && s.reason.trim().length >= 10)) throw new Error(at + 'kind:"free" needs a written reason (why it cannot follow the layout rule)');
      if (s.kind === 'free' && typeof s.build !== 'function') throw new Error(at + 'kind:"free" needs build(el, ctx)');
      if (s.kind === 'content' && s.visual && typeof s.visual !== 'function') throw new Error(at + 'visual must be a function(el, ctx)');
      if (s.kind === 'check') {
        if (!Array.isArray(s.choices) || s.choices.length < 2) throw new Error(at + 'a check needs at least two choices');
        if (s.choices.filter(function (c) { return c.correct; }).length !== 1) throw new Error(at + 'a check needs exactly one correct choice');
      }
      if (s.kind === 'tabs' && (!Array.isArray(s.tabs) || s.tabs.length < 2)) throw new Error(at + 'a tabs slide needs at least two tabs');
    });
  }
  // one chunk per section; a check without a section joins the one before it
  function sectionGroups(slides) {
    var G = [], key = null;
    slides.forEach(function (s, i) {
      var k = s.section || (s.kind === 'check' ? key : null) || key || 'intro';
      if (k !== key) { G.push({ key: k, from: i, to: i }); key = k; } else G[G.length - 1].to = i;
    });
    return G;
  }

  global.LessonKit = { create: create, mix: mix, TOKENS: TOKENS, version: 1 };
})(window);
