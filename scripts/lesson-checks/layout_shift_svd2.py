# Layout-shift check for the SVD part 2 lesson, after Emil Kowalski's /fix-layout-shift method:
# load every slide cold with 4x CPU throttling at phone and desktop sizes, sample where the title, lead,
# visual and choices sit every 40ms, and flag anything that moves after it first becomes visible.
# Then resize each slide between sizes and check the layout matches a fresh load at the new size.
import asyncio, json, sys
from playwright.async_api import async_playwright
import os
URL=os.environ.get('LESSON_URL','http://localhost:8790/svd-2.html')  # serve public/ first: cd public && python3 -m http.server 8790
SIZES=[('phone',390,844),('desktop',1440,900)]
PROBE=r"""()=>{
 const ph=document.querySelector('.phone'),P=ph.getBoundingClientRect(),st=document.getElementById('stage'),hd=document.getElementById('head');
 const vis=n=>{let a=n,o=1;while(a&&a!==document.body){o*=+getComputedStyle(a).opacity;a=a.parentElement}return o};
 const box=(nodes)=>{let t=1e9,b=-1e9,op=0;nodes.forEach(r=>[r,...r.querySelectorAll('*')].forEach(n=>{const cs=getComputedStyle(n);if(cs.display==='none'||cs.visibility==='hidden')return;const x=n.getBoundingClientRect();if(x.width<1||x.height<1)return;if(n.children.length&&!(n instanceof SVGElement)&&cs.backgroundColor==='rgba(0, 0, 0, 0)'&&parseFloat(cs.borderTopWidth)===0)return;const o=vis(n);if(o<.05)return;op=Math.max(op,o);t=Math.min(t,x.top);b=Math.max(b,x.bottom)}));return t<1e9?{t:Math.round(t-P.top),b:Math.round(b-P.top),o:+op.toFixed(2)}:null};
 const low=st.querySelector('.checklow');
 const ttl=hd.querySelector('.ttl'),lead=hd.querySelector('.lead');
 const one=n=>{if(!n)return null;const x=n.getBoundingClientRect();if(x.height<1)return null;return {t:Math.round(x.top-P.top),b:Math.round(x.bottom-P.top),o:+vis(n).toFixed(2)}};
 return {title:one(ttl),lead:lead&&lead.textContent.trim()?one(lead):null,visual:box([...st.children].filter(c=>c!==low&&!c.classList.contains('midlabel'))),choices:low?box([low]):null,foot:one(document.querySelector('.foot')),H:Math.round(P.height)};
}"""
async def load(pg,n,cdp):
    await pg.goto(f'{URL}#{n}',wait_until='commit'); await pg.reload(wait_until='commit')
    samples=[]
    for _ in range(75):  # 3s
        try: samples.append(await pg.evaluate(PROBE))
        except Exception: pass
        await pg.wait_for_timeout(40)
    return samples
def moves(samples):
    out={}
    for k in ('title','lead','visual','choices','foot'):
        seen=None; mx=0; where=None
        for s in samples:
            v=s.get(k) if s else None
            if not v or v['o']<0.5: continue
            if seen is None: seen=v; continue
            d=max(abs(v['t']-seen['t']),abs(v['b']-seen['b']))
            if d>mx: mx=d; where=(seen['t'],v['t'])
        if mx>2: out[k]={'px':mx,'from_to_top':where}
    return out
async def main():
    rep={'load':[],'resize':[]}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        pg=await b.new_page(viewport={'width':390,'height':844}); cdp=await pg.context.new_cdp_session(pg)
        await cdp.send('Emulation.setCPUThrottlingRate',{'rate':4})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        total=await pg.evaluate("document.querySelectorAll('#bar .sl').length")
        fresh={}
        for name,w,h in SIZES:
            await pg.set_viewport_size({'width':w,'height':h})
            for n in range(1,total+1):
                s=await load(pg,n,cdp); m=moves(s); fresh[(name,n)]=s[-1]
                if m: rep['load'].append({'slide':n,'size':name,'moved':m})
        # resize: settle at one size, switch to the other, compare against a fresh load at that size
        for (a,wa,ha),(bb,wb,hb) in ((SIZES[0],SIZES[1]),(SIZES[1],SIZES[0])):
            for n in range(1,total+1):
                await pg.set_viewport_size({'width':wa,'height':ha}); await pg.goto(f'{URL}#{n}'); await pg.reload(); await pg.wait_for_timeout(2500)
                await pg.set_viewport_size({'width':wb,'height':hb}); await pg.wait_for_timeout(700)
                got=await pg.evaluate(PROBE); ref=fresh[(bb,n)]; diff={}
                for k in ('title','lead','visual','choices'):
                    if got.get(k) and ref.get(k):
                        d=got[k]['t']-ref[k]['t']
                        if abs(d)>2: diff[k]=d
                if diff: rep['resize'].append({'slide':n,'from':a,'to':bb,'off_by_px':diff})
        rep['errors']=errs; rep['slides']=total
        await b.close()
    json.dump(rep,open('layout_shift_report.json','w'),indent=1)
    print(json.dumps(rep,indent=1))
asyncio.run(main())
