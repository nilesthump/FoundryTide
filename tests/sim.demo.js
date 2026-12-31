// Build the playable second save through the same user commands as the campaign.
// No inventory, tech, timers, stage, machine or money edits are made here.
'use strict'
const F=require('../web/sim.js')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ok=r=>assert.ok(r.ok,r.message)

function campaign(stop=36,log=false) {
  let s=F.create()
  const start=123456
  for(let stage=0;stage<stop;stage++) {
    const step=F.order(s)
    const begin=s.tick
    if(stage<6){
      for(let i=0;i<100;i++) {
        const h=F.order(s).hint
        if(!h)break
        const {action,x,z,dir,type}=h
        ok(action==='place'?F.place(s,x,z,type,dir):F[action](s,x,z,dir))
      }
      assert.equal(F.order(s).hint,null)
    } else {
      for(const t of F.tech)if(F.canResearch(s,t.id).ok)ok(F.research(s,t.id))
      const quote=F.quote(s,step.project)
      assert.equal(quote.missing.length,0,JSON.stringify(quote))
      assert.equal(quote.conflicts.length,0)
      if(quote.count>0){
        for(let sec=0;s.coins<quote.cost&&sec<3600;sec+=5)F.advance(s,5)
        ok(F.construct(s,step.project))
      }
    }
    // At most 1 s of overproduction per contract. Exercise save/restore between orders.
    for(let n=0;n<7200&&!F.order(s).ready;n++)F.advance(s,1)
    if(log)console.log(stage+1,step.title,(s.tick-begin)/4+' s',F.order(s).done+'/'+step.need,
      s.machines.length+' 台',s.coins+' 金币',F.power(s).used+'/'+F.power(s).min+' kW')
    assert.ok(F.order(s).ready,JSON.stringify(F.order(s)))
    ok(F.claim(s))
    s=F.decode(F.encode(s,start),start).state
  }
  return s
}
function empire(log=false){
  const s=campaign(36,log)
  ok(F.research(s,'navigation'))
  for(const key of Object.keys(F.projects))if(F.quote(s,key).count)ok(F.construct(s,key))
  F.advance(s,62.75)
  assert.ok(s.machines.length>800)
  assert.equal(s.tech.length,F.tech.length)
  assert.equal(F.routes(s).filter(p=>p.sender&&p.receiver).length,45)
  assert.ok(Object.values(s.totals).every(n=>n>0))
  return s
}
if(require.main===module) {
  const s=empire(true)
  const dest=path.resolve(__dirname,'../build/empire.json')
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.writeFileSync(dest,F.encode(s,0))
  console.log({stage:s.stage,seconds:s.tick/4,ships:s.totals.vessel,machines:s.machines.length,
    channels:F.routes(s).length,moving:s.machines.filter(m=>m.item).length,bytes:fs.statSync(dest).size,dest})
}
module.exports={campaign,empire}
