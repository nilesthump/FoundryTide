'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const F = require('../web/sim.js')
const at = F.get
const run = F.advance
function ok(result) { assert.equal(result.ok, true, result.message) }
function put(s,x,z,type,dir=0) { ok(F.place(s,x,z,type,dir)); return at(s,x,z) }
function empty() {
  const s = F.create()
  for (const m of [...s.machines]) ok(F.remove(s,m.x,m.z))
  return s
}
function follow(s) {
  let next
  for(let n=0;n<150;n++) {
    next=F.order(s).hint
    if (!next) return
    const {action,x,z,type,dir}=next
    ok(action==='place' ? F.place(s,x,z,type,dir) : F[action](s,x,z,dir))
  }
  assert.fail('示范路线应收敛')
}

test('首屏在途物料、开局阻塞、首单交付时间',()=>{
  for (const idle of [0,75]) {
    const s=F.create()
    assert.ok(s.machines.filter(m=>m.type==='belt'&&m.item).length>=4)
    run(s,idle)
    assert.equal(F.order(s).done,0)
    assert.equal(F.claim(s).ok,false)
    const h=F.order(s).hint
    assert.deepEqual([h.x,h.z,h.type,h.dir],[12,9,'belt',0])
    follow(s)
    let t=0
    while(!F.order(s).ready && t<26) { run(s,.25); t+=.25 }
    assert.ok(t>=15&&t<=25, '首单时间 '+t)
    const before=s.coins, reward=F.order(s).reward
    ok(F.claim(s))
    assert.equal(s.coins,before+reward)
    assert.equal(F.claim(s).ok,false)
  }
})

test('设备连接随朝向、增删改变，失效命令无副作用',()=>{
  const s=empty()
  const m=put(s,8,9,'miner')
  assert.deepEqual(F.ports(s,m).outputs,[])
  const b=put(s,9,9,'belt')
  assert.deepEqual(F.ports(s,m).outputs,[0])
  assert.deepEqual(F.ports(s,b).inputs,[2])
  ok(F.rotate(s,9,9,2))
  assert.deepEqual(F.ports(s,m).outputs,[])
  ok(F.remove(s,9,9))
  assert.deepEqual(F.ports(s,m).outputs,[])
  const old=F.encode(s,1000)
  for (const result of [F.place(s,8,9,'belt',0),F.place(s,9,9,'miner',0),
       F.place(s,F.SIDE,0,'belt',0),F.place(s,0,1,'belt',8),F.place(s,0,1,'toString',0),
       F.remove(s,0,0),F.upgrade(s,1,1),F.rotate(s,8,9,-1)]) assert.equal(result.ok,false)
  assert.equal(F.encode(s,1000),old)
  const start=s.coins
  put(s,9,9,'power')
  ok(F.upgrade(s,9,9)); ok(F.upgrade(s,9,9))
  assert.equal(F.upgrade(s,9,9).ok,false)
  ok(F.remove(s,9,9))
  assert.equal(s.coins,start)
  s.coins=0
  assert.equal(F.place(s,9,9,'belt',0).ok,false)
})

test('断电、堵塞、配方物料类型与畅通恢复',()=>{
  const s=empty()
  const m=put(s,8,9,'miner'), b=put(s,9,9,'belt')
  put(s,10,9,'press')
  run(s,120)
  assert.equal(m.item,null)
  assert.equal(F.power(s).ratio,0)
  put(s,1,1,'power')
  run(s,120)
  assert.equal(m.item,'ore')
  assert.equal(b.item,'ore')
  assert.equal(b.progress,1)
  assert.equal(F.working(s,b),false)
  assert.equal(s.totals.ore,0)
  ok(F.remove(s,10,9))
  put(s,10,9,'hub')
  run(s,.25)
  assert.equal(s.totals.ore,1)
  run(s,.25)
  assert.equal(s.totals.ore,1)
  run(s,10)
  assert.ok(s.totals.ore>=6)
})

