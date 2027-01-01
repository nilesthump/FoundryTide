"""Offline UI acceptance of workshop 2.1 using game input and a controlled frame clock."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build'/'desk'
OUT.mkdir(exist_ok=True,parents=True)
url=(ROOT/'web'/'index.html').as_uri()+'?mode=campaign'
cases=[(1280,720),(390,844),(844,390),(320,640)]
gpu=os.environ.get('FT_GPU')=='1'
def test(browser,w,h):
    name=str(w)+('-gl' if gpu else '')
    ctx=browser.new_context(viewport=dict(width=w,height=h),is_mobile=w<1000,has_touch=w<1000)
    ctx.set_offline(True)
    p=ctx.new_page()
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
    p.add_init_script('window.requestAnimationFrame=fn=>{window.nextPaint=fn;return 1}')
    def load():
        p.goto(url)
        p.evaluate('window.tm=performance.now();window.step=(ms=200)=>nextPaint(tm+=ms);step()')
    def snap(key):
        p.screenshot(path=OUT/(name+'-'+key+'.png'))
    def tap(id):
        data=p.evaluate("""id=>{
          const el=document.getElementById(id)
          if(!el||el.disabled||!el.offsetWidth)throw Error('missing '+id)
          el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
          const r=el.getBoundingClientRect()
          const x=r.x+r.width/2, y=r.y+r.height/2, hit=document.elementFromPoint(x,y)
          if(!el.contains(hit))throw Error(id+' obstructed by '+hit?.id+' '+[x,y])
          return [x,y]
        }""",id)
        if w<1000:p.touchscreen.tap(*data)
        else:p.mouse.click(*data)
        p.evaluate('step()')
    def check(expr):
        assert p.evaluate(expr),(name,expr,p.locator('body').inner_text()[:500],errors)
    try:
        load()
        check("!document.querySelector('#coach').hidden")
        if h<=650 and w<h:
            tap('menu');tap('prefs');tap('guidePage')
        else:tap('learn')
        tap('jumpAdvice')
        if w<=780:
            tap('menu');tap('prefs');tap('switchLight');tap('switchLight');tap('prefsBack')
        else:tap('light');tap('light')
        snap('night')
        tap('exchange')
        p.wait_for_function("document.querySelectorAll('.estimate.enough').length===1",polling=50)
        check("document.querySelector('#estimate1').textContent.includes('铁锭')")
        check("document.querySelector('#veil').scrollWidth<=innerWidth")
        snap('terms');tap('quote0');tap('sign')
        check("document.querySelector('#exchange').classList.contains('running')")
        tap('exchange');p.evaluate('step(22000)')
        check("document.querySelector('.conclusion.paid').innerText.includes('如期交付')")
        snap('receipt')
        tap('policies');tap('policy0');tap('buyPolicy')
        check("document.querySelector('#policy0').innerText==='停用'")
        tap('toTrade');tap('quote1');tap('sign');tap('exchange')
        tap('breakContract');tap('forfeit')
        check("document.querySelector('.conclusion').innerText.includes('已解约')")
        check("ftBack() && document.querySelector('#veil').hidden")
        tap('menu');tap('prefs');tap('eco');tap('tutorial');tap('prefsBack')
        load()
        check("document.querySelector('#coach').hidden && JSON.parse(localStorage.getItem('foundrytide.display.2')).eco")
        tap('exchange');check("document.querySelector('.conclusion').innerText.includes('已解约')")
        check('ftBack()')
        p.evaluate("localStorage.setItem('foundrytide.v1','?');localStorage.setItem('foundrytide.v1.backup','!')")
        load()
        tap('saveAlert');tap('original')
        check("document.querySelector('#broken').value==='?' && document.querySelector('#brokenBackup').value==='!'")
        check('ftBack()')
        tap('saveAlert');tap('discard');tap('force')
        check("document.querySelector('#saveAlert').hidden && JSON.parse(localStorage.getItem('foundrytide.v1')).version===6")
        assert not errors,errors
        print('PASS',name,'contract, settlement, policy, cancel, lighting, preferences, Back, recovery',flush=True)
    except Exception:
        snap('error')
        print('ERROR',name,errors,flush=True)
        raise
    finally:
        ctx.close()

with sync_playwright() as pw:
    args=['--disable-dev-shm-usage']+(['--enable-unsafe-swiftshader','--use-angle=swiftshader'] if gpu else ['--disable-webgl'])
    b=pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,args=args)
    for w,h in cases:
        if int(os.environ.get('FT_WIDTH',w))==w:test(b,w,h)
    b.close()
