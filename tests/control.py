"""Test keyboard and pointer control of automatic dispatch without injecting game state."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'build/control'
out.mkdir(exist_ok=True,parents=True)
url=(root/'web/index.html').as_uri()
def test(b,w,h):
    ctx=b.new_context(viewport=dict(width=w,height=h),is_mobile=w<1000,has_touch=w<1000,device_scale_factor=1)
    ctx.set_offline(True)
    p=ctx.new_page()
    p.set_default_timeout(30000 if os.getenv("FT_GPU")=="1" else 6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:180]) if m.type=='error' else None)
    p.add_init_script("window.requestAnimationFrame=f=>{window.paint=f;return 1}")
    def boot(mode):
        p.goto(url+'?mode='+mode)
        p.evaluate("window.tm=performance.now();window.step=(ms=200)=>paint(tm+=ms);step()")
        assert not errors,errors
    def shot(label):
        p.screenshot(path=out/f'{w}-{label}.png')
    def check(expr):
        assert p.evaluate(expr),(expr,errors,p.locator('body').inner_text()[-360:])
    def click(sel):
        xy=p.evaluate("""selector=>{
          const el=document.querySelector(selector)
          if(!el||el.disabled||!el.offsetWidth)throw Error('missing '+selector+' '+el?.textContent)
          el.scrollIntoView({behavior:'instant',block:'center',inline:'nearest'})
          const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
          const hit=document.elementFromPoint(x,y)
          if(!el.contains(hit))throw Error('blocked '+selector+' by '+hit?.outerHTML?.slice(0,70))
          return [x,y]
        }""",sel)
        if w<1000:p.touchscreen.tap(*xy)
        else:p.mouse.click(*xy)
        p.evaluate('step()')
        assert not errors,errors
    def fits():
        check("document.getElementById('ctrlDesk').scrollWidth<=document.getElementById('ctrlDesk').clientWidth+1 && document.querySelector('#veil article').scrollWidth<=document.querySelector('#veil article').clientWidth+1")
    try:
        boot('sandbox')
        p.keyboard.press('j')
        check("document.querySelector('#manualVoyage')!==null")
        click('#manualVoyage')
        click('[data-destination="1"]');click('#embark');click('#sail')
        p.evaluate('step(31000)')
        click('#unload');click('#control')
        fits();shot('planner')
        click('[data-mode23="2"]')
        for sel,value in [('#ctrlReserve','5000'),('#ctrlMin','-1')]:
            p.locator(sel).fill(value)
        check("document.querySelector('#ctrlApply').disabled")
        p.locator('#ctrlMin').fill('0')
        click('[data-route="5"]');click('[data-route="5"]')
        click('#ctrlPreview')
        check("document.querySelector('#trialPreview').innerText.includes('试算全队')")
        shot('forecast')
        click('[data-view="1"]')
        fits();shot('races')
        click('#race0')
        click('[data-view="0"]')
        click('[data-mode23="2"]')
        p.locator('#ctrlReserve').fill('5000')
        click('#ctrlApply')
        p.evaluate('step(6500)')
        check("document.querySelector('#ctrlPlan').innerText.includes('灯塔湾')")
        click('#controlBack')
        check("document.querySelector('#ctrlCurrent')!==null")
        click('#close');click('#pause')
        boot('sandbox')
        click('#fleet');click('#control')
        check("document.querySelector('#ctrlReserve').value==='5000' && document.querySelector('#ctrlStatus').innerText.includes('已暂停')")
        click('#close');click('#pause');p.evaluate('step(25000)')
        p.keyboard.press('j');click('[data-view="1"]')
        check("document.querySelector('#ctrlStatus').innerText.includes('3/27') && document.querySelector('.raceInfo').innerText.includes('完成')")
        shot('won')
        p.evaluate('step(600000)')
        click('[data-view="2"]')
        fits();shot('ledger')
        check("document.querySelectorAll('.logRow').length>=6")
        click('[data-view="0"]');click('#ctrlStop');click('#controlBack')
        check("document.querySelector('#ctrlCurrent')===null")
        assert not errors,errors
        print('PASS',w,h,'dispatch, challenge, profit ledger, pause/reload, manual takeover',flush=True)
    except Exception:
        shot('error');print(w,errors,flush=True)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    args=['--disable-dev-shm-usage']
    args+=(['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if os.getenv('FT_GPU')=='1' else ['--disable-webgl'])
    b=pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,args=args)
    for w,h in [(1280,720),(390,844),(844,390),(320,640)]:
        if os.environ.get('FT_WIDTH') in (None,str(w)):test(b,w,h)
    b.close()
