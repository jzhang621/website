"""Migration check: does a ported section say, show and move the same things as the original?

The engine knows nothing about any one section. Each section is described by a file in ports/*.json:
which learner actions to take ("next", {"tap": label}, {"choice": n}, {"drag": [[x1, y1], [x2, y2]]}), and which differences were chosen on purpose (with the reason).
A step can add "hold": ms to wait that long after its actions before comparing, for animations that pause the drawing.
Both pages are driven through those actions and compared at every step:
  words     every visible text block outside the drawings
  drawings  every visible shape and label in every SVG, in its own coordinates, with color and opacity
  motion    for each action: how long shapes keep moving, and whether they pass through in-between positions
A step marked "timingOk": "reason" is allowed to differ in motion time by more than the slack (the reason is listed).
A step marked "smooth": true must also keep at least half the original's in-between frames (tells a morph from a fade); "smooth": 0.85 asks for at least 85%.
It also fails on an allowance that is never used, and lists original buttons the script never tapped.

Usage: python3 scripts/lesson-checks/port_check.py scripts/lesson-checks/ports/<section>.json [--selftest]
Delete this file and ports/ once the original lesson is retired.
"""
import argparse, collections, functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

PUBLIC = pathlib.Path(__file__).resolve().parents[2] / 'public'
QUIET, LIMIT, MOVES, SLACK = 1700, 15000, 8, 400   # ms unchanged = settled; give up; frames that count as motion; timing slack ms

