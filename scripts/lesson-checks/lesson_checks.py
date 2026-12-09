#!/usr/bin/env python3
"""Layout checks for the phone-first lessons (public/svd.html, public/svd-2.html, and every lesson built on lesson-kit.js).

  python3 scripts/lesson-checks/lesson_checks.py all                  # everything: both SVD lessons and all kit lessons
  python3 scripts/lesson-checks/lesson_checks.py layout --lesson svd-2
  python3 scripts/lesson-checks/lesson_checks.py walk --lesson svd
  python3 scripts/lesson-checks/lesson_checks.py kit                  # kit lessons only (fast)
  python3 scripts/lesson-checks/lesson_checks.py kit --lesson lesson-template

Checks (the conventions are written up in CONVENTIONS.md):
  layout  every slide loaded directly: text start, title->lead gap, lead lines, text->visual gap against the
          40/60 rule, visual->choices gap, visual->footer room. Run at 390x780 and a short 390x667 phone.
  header  page geometry: Home pill, header progress row, card top/bottom, 80px footer; also at iPad width.
  walk    click Next through the whole lesson (answering check slides) and verify: every slide lands where a
          direct load puts it, glide copies hand off at 0px from the real element, and the progress bar moves
          on every slide change.
  kit     every page in public/ that loads lesson-kit.js, opened with ?dev so the kit runs its own self-check
          (lead lines, gaps, footer and Home pill clearance, glide hand-off, progress, nothing moving on tab
          switch or answer). The checker clicks through every slide, tab and check at each size, loads every
          slide directly, and fails if the kit reported any violation, if a click-through slide lands somewhere
          other than its direct load, or on any page error. It also prints each kind:'free' slide's reason.
Exit code is 1 if anything unexpected fails. Known, documented exceptions live in LESSONS[...]['allow'].
"""
import argparse, atexit, json, socket, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]

