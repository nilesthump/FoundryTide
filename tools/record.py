"""Capture real game frames in Chromium. The recording driver only controls
the animation clock, camera and UI inputs. No inventory or save is injected.
Requires Python Playwright, Chromium and ffmpeg. Run tools/movie.sh to encode.
"""
from pathlib import Path
import os,sys,time,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/dispatch-frames'
OUT.mkdir(parents=True,exist_ok=True)
FPS=16
# Global start time, duration, save slot
cuts=[(0,5,'sandbox'),(5,5,'campaign'),(10,14,'sandbox'),(24,6,'sandbox')]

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
      window.step=(ms=62.5)=>nextPaint(tm+=ms)
      step()
    }""")
    def click(sel):
        p.evaluate("s=>{let el=document.querySelector(s);if(!el||!el.offsetWidth||el.disabled)throw Error(s);el.click()}",sel)
    def pan(a,b,f):
        v=(1-math.cos(math.pi*min(1,max(f,0))))/2
        p.evaluate("([x,z,zoom])=>cameraRig.focus({x,z},zoom)",[x+(y-x)*v for x,y in zip(a,b)])
    if i==0:
        click('#light');click('[data-group="2"]');click('#speed')
    if i==1:
        click('#mentorChip')
    if i>=2:
        # Earn the first seal in the released sandbox. Cut the initial wait.
        click('#fleet');click('[data-destination="1"]');click('#embark');click('#sail')
        p.evaluate('step(31000)')
        click('#unload');click('#control')
    if i==3:
        click('[data-mode23="1"]');click('#ctrlApply')
        p.evaluate("step(3600000)")
        click('[data-view="2"]')
        assert p.locator('.logRow').count()==13
    before=time.time()
    for n in range(duration*FPS):
        t=n/FPS
        if i==0:
            pan([104.7,97.2,.82],[107,99.2,1.37],t/5)
        if i==1:
            if n==35:click('#mentorNext')
            if n==45:click('#pin')
        if i==2:
            if n==12:click('[data-mode23="2"]')
            if n==20:p.locator('#ctrlReserve').fill('5000')
            if n==25:click('#ctrlPreview')
            if n==54:click('[data-view="1"]')
            if n==85:click('#race0')
            if n==90:
                click('[data-view="0"]');click('[data-mode23="2"]')
                p.locator('#ctrlReserve').fill('5000')
                click('#ctrlApply');click('#controlBack');click('#close')
                click('#speed');click('#speed');click('#fleet')
            if n==201:click('#control');click('[data-view="1"]')
            if n==215:assert '3/27' in p.locator('#ctrlStatus').inner_text()
        if i==3 and n==52:
            click('#controlBack');click('#close')
        if i==3 and n>=52:pan([107,93.3,1.6],[106,94,.83],(n-52)/43)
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
