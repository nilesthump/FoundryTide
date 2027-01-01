"""Repair the running factory through mouse/touch input. The camera only projects world points."""
from pathlib import Path
import os

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/drillui'
OUT.mkdir(exist_ok=True,parents=True)
URL=(ROOT/'web/index.html').as_uri()
GPU=os.environ.get('FT_GPU')=='1'

def check_drill(browser,w,h):
    mobile=w<1000
    ctx=browser.new_context(viewport=dict(width=w,height=h),has_touch=mobile,is_mobile=mobile)
    ctx.set_offline(True)
    p=ctx.new_page()
    p.set_default_timeout(40000 if GPU else 12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:200]) if m.type=='error' else None)
    p.add_init_script('window.requestAnimationFrame=f=>{window.paint=f;return 1}')
    def boot(slot):
        p.goto(URL+'?mode='+slot)
        p.evaluate('''()=>{
            const draw=World.prototype.draw
            World.prototype.draw=function(...a){window.rig=this;return draw.apply(this,a)}
            window.tm=performance.now();window.step=(ms=200)=>paint(tm+=ms);step()
        }''')
        assert not errors, errors
    def shot(label):
        p.screenshot(path=OUT/(str(w)+('-gl' if GPU else '')+'-'+label+'.png'))
    def check(expr):
        assert p.evaluate(expr),(expr,errors,p.locator('body').inner_text()[-600:])
    def step(ms=200):
        p.evaluate('ms=>step(ms)',ms)
        assert not errors,errors
    def tap(x,y):
        if mobile:p.touchscreen.tap(x,y)
        else:p.mouse.click(x,y)
        step()
    def click(selector):
        xy=p.evaluate('''selector=>{
            const e=document.querySelector(selector)
            if(!e||!e.offsetWidth||e.disabled)throw Error('not available '+selector)
            e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
            const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
            const hit=document.elementFromPoint(x,y)
            if(!e.contains(hit))throw Error(selector+' obscured by '+hit?.outerHTML.slice(0,120))
            return [x,y]
        }''',selector)
        tap(*xy)
    def fits():
        check('document.querySelector("#veil article").scrollWidth<=document.querySelector("#veil article").clientWidth+1')
    def tile(x,z,height=0):
        xy=p.evaluate("""([x,z,h])=>{
            const pt=rig.screen(x,z,h),hit=document.elementFromPoint(pt.x,pt.y)
            if(hit?.id!=='view')throw Error('tile '+[x,z]+' covered by '+hit?.outerHTML.slice(0,120))
            return [pt.x,pt.y]
        }""",[x,z,height])
        tap(*xy)
    def spin(x,z):
        tile(x,z,.44)
        check("detail.innerText.includes('−Z')")
        click('#spin')
        check("detail.innerText.includes('+X')")
        click('#inspector .dismiss')
    def channel(x,z,value):
        tile(x,z,.4);click('#channel')
        click(f'[data-freq="{value}"]')
        check(f"freq.value==='{value}'")
        click('#tune');click('#inspector .dismiss')
    def build(x,z,kind='belt',direction='+X'):
        click('[data-group="4"]' if kind=='pipe' else '[data-group="0"]')
        click(f'[data-mode="{kind}"]')
        if kind=='belt':
            for _ in range(3):
                if direction in p.locator('#rotate').inner_text():break
                click('#rotate')
            assert direction in p.locator('#rotate').inner_text()
        tile(x,z);click('#cancel')
    def stores():
        return p.evaluate("""()=>['foundrytide.v1','foundrytide.empire.v2'].map(k=>
            JSON.parse(localStorage.getItem(k)).state)""")
    def scores():
        return p.evaluate("JSON.parse(localStorage.getItem('foundrytide.drills.v1'))")
    def verify(stars,edits):
        click('#brief');fits()
        check(f"drillNote.innerText.includes('改动 {edits} / {edits} 格')")
        click('#drillCheck');fits()
        check(f"heading.innerText.includes('验收通过') && heading.innerText.includes('{stars}')")
    try:
        # Freeze both real saves through the normal pause and switch controls.
        # Exiting a drill reloads the real slot, including any offline production.
        boot('campaign')
        click('#pause');click('#slot');click('#pause')
        if not mobile:click('#slot')
        original=stores()
        assert all(s['paused'] for s in original)
        assert original[0]['stage']==0 and original[1]['stage']>=36
        click('#menu');click('#training')
        check("document.querySelectorAll('[data-drill]').length===6")
        fits();shot('list')
        click('[data-drill="0"]')
        check("task.classList.contains('training') && badge.innerText.includes('01')")
        click('#suggest')
        check("heading.innerText.includes('产量未达标')")
        click('#drillInspect');fits()
        check("document.querySelector('.supSource').innerText.includes('断线')")
        click('#supBack');click('#drillHint')
        check("content.innerText.includes('导航装配台')")
        fits();shot('hint')
        click('#drillFocus');spin(107,93)
        verify('★★☆',1)
        assert scores()==[2,0,0,0,0,0]
        shot('assisted')
        click('#drillDesk');click('#drillReset')
        for level,edits in enumerate([1,1,1,1,2,3],1):
            check(f"badge.innerText.includes('0{level}')")
            if level==1:spin(107,93)
            elif level==2:build(76,10)
            elif level==3:build(117,14,'pipe')
            elif level==4:channel(39,58,13)
            elif level==5:
                channel(39,99,7);build(43,98,direction='+Z')
            else:
                spin(107,99);build(106,101);channel(103,97,30)
            if level==1:click('#pause')
            verify('★★★',edits)
            shot(f'pass-{level}')
            assert scores()==[3]*level+[0]*(6-level)
            assert stores()==original,'training wrote a real factory'
            click('#drillNext')
        total=18
        check(f"heading.innerText.includes('{total} / 18')")
        fits();shot('scores')
        click('#endDrill')
        check("!task.classList.contains('training') && veil.hidden")
        assert stores()==original,'return changed a paused factory'
        # Check highest stars after the whole page is reloaded, in the same slot.
        boot('sandbox' if mobile else 'campaign')
        click('#menu');click('#training')
        check(f"heading.innerText.includes('{total} / 18')")
        click('#leaveList')
        assert stores()==original and not errors,errors
        print('PASS',w,h,total,'stars, hints, retest, pause, scores reload, both saves isolated',flush=True)
    except Exception:
        shot('error')
        print(w,errors,p.locator('body').inner_text()[-650:],flush=True)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    args=['--disable-dev-shm-usage']+(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if GPU else ['--disable-webgl'])
    b=pw.chromium.launch(executable_path=os.getenv('FT_CHROMIUM') or None,args=args)
    for w,h in [(1280,720),(390,844),(844,390),(320,640)]:
        if os.environ.get('FT_WIDTH') in (None,str(w)):check_drill(b,w,h)
    b.close()
