"""Browser integration tests for the packaged local page, no network required."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("FT_CAPTURES", ROOT / "build")).resolve()
OUT.mkdir(exist_ok=True)
URL = os.environ.get("FT_URL", (ROOT / "web/index.html").as_uri())
errors = []

def run(browser, width, height, name, mobile=False):
    ctx = browser.new_context(viewport={"width":width,"height":height}, has_touch=mobile, is_mobile=mobile, device_scale_factor=1)
    p = ctx.new_page()
    p.set_default_timeout(18000)
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.on("console",lambda m: print(m.type,m.text[:160]) if m.type=="error" else None)
    if URL.startswith("file:"):
        ctx.set_offline(True)
    p.goto(URL)
    p.wait_for_selector("#loading", state="hidden")
    p.screenshot(path=str(OUT/f"{name}.png"))
    print(name, p.locator("body").inner_text()[:170].replace("\n"," "),flush=True)
    if "capture" in sys.argv:
        ctx.close()
        return
    def click(selector):
        l=p.locator(selector)
        if mobile:l.tap()
        else:l.click()
    def saved(expr):
        return p.evaluate("() => { const s=JSON.parse(localStorage.getItem('foundrytide.v1')).state;return "+expr+" }")
    def check():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert p.locator("#view").is_visible()
        assert not errors, errors
    check()
    assert saved("s.machines.length")==19
    click("#pin")
    assert saved("s.machines.some(m=>m.x===12&&m.z===9&&m.type==='belt'&&m.dir===0)")
    click("#pause")
    assert saved("s.paused")
    click("#turn");click("#plus");click("#minus");click("#home")
    click("#brief")
    assert p.locator("#next").is_visible()
    click("#close")
    click("#menu");click("#transfer")
    content=p.locator("#data").input_value()
    p.fill("#data","{}");click("#validate")
    assert "校验失败" in p.locator("#err").inner_text()
    p.fill("#data",content);click("#validate");click("#accept")
    p.reload();p.wait_for_selector("#loading",state="hidden")
    assert saved("s.paused && s.machines.length===20")
    click("#pause");click("#speed");click("#speed")
    p.wait_for_selector("#suggest.ready",timeout=24000)
    click("#suggest")
    assert saved("s.stage===1")
    click("#pin")
    p.wait_for_selector("#scrap")
    p.screenshot(path=str(OUT/f"{name}-details.png"))
    click("#spin")
    assert saved("s.machines.find(m=>m.x===10&&m.z===11).dir===1")
    click("#scrap")
    assert saved("s.machines.length===19")
    click("#pin")
    assert saved("s.machines.some(m=>m.x===10&&m.z===11&&m.type==='furnace')")
    click("#menu");click("#save")
    p.evaluate("""() => {let key='foundrytide.v1',v=JSON.parse(localStorage.getItem(key));v.at=Date.now()-60000;localStorage.setItem(key,JSON.stringify(v))}""")
    tick=saved("s.tick")
    p.reload();p.wait_for_selector("#loading",state="hidden")
    assert saved("s.tick")>=tick+239
    p.evaluate("window.dispatchEvent(new Event('ft-pause'))")
    p.evaluate("window.dispatchEvent(new Event('ft-resume'))")
    click("#audio") if width>=371 else None
    assert p.evaluate("document.querySelector('#view').getContext('webgl2')!==null")
    check()
    print("PASS",name,flush=True)
    ctx.close()

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get("FT_CHROMIUM") or None,args=["--disable-dev-shm-usage","--enable-unsafe-swiftshader","--enable-webgl","--use-angle=swiftshader"])
    try:
        for row in [(1440,900,'desktop',False),(390,844,'phone',True),(844,390,'landscape',True)]:
            run(b,*row)
    finally:
        b.close()
        print("page errors:",errors)
    assert not errors
