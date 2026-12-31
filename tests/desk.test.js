'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const {prediction}=require('../web/exchange.js')
const {phase,lightGrid}=require('../web/shift.js')
const Vault=require('../web/vault.js')
const storage=(a,b)=>({
  records:new Map([['slot',a],['slot.backup',b]]),
  getItem(k){return this.records.get(k)??null},
  setItem(k,v){if(this.fail===k)throw Error('quota');this.records.set(k,v)}
})
test('quota failure in either write leaves the primary readable and permits retry',()=>{
  for(const k of ['slot','slot.backup']){
    const disk=storage('1','0'),v=Vault.open(disk,'slot')
    assert.deepEqual(v.load(JSON.parse),{data:1,recovered:false})
    disk.fail=k
    assert.equal(v.save('2'),false)
    assert.equal(v.issue,'storage')
    assert.equal(disk.getItem('slot'),'1')
    disk.fail=null
    assert.equal(v.save('2'),true)
    assert.equal(disk.getItem('slot.backup'),'1')
    assert.equal(v.issue,'')
  }
})
test('stale tab cannot replace either slot or backup',()=>{
  const disk=storage('3','2'),a=Vault.open(disk,'slot'),b=Vault.open(disk,'slot')
  a.load(JSON.parse);b.load(JSON.parse)
  assert.ok(a.save('4'))
  assert.ok(b.changed())
  assert.equal(b.save('5'),false)
  assert.equal(b.issue,'stale')
  assert.deepEqual([...disk.records.values()],['4','3'])
})
test('backup recovery never rotates known corrupt bytes over a working copy',()=>{
  const disk=storage('!','2'),v=Vault.open(disk,'slot')
  assert.deepEqual(v.load(JSON.parse),{data:2,recovered:true})
  assert.ok(v.save('3'))
  assert.deepEqual([...disk.records.values()],['3','2'])
})
test('two unreadable copies require explicit recovery, even under autosave',()=>{
  const disk=storage('!','?'),v=Vault.open(disk,'slot')
  assert.equal(v.load(JSON.parse),null)
  assert.equal(v.issue,'corrupt')
  assert.equal(v.save('2'),false)
  assert.deepEqual([...disk.records.values()],['!','?'])
  assert.ok(v.save('2',true))
  assert.equal(v.issue,'')
  assert.equal(disk.getItem('slot'),'2')
})
test('recovery confirmation expires if another window has since recovered the slot',()=>{
  const disk=storage('!','?'),v=Vault.open(disk,'slot')
  v.load(JSON.parse)
  disk.setItem('slot','9')
  assert.equal(v.save('2',true),false)
  assert.equal(v.issue,'stale')
  assert.deepEqual([...disk.records.values()],['9','?'])
})
test('projection snapshots an in-flight factory, estimates cumulative output without touching the source',()=>{
  const s=F.create()
  F.advance(s,7.125)
  s.paused=true
  const bytes=F.encode(s,0),projection=prediction(s)
  const control=F.decode(bytes,0).state
  control.paused=false
  const base={...control.totals}
  for(const target of [1,9,32,45,64]){
    F.advance(control,target-projection.elapsed)
    projection.advance(target)
    for(const k in base)assert.equal(projection.output(k),control.totals[k]-base[k])
  }
  assert.ok(projection.output('ore')>=12)
  assert.equal(projection.output('ingot'),0)
  assert.throws(()=>projection.advance(1),RangeError)
  assert.equal(F.encode(s,0),bytes)
})
test('day cycle and task light field are deterministic across redraw and removal',()=>{
  const noon={tick:800,micros:0},midnight={tick:3200,micros:0}
  assert.equal(phase(noon).dark,0)
  assert.equal(phase(midnight).dark,1)
  assert.equal(phase(noon,'night').dark,1)
  assert.equal(phase(midnight,'day').dark,0)
  assert.deepEqual(phase(noon),phase({tick:5600,micros:0}))
  const m=[{x:0,z:0,type:'miner'},{x:127,z:127,type:'receiver'},{x:1,z:0,type:'belt'}]
  const data=lightGrid(m)
  assert.equal(data[0],255);assert.equal(data.at(-3),255)
  assert.equal(data.reduce((a,b)=>a+b),510)
  assert.equal(lightGrid(m.slice(1))[0],0)
})
