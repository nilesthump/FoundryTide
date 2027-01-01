"""Capture real game frames in Chromium. The recording driver only controls
the animation clock, camera and UI inputs. No inventory or save is injected.
Requires Python Playwright, Chromium and ffmpeg. Run tools/movie.sh to encode.
"""
from pathlib import Path
import os,sys,time,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/hydro-frames'
OUT.mkdir(parents=True,exist_ok=True)
FPS=16
# Global start time, duration, save slot
cuts=[(0,5,'sandbox'),(5,5,'sandbox'),(10,14,'sandbox'),(24,6,'sandbox')]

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
    click('#hydro');click('#waterLocate')
    if i!=3:click('#light')
    click('#speed');click('#speed')
    if i==1:
        click('#hydro');click('#waterPipe')
    if i==2:
        click('#hydro');click('#waterPredict')
    if i==3:
        click('#hydro');click('#waterStart')
        p.evaluate("step(12000)")
        click('#waterClaim');click('#close')
        click('#exchange');click('#quote4')
        assert '海盐晶' in p.locator('#veil').inner_text()
    before=time.time()
    for n in range(duration*FPS):
        t=n/FPS
        if i==0:
            pan([115.2,13,.83],[117.8,13.55,1.62],t/4.8)
        if i==1:
            if n==14:click('#scrap')
            if n==33:
                click('#hydro')
                assert p.locator('#waterKw').inner_text()=='0'
            if n==62:click('#waterBuild')
        if i==2:
            if n==26:click('#waterStart')
            if n==58:click('#waterRun')
            if 58<=n<96:pan([117,14,1.52],[117.95,13.6,1.43],(n-58)/38)
            if n==96:click('#hydro')
            if n==195:
                assert p.locator('#waterClaim').count()==1
                click('#waterClaim')
        if i==3:
            if n==24:click('#sign')
            if n==27:click('#exchange')
            if n==54:click('#close')
            if n>=54:pan([117.8,13.4,1.55],[116.2,13.1,.87],(n-54)/41)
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
