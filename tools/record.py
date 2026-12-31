"""Capture real game frames in Chromium. The recording driver only controls
the animation clock, camera and UI inputs. No inventory or save is injected.
Requires Python Playwright, Chromium and ffmpeg. Run tools/movie.sh to encode.
"""
from pathlib import Path
import os,sys,time,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/frames'
OUT.mkdir(parents=True,exist_ok=True)
FPS=16
# Global start time, duration, save slot
cuts=[(0,6,'sandbox'),(6,8,'campaign'),(14,10,'sandbox'),(24,6,'sandbox'),(30,9,'sandbox')]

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
    if i!=1: click('#speed')
    if i==3:
        click('#atlas');click('[data-port="5"]');click('#tech')
    if i==4:
        click('#atlas');click('[data-port="11"]');click('[data-group="2"]')
    before=time.time()
    for n in range(duration*FPS):
        t=n/FPS
        if i==0:
            pan([10,53,.43],[7.1,55.1,.99],t/6)
        if i==1:
            if n==13:click('#pin')
            if n==22:click('#speed');click('#speed')
            pan([11,11.5,1],[11.3,10.1,1.32],t/6)
            if n==115 and p.locator('#suggest.ready').count():click('#suggest')
        if i==2:
            if n==0:click('#atlas')
            if n==53:click('[data-port="5"]')
            if n>=53:pan([43,54,.54],[42.9,53.3,1.58],(n-53)/99)
            if n==113:click('[data-group="1"]')
        if i==3:
            if n==44:click('#close');click('#routes')
        if i==4:
            pan([107,99,.85],[106.6,99,1.66],t/8)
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
