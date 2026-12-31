"""Measure calls to the live draw loop with the GPU disabled, not compositor FPS."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,
                                 args=['--disable-dev-shm-usage', '--disable-webgl'])
    print('Chromium', browser.version, '1280 x 720, CPU raster path')
    for view in ('campaign', 'sandbox'):
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.context.set_offline(True)
        page.set_default_timeout(60000)
        page.goto((root/'web/index.html').as_uri()+'?mode='+view)
        page.wait_for_selector('#loading', state='hidden')
        assert page.locator('#view').get_attribute('data-render') == 'cpu'
        page.evaluate("""()=>{
          const draw=World.prototype.draw
          World.prototype.draw=function(...args){
            window.ts.push(performance.now())
            return draw.apply(this,args)
          }
          window.ts=[]
        }""")
        for eco in [False, True]:
            if eco:
                for button in ['menu', 'prefs', 'eco', 'prefsBack']:
                    page.locator('#'+button).click()
            page.evaluate("window.ts=[]")
            page.wait_for_function("window.ts.length>90", polling=250)
            ts = page.evaluate("ts.slice(10,91)")
            gaps = sorted(y-x for x,y in zip(ts,ts[1:]))
            print(view, 'eco' if eco else 'standard', 'intervals', len(gaps),
                  'median_ms', round((gaps[39]+gaps[40])/2,1), 'p95_ms', round(gaps[75],1),
                  'draws_per_second', round(80000/(ts[-1]-ts[0]),1), flush=True)
        page.close()
    browser.close()
