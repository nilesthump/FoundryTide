// Reproducible introductory walkthroughs with realistic delays between player actions.
const F=require('../web/sim.js')
const assert=require('node:assert/strict')
let seed=6456, restores=0, pauses=0
function next(n) {
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return Math.floor(n*seed/4294967296)
}
for(let run=0;run<250;run++) {
  let s=F.create()
  const delay=()=>F.advance(s,(1+next(12))*[1,2,4][next(3)])
  for(let stage=0;stage<6;stage++){
    for(let count=0;count<100&&!F.order(s).ready;count++){
      delay()
      const h=F.order(s).hint
      if(h) {
        const args=[s,h.x,h.z]
        const r=h.action==='place'?F.place(...args,h.type,h.dir):F[h.action](...args,h.dir)
        assert.ok(r.ok,JSON.stringify({run,stage,h,r}))
      }
      if(next(4)===0){
        const t=s.tick
        s.paused=next(3)===0
        const dt=1000*(1+next(20))
        s=F.decode(F.encode(s,100),100+dt).state
        restores++
        if(s.paused){assert.equal(s.tick,t);pauses++}
        s.paused=false
      }
      delay()
    }
    assert.ok(F.claim(s).ok,JSON.stringify({run,stage,order:F.order(s)}))
  }
  assert.equal(F.order(s).number,7)
  assert.equal(F.order(s).item,'copperOre')
}
console.log({walkthroughs:250,restores,pauses})