test('分流轮询，输出堵塞时货物自动走另一侧',()=>{
  const s=empty()
  put(s,1,1,'power'); put(s,8,9,'miner'); put(s,9,9,'splitter')
  put(s,10,9,'hub'); put(s,9,10,'furnace',1); put(s,9,11,'hub')
  run(s,180)
  assert.ok(s.totals.ingot>20)
  assert.ok(Math.abs(s.totals.ore - 2*s.totals.ingot)<4)
  assert.ok(s.totals.ore+2*s.totals.ingot<=120)
  ok(F.remove(s,9,11))
  const old=s.totals.ore
  run(s,60)
  assert.ok(s.totals.ore-old>=32)
})

test('两路同拍竞争同一输入，两侧均能出货',()=>{
  const s=empty()
  put(s,1,1,'power')
  put(s,8,9,'miner',1); put(s,8,11,'miner',3)
  put(s,8,10,'belt',0); put(s,9,10,'hub')
  const counts=[0,0,0,0]
  for(let i=0;i<200;i++) {
    run(s,.25)
    const b=at(s,8,10)
    if (b.item && !b.progress) counts[b.from]++
  }
  assert.ok(counts[1]>10&&Math.abs(counts[1]-counts[3])<=1,counts.join(','))
})

test('潮汐供电波动与暂停',()=>{
  const s=empty()
  put(s,1,1,'power')
  for(let x=2;x<8;x++) put(s,x,0,'furnace')
  const caps=[]
  for(let i=0;i<4;i++){caps.push(F.power(s).capacity);run(s,20)}
  assert.equal(Math.min(...caps),17)
  assert.equal(Math.max(...caps),23)
  assert.ok(F.power(s).ratio<1)
  s.paused=true
  const json=F.encode(s,1000)
  run(s,200)
  assert.equal(F.encode(s,1000),json)
  const r=F.decode(json,100000)
  assert.equal(r.seconds,0)
  assert.deepEqual(r.state,s)
})

test('离线与在线逐步等价，恢复后再读不重复，时钟回拨及封顶',()=>{
  const s=F.create()
  follow(s)
  run(s,.137)
  const json=F.encode(s,5000)
  const r=F.decode(json,128456)
  const old=s.coins
  for(let i=0;i<123456;i++)run(s,.001)
  assert.deepEqual(s,r.state)
  assert.equal(r.coins,s.coins-old)
  assert.equal(r.totals.ingot,s.totals.ingot)
  assert.equal(F.decode(F.encode(r.state,128456),128456).coins,0)
  assert.equal(F.decode(json,4999).seconds,0)
  assert.equal(F.decode(json,1e12).seconds,8*3600)
})

test('存档结构、版本、重叠、物料、朝向和库存校验',()=>{
  const j=F.encode(F.create(),1000)
  assert.throws(()=>F.decode('{',1000))
  for (const mutate of [
    d=>d.version++,d=>d.at=-1,d=>d.state.coins=-1,
    d=>d.state.machines.push(d.state.machines[0]),
    d=>d.state.machines[0].type='__proto__',
    d=>d.state.machines[0].dir=9,
    d=>d.state.machines[0].item='core',
    d=>d.state.machines[0].buffer={ore:-1},
    d=>d.state.machines[0].x=100,
    d=>d.state.machines[0].progress=2
  ]) {
    const d=JSON.parse(j); mutate(d)
    assert.throws(()=>F.decode(JSON.stringify(d),1000))
  }
})

test('第一章六单可达，交付归属正确，试车留存纪录，跨章继续生产',()=>{
  let s=F.create()
  for(let i=1;i<=6;i++) {
    assert.equal(F.order(s).number,i)
    assert.equal(F.order(s).done,0)
    follow(s)
    for(let n=0;n<240&&!F.order(s).ready;n++)run(s,1)
    assert.ok(F.order(s).ready,JSON.stringify(F.order(s)))
    if(i===6){
      for(const m of [...s.machines]) if(m.type==='power') ok(F.remove(s,m.x,m.z))
      run(s,61)
      assert.equal(F.order(s).current,0)
      assert.ok(F.order(s).ready)
      put(s,1,1,'power')
    }
    s=F.decode(F.encode(s,1000),1000).state
    ok(F.claim(s))
  }
  assert.equal(F.order(s).number,7)
  assert.equal(F.order(s).item,'copperOre')
  assert.equal(F.order(s).complete,false)
  assert.equal(F.claim(s).ok,false)
  const old=s.totals.core
  run(s,180)
  assert.ok(s.totals.core>old)
})
