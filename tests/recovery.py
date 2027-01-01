"""Offline Chromium, real Page lifecycle and interrupted full-factory settlement."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build/recovery'
OUT.mkdir(exist_ok=True,parents=True)
URL=(ROOT/'web/index.html').as_uri()
# Observe, without editing, the simulation time, yields and writes.
PROBE="""
window.KEY='foundrytide.empire.v2'
window.readSlot=()=>JSON.parse(localStorage.getItem(KEY))
window.writes=0;window.heartbeats=[];window.samples=[];window.started=performance.now()
const save=Storage.prototype.setItem
Storage.prototype.setItem=function(k,v){
  if(k===KEY)writes++
  return save.call(this,k,v)
}
window.requestAnimationFrame=f=>{window.paint=f;return 1}
let hold=false
setInterval(()=>{
  const el=document.getElementById('recovery')
  if(!el?.open)return
  const p=document.getElementById('recProgress').value
  heartbeats.push(p)
  if(!hold&&sessionStorage.hold==='once'){
    hold=true;sessionStorage.removeItem('hold')
    dispatchEvent(new Event('ft-pause'));window.held=true
  }
},10)
"""
def test(b,w,h):
    touch=w<1000
    ctx=b.new_context(viewport=dict(width=w,height=h),is_mobile=touch,has_touch=touch)
    ctx.set_offline(True)
    p=ctx.new_page()
    p.set_default_timeout(50000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script(PROBE)
    def wait(expr):
        p.wait_for_function(expr,polling=25)
        assert not errors,errors
    def check(expr):
        assert p.evaluate(expr),(expr,errors,p.locator('body').inner_text()[-320:])
    def click(sel):
        if touch:p.locator(sel).tap(timeout=7000)
        else:p.locator(sel).click(timeout=7000)
    def ready():
        wait('typeof paint==="function" && !recovery.open && writes>0')
        p.evaluate('paint(performance.now()+200)')
        check("document.getElementById('loading').hidden")
    p.goto(URL+'?mode=sandbox')
    ready()
    p.evaluate("""()=>{
      const origin=readSlot()
      origin.at=Date.now()-9*3600000
      localStorage.setItem(KEY,JSON.stringify(origin))
      sessionStorage.old=localStorage.getItem(KEY);sessionStorage.hold='once'
    }""")
    p.reload()
    wait('window.held===true')
    p.keyboard.press('Space')
    p.keyboard.press('Escape')
    check('recovery.open && window.ftBack() && !writes && localStorage.getItem(KEY)===sessionStorage.old')
    p.screenshot(path=OUT/f'{w}-progress.png')
    if w>=1000:
        p.reload()  # kill one partial computation and start again
        wait('recovery.open && heartbeats.length>1')
    else:
        p.evaluate("dispatchEvent(new Event('ft-resume'))")
    ready()
    check("writes===1 && localStorage.getItem(KEY+'.backup')===sessionStorage.old")
    check('readSlot().state.tick-JSON.parse(sessionStorage.old).state.tick===115200 && !readSlot().state.paused')
    check('heartbeats.length>2 && heartbeats.every((x,i)=>!i||x>=heartbeats[i-1])')
    check('readSlot().state.totals.salt-JSON.parse(sessionStorage.old).state.totals.salt===7200')
    print('PASS',w,'8h restored once',p.evaluate("({elapsedMs:Math.round(performance.now()-started),timerSamples:heartbeats.length,distinctProgress:new Set(heartbeats).size})"),flush=True)
    click('#menu');click('#lastShift')
    check("recBill.innerText.includes('已达上限') && document.querySelectorAll('[data-shipment]').length===20")
    check("recBill.scrollWidth<=recBill.clientWidth+1")
    p.screenshot(path=OUT/f'{w}-ledger.png')
    click('[data-shipment=navigator]')
    check("supDesk.innerText.includes('导航装配台')")
    click('#supBack');click('#close')
    p.evaluate("window.snapshot=readSlot();dispatchEvent(new Event('ft-pause')); const now=Date.now();Date.now=()=>now+80000;dispatchEvent(new Event('ft-resume'))")
    wait('!recovery.open && readSlot().state.tick>snapshot.state.tick+300')
    check("readSlot().state.tick-snapshot.state.tick<=322")
    click('#readShift');check("!recBill.innerText.includes('已达上限')")
    click('#close')
    if w>=1000:
        # An independent writer wins. A stale computation cannot overwrite it.
        p.evaluate("""()=>{
          let v=readSlot();v.at=Date.now()-30000000
          localStorage.setItem(KEY,JSON.stringify(v));sessionStorage.hold='once'
        }""")
        p.reload();wait('window.held===true')
        p.evaluate("""()=>{
          const v=readSlot();v.at=Date.now();v.state.paused=true
          localStorage.setItem(KEY,JSON.stringify(v));writes=0
          dispatchEvent(new Event('ft-resume'))
        }""")
        wait("!recovery.open && !saveAlert.hidden")
        check('writes===0 && readSlot().state.paused')
        p.evaluate("paint(performance.now()+200)")
        click('#saveAlert');click('#reload')
        check("saveAlert.hidden && readSlot().state.paused")
    assert not errors,errors
    print('PASS',w,'back, report, live supply links, resume'+(', concurrent writer' if w>=1000 else ''),flush=True)
    ctx.close()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('FT_CHROMIUM') or None,args=['--disable-webgl','--disable-dev-shm-usage'])
    for w,h in [(1280,720),(390,844)]:
        test(b,w,h)
    b.close()
