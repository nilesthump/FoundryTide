"""Measure calls to the live draw loop with the GPU disabled, not compositor FPS."""
import argparse
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument('--web', type=Path, default=root/'web', help='unpacked web/ directory for comparison')
modes = cli.add_mutually_exclusive_group()
modes.add_argument('--draw-cost', action='store_true', help='time the sandbox draw itself under a controlled animation clock')
modes.add_argument('--compare', type=Path, metavar='REFERENCE_WEB', help='compare 16 full canvas frames plus 4 post-drag frames using identical game content')
args = cli.parse_args()
entry = (args.web/'index.html').resolve().as_uri()


def draw_cost(browser):
    """Supplement the original live-loop samples. No frame cap or timer sleeps."""
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.context.set_offline(True)
    page.add_init_script("window.requestAnimationFrame=f=>{window.nextPaint=f;return 1}")
    page.goto(entry+'?mode=sandbox')
    page.evaluate("""()=>{
      const draw=World.prototype.draw
      window.ms=[]
      World.prototype.draw=function(...inputs){
        window.rig=this
        const start=performance.now()
        draw.apply(this,inputs)
        ms.push(performance.now()-start)
      }
      window.clock=performance.now()
      nextPaint(clock+=100)
    }""")
    assert page.locator('#view').get_attribute('data-render') == 'cpu'
    for scene in ['day','night','pan','cross','jump']:
        samples = page.evaluate("""scene=>{
          rig.lightMode=scene==='night'?'night':'day'
          ms.length=0
          const home=rig.target.clone()
          for(let i=0;i<50;i++){
            if(scene==='pan')rig.center(home.x+1.5*Math.sin(i*.12),home.z)
            if(scene==='cross')rig.center(11+i*.64,54)
            if(scene==='jump')rig.focus(FT.regions[[4,5,8,11][i%4]],.62)
            nextPaint(clock+=62.5)
          }
          if(ms.length!==50)throw Error('Unexpected draw loop cadence: '+ms.length)
          const sample=ms.slice(10)
          rig.center(home.x,home.z)
          return sample
        }""",scene)
        samples.sort()
        print('sandbox',scene,'draw_samples',len(samples),
              'median_ms',round((samples[19]+samples[20])/2,1),'p95_ms',round(samples[37],1),
              'mean_ms',round(sum(samples)/40,1),flush=True)
    page.close()


def compare_frames(browser):
    """Run both renderers on the same factory clock, including the real sea."""
    pages = []
    for url in [(args.compare/'index.html').resolve().as_uri(), entry]:
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.context.set_offline(True)
        page.add_init_script("window.requestAnimationFrame=()=>1")
        page.goto(url)
        page.evaluate("""()=>{
          window.vcanvas=document.createElement('canvas')
          window.sceneWorld=new World(vcanvas)
          window.sim=FT.decode(JSON.stringify(FTSeed),0).state
          sceneWorld.rebuild(sim)
          sceneWorld.focus(FT.regions[4],.52)
        }""")
        assert page.evaluate("vcanvas.dataset.render==='cpu'")
        pages.append(page)
    for i in range(16):
        frames = [page.evaluate("""i=>{
          const w=sceneWorld
          if(i===3)w.lightMode='night'
          if(i===6)w.turn()
          if(i===7)w.focus({x:107,z:99},1.43)
          if(i===9)w.lightMode='day'
          if(i===10)w.scale(1.15)
          if(i===11)w.focus({x:52,z:58},.55)
          if(i===12)w.center(11,11.5,true)
          if(i===14){w.eco=true;w.resize()}
          FT.advance(sim,.317)
          w.draw(sim,.317,i%2?{x:107,z:99}:null,i%3?{x:11,z:9}:null,i%4===1)
          return vcanvas.toDataURL('image/png')
        }""",i) for page in pages]
        if frames[0] != frames[1]:
            raise AssertionError(f'Canvas differs from reference at frame {i}')
    # Subpixel sampling while dragging is deliberately different. Compare
    # the very first unshifted frame afterwards at four camera orientations.
    for turn in range(4):
        frames = [page.evaluate('''turn=>{
          const w=sceneWorld
          w.turn()
          w.lightMode=turn%2?'night':'day'
          w.focus(FT.regions[4],.78)
          for(let j=0;j<=12;j++){
            if(j<12)w.center(11+j*.81,54+1.2*Math.sin(j*.7))
            FT.advance(sim,.161)
            w.draw(sim,.161,{x:11,z:54},null,j%2===0)
          }
          return vcanvas.toDataURL('image/png')
        }''',turn) for page in pages]
        if frames[0] != frames[1]:
            raise AssertionError(f'Post-drag mismatch at turn {turn}')
    for page in pages:
        page.close()
    print('PASS 16 matching CPU canvas frames plus 4 post-drag frames')


def live_loop(browser):
    for view in ('campaign', 'sandbox'):
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.context.set_offline(True)
        page.set_default_timeout(60000)
        page.goto(entry+'?mode='+view)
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


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('FT_CHROMIUM') or None,
                                 args=['--disable-dev-shm-usage', '--disable-webgl'])
    print('Chromium', browser.version, '1280 x 720, CPU raster path')
    if args.compare:
        compare_frames(browser)
    elif args.draw_cost:
        draw_cost(browser)
    else:
        live_loop(browser)
    browser.close()
