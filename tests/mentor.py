"""First voyage, independent milestones and optional raw ore rescue. No injected inventory."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build'/'mentor'
OUT.mkdir(parents=True,exist_ok=True)
URL=(ROOT/'web/index.html').as_uri()+'?mode=campaign'
gpu=os.getenv('FT_GPU')=='1'

def test(browser,w,h):
    ctx=browser.new_context(viewport={'width':w,'height':h},has_touch=w<1000,is_mobile=w<1000)
    ctx.set_offline(True)
    p=ctx.new_page()
    p.set_default_timeout(30000 if gpu else 7000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda e:errors.append(e.text[:200]) if e.type=='error' else None)
    p.add_init_script('window.requestAnimationFrame=f=>{window.paint=f;return 1}')
    def boot():
        p.goto(URL)
        p.evaluate('''()=>{
          const draw=World.prototype.draw
          World.prototype.draw=function(...args){window.rig=this;return draw.apply(this,args)}
          window.tm=performance.now();performance.now=()=>tm;window.step=(ms=200)=>paint(tm+=ms);step()
        }''')
    def shot(name):p.screenshot(path=OUT/(str(w)+('-gl' if gpu else '')+'-'+name+'.png'))
    def check(expr):
        assert p.evaluate(expr),(expr,errors,p.locator('body').inner_text()[-400:])
    def tap(sel):
        xy=p.evaluate('''sel=>{
          const el=document.querySelector(sel)
          if(!el||!el.offsetWidth||el.disabled)throw Error('disabled or hidden '+sel)
          el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"})
          const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y)
          if(!el.contains(hit))throw Error('blocked '+sel+' by '+hit.outerHTML.slice(0,80))
          return [x,y]
        }''',sel)
        if w<1000:p.touchscreen.tap(*xy)
        else:p.mouse.click(*xy)
        p.evaluate('step()')
        assert not errors,errors
    def key(k):
        p.keyboard.press(k)
        p.evaluate('step()')
        assert not errors,errors
    def saved():
        return p.evaluate("JSON.parse(localStorage.getItem('foundrytide.v1')).state")
    try:
        boot()
        check("veil.hidden && !mentorChip.hidden")
        check("mentorChip.getBoundingClientRect().right<=innerWidth && !Array.from(document.querySelectorAll('#families button')).some(b=>{let a=b.getBoundingClientRect(),m=coach.getBoundingClientRect();return a.left<m.right&&a.right>m.left&&a.bottom>m.top&&a.top<m.bottom})")
        shot('entry')
        tap('#mentorChip')
        check("mentorTitle.innerText.includes('断带') && mentorPanel.scrollWidth<=mentorPanel.clientWidth")
        shot('mentor')
        tap('#mentorNext');tap('#pin')
        check("veil.hidden")
        assert len(saved()['machines'])==20
        key('h')
        check("mentorTitle.innerText.includes('铁锭')")
        p.evaluate('step(17500)')
        check("mentorNext.innerText.includes('领取首单')")
        tap('#mentorNext')
        assert saved()['stage']==1
        check("mentorText.innerText.includes('燃料') && mentorText.innerText.includes('净利')")
        shot('freight')
        tap('#mentorNext')
        check("document.querySelector('[data-destination=\"0\"]').getAttribute('aria-pressed')==='true'")
        tap('#embark');tap('#sail');key('Escape')
        key('Space')
        assert saved()['fleet']['spent']['ore']==8
        boot()
        tap('#menu');tap('#mentorMenu')
        check("!mentorPause.hidden && mentorValue.innerText.includes('秒')")
        eta=p.locator('#mentorValue').inner_text()
        p.evaluate("step(20000)")
        assert eta==p.locator('#mentorValue').inner_text()
        shot('pause')
        tap('#mentorResume')
        p.evaluate("step(19000)")
        check("mentorTitle.innerText.includes('已到港')")
        tap('#mentorNext');tap('#unload');tap('#close')
        check("mentorChip.hidden")
        assert saved()['fleet']['visits'][0]==1
        tap('#menu');tap('#mentorMenu')
        check("mentorTitle.innerText.includes('首航达成') && document.querySelectorAll('#mentorPanel li.checked').length===4")
        shot('done')
        tap('#mentorNext')
        check("document.querySelector('#ctrlDesk') && !veil.hidden")
        # Ship before claiming. Refit the ore conveyor while the ship is at sea.
        key('Escape')
        tap('#menu');tap('#new');tap('#reset')
        tap('#pin')
        p.evaluate("step(11800)")
        key('f');tap('#embark');tap('#sail');key('Escape')
        p.evaluate("step(3400)")
        tap('#suggest');tap('#pin');tap('#scrap')
        tap('#pause')
        before=saved()
        key('h')
        check("mentorTitle.innerText.includes('暂停') || !mentorPause.hidden")
        # Voyage in flight correctly takes precedence over missing ore.
        tap('#mentorResume')
        p.evaluate("step(25000)")
        tap('#mentorNext');tap('#unload');key('Escape')
        check("mentorChip.hidden")
        assert len(saved()['machines'])==len(before['machines'])
        # Disconnect the raw ore line before any voyage, using the real camera
        # to project an existing conveyor. No tutorial or production flags injected.
        tap('#menu');tap('#new');tap('#reset');tap('#pin')
        x,y=p.evaluate('''()=>{const p=rig.screen(10,11,.22);return [p.x,p.y]}''')
        if w<1000:p.touchscreen.tap(x,y)
        else:p.mouse.click(x,y)
        p.evaluate('step()')
        tap('#scrap')
        p.evaluate('step(18000)')
        tap('#suggest');tap('#pause')
        before=saved()
        assert before['stage']==1 and before['totals']['ore']<8
        key('h')
        check("mentorTitle.innerText.includes('直售线')")
        tap('#mentorNext')
        shot('supply')
        tap('#stockCancel')
        assert saved()==before
        tap('#mentorNext');tap('#stockBuild')
        after=saved()
        assert after['coins']==before['coins']-54
        assert len(after['machines'])==len(before['machines'])+2
        tap('#pause')
        p.evaluate('step(15000)')
        key('h')
        check("mentorText.innerText.includes('净利')")
        print('PASS',w,h,'pin, claim, quote, ship, cold restart, pause, payment, H/F and touch, early sailing, rescue and cancel',flush=True)
    except Exception:
        shot('error');print(w,errors,flush=True)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    args=['--disable-dev-shm-usage']+(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if gpu else ['--disable-webgl'])
    b=pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,args=args)
    for w,h in [(1280,720),(390,844),(844,390),(320,640)]:
        if os.getenv('FT_WIDTH') in (None,str(w)):test(b,w,h)
    b.close()
