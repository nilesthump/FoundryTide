"""Pilot cargo shortages into actual machines with real mouse and touch input."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
out=root/'build/supply'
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
        check("['#veil article','#supDesk'].every(k=>{const e=document.querySelector(k);return e&&e.scrollWidth<=e.clientWidth+1})")
    try:
        boot('campaign')
        click('#fleet');click('#control');click('#ctrlSupply');fits()
        click('#supBack');click('#manualVoyage');click('[data-supply="ore"]')
        fits();shot('ore')
        check("document.querySelector('.supDemand').textContent.includes('缺 ')")
        p.evaluate('step(20000)')
        # Timed production changes live stock. It must not replace an open snapshot.
        check("document.querySelector('.supDemand').textContent.includes('缺 ')")
        click('#supRefresh')
        check("document.querySelector('.supDemand').textContent.includes('已齐')")
        click('#supHub')
        check("document.querySelector('#inspector h2').innerText==='出货仓'")
        click('#inspector .dismiss');click('#fleet');click('[data-destination="5"]');click('[data-supply="navigator"]')
        fits();shot('unbuilt')
        check("document.querySelector('.supEmpty').innerText.includes('暂无航海仪产线')")
        click('#supBuild')
        check("document.querySelector('#construct').disabled")
        click('#close');click('#slot')
        click('#fleet');click('[data-destination="5"]')
        shot('manifest')
        click('[data-supply="navigator"]')
        fits();shot('navigation')
        check("document.querySelector('.supSource').innerText.includes('导航装配台')")
        click('[data-sup-item="engine"]')
        check("document.querySelectorAll('[data-sup-site]').length>1")
        click('[data-sup-site="1"]');fits()
        check("document.querySelector('.supSource').innerText.includes('生产占用')")
        click('#supFault')
        check("document.querySelector('#inspector h2').innerText==='造船坞'")
        shot('consumer')
        click('#inspector .dismiss')
        click('#fleet');click('[data-supply="navigator"]');click('#supTrace')
        check("document.querySelector('#heading').innerText.includes('产线追踪')")
        click('#close');click('#fleet');click('[data-supply="navigator"]');click('#supDown')
        check("document.querySelector('[data-trace-dir=down]').getAttribute('aria-pressed')==='true'")
        click('#close');click('#fleet');click('[data-supply="navigator"]');click('#supLocate')
        check("document.querySelector('#inspector h2').innerText==='导航装配台'")
        shot('locate')
        # Break the line with the same actions as a player and detect the edit.
        click('#spin');click('#inspector .dismiss')
        click('#fleet');click('[data-supply="navigator"]')
        check("document.querySelector('.supSource').innerText.includes('断线')")
        fits();shot('broken')
        click('#supConflict')
        check("document.querySelector('#inspector h2').innerText==='导航装配台'")
        click('#inspector .dismiss')
        click('#fleet');click('#yard');click('[data-supply="gear"]')
        fits()
        check("document.querySelector('#supBack').innerText.includes('船坞')")
        click('#supBack');click('#returnFleet')
        click('[data-destination="1"]');click('#embark');click('#sail')
        p.evaluate('step(32000)')
        click('#unload');click('#control');click('[data-mode23="2"]')
        p.locator('#ctrlReserve').fill('1234')
        click('#ctrlSupply')
        fits();shot('planner')
        click('[data-sup-port="0"]');click('#supNext')
        fits();shot('ore-page')
        click('#supPrev');click('#supMore summary');click('#supMore [data-sup-item="salt"]')
        check("document.querySelector('.supSource').innerText.includes('结晶塔')")
        click('#supBack')
        check("document.querySelector('#ctrlReserve').value==='1234' && document.querySelector('[data-mode23=\"2\"]').getAttribute('aria-pressed')==='true'")
        click('#ctrlApply');click('#ctrlSupply');fits();click('#supBack')
        check("!!document.querySelector('#ctrlStop')")
        assert not errors,errors
        print('PASS',w,h,'cargo, stock, plants, trace, broken route, refits, planner, draft',flush=True)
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
