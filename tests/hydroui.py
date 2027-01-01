"""Water management with real clicks/touch and a manual frame clock. No edits to the save."""
from pathlib import Path
import os

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/hydro'
OUT.mkdir(exist_ok=True,parents=True)
URL=(ROOT/'web/index.html').as_uri()
GPU=os.environ.get('FT_GPU')=='1'

def check_water(browser,w,h):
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
    def save():
        return p.evaluate("JSON.parse(localStorage.getItem('foundrytide.empire.v2')).state")
    def tile(x,z):
        xy=p.evaluate('''([x,z])=>{
            const pt=rig.screen(x,z,0)
            if(document.elementFromPoint(pt.x,pt.y)?.id!=='view')throw Error('not in view '+x+','+z)
            return [pt.x,pt.y]
        }''',[x,z])
        tap(*xy)
    try:
        boot('campaign');click('#hydro');fits()
        check("waterResearch.innerText.includes('条件') && !document.getElementById('waterStart')")
        click('#waterResearch')
        check("document.querySelector('[data-tech=hydro]').disabled")
        click('#close');click('#slot')
        check("document.querySelector('[data-group=\"4\"]').innerText==='水务'")
        click('#hydro');fits();shot('water')
        check("waterNet.options.length===1 && waterKw.innerText==='48'")
        click('#waterLocate');shot('demo')
        check("document.querySelector('[data-group=\"4\"]').classList.contains('chosen')")
        click('#hydro');click('#waterPipe');shot('inspect')
        check("level.innerText.includes('117,14') && !document.getElementById('spin') && upgrade.hidden")
        click('#scrap');click('#hydro');fits();shot('dry')
        check("waterNet.options.length===2 && waterKw.innerText==='0' && waterNote.innerText.includes('停机')")
        click('#waterPredict')
        check("waterPrediction.innerText.includes('未达标')")
        click('#waterStart');step(50000)
        check("waterStart.innerText.includes('试车') && !document.getElementById('waterClaim')")
        click('#close');click('#pause');click('#hydro')
        before=save()
        click('#waterBuild')
        after=save()
        assert after['coins']==before['coins']-8 and len(after['machines'])==len(before['machines'])+1
        p.keyboard.press('w');step()
        check("!veil.hidden && waterKw.innerText==='48' && waterNet.options.length===1")
        click('#waterPredict')
        check("waterPrediction.innerText.includes('预计达标')")
        assert save()==after
        click('#waterResume');click('#waterStart')
        step(11000);shot('running')
        click('#close');click('#pause')
        before=save()
        boot('sandbox');click('#hydro')
        assert save()==before
        check("waterPhase.innerText.includes('暂停')")
        click('#waterResume');step(35000)
        check("waterPhase.innerText.includes('达标') && hydro.classList.contains('due')")
        shot('won');click('#waterClaim')
        assert save()['hydro']['stage']==1
        check("waterGuild.innerText.includes('盐业联采') && !document.querySelector('#waterClaim')")
        click('#close');click('#exchange')
        check("quote4.closest('section').innerText.includes('盐业联采')")
        click('#quote4');check("content.innerText.includes('海盐晶')")
        click('#close');click('#hydro')
        click('[data-wet="115,14"]');click('#upgrade');click('#viewWater')
        check("document.querySelector('.waterFlow').innerText.includes('10')")
        click('[data-wet="118,12"]');click('#upgrade');click('#viewWater')
        click('#waterPredict')
        check("waterPrediction.innerText.includes('预计达标')")
        click('#waterStart');step(60000);click('#waterClaim')
        assert save()['hydro']['stage']==2
        click('[data-wet="118,15"]');click('#trace')
        check("content.innerText.includes('原油') && !content.innerText.includes('出口未连接')")
        click('#traceWater');check("waterInspect.innerText.includes('电站')")
        click('#waterPipe');click('#scrap');click('#hydro');click('#waterLine')
        tile(116,14);tile(118,14);click('#approvePlan')
        click('#hydro');check("waterNet.options.length===1 && waterBuild.disabled")
        assert not errors,errors
        print('PASS',w,h,'locked research, demo, dry run, timeout, repair, clock, persistence, claim, salt contract, upgrades, pipe tool',flush=True)
    except Exception:
        shot('hydro-error')
        print(w,errors,p.locator('body').inner_text()[-500:],flush=True)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    args=['--disable-dev-shm-usage']+(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if GPU else ['--disable-webgl'])
    b=pw.chromium.launch(executable_path=os.getenv('FT_CHROMIUM') or None,args=args)
    for w,h in [(1280,720),(390,844),(844,390),(320,640)]:
        if os.environ.get('FT_WIDTH') in (None,str(w)):check_water(b,w,h)
    b.close()
