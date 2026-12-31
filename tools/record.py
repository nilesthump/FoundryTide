"""Capture real game frames in Chromium. The recording driver only controls
the animation clock, camera and UI inputs. No inventory or save is injected.
Requires Python Playwright, Chromium and ffmpeg. Run tools/movie.sh to encode.
"""
from pathlib import Path
import os,sys,time,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/trade-frames'
OUT.mkdir(parents=True,exist_ok=True)
FPS=16
# Global start time, duration, save slot
cuts=[(0,4,'sandbox'),(4,6,'campaign'),(10,6,'campaign'),(16,4,'sandbox'),(20,4,'sandbox')]

def film(browser,i):
    start,duration,mode=cuts[i]
    ctx=browser.new_context(viewport={'width':1280,'height':720},device_scale_factor=1)
    ctx.set_offline(True)
    p=ctx.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""window.requestAnimationFrame=f=>{window.nextPaint=f;return 1}""")
    p.goto((ROOT/'web/index.html').as_uri()+'?mode='+mode)
    p.evaluate("""()=>{
      const draw=World.prototype.draw
      World.prototype.draw=function(...args){window.cameraRig=this;draw.apply(this,args)}
      window.tm=performance.now()
      window.step=()=>nextPaint(tm+=62.5)
      step()
    }""")
    def click(sel):
        p.evaluate("s=>{let el=document.querySelector(s);if(!el||!el.offsetWidth||el.disabled)throw Error(s);el.click()}",sel)
    def pan(a,b,f):
        v=(1-math.cos(math.pi*min(1,max(f,0))))/2
        p.evaluate("([x,z,zoom])=>cameraRig.focus({x,z},zoom)",[x+(y-x)*v for x,y in zip(a,b)])
    if mode=='sandbox':click('#speed')
    if i==1:
        click('#exchange')
        p.wait_for_function("document.querySelector('#estimate0.enough')",polling=50)
    if i==2:
        click('#exchange');click('#quote0');click('#sign')
        click('#speed');click('#speed')
    if i==3:
        click('#routes')
    if i==4:
        click('#light');click('#atlas');click('[data-port="11"]');click('[data-group="2"]')
    before=time.time()
    for n in range(duration*FPS):
        t=n/FPS
        if i==0:
            pan([9,53,.59],[7.1,55.1,1.2],t/4)
        if i==1:
            if n==53:click('#quote0')
            if n==82:click('#sign')
        if i==2:
            if n==5:click('#pin')
            pan([11,11.5,1],[11.3,10.1,1.25],t/4)
            if n==74:click('#exchange')
            if n==87:assert '如期交付' in p.locator('.conclusion').inner_text(timeout=2000)
        if i==3:
            if n==10:click('[data-endpoint]:nth-of-type(2)' if p.locator('[data-endpoint]:nth-of-type(2)').count() else '[data-endpoint]')
            if n==24:click('#trace')
            if n==49:click('[data-trace-dir="down"]')
        if i==4:
            pan([107,99,.85],[106.6,99,1.56],t/4)
        p.evaluate("step()")
        assert not errors,errors
        index=start*FPS+n
        p.screenshot(type='jpeg',quality=94,path=str(OUT/f'{index:05d}.jpg'))
        if n%32==0:print(i,n,round(time.time()-before,1),p.locator('#number').inner_text(),flush=True)
    ctx.close()
    print('PASS CUT',i,flush=True)

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,args=['--disable-dev-shm-usage','--disable-webgl'])
        for i in (list(map(int,sys.argv[1:])) or range(len(cuts))): film(browser,i)
        browser.close()
