"""Check the public player, five chapters, two modes and phone layout."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root=Path(__file__).resolve().parents[1]
out=root/'build/portal'
out.mkdir(parents=True,exist_ok=True)
url=os.environ.get('FT_PORTAL',(root/'index.html').as_uri())
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,args=['--disable-webgl','--disable-dev-shm-usage'])
    for width,height in [(1440,900),(390,844)]:
        p=b.new_page(viewport=dict(width=width,height=height),device_scale_factor=1,is_mobile=width<600,has_touch=width<600)
        p.set_default_timeout(20000)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(url)
        p.wait_for_function("film.readyState>=1")
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert p.evaluate("film.duration===30 && film.videoWidth===1280 && film.videoHeight===720")
        p.screenshot(path=out/f'home-{width}.png')
        p.locator('#watch').click()
        p.wait_for_function("film.currentTime>.25 && !film.paused")
        for start in (5,10,16,24,0):
            p.locator(f'[data-t="{start}"]').click()
            p.wait_for_function("t=>film.currentTime>t+.25 && film.currentTime<t+3 && !film.paused && !film.seeking",arg=start)
            assert p.locator('.chapters .active').get_attribute('data-t')==str(start)
            if start==24:p.screenshot(path=out/f'yard-{width}.png')
        assert p.locator('.files a').count()==3
        p.locator('.actions a').nth(0 if width>600 else 1).click()
        p.wait_for_selector('#loading',state='hidden')
        assert p.locator('#slot').inner_text()==('切换主线' if width>600 else '工业沙盒')
        p.goto(url)
        p.locator('.save a' if width>600 else '.cards a[href*="drill=6"]').click()
        p.wait_for_selector('#loading',state='hidden')
        assert p.locator('#badge').inner_text()==('演练 01' if width>600 else '演练 06')
        assert not errors,errors
        print('PASS',width,'video playback and 5 seeks, responsive portal, game and drill links',flush=True)
        p.close()
    b.close()
