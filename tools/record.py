"""Capture real game frames in Chromium. The recording driver only controls
the animation clock, camera and UI inputs. No inventory or save is injected.
Requires Python Playwright, Chromium and ffmpeg. Run tools/movie.sh to encode.
"""
from pathlib import Path
import os,sys,time,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/fleet-frames'
OUT.mkdir(parents=True,exist_ok=True)
FPS=16
# Global start time, duration, save slot
cuts=[(0,5,'sandbox'),(5,5,'sandbox'),(10,14,'sandbox'),(24,4,'sandbox')]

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
    if i==0:
        click('#light');click('[data-group="2"]')
    if i==1:
        click('#exchange')
        p.wait_for_function("document.querySelector('#estimate3') && !document.querySelector('#estimate3').textContent.includes('推算')",polling=60)
    if i==2:
        click('#fleet')
    if i==3:
        click('#speed');click('#light');click('#light')
    before=time.time()
    for n in range(duration*FPS):
        t=n/FPS
        if i==0:
            pan([106.3,93.6,.85],[107,93.25,1.88],t/5)
        if i==1:
            if n==47:click('#quote3')
            if n==75:click('#sign')
        if i==2:
            if n==24:click('[data-destination="1"]')
            if n==50:click('#embark')
            if n==76:
                click('#sail');click('#speed');click('#speed')
            if n==202:click('#unload')
            if n==214:assert '1 / 18' in p.locator('.seaHead').inner_text()
        if i==3:
            pan([106.7,99.3,1.56],[104.7,97.5,.73],t/4)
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
