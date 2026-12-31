// Run with node --test tests/sim.stress.js. Time the replay only, not fixture construction.
'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const F = require('../web/sim.js')
const now=1_800_000_000_000, eightHours=28_800_000
function fill(kind) {
  const s=F.create()
  s.machines=[]
  s.coins=1e6
  const machines=s.machines
  for(let x=0;x<24;x++) for(let z=0;z<24;z++) {
    const type=kind==='factory'?(x%4?'press':'power'):
      kind==='splitter'?'splitter':kind==='drain'&&x===23?'hub':'belt'
    const m={x,z,type,level:1,dir:0,from:2,item:null,age:0,progress:0,accept:0,send:0,
      channel:0,buffer:type==='press'?{ingot:0}:{}}
    if(type==='belt'||type==='splitter') {
      m.item='ore'; m.age=4; m.progress=1
    } else if(type==='press') {
      m.item='gear'; m.age=12; m.progress=1; m.buffer.ingot=4
    }
    machines.push(m)
  }
  return F.encode(s,now)
}
for(const kind of ['belt','splitter','factory','drain']) {
  test('576 格满载，8 小时离线 • '+kind,t=>{
    const save=fill(kind)
    const start=performance.now()
    const {state,seconds,totals,coins}=F.decode(save,now+eightHours)
    t.diagnostic('恢复耗时 '+(performance.now()-start).toFixed(1)+' ms')
    assert.equal(seconds,28800)
    assert.equal(state.tick,115200)
    assert.equal(state.machines.length,576)
    assert.equal(totals.ore,kind==='drain'?552:0)
    assert.equal(coins,totals.ore)
    const checkpoint=F.encode(state,now+eightHours)
    assert.equal(F.decode(checkpoint,now+eightHours).coins,0)
    assert.deepEqual(F.decode(checkpoint,now+eightHours).state,state)
  })
}

test('持续运转 8 小时，一次恢复与多次读取逐项一致',t=>{
  const s=F.create()
  assert.ok(F.place(s,12,9,'belt',0).ok)
  const j=F.encode(s,now)
  const start=performance.now()
  const r=F.decode(j,now+eightHours)
  t.diagnostic('正常工厂恢复耗时 '+(performance.now()-start).toFixed(1)+' ms')
  let last=now,save=j,income=0
  for(const delta of [277,58_887,300_003,6_000_005,14_400_006,28_799_999,eightHours]) {
    const read=F.decode(save,now+delta)
    income+=read.coins
    save=F.encode(read.state,now+delta)
    assert.equal(read.seconds,(now+delta-last)/1000)
    last=now+delta
  }
  assert.equal(F.encode(r.state,last),save)
  assert.equal(income,r.coins)
  assert.equal(r.totals.ore,19200)
  assert.equal(r.totals.ingot,9601)
})

test('拒绝无效导入，不覆盖运行中的状态',()=>{
  const s=F.create()
  const saved=F.encode(s,now)
  for(const bad of [null,false,{},0,'','null','[1]','{','x'.repeat(16*1024*1024),
    saved.replace('"coins":250','"coins":1e500'),saved.replace('"ore":0','"ore":0,"__proto__":{}'),
    saved.replace('"paused":false','"paused":1'),saved.replace('"at":'+now,'"at":null'),
    saved.replace('"recent":[]','"recent":[1]'),saved.replace('"tick":0','"tick":0.01'),
    saved.replace('"work":0','"work":1000000'),saved.replace('"send":0','"send":2'),
    saved.replace('"type":"miner"','"type":"constructor"'),
    saved.replace('"stage":0','"stage":-1'),saved.replace('"version":2','"version":999')]) {
    assert.throws(()=>F.decode(bad,now),/存档损坏或版本不兼容/)
    assert.equal(saved,F.encode(s,now))
  }
})

test('休眠队列与每步重建全图的结果一致，逆向遍历也不改变分流结算',()=>{
  const initial=F.create()
  assert.ok(F.place(initial,12,9,'belt',0).ok)
  assert.ok(F.remove(initial,11,9).ok)
  assert.ok(F.place(initial,11,9,'splitter',0).ok)
  assert.ok(F.place(initial,11,8,'belt',3).ok)
  assert.ok(F.place(initial,11,7,'press',0).ok)
  assert.ok(F.place(initial,12,7,'hub',0).ok)
  const save=F.encode(initial,now)
  let incremental=F.decode(save,now).state
  let cold=F.decode(save,now).state
  cold.machines.reverse()
  for(let i=1;i<=480;i++) {
    F.advance(incremental,.25)
    cold=F.decode(F.encode(cold,now),now+250).state
    if(i%40===0) assert.deepEqual({...cold,machines:cold.machines.slice().reverse()},incremental)
  }
})