# ---------------------------------------------------------------- measurement scripts (run in the page)
# Both return the same shape; every number is px from the top of the card:
# {H, foot, title:[t,b], lead:[t,b], leadLines, vis:[t,b], choices:[t,b], check, titleText, leadText}
MEAS_P1 = r"""()=>{
 const f=[...document.querySelectorAll('.fr')].find(x=>getComputedStyle(x).display!=='none'); if(!f) return null;
 const ph=f.querySelector('.phone'),m=f.querySelector('.mid');
 const op=n=>{let a=n,o=1;while(a&&a!==document.body){o*=+getComputedStyle(a).opacity;a=a.parentElement}return o};
 const P=()=>ph.getBoundingClientRect();
 const kids=[...m.children].filter(c=>{const r=c.getBoundingClientRect();const cs=getComputedStyle(c);return r.height>0&&cs.display!=='none'&&cs.visibility!=='hidden'&&op(c)>.05&&r.bottom>P().top});
 const cls=c=>typeof c.className==='string'?c.className:'';
 const isTextEl=c=>/\b(ttl|ttl2|stkcap|tcap|cedit)\b/.test(cls(c))||c.getAttribute('data-role')==='hdr'||(!c.querySelector('svg,canvas,img,.px,button')&&(c.textContent||'').trim().length>0&&c.getBoundingClientRect().height<=70);
 let title=null,lead=null,i=0;
 if(kids[0]&&isTextEl(kids[0])){ const k0=kids[0];
   const titleLike=cls(k0).match(/\bttl\b/)||k0.getAttribute('data-role')==='hdr'||(!cls(k0)&&k0.getBoundingClientRect().height<=30);
   if(titleLike){title=k0;i=1;if(kids[1]&&(/cedit|tcap|stkcap/.test(cls(kids[1]))||kids[1].getAttribute('data-role')==='tcap')&&(kids[1].textContent||'').trim()){lead=kids[1];i=2}}
   else {lead=k0;i=1}}
 const titleText=title?title.textContent.replace(/\s+/g,' ').trim():'';
 const isCheck=/Check your understanding/.test(titleText);
 const vis=kids.slice(i);
 let choices=null;
 if(isCheck){ const clk=[...m.querySelectorAll('*')].filter(n=>(n.tagName==='BUTTON'||getComputedStyle(n).cursor==='pointer')&&n.getBoundingClientRect().height>20);
   const cnt=new Map(); clk.forEach(n=>{const p=n.parentElement;cnt.set(p,(cnt.get(p)||0)+1)});
   let best=null; cnt.forEach((v,p)=>{if(v>=2&&(!best||p.contains(best)===false&&best.contains(p)===false&&p.getBoundingClientRect().top>best.getBoundingClientRect().top||!best))best=p});
   cnt.forEach((v,p)=>{if(v>=2&&best&&p.contains(best)&&p!==m&&vis.some(x=>x.contains(p))&&[...p.children].filter(c=>c.tagName==='BUTTON'||getComputedStyle(c).cursor==='pointer').length>=2)best=p});
   choices=best; }
 const ext=(roots,skip)=>{let t=1e9,b=-1e9;roots.forEach(v=>[v,...v.querySelectorAll('*')].forEach(n=>{if(skip&&skip.contains(n))return;const cs=getComputedStyle(n);if(cs.display==='none'||cs.visibility==='hidden'||op(n)<.05)return;const r=n.getBoundingClientRect();if(r.width<1||r.height<1)return;
   const leaf=!n.children.length||n instanceof SVGElement||/IMG|CANVAS/.test(n.tagName);const painted=cs.backgroundColor!=='rgba(0, 0, 0, 0)'||parseFloat(cs.borderTopWidth)>0||parseFloat(cs.borderBottomWidth)>0;
   if(!leaf&&!painted)return;if(n.tagName.toLowerCase()==='svg'&&!n.querySelector('*'))return;t=Math.min(t,r.top);b=Math.max(b,r.bottom)}));return t<1e9?[t,b]:null};
 const box=e=>e?e.getBoundingClientRect():null;
 const txt=e=>{const rg=document.createRange();rg.selectNodeContents(e);const rr=rg.getBoundingClientRect();return rr.height?rr:e.getBoundingClientRect()};
 const p=P(),T=box(title),L=lead?txt(lead):null,V=ext(vis.filter(v=>!(choices&&v===choices)),choices),C=choices?ext([choices]):null;
 const lh=lead?(parseFloat(getComputedStyle(lead).lineHeight)||22):22; const r=x=>Math.round(x-p.top);
 return {H:Math.round(p.height),foot:r(f.querySelector('.cta').getBoundingClientRect().top),title:T?[r(T.top),r(T.bottom)]:null,lead:L?[r(L.top),r(L.bottom)]:null,leadLines:L?Math.round(L.height/lh):0,
   vis:V?[r(V[0]),r(V[1])]:null,choices:C?[r(C[0]),r(C[1])]:null,check:isCheck,titleText:titleText.slice(0,40),leadText:lead?lead.textContent.replace(/\s+/g,' ').trim().slice(0,70):''}}"""

