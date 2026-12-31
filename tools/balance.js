// Reproducible balance audit. No synthetic inventory, levels, clock or contracts.
// Start at each hand-off on the reference campaign route with no trading history.
// This is a snapshot of the first offers, not a forecast of player retention.
'use strict'
const {campaign}=require('../tests/sim.demo.js')
const F=require('../web/sim.js')
const {prediction}=require('../web/exchange.js')
const assert=require('node:assert/strict')
const samples=[]
for(let stage=0;stage<=36;stage++){
  const state=campaign(stage)
  const snapshot=F.encode(state,0)
  const sim=prediction(state)
  const offers=F.trade(state).offers
  for(const order of offers.slice().sort((a,b)=>a.seconds-b.seconds)){
    sim.advance(order.seconds)
    const missing=Object.entries(order.need).filter(([key,n])=>sim.output(key)<n).map(([key,n])=>key+'-'+(n-sim.output(key)))
    const trial=F.decode(snapshot,0).state
    const result=F.sign(trial,order.id)
    if(!result.ok){
      samples.push({stage,kind:order.kind,status:'unaffordable',missing})
      continue
    }
    F.advance(trial,order.seconds)
    const bill=F.trade(trial).last
    assert.equal(bill?.status,missing.length?'expired':'won','forecast mismatch at '+order.id)
    samples.push({stage,kind:order.kind,status:bill.status,coins:bill.coins,missing})
  }
  assert.equal(snapshot,F.encode(state,0))
}
const counts=group=>Object.fromEntries(['won','expired','unaffordable'].map(k=>[k,group.filter(t=>t.status===k).length]))
const groups=[...new Set(samples.map(row=>row.kind))]
console.log(JSON.stringify({
  snapshots:samples.length/3,
  all:counts(samples),
  contracts:Object.fromEntries(groups.map(k=>[k,counts(samples.filter(row=>row.kind===k))])),
  beforeRemodel:Array.from({length:37},(_,i)=>i).filter(s=>!samples.some(row=>row.stage===s&&row.status==='won')),
  ...(process.argv.includes('--detail')?{samples}:{})
},null,2))