test('24×24 闭环 288 件持续运动，周期跳过与逐步运送一致',t=>{
  const data=JSON.parse(fill('belt')), path=[]
  // Hamiltonian cycle through all 576 grid positions.
  for(let z=0;z<24;z++) for(let i=1;i<=23;i++) path.push([z%2?24-i:i,z])
  for(let z=23;z>=0;z--) path.push([0,z])
  for(let i=0;i<576;i++) {
    const [x,z]=path[i], [nx,nz]=path[(i+1)%576], [px,pz]=path[(i+575)%576]
    const m=data.state.machines[i]
    m.x=x; m.z=z
    m.dir=F.D.findIndex(([dx,dz])=>dx===nx-x&&dz===nz-z)
    m.from=F.D.findIndex(([dx,dz])=>dx===px-x&&dz===pz-z)
    m.item=i%2?'ore':null
    m.progress=m.age=0
  }
  const j=JSON.stringify(data)
  const start=performance.now()
  const r=F.decode(j,now+eightHours)
  t.diagnostic('满图闭环恢复耗时 '+(performance.now()-start).toFixed(1)+' ms')
  assert.equal(r.state.machines.filter(m=>m.item).length,288)
  assert.equal(r.coins,0)
  const short=F.decode(j,now+923_737)
  const slow=F.decode(j,now).state
  for(let i=0;i<923;i++)F.advance(slow,1)
  F.advance(slow,.737)
  assert.deepEqual(short.state,slow)
})

test('长时间周期跳过，限时订单、分流指针和电力余量都与短步回放一致',()=>{
  const s=F.create()
  function build() {
    let h
    while((h=F.order(s).hint)) {
      const {action,x,z,type,dir}=h
      const result=action==='place'?F.place(s,x,z,type,dir):F[action](s,x,z,dir)
      assert.equal(result.ok,true,result.message)
    }
  }
  for(let i=0;i<5;i++) {
    build()
    F.advance(s,200)
    assert.equal(F.claim(s).ok,true)
  }
  build()
  const j=F.encode(s,now)
  const fast=F.decode(j,now+3_678_099)
  for(let i=0;i<3678;i++) F.advance(s,1)
  F.advance(s,.099)
  assert.deepEqual(fast.state,s)
  assert.ok(F.order(s).ready)
})

test('128×128 满格仓储，紧凑保存、超过 4 MiB 的旧结构导入及边界校验',t=>{
  const s=F.create()
  for(const m of [...s.machines])assert.ok(F.remove(s,m.x,m.z).ok)
  const initial=s.coins
  // Synthetic funds isolate occupancy and serialization from early-game budgeting.
  s.coins=1e8
  for(let i=0;i<128*128;i++){
    const x=i%128,z=i>>7
    assert.ok(F.place(s,x,z,'belt',0).ok)
    const m=F.get(s,x,z)
    m.item='copperOre';m.age=4;m.progress=1
  }
  assert.equal(F.place(s,127,127,'belt',0).ok,false)
  assert.equal(F.place(s,128,127,'belt',0).ok,false)
  assert.ok(s.coins>initial)
  const save=F.encode(s,0)
  const uncompressed=JSON.stringify({version:F.VERSION,at:0,state:s},null,2)
  t.diagnostic('16384 台紧凑快照 '+save.length+' 字符，展开对象 '+uncompressed.length+' 字符')
  assert.ok(save.length<1e6)
  assert.ok(uncompressed.length>4*1024*1024)
  const start=performance.now()
  const large=F.decode(uncompressed,0)
  assert.equal(F.encode(large.state,0),save)
  const compact=F.decode(save,8*3600*1000)
  t.diagnostic('满格校验、读档和八小时补算 '+(performance.now()-start).toFixed(1)+' ms')
  assert.equal(compact.state.machines.length,16384)
  assert.equal(compact.state.tick,115200)
  assert.equal(compact.state.machines.filter(m=>m.item).length,16384)
  assert.equal(compact.coins,0)
  const bad=JSON.parse(save)
  bad.state.machines[5][0]='constructor'
  assert.throws(()=>F.decode(JSON.stringify(bad),0))
})
