"""Alternate two offline CPU renderers on identical simulation frames."""
import argparse
from math import ceil
import os
from pathlib import Path
from statistics import mean, median

from playwright.sync_api import sync_playwright


cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("reference", type=Path, help="unpacked reference web/ directory")
cli.add_argument("candidate", type=Path, nargs="?", default=Path(__file__).resolve().parents[1] / "web")
cli.add_argument("--rounds", type=int, default=4, help="ten samples per round after ten warmup frames")
cli.add_argument("--scenes", nargs="+", default=["day", "night", "pan", "cross", "jump"],
                 choices=["day", "night", "pan", "cross", "jump"])
args = cli.parse_args()
if args.rounds < 1:
    cli.error("at least one round required")

# Ignore UI scheduling and advance the actual sandbox by exactly one sixteenth
# of a second per frame. PNG encoding and simulation do not enter draw times.
SETUP = """()=>{
  window.view25 = document.createElement('canvas')
  window.world25 = new World(view25)
  if(view25.dataset.render !== 'cpu')throw Error('Expected software rendering')
  window.sim25 = FT.decode(JSON.stringify(FTSeed),0).state
  world25.rebuild(sim25)
  return sim25.machines.length
}"""
STEP = """([scene,round])=>{
  const w=world25,dt=.0625,samples=[]
  if(!round)w.focus(FT.regions[4],.52)
  w.lightMode=scene==='night'?'night':'day'
  for(let i=10*round;i<10*(round+1);i++){
    if(scene==='pan')w.center(11+1.5*Math.sin(i*.12),54)
    if(scene==='cross')w.center(11+i*.64,54)
    if(scene==='jump')w.focus(FT.regions[[4,5,8,11][i%4]],.62)
    FT.advance(sim25,dt)
    const start=performance.now()
    w.draw(sim25,dt,null,null,false)
    samples.push(performance.now()-start)
  }
  return samples
}"""


def run(browser):
    pages = []
    for path in [args.reference, args.candidate]:
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.context.set_offline(True)
        page.add_init_script("window.requestAnimationFrame=()=>1")
        page.goto((path / "index.html").resolve().as_uri())
        count = page.evaluate(SETUP)
        pages.append(page)
        print(path, count, "machines", flush=True)
    for scene in args.scenes:
        series = [[], []]
        for group in range(args.rounds + 1):
            for i in ([0, 1] if group % 2 else [1, 0]):
                samples = pages[i].evaluate(STEP, [scene, group])
                if group:
                    series[i].extend(samples)
            a, b = [page.evaluate("view25.toDataURL('image/png')") for page in pages]
            if a != b:
                raise AssertionError(f"Canvas differs at {scene} after {10*(group+1)} frames")
        for label, sample in zip(("reference", "candidate"), series):
            p95 = sorted(sample)[ceil(.95 * len(sample)) - 1]
            print(f"{scene:5} {label:9} n={len(sample)} median={median(sample):.1f} "
                  f"p95={p95:.1f} mean={mean(sample):.1f} ms", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("FT_CHROMIUM") or None,
                                 args=["--disable-dev-shm-usage", "--disable-webgl"])
    print("Chromium", browser.version, "1280 x 720, CPU raster path", flush=True)
    run(browser)
    browser.close()