MEAS_P2 = r"""()=>{
 const ph=document.querySelector('.phone'),P=ph.getBoundingClientRect(),st=document.getElementById('stage'),hd=document.getElementById('head');
 const op=n=>{let o=1;while(n&&n!==document.documentElement){o*=+getComputedStyle(n).opacity;n=n.parentElement}return o};
 const r=x=>Math.round(x-P.top);
 const ext=roots=>{let t=1e9,b=-1e9;roots.forEach(v=>[v,...v.querySelectorAll('*')].forEach(n=>{
   if(n.closest('.midlabel,.ed-hidden'))return;const cs=getComputedStyle(n);if(cs.display==='none'||cs.visibility==='hidden'||op(n)<.05)return;
   const x=n.getBoundingClientRect();if(x.width<1||x.height<1)return;const leaf=!n.children.length||n instanceof SVGElement;
   const painted=cs.backgroundColor!=='rgba(0, 0, 0, 0)'||parseFloat(cs.borderTopWidth)>0||parseFloat(cs.borderBottomWidth)>0||cs.boxShadow!=='none';
   if(!leaf&&!painted)return;if(n.tagName.toLowerCase()==='svg'&&!n.querySelector('*'))return;t=Math.min(t,x.top);b=Math.max(b,x.bottom)}));return t<1e9?[t,b]:null};
 const low=st.querySelector('.checklow'),ttl=hd.querySelector('.ttl'),lead=hd.querySelector('.lead');
 const tcs=ttl&&getComputedStyle(ttl);const T=ttl&&!ttl.closest('.ed-hidden')&&tcs.display!=='none'&&tcs.visibility!=='hidden'&&op(ttl)>.05&&ttl.getBoundingClientRect().height>0?ttl.getBoundingClientRect():null;
 let L=null,lines=0;
 if(lead&&lead.textContent.trim()&&getComputedStyle(lead).display!=='none'&&op(lead)>.05){const rg=document.createRange();rg.selectNodeContents(lead);const rr=rg.getBoundingClientRect();if(rr.height){L=rr;lines=Math.round(rr.height/(parseFloat(getComputedStyle(lead).lineHeight)||22))}}
 const V=ext([...st.children].filter(c=>c!==low)),C=low?ext([low]):null;
 const titleText=ttl?ttl.textContent.replace(/\s+/g,' ').trim():'';
 return {H:Math.round(P.height),foot:r(document.querySelector('.foot').getBoundingClientRect().top),title:T?[r(T.top),r(T.bottom)]:null,lead:L?[r(L.top),r(L.bottom)]:null,leadLines:lines,
   vis:V?[r(V[0]),r(V[1])]:null,choices:C&&C[1]>C[0]?[r(C[0]),r(C[1])]:null,check:/Check your understanding/.test(titleText),titleText:titleText.slice(0,40),leadText:L?lead.textContent.replace(/\s+/g,' ').trim().slice(0,70):''}}"""

# page geometry, in page px
GEOM = r"""(sel)=>{const q=s=>{const e=[...document.querySelectorAll(s)].find(x=>x.getBoundingClientRect().height>0);if(!e)return null;const b=e.getBoundingClientRect();return {l:b.left,r:b.right,t:b.top,b:b.bottom,w:b.width,h:b.height}};
 const bars=[...document.querySelectorAll(sel.prog)].map(b=>b.parentElement);
 const bar=bars.length?bars[0].parentElement.getBoundingClientRect():null;
 return {pill:q('#lesson-home'),bar:bar&&{l:bar.left,r:bar.right,t:bar.top,b:bar.bottom,h:bar.height},chunks:bars.length,card:q('.phone'),foot:q(sel.foot),vh:innerHeight,vw:innerWidth,docH:document.documentElement.scrollHeight}}"""

FILLS = "(sel)=>[...document.querySelectorAll(sel)].map(b=>Math.round(parseFloat(b.style.width)||0))"

# Watches the glide overlay: when its copies are removed, how far was each visible copy from the closest real
# element of the same size? (0 = exact; a blurry double image at hand-off shows up as >0.)
HANDOFF_JS = r"""(a)=>{window.__end=null;window.__last=null;if(window.__ob)window.__ob.disconnect();
 const isOv=d=>d.style&&d.style.zIndex===a.z&&d.style.position==='fixed';
 window.__ob=new MutationObserver(ms=>{for(const m of ms)for(const n of m.removedNodes)if(isOv(n)&&window.__end===null)window.__end=window.__last});
 window.__ob.observe(document.body,{childList:true});
 function s(){const ov=[...document.body.children].find(isOv);
  if(ov){const ks=[...document.querySelectorAll(a.root)].flatMap(r=>[...r.querySelectorAll('*')]);
   window.__last=[...ov.children].filter(c=>+getComputedStyle(c).opacity>0.5).map(c=>{const r=c.getBoundingClientRect();let best=1e9;ks.forEach(k=>{const q=k.getBoundingClientRect();if(Math.abs(q.width-r.width)<2&&Math.abs(q.height-r.height)<2)best=Math.min(best,Math.abs(q.top-r.top)+Math.abs(q.left-r.left))});return Math.round(best)})}
  if(window.__end===null)requestAnimationFrame(s)}
 requestAnimationFrame(s)}"""