LIB = r'''
window.__pc = (() => {
  const SHAPES = 'line,polygon,circle,rect,path,text';
  const blank = n => { if (n.tagName === 'text' || n.tagName === 'g') return false; const c = getComputedStyle(n);
      return (c.fill === 'none' || c.fillOpacity === '0') && (c.stroke === 'none' || c.strokeOpacity === '0'); };   // draws nothing
  const up = n => n.parentNode && (n.parentNode.host || n.parentNode);
  const opacity = n => { let o = 1; for (; n && n.nodeType === 1; n = up(n)) { const c = getComputedStyle(n);
      if (c.display === 'none' || c.visibility === 'hidden') return 0; if (!(n.getAnimations && n.getAnimations().some(a => a.constructor.name === 'CSSAnimation' && a.effect && a.effect.getComputedTiming().iterations === Infinity))) o *= +c.opacity; } return o; };   // looping pulses don't count
  // the original shows one page (shadow root) at a time; follow whichever is on screen
  const cur = () => [...Object.keys(R)].map(Number).find(i => !H[i].hidden && H[i].style.position !== 'fixed');
  const root = isNew => isNew ? document.querySelector('.lk-card') : R[cur()].querySelector('.app');
  const r = x => Math.round(x * 2) / 2;
  const outside = (x, y, vb) => x < vb[0] || x > vb[0] + vb[2] || y < vb[1] || y > vb[1] + vb[3];   // a dot centered off the frame does not show
  function clip(x1, y1, x2, y2, vb) {   // the part of a line inside the frame (Liang-Barsky)
    let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1, P = [-dx, dx, -dy, dy], Q = [x1 - vb[0], vb[0] + vb[2] - x1, y1 - vb[1], vb[1] + vb[3] - y1];
    for (let i = 0; i < 4; i++) {
      if (P[i] === 0) { if (Q[i] < 0) return null; continue; }
      const t = Q[i] / P[i]; if (P[i] < 0) { if (t > t1) return null; if (t > t0) t0 = t; } else { if (t < t0) return null; if (t < t1) t1 = t; }
    }
    return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
  }
  function drawings(el) {
    const out = [];
    el.querySelectorAll('svg').forEach(svg => {
      if (opacity(svg) < 0.05) return;
      const vb = (svg.getAttribute('viewBox') || '0 0 0 0').split(' ').map(Number);
      const mine = [];
      svg.querySelectorAll(SHAPES).forEach(n => {
        const o = opacity(n); if (o < 0.05 || blank(n)) return;
        const c = getComputedStyle(n), a = k => +n.getAttribute(k); let g;
        if (n.tagName === 'line') {
          const [x1, y1, x2, y2] = [a('x1'), a('y1'), a('x2'), a('y2')];
          if (Math.max(x1, x2) < vb[0] || Math.min(x1, x2) > vb[0] + vb[2] || Math.max(y1, y2) < vb[1] || Math.min(y1, y2) > vb[1] + vb[3]) return;
          const q = clip(x1, y1, x2, y2, vb); if (!q) return;   // only the part inside the frame shows
          const p = q.map(r); if (p[0] === p[2] && p[1] === p[3]) return;
          g = p.join(',') + ' ' + c.stroke + ' w' + c.strokeWidth + ' d' + c.strokeDasharray;
        } else if (n.tagName === 'polygon') {
          const pts = (n.getAttribute('points') || '').trim(); if (!pts) return;
          g = pts.split(/\s+/).map(s => s.split(',').map(v => r(+v)).join(',')).join(' ') + ' ' + c.fill + ' ' + c.stroke + (c.stroke === 'none' ? '' : ' w' + c.strokeWidth) + ' d' + c.strokeDasharray;   // a line's width is part of how it looks
        } else if (n.tagName === 'circle') { if (outside(a('cx'), a('cy'), vb)) return; g = [r(a('cx')), r(a('cy')), r(a('r'))].join(',') + ' ' + c.fill + ' ' + c.stroke; }
        else if (n.tagName === 'rect') g = [r(a('x')), r(a('y')), r(a('width')), r(a('height'))].join(',') + ' ' + c.fill + ' ' + c.stroke;
        else if (n.tagName === 'path') g = n.getAttribute('d') + ' ' + c.fill + ' ' + c.stroke;
        else g = r(a('x')) + ',' + r(a('y')) + ' "' + n.textContent + '" ' + c.fontSize + ' ' + c.fill;
        mine.push(n.tagName + ' ' + g + ' op' + Math.round(o * 10) / 10);
      });
      if (mine.length) out.push('view ' + vb.map(Math.round).join(' '), ...mine);
    });
    return out;
  }
  function words(el) {
    const blocks = new Set(), walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t; (t = walk.nextNode());) {
      let p = t.parentElement; if (!t.textContent.trim() || !p || p.closest('svg,style,script')) continue;
      if (opacity(p) <= 0.5 || parseFloat(getComputedStyle(p).fontSize) === 0 || !p.getBoundingClientRect().width) continue;
      while (getComputedStyle(p).display === 'inline') p = p.parentElement;
      blocks.add(p);
    }
    const text = [...blocks].map(b => b.innerText.replace(/\s+/g, ' ').trim());
    el.querySelectorAll('input').forEach(i => { if (opacity(i) > 0.5) text.push(i.value.trim()); });
    return text.filter(s => /[A-Za-z0-9]/.test(s));
  }
  const buttons = el => [...el.querySelectorAll('button')].filter(b => !b.closest('header') && opacity(b) > 0.5 && b.getBoundingClientRect().width > 0)
      .map(b => (b.getAttribute('aria-label') || b.textContent).trim()).filter(l => l);   // picture choices are tapped with {"choice": n}
  // shape positions and opacity (no color), across the page and its transition overlays: fades count as motion
  function geometry(sec, isNew) {
    let s = '';
    const scan = el => el.querySelectorAll('svg').forEach(svg => {
      if (getComputedStyle(svg).visibility === 'hidden' || (svg.getRootNode().host && svg.getRootNode().host.hidden)) return;
      s += svg.getAttribute('viewBox') || '';
      svg.querySelectorAll('g,' + SHAPES).forEach(n => { const o = opacity(n); if (o < 0.05 || blank(n)) return; if (n.tagName !== 'g') s += 'o' + Math.round(o * 10) + ';'; for (const k of ['x','y','x1','y1','x2','y2','cx','cy','points','d','transform']) {
        const v = n.getAttribute(k); if (v) s += v.replace(/-?\d+\.\d+/g, m => (+m).toFixed(1)) + ';'; } });
    });
    scan(document); if (!isNew) Object.keys(R).forEach(i => { if (!H[i].hidden) scan(R[i]); });
    return s;
  }
  let rec = null;
  return {
    cur,
    snap: (isNew, sec) => { const el = root(isNew); return { words: words(el), draw: drawings(el), buttons: buttons(el),
        busy: isNew && LessonKit.current.state.busy }; },
    record(sec, isNew) { const t0 = performance.now(); rec = { last: geometry(sec, isNew), changes: [], on: true }; const mine = rec;
      (function f() { if (!mine.on) return; const g = geometry(sec, isNew); if (g !== mine.last) { mine.changes.push(performance.now() - t0); mine.last = g; } requestAnimationFrame(f); })(); },
    stop() { rec.on = false; const c = rec.changes; return { frames: c.length, ms: c.length ? Math.round(c[c.length - 1] - c[0]) : 0 }; },
  };
})();
'''

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(PUBLIC)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{s.server_address[1]}'

