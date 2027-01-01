// Optional release soak: node tests/hydro.endurance.js
// 90 separate offline windows, not a wall-clock device endurance benchmark.
'use strict'
const assert=require('node:assert/strict')
const F=require('../web/sim.js'),V=require('../web/voyages.js'),D=require('../web/dispatch.js')
require('../web/empire.js')
const ok=r=>assert.ok(r.ok,r.message)
let s=F.decode(JSON.stringify(globalThis.FTSeed),0).state
for(const [x,z,t,d=0] of [[117,13,'crystal',3],[117,12,'hub'],[115,19,'miner'],[116,19,'steam'],[116,18,'pump']])
  ok(F.place(s,x,z,t,d))
for(const [x,z] of [[117,13],[118,12],[118,15],[115,14],[116,19]])
  for(let i=0;i<2;i++)ok(F.upgrade(s,x,z))
ok(V.launch(s,F.items,V.quote(s,F.items,0,1,1)))
F.advance(s,60)
ok(V.collect(s,F.items,0))
ok(D.configure(s,0,{ports:[1],strategy:'rate',reserve:0,min:0,batch:1}))
const start={tick:s.tick,salt:s.totals.salt,burn:s.hydro.burned}
const windowSeconds=28800,ms=1000*windowSeconds
assert.equal(s.machines.length,991)
for(let n=1;n<=90;n++){
  if(n<=6)ok(F.startHydro(s))
  if(n>1)ok(F.sign(s,F.trade(s).offers.find(o=>o.kind==='盐业联采').id))
  const raw=F.encode(s,(n-1)*ms)
  s=F.decode(raw,n*ms).state
  const snapshot=F.encode(s,n*ms)
  const instant=F.decode(snapshot,n*ms)
  assert.deepEqual(instant.state,s)
  assert.equal(instant.sails,0)
  assert.equal(instant.coins,0)
  assert.equal(s.tick-start.tick,n*windowSeconds*4)
  // Two level-three machines of each kind complete one pair every two seconds.
  assert.equal(s.totals.salt-start.salt,n*windowSeconds)
  assert.equal(s.hydro.burned-start.burn,n*windowSeconds)
  if(n<=6)ok(F.claimHydro(s))
  assert.equal(s.hydro.stage,Math.min(6,n))
  assert.equal(s.commerce.won,n-1)
  if(n%15===0)console.log({days:n/3,machines:s.machines.length,burn:s.hydro.burned-start.burn,
    salt:s.totals.salt-start.salt,stage:s.hydro.stage,won:s.commerce.won,trips:s.dispatch.trips,
    bytes:Buffer.byteLength(snapshot)})
}
assert.equal(s.dispatch.trips,39153)
console.log('PASS 90 offline windows and 90 immediate reloads')
