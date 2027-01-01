"""Capture real game frames in Chromium. The recording driver only controls
clocks, camera and UI inputs. Last cut advances the offline clock by eight hours. No inventory or save is injected.
Requires Python Playwright, Chromium and ffmpeg. Run tools/movie.sh to encode.
"""
from pathlib import Path
import os,sys,time,math
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/repair-frames'
OUT.mkdir(parents=True,exist_ok=True)
FPS=16
# Global start time, duration, save slot
cuts=[(0,5,'sandbox'),(5,5,'sandbox'),(10,6,'sandbox'),(16,8,'sandbox'),(24,6,'sandbox')]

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
    click('#light')
    if i==0:
        click('#speed');click('#speed')
    if 1<=i<=3:
        click('#menu');click('#training')
        if i>=2:
            click('[data-drill="0"]')
            click('#fleet');click('[data-destination="5"]')
            if i==3:click('[data-supply="navigator"]')
            p.wait_for_timeout(4600)
    if i==4:
        p.evaluate('''()=>{
          dispatchEvent(new Event('ft-pause'))
          const real=Date.now.bind(Date)
          Date.now=()=>real()+28800000
          dispatchEvent(new Event('ft-resume'))
        }''')
        p.wait_for_selector('#readShift',state='attached')
        click('#readShift')
        assert '08:00:00' in p.locator('#recBill').inner_text()
    before=time.time()
    for n in range(duration*FPS):
        t=n/FPS
        if i==0:pan([105.8,97,.83],[107.7,93.45,1.66],t/4.9)
        if i==1:
            if n==32:click('[data-drill="0"]')
            if n==58:
                click('#suggest')
                assert '未达标' in p.locator('#heading').inner_text()
        if i==2 and n==36:
            click('[data-supply="navigator"]')
            assert '导航装配台' in p.locator('#supDesk').inner_text()
        if i==3:
            if n==1:click('#supLocate')
            if n==36:click('#spin')
            if n==62:
                click('#inspector .dismiss')
                click('#speed');click('#speed')
            if 62<=n<94:pan([107,93,1.35],[107.4,93.1,1.68],(n-62)/32)
            if n==94:
                click('#suggest')
                assert '★★★' in p.locator('#heading').inner_text()
        if i==4:
            if n==52:click('[data-shipment=vessel]')
            if n==74:click('#supLocate')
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
