"""Offline fleet, floating rates, refits, navigation assembly and fourth contract."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'build/fleet'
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
    try:
        boot('campaign')
        shot('start')
        click('#fleet')
        check("document.querySelector('#embark').disabled")
        p.evaluate("step(16000)")
        click('#embark');click('#sail')
        p.evaluate('step(9500)')
        shot('sailing')
        check("document.querySelector('#unload').disabled")
        p.evaluate('step(10000)')
        click('#unload')
        check("document.querySelector('.seaHead').innerText.includes('1 / 18')")
        click('#close');click('#slot')
        shot('sandbox')
        click('#fleet')
        shot('chart')
        check("document.querySelector('#veil article').scrollWidth<=document.querySelector('#veil article').clientWidth+1")
        click('[data-destination="1"]');click('#embark');click('#sail')
        p.evaluate("step(36000)")
        click('#unload');click('#yard');click('[data-refit="0"]');click('#commission');click('#returnFleet')
        click('[data-load="2"]');click('[data-destination="5"]');p.evaluate("step(125000)")
        click('#embark');click('#sail')
        click('#close');click('#pause')
        boot('sandbox')
        click('#fleet')
        check("document.querySelector('#eta').innerText.includes('已暂停')")
        click('#close');click('#pause')
        p.evaluate('step(135000)')
        click('#fleet');click('#unload');click('#yard')
        click('[data-refit="1"]');click('#commission');click('#returnFleet')
        check("document.querySelectorAll('[data-boat]').length===2")
        click('#seaBook');shot('passport');click('#logBack')
        click('[data-destination="5"]');click('#findCargo')
        shot('navigator')
        click('#exchange')
        p.wait_for_function("document.querySelector('#estimate3') && !document.querySelector('#estimate3').textContent.includes('推算')",polling=100)
        shot('board')
        click('#quote3');click('#sign')
        p.evaluate('step(75000)');click('#exchange')
        check("document.querySelector('.conclusion.paid').textContent.includes('如期交付')")
        assert not errors,errors
        print('PASS',w,h,'fleet, launch, cargo, refit, restart, 2 ships, wayfinding, navigation order',flush=True)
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