# ---------------------------------------------------------------- lesson adapters
LESSONS = {
    'svd': dict(
        file='svd.html', meas=MEAS_P1, slides=27, nxt='.fr:visible .next', prog='#p1prog b', foot='.cta',
        idx="()=>new Promise(r=>{const w=()=>typeof window.__hashIdx==='function'?r(window.__hashIdx()):setTimeout(w,100);w()})",
        options='.fr:visible .mid [style*="cursor: pointer"]', overlay=dict(z='250', root='.fr:not([style*="none"]) .mid'), settle=3200,
        groups=[[0, 4], [5, 6], [7, 13], [14, 24], [25, 26]],  # progress chunks (0-based slide ranges)
        allow={26: 'playground: tallest visual; does not fit a 667px-tall phone (needs its own layout)'},
    ),
    'svd-2': dict(
        file='svd-2.html', meas=MEAS_P2, slides=25, nxt='#next', prog='#p2prog b', foot='.foot',
        idx="()=>parseInt(location.hash.slice(1),10)-1",
        options='#stage button:visible, #stage .opt:visible', overlay=dict(z='40', root='#head, #stage'), settle=1700,
        groups=None,
        # slides that opt out of the layout rule with fit:false in svd-2.html (hand-placed visuals)
        allow={4: 'fit:false (layer1): matrix placed by hand', 6: 'fit:false (check-l1col)', 13: 'fit:false (hidden-genres)',
               23: 'fit:false (predict-real): 5-line lead, hand-placed visual', 24: 'fit:false (playground)'},
    ),
}

# ---------------------------------------------------------------- server / browser plumbing
def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def serve():
    port = free_port()
    proc = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT / 'public',
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    atexit.register(proc.terminate); time.sleep(0.8); return f'http://127.0.0.1:{port}'

def open_slide(pg, base, L, n):
    pg.goto(f"{base}/{L['file']}#{n}"); pg.reload(); pg.wait_for_timeout(2600)
    pg.add_style_tag(content='.dragme,.hint{animation:none!important}')

# ---------------------------------------------------------------- rules
def rules(m, vh):
    """Return [(name, value, ok, want)] for one measured slide."""
    out = []
    first = (m['title'] or m['lead'] or [None])[0]
    # a title-less slide starts with the lead's first glyph row, which sits ~2px inside its line box (Part 2 positions the box at 32)
    tol = 1 if m['title'] else 3
    if first is not None: out.append(('text starts at', first, abs(first - 32) <= tol, '32'))
    if m['title'] and m['lead']:
        g = m['lead'][0] - m['title'][1]; out.append(('title to lead', g, abs(g - 12) <= 2, '12'))
    if m['lead']: out.append(('lead lines', m['leadLines'], m['leadLines'] <= (3 if m['check'] else 4), '<=%d' % (3 if m['check'] else 4)))
    text_bot = (m['lead'] or m['title'] or [0, 0])[1]
    v, c = m['vis'], m['choices']
    top = v[0] if v else (c[0] if c else None)
    if top is not None:
        bot = c[1] if c else v[1]
        unit = (v[1] - v[0]) + (24 + (c[1] - c[0]) if v and c else 0) if v else (c[1] - c[0])
        spare = (m['foot'] - 24) - (text_bot + 24) - unit
        want = 24 + max(0, min(24, 0.4 * spare)); g = top - text_bot
        out.append(('text to visual', g, abs(g - want) <= 3, '%d (40/60 rule)' % round(want)))
        if v and c: out.append(('visual to choices', c[0] - v[1], abs(c[0] - v[1] - 24) <= 1, '24'))
        out.append(('visual to footer', m['foot'] - bot, m['foot'] - bot >= 23, '>=24'))
    return out

