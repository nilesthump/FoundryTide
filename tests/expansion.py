"""v2 web acceptance with actual pointer input, isolated local storage and no network."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root/'build/regression'
out.mkdir(parents=True,exist_ok=True)
URL=os.environ.get('FT_URL',(root/'web/index.html').as_uri())
def run(browser, w, h):
    mobile = w<1000
    ctx=browser.new_context(viewport=dict(width=w,height=h),device_scale_factor=.65,is_mobile=mobile,has_touch=mobile)
    if URL.startswith('file:'):ctx.set_offline(True)
    p=ctx.new_page()
    p.set_default_timeout(25000)
    errors=[]
    p.on('pageerror',lambda ex:errors.append(str(ex)))
    p.on('console',lambda m:errors.append(m.text[:160]) if m.type=='error' else None)
    # Projection and logical coordinates are read from the running camera for input.
    p.add_init_script("""const observe=setInterval(()=>{
      if(!window.World)return
      const draw=World.prototype.draw
      World.prototype.draw=function(...args){window.rig=this;draw.apply(this,args)}
      clearInterval(observe)
    },5)""")
    p.goto(URL)
    p.wait_for_function("window.rig && document.getElementById('loading').hidden")
    def click(sel):
        obj=p.locator(sel).first
        obj.tap() if mobile else obj.click()
        assert not errors, errors
    def save(sandbox=False):
        slot='foundrytide.empire.v2' if sandbox else 'foundrytide.v1'
        return p.evaluate('k=>{const s=JSON.parse(localStorage.getItem(k)).state;return [s.stage,s.machines.length,s.tech.length]}',slot)
    def tile(x,z):
        xy=p.evaluate("([x,z])=>{const v=rig.screen(x,z,0); return [v.x,v.y,document.elementFromPoint(v.x,v.y)?.id]}",[x,z])
        assert xy[2]=='view',xy
        if mobile:p.touchscreen.tap(*xy[0:2])
        else:p.mouse.click(*xy[0:2])
    def shot(name):
        p.screenshot(path=out/f'{w}-{name}.png')
    assert save()==[0,19,0]
    click('#stats');click('#reportRefresh');click('#close')
    click('[data-group="2"]');click('[data-mode="shipyard"]')
    assert p.locator('.card').count()==11
    click('#close');click('[data-group="0"]')
    click('#projects');click('[data-job="vessel"]')
    assert p.locator('#construct').is_disabled()
    click('#close');click('#slot')
    assert save(True)==[36,854,11]
    click('#atlas')
    assert p.locator('[data-port]').count()==12
    assert '37 条航线' in p.locator('.summary').inner_text()
    shot('atlas');click('[data-port="11"]')
    click('#routes')
    assert p.locator('.shipping').count()==37
    click('[data-endpoint]');click('#channel')
    n=p.locator('#freq').input_value()
    assert int(n)>0
    p.fill('#freq','0');click('#tune');click('#channel')
    p.fill('#freq',n);click('#tune')
    assert '#'+n in p.locator('#channel').inner_text()
    click('#inspector .dismiss')
    click('#book');assert p.locator('[data-facility]').count()==21
    click('[data-facility="shipyard"]');click('#cancel')
    click('#slot');assert save()==[0,19,0]
    click('#blueprints');click('#line')
    tile(11,9);tile(13,9);click('#approvePlan')
    assert save()==[0,20,0]
    click('#blueprints');click('#copy')
    tile(11,9);tile(12,9)
    click('[data-paste]');click('#flip')
    tile(11,12)  # The second tile hits the existing turbine. No partial placement.
    assert p.locator('#approvePlan').count()==0 and save()==[0,20,0]
    tile(12,12);click('#approvePlan')
    assert save()==[0,22,0]
    click('#blueprints');click('[data-drop]');click('#removePlan')
    assert p.locator('[data-paste]').count()==0
    click('#close')
    p.reload();p.wait_for_selector('#loading',state='hidden')
    assert save()==[0,22,0] and save(True)==[36,854,11]
    assert not errors,errors
    print('PASS',w,h,'2 saves, reports, research, projects, 12 ports, 37 channels, 21 facilities, path, clipboard, reload',flush=True)
    ctx.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,args=['--disable-webgl','--disable-dev-shm-usage'])
    for w,h in [(1280,720),(390,844),(844,390)]:
        if os.getenv('FT_WIDTH') in (None,str(w)):run(b,w,h)
    b.close()