class Side:
    def __init__(self, browser, base, spec, isNew, mutate=None):
        self.isNew, self.sec = isNew, spec['original']['section']
        self.choices = spec['port' if isNew else 'original'].get('choices', '.opt')
        ctx = browser.new_context(viewport={'width': 390, 'height': 780}); self.ctx = ctx
        self.pg = pg = ctx.new_page(); self.errors = []; pg.on('pageerror', lambda e: self.errors.append(str(e)))
        name = spec['port' if isNew else 'original']['file']
        if mutate:   # self-test: serve one file (default: the port page) with a deliberate break
            target = mutate.get('file', name); src = (PUBLIC / target).read_text()
            assert src.count(mutate['find']) >= 1, f"self-test text not found in {target}: {mutate['find']}"
            pg.route(f'**/{target}', lambda route: route.fulfill(status=200, content_type='text/javascript' if target.endswith('.js') else 'text/html',
                                                                 body=src.replace(mutate['find'], mutate['replace'], 1)))
        pg.goto(f'{base}/{name}'); pg.wait_for_timeout(1500); pg.evaluate(LIB)
        if not isNew: pg.click(f'#h0 .seg[data-t="{self.sec}"]')
        elif spec['port'].get('start', 1) > 1:
            pg.evaluate(f"LessonKit.current.go({spec['port']['start'] - 1})")
        self.settle()

    def snap(self): return self.pg.evaluate('([n, s]) => __pc.snap(n, s)', [self.isNew, self.sec])

    def settle(self):
        last, still, total, s = None, 0, 0, None
        while still < QUIET and total < LIMIT:
            self.pg.wait_for_timeout(100); total += 100; s = self.snap()
            key = (tuple(s['words']), tuple(s['draw']))
            still = still + 100 if key == last and not s['busy'] else 0; last = key
        return s

    def do(self, action):
        scope = self.pg.locator('.lk-card' if self.isNew else f'#h{self.pg.evaluate("__pc.cur()")}')
        if action == 'next': target = scope.locator('.lk-next' if self.isNew else '#next')
        elif 'drag' in action:   # drag in the drawing's own coordinates: {"drag": [[x1, y1], [x2, y2]]}
            pts = self.pg.evaluate('''([isNew, sec, pts]) => {
                const svg = isNew ? [...document.querySelectorAll('.lk-card svg.plane')].pop() : R[__pc.cur()].querySelector('.stage svg');
                const m = svg.getScreenCTM(); return pts.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]); }''',
                [self.isNew, self.sec, action['drag']])
            self.pg.evaluate('([s, n]) => __pc.record(s, n)', [self.sec, self.isNew])
            m = self.pg.mouse; m.move(*pts[0]); m.down()
            for i in range(1, 11): m.move(pts[0][0] + (pts[1][0] - pts[0][0]) * i / 10, pts[0][1] + (pts[1][1] - pts[0][1]) * i / 10); self.pg.wait_for_timeout(30)
            m.up(); snap = self.settle(); return snap, self.pg.evaluate('__pc.stop()')
        elif 'choice' in action:   # the n-th picture choice (buttons with no words): {"choice": n}
            target = scope.locator(self.choices).nth(action['choice'])
            self.picked = target.evaluate("b => (b.getAttribute('aria-label') || b.textContent).trim()")
        else: target = scope.locator(f'button[aria-label="{action["tap"]}"], button:text-is("{action["tap"]}")')
        self.pg.evaluate('([s, n]) => __pc.record(s, n)', [self.sec, self.isNew])
        target.first.click(timeout=5000)
        snap = self.settle()
        return snap, self.pg.evaluate('__pc.stop()')

    def hold(self, ms):   # let a long animation finish even if the drawing sits still for a while (e.g. HTML moving over it)
        self.pg.wait_for_timeout(ms); return self.settle()

def minus(a, b): return list((collections.Counter(a) - collections.Counter(b)).elements())