# ---------------------------------------------------------------- checks
def check_layout(pw, base, name, L, sizes):
    fails = []; allow = L['allow']
    b = pw.chromium.launch()
    for (w, h) in sizes:
        pg = b.new_page(viewport={'width': w, 'height': h}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        for n in range(1, L['slides'] + 1):
            open_slide(pg, base, L, n); m = pg.evaluate(L['meas'])
            if not m: fails.append((n, 'no slide measured')); continue
            bad = [(r[0], r[1], r[3]) for r in rules(m, h) if not r[2]]
            if bad and n in allow and h == 780 or (bad and n in allow and h != 780 and name == 'svd-2'):
                print(f'  {name} {w}x{h} slide {n}: skipped ({allow[n]})'); continue
            if bad and n in allow: print(f'  {name} {w}x{h} slide {n}: known ({allow[n]})'); continue
            for k, v, want in bad: fails.append((f'{w}x{h} slide {n} ({m["titleText"] or m["leadText"]})', f'{k} = {v}, want {want}'))
        if errs: fails.append((f'{w}x{h}', 'page errors: %s' % errs[:2]))
        pg.close()
    b.close(); return fails

def check_header(pw, base, name, L):
    fails = []; b = pw.chromium.launch()
    for (w, h) in ((390, 780), (390, 667), (820, 1180)):
        pg = b.new_page(viewport={'width': w, 'height': h}); open_slide(pg, base, L, 4)
        g = pg.evaluate(GEOM, dict(prog=L['prog'], foot=L['foot'])); tag = f'{w}x{h}'
        pill, bar, card, foot = g['pill'], g['bar'], g['card'], g['foot']
        def chk(label, got, want, tol=1):
            if got is None or abs(got - want) > tol: fails.append((f'{name} {tag}', f'{label} = {got}, want {want}'))
        chk('pill top', pill['t'], 8); chk('pill height', pill['h'], 32)
        chk('bar height', bar['h'], 8); chk('bar centre vs pill centre', (bar['t'] + bar['b']) / 2 - (pill['t'] + pill['b']) / 2, 0)
        chk('gap pill to bar', bar['l'] - pill['r'], 12, 2)
        chk('card top', card['t'], 32 if w < 500 else 48)
        chk('footer height', foot['h'], 80)
        if w < 500:
            chk('pill left', pill['l'], 8); chk('bar right', bar['r'], card['r'], 1)
            want_bottom = h - 32 - 24 if 560 <= h - 56 <= 780 else None
            if want_bottom: chk('card height', card['h'], want_bottom)
            chk('page does not scroll', g['docH'] - h, 0, 0)
        else:
            chk('pill left aligned to card', pill['l'], card['l']); chk('bar right aligned to card', bar['r'], card['r'])
        pg.close()
    b.close(); return fails

def check_walk(pw, base, name, L):
    fails = []; b = pw.chromium.launch(); pg = b.new_page(viewport={'width': 390, 'height': 780}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    # reference: every slide loaded directly
    ref = {}
    for n in range(1, L['slides'] + 1): open_slide(pg, base, L, n); ref[n - 1] = pg.evaluate(L['meas'])
    # click-through
    open_slide(pg, base, L, 1); seen = []; prev_sum = None; copies = 0
    last = L['slides'] - 1
    for _ in range(L['slides'] * 5):
        cur = pg.evaluate(L['idx']); 
        m = pg.evaluate(L['meas']); seen.append(cur)
        if cur in ref and ref[cur] and m:
            for k in ('title', 'lead', 'vis', 'choices'):
                a, r = m[k], ref[cur][k]
                if bool(a) != bool(r) or (a and abs(a[0] - r[0]) > 2): fails.append((f'{name} slide {cur+1} ({m["titleText"] or m["leadText"]})', f'{k} after click-through = {a}, direct load = {r}'))
        fills = pg.evaluate(FILLS, L['prog']); s = sum(fills)
        if L['groups'] and m:  # exact expected fill per chunk
            exp = [0 if cur < a else 100 if cur >= z else round((cur - a + 1) / (z - a + 1) * 100) for a, z in L['groups']]
            if any(abs(x - y) > 1 for x, y in zip(fills, exp)): fails.append((f'{name} slide {cur+1}', f'progress fills {fills}, want {exp}'))
        if prev_sum is not None and cur != seen[-2] and s <= prev_sum: fails.append((f'{name} slide {cur+1}', f'progress bar did not advance ({prev_sum} -> {s})'))
        prev_sum = s
        if cur >= last: break
        pg.evaluate(HANDOFF_JS, dict(z=L['overlay']['z'], root=L['overlay']['root']))
        pg.click(L['nxt']); pg.wait_for_timeout(L['settle'])
        end = pg.evaluate('window.__end')
        if end:
            copies += len(end)
            if max(end) > 1: fails.append((f'{name} slide {cur+1} -> next', f'glide copies end {max(end)}px from the real element: {end}'))
        if pg.evaluate(L['idx']) == cur:
            o = pg.locator(L['options'])
            if o.count(): o.first.click(); pg.wait_for_timeout(900)
    else:
        fails.append((name, 'click-through did not reach the last slide'))
    if copies < 10: fails.append((name, f'only {copies} glide copies were checked (expected many more); the hand-off check may not be running'))
    if errs: fails.append((name, 'page errors: %s' % errs[:2]))
    print(f'  {name}: walked {len(set(seen))} slides, checked {copies} glide copies')
    b.close(); return fails


# ---------------------------------------------------------------- kit lessons (public/*.html that load lesson-kit.js)
KIT_SIZES = [(390, 667), (360, 640), (820, 1180), (390, 780)]

def kit_lessons():
    out = {}
    for f in sorted((ROOT / 'public').glob('*.html')):
        txt = f.read_text(encoding='utf-8', errors='ignore')
        if 'lesson-kit.js' in txt and 'LessonKit.create' in txt: out[f.stem] = f.name
    return out

# Known, accepted violations in kit lessons: (lesson, slide id, viewport, rule text) -> reason.
KIT_ALLOW = {
    ('linear-transformations', 'point-32', '360x640', 'lead lines'): 'original wording kept; runs to 5 lines on 360px phones (accepted)',
    ('linear-transformations', 'point-32', '360x640', 'visual clearance above the footer'): 'follows from the 5-line lead above',
    ('linear-transformations', 'grid-before', '360x640', 'lead lines'): 'original wording kept; runs to 5 lines on 360px phones (same case as point-32)',
    ('linear-transformations', 'grid-after', '360x640', 'lead lines'): 'original wording kept; runs to 5 lines on 360px phones (same case as point-32)',
}

KIT_READY = 'window.LessonKit && LessonKit.current && LessonKit.current.state.settled > 0'

def kit_open(pg, url):
    pg.goto(url); pg.reload(); pg.wait_for_function(KIT_READY, timeout=15000)

def check_kit(pw, base, name, file):
    fails, free, handoffs = [], None, 0
    b = pw.chromium.launch()
    for (w, h) in KIT_SIZES:
        tag = f'{w}x{h}'
        pg = b.new_page(viewport={'width': w, 'height': h}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and not m.text.startswith('[lesson-kit]') else None)
        try:
            kit_open(pg, f'{base}/{file}?dev#1')
        except Exception as e:
            fails.append((f'{name} {tag}', f'kit did not start: {errs[:2] or e}')); pg.close(); continue
        fade = pg.evaluate('LessonKit.TOKENS.motion.fade'); n = pg.evaluate('LessonKit.current.report.slides')
        # click-through: every tab, every check, every slide
        for _ in range(n * 3):
            st = pg.evaluate('LessonKit.current.state')
            if st['kind'] == 'tabs':
                tabs = pg.locator('.lk-tab'); k = tabs.count()
                for j in list(range(1, k)) + [0]: tabs.nth(j).click(); pg.wait_for_timeout(fade + 150)
            if st['kind'] == 'check' and not st['answered']:
                pg.locator('.lk-choice').first.click(); pg.wait_for_timeout(fade + 150)
            if st['cur'] >= n - 1: break
            s0 = st['settled']; pg.click('.lk-next')
            try: pg.wait_for_function(f'LessonKit.current.state.settled > {s0} && !LessonKit.current.state.busy', timeout=10000)
            except Exception: fails.append((f'{name} {tag} slide {st["cur"] + 1}', 'Next did not lead to a settled slide')); break
        else:
            fails.append((f'{name} {tag}', 'click-through did not reach the last slide'))
        rep = pg.evaluate('LessonKit.current.report'); free = rep['free']; handoffs += rep['handoffs']
        nav = {x['slide']: x for x in rep['settles'] if x['via'] == 'nav'}
        viol = list(rep['violations'])
        # direct loads: each slide must land exactly where the click-through put it
        for k in range(1, n + 1):
            kit_open(pg, f'{base}/{file}?dev#{k}'); pg.wait_for_timeout(100)
            r = pg.evaluate('LessonKit.current.report'); viol += r['violations']
            load = next((x for x in r['settles'] if x['via'] == 'load' and x['slide'] == k), None)
            if k in nav and load:
                for key in ('unitTop', 'textBot'):
                    a, c = nav[k][key], load[key]
                    if (a is None) != (c is None) or (a is not None and abs(a - c) > 1):
                        fails.append((f'{name} {tag} slide {k}', f'{key} after click-through = {a}, direct load = {c}'))
        for v in viol:
            why = next((r for (les, sid, size, rule), r in KIT_ALLOW.items()
                        if les == name and sid == v['id'] and size == v['size'] and rule in v['rule']), None)
            if why: print(f'  {name} {v["size"]} slide {v["slide"]} ({v["id"]}): known ({why})'); continue
            fails.append((f'{name} {v["size"]} slide {v["slide"]}' + (f' ({v["id"]})' if v['id'] else ''), f'{v["rule"]} = {v["got"]}, want {v["want"]}'))
        if errs: fails.append((f'{name} {tag}', 'page errors: %s' % errs[:2]))
        pg.close()
    b.close()
    print(f'  {name}: {len(KIT_SIZES)} sizes, {handoffs} glide hand-offs checked')
    for f in (free or []):
        print(f'  {name}: free slide {f["slide"]}' + (f' ({f["id"]})' if f['id'] else '') + f': {f["reason"]}')
    return fails

# ---------------------------------------------------------------- main
def main():
    kits = kit_lessons()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('check', choices=['layout', 'header', 'walk', 'kit', 'all'])
    ap.add_argument('--lesson', choices=list(LESSONS) + list(kits) + ['all'], default='all')
    a = ap.parse_args(); base = serve()
    pick = lambda pool: list(pool) if a.lesson == 'all' else [n for n in pool if n == a.lesson]
    names = pick(LESSONS) if a.check != 'kit' else []
    kit_names = pick(kits) if a.check in ('kit', 'all') else []
    if a.check in ('layout', 'header', 'walk') and a.lesson in kits:
        ap.error(f'{a.lesson} is a kit lesson; run the "kit" check (or "all") for it')
    allf = []
    with sync_playwright() as pw:
        for nm in names:
            L = LESSONS[nm]; print(f'== {nm}')
            if a.check in ('layout', 'all'): f = check_layout(pw, base, nm, L, [(390, 780), (390, 667)]); print(f'  layout: {len(f)} problem(s)'); allf += f
            if a.check in ('header', 'all'): f = check_header(pw, base, nm, L); print(f'  header: {len(f)} problem(s)'); allf += f
            if a.check in ('walk', 'all'): f = check_walk(pw, base, nm, L); print(f'  walk: {len(f)} problem(s)'); allf += f
        for nm in kit_names:
            print(f'== {nm} (lesson kit)'); f = check_kit(pw, base, nm, kits[nm]); print(f'  kit: {len(f)} problem(s)'); allf += f
    for where, what in allf: print('FAIL', where, '-', what)
    print('PASS' if not allf else f'{len(allf)} problem(s)'); sys.exit(1 if allf else 0)

if __name__ == '__main__': main()
