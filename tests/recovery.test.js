'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js'),V=require('../web/voyages.js'),D=require('../web/dispatch.js')
require('../web/empire.js')
const ok=r=>assert.ok(r.ok,r.message)
const ms=28800000
const job=(s,at)=>F.prepareRestore(F.encode(s,0),at)
function slices(j,n=1){
  let calls=0,prior=0,parts=0,result
  while(!(result=j.run(()=>++calls%n===0))){
    assert.equal(j.state,undefined)
    assert.ok(++parts<=20000&&j.progress>=prior&&j.progress<1)
    prior=j.progress
  }
  assert.equal(j.progress,1)
  assert.equal(result,j.run())
  return {parts,result}
}
function factory(){
  const s=F.create()
  F.advance(s,12.233)
  ok(V.launch(s,F.items,V.quote(s,F.items,0,0,1)))
  F.advance(s,18)
  ok(V.collect(s,F.items,0))
  ok(D.configure(s,0,{ports:[0],strategy:'rate',reserve:0,min:0,batch:1}))
  ok(D.begin(s,0))
  return s
}
test('分片穿越周期跳拍与自动回款，逐项对照逐秒执行',()=>{
  const s=factory(),raw=F.encode(s,0)
  const {parts,result:r}=slices(job(s,ms+123))
  assert.ok(parts>300)
  assert.equal(F.encode(s,0),raw)
  for(let i=0;i<28800;i++)F.advance(s,1)
  assert.deepEqual(r.state,s)
  assert.equal(r.ledger.guild,0)
  assert.equal(r.ledger.award,s.dispatch.last.reward)
  assert.ok(r.sails>500&&r.ledger.capped&&r.ledger.race.won)
  assert.equal(r.coins,r.ledger.sold+r.ledger.receipts-r.ledger.departures+r.ledger.award)
})
test('跨班航次以采购和回款发生时间入账，计入在途货款',()=>{
  const s=factory(),a=job(s,5100).run()
  const bill=V.manifest(a.state,F.items,a.state.fleet.orders[0])
  assert.equal(a.ledger.departures,bill.cost)
  assert.equal(a.ledger.receipts,0)
  assert.equal(a.ledger.guild,0)
  const b=job(a.state,20000).run()
  assert.equal(b.ledger.receipts,bill.gross)
  assert.equal(b.ledger.guild,0)
  assert.equal(b.ledger.departures,0) // 本轮没有再次发船
  assert.equal(b.sails,1)
})
test('大厂计入试车、委托、燃料，丢弃未完成的任务不会影响下一次读取',()=>{
  const s=F.decode(JSON.stringify(globalThis.FTSeed),0).state
  ok(F.startHydro(s))
  ok(F.sign(s,F.trade(s).offers[0].id))
  const raw=F.encode(s,0)
  assert.equal(job(s,ms).run(()=>true),null)
  const {parts,result:r}=slices(job(s,356198),7)
  assert.ok(parts>8&&r.ledger.burned>0&&r.ledger.trial==='ready'&&r.ledger.contract)
  assert.equal(r.coins,r.ledger.sold+r.ledger.guild)
  assert.equal(F.encode(s,0),raw)
  F.advance(s,356.198)
  assert.deepEqual(r.state,s)
  assert.equal(F.decode(F.encode(r.state,356198),356198).coins,0)
})
test('校验先于排队，回拨、暂停和微秒余数不受让出频率影响',()=>{
  assert.throws(()=>F.prepareRestore('invalid'))
  const s=factory()
  assert.deepEqual(F.prepareRestore(F.encode(s,1000),100).run().state,s)
  for(const t of [1,17,2154,22005,79999,322025]){
    const a=slices(job(s,t)).result
    const b=slices(job(s,t),19).result
    assert.deepEqual(a,b)
  }
  s.paused=true
  const {parts,result}=slices(job(s,ms*10))
  assert.equal(parts,0)
  assert.deepEqual(result.state,s)
  assert.equal(result.seconds,0)
  assert.equal(result.ledger.capped,false)
})