def run(browser, base, spec, mutate=None, verbose=True):
    fails, used, tapped, offered, timing_ok = [], set(), set(), set(), []
    old, new = Side(browser, base, spec, False), Side(browser, base, spec, True, mutate)
    say = print if verbose else (lambda *a: None)
    say(f'{"step":22} words drawings   motion: original -> port (ms/frames)')
    for step in spec['steps']:
        name, actions = step['name'], step.get('do', [])
        try:
            if not actions: o, n, om, nm = old.snap(), new.snap(), None, None
            for a in actions:
                (o, om), (n, nm) = old.do(a), new.do(a)
                tapped.add('next' if a == 'next' else a.get('tap', 'choice' if 'choice' in a else 'drag'))
                if 'choice' in a: tapped.add(old.picked)
            if step.get('hold'): o, n = old.hold(step['hold']), new.hold(step['hold'])
        except Exception as e:
            fails.append(f'{name}: could not do the step ({str(e).splitlines()[0]})'); break
        offered.update(o['buttons'])
        nwords, split = list(n['words']), step.get('portAlso')
        if split:                       # one original screen shown as several port slides
            for a in split:
                nwords = [w for w in nwords if w not in n['buttons']]   # footer buttons count once, from the last slide
                n, _ = new.do(a); nwords += n['words']
        om_words, nw = list(o['words']), nwords
        if split: om_words, nw = ' '.join(om_words).split(), ' '.join(nw).split()
        miss, extra = minus(om_words, nw), minus(nw, om_words)
        for i, al in enumerate(spec['allow']):
            if 'drawing' in al or (al.get('steps') and not any(x in name for x in al['steps'])): continue
            pool, key = (miss, 'original') if 'original' in al else (extra, 'port')
            if al[key] in pool: pool.remove(al[key]); used.add(i)
        dm, de = minus(o['draw'], n['draw']), minus(n['draw'], o['draw'])
        for i, al in enumerate(spec['allow']):   # a chosen drawing difference: 'drawing' gives the start of the shape's description
            if 'drawing' not in al or (al.get('steps') and not any(x in name for x in al['steps'])): continue
            for pool in (dm, de):
                for x in [x for x in pool if x.startswith(al['drawing'])]: pool.remove(x); used.add(i)
        motion = ''
        if om and not split:
            motion = f'{om["ms"]}/{om["frames"]} -> {nm["ms"]}/{nm["frames"]}'
            if om['frames'] >= MOVES and nm['frames'] < MOVES: fails.append(f'{name}: motion lost (original {om}, port {nm})')
            elif om['frames'] >= MOVES and abs(om['ms'] - nm['ms']) > SLACK and not step.get('timingOk'): fails.append(f'{name}: motion timing {om["ms"]}ms -> {nm["ms"]}ms')
            elif step.get('timingOk') and abs(om['ms'] - nm['ms']) <= SLACK: fails.append(f'{name}: timingOk is not needed (timing is within {SLACK}ms): remove it')
            elif step.get('timingOk'): timing_ok.append(f'{name}: {step["timingOk"]}')   # a chosen timing difference; the value of "timingOk" is its reason
            elif step.get('smooth') and nm['frames'] < om['frames'] * (0.5 if step['smooth'] is True else step['smooth']): fails.append(f'{name}: in-between frames lost ({om["frames"]} -> {nm["frames"]}); a fade is standing in for a morph')
        say(f'{name:22} {"ok" if not (miss or extra) else "DIFF":5} {"ok" if not (dm or de) else "DIFF":4} {len(o["draw"]):4}   {motion}')
        if miss: fails.append(f'{name}: words missing in port {miss}')
        if extra: fails.append(f'{name}: words added in port {extra}')
        for x in dm[:4]: fails.append(f'{name}: drawing missing in port: {x}')
        for x in de[:4]: fails.append(f'{name}: drawing added in port: {x}')
    for side in (old, new):
        if side.errors: fails.append(f'page errors: {side.errors[:3]}')
        side.ctx.close()
    fails += [f'allowance never used (remove it): {al}' for i, al in enumerate(spec['allow']) if i not in used]
    say('\nchosen differences:'); [say(f'  - {al["reason"]}') for al in spec['allow']]
    [say(f'  - {t}') for t in timing_ok]
    never = sorted(offered - tapped - {'Skip'} - set(spec.get('nextLabels', [])))
    say(f'\noriginal buttons never tapped by this script: {never or "none"}')
    return fails

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('spec'); ap.add_argument('--selftest', action='store_true'); args = ap.parse_args()
    spec, base = json.loads(pathlib.Path(args.spec).read_text()), serve()
    with sync_playwright() as p:
        b = p.chromium.launch()
        if args.selftest:
            bad = 0
            for m in spec['selftest']:
                f = run(b, base, spec, mutate=m, verbose=False)
                print(f'{"caught " if f else "MISSED "} {m["name"]}' + (f': {f[0][:130]}' if f else '')); bad += not f
            b.close(); sys.exit(1 if bad else 0)
        fails = run(b, base, spec)
        b.close()
    print(f'\n{len(fails)} unexpected difference(s)'); [print('  ' + f) for f in fails]
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    main()
