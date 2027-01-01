'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const {campaign}=require('./sim.demo.js')
const V=require('../web/voyages.js'),D=require('../web/dispatch.js')
require('../web/empire.js')
const seed=JSON.stringify(FTSeed)
const save=s=>F.encode(s,0)
const restore=(raw,seconds=0)=>F.decode(raw,seconds*1000).state
const demo=()=>restore(seed)
const ok=r=>assert.equal(r.ok,true,r.message)
const add=(s,x,z,t,d=0)=>ok(F.place(s,x,z,t,d))
const up=(s,x,z,n=1)=>{for(let i=0;i<n;i++)ok(F.upgrade(s,x,z))}
const reject=(s,f)=>{const raw=save(s);assert.equal(f().ok,false);assert.equal(save(s),raw)}
function stripped(){
  const s=demo()
  for(const m of [...s.machines])ok(F.remove(s,m.x,m.z))
  return s
}
function second(s){
  add(s,117,13,'crystal',3)
  add(s,117,12,'hub')
}
function first(s){
  ok(F.startHydro(s));F.advance(s,48);ok(F.claimHydro(s))
}
test('由主线十二单研究联产，保留旧工程并拒绝施工冲突，接管第十三单前可接盐业联采',()=>{
  const s=campaign(12)
  reject(s,()=>F.startHydro(s))
  reject(s,()=>F.construct(s,'salt'))
  assert.equal(F.quote(s,'salt').count,14)
  ok(F.research(s,'hydro'))
  add(s,117,14,'belt')
  reject(s,()=>F.construct(s,'salt'))
  ok(F.remove(s,117,14))
  const q=F.quote(s,'salt'),before=s.coins
  ok(F.construct(s,'salt'))
  assert.equal(s.coins,before-q.cost)
  assert.equal(F.power(s).thermal,0)
  F.advance(s,5)
  assert.equal(F.power(s).thermal,48)
  first(s)
  const offer=F.trade(s).offers[3]
  assert.equal(offer.kind,'盐业联采')
  assert.match(offer.id,/^h1-12-0-4-/)
  ok(F.sign(s,offer.id))
  const updated=restore(save(s),72)
  assert.equal(updated.commerce.last.status,'won')
  assert.equal(updated.commerce.rep,6)
  assert.equal(updated.stage,12)
})
test('水网连通、拆除、回接、旋转和断水冻结，不丢失已有燃料和进度',()=>{
  const s=demo(),unit=F.get(s,118,15),tower=F.get(s,118,12),pipe=F.get(s,117,14)
  assert.deepEqual(F.water(s,unit).ports,[3])
  assert.deepEqual(F.ports(s,unit),{inputs:[2],outputs:[]})
  assert.deepEqual(F.ports(s,tower),{inputs:[],outputs:[0]})
  assert.deepEqual(F.water(s,tower).ports,[1])
  assert.deepEqual(F.water(s,pipe).ports,[0,2])
  assert.equal(F.upgradeCost(pipe),0)
  reject(s,()=>F.upgrade(s,117,14))
  ok(F.remove(s,117,14))
  const state=[unit.age,tower.age,s.hydro.burned]
  F.advance(s,100)
  assert.deepEqual([unit.age,tower.age,s.hydro.burned],state)
  assert.equal(F.hydro(s).networks.length,2)
  assert.equal(F.power(s).thermal,0)
  assert.equal(F.status(s,unit),'未接水泵')
  assert.equal(F.working(s,tower),false)
  assert.equal(F.water(s,pipe),null)
  add(s,117,14,'pipe',3)
  assert.equal(F.quote(s,'salt').conflicts.length,0)
  assert.equal(F.power(s).thermal,48)
  ok(F.rotate(s,118,12,1))
  assert.equal(F.water(s,tower).online,false)
  assert.equal(F.ports(s,tower).outputs.length,0)
  ok(F.rotate(s,118,12,0))
  F.advance(s,10)
  assert.ok(s.hydro.burned>state[2])
  assert.deepEqual(restore(save(s)),s)
})
test('闭环按电站优先和地块顺序预留流量，接两台泵不会重复配水，边缘不绕图',()=>{
  const s=demo()
  second(s)
  const h=F.hydro(s).networks[0]
  assert.deepEqual([h.supply,h.demand,h.used,h.starved],[6,7,5,1])
  assert.equal(F.water(s,F.get(s,117,13)).online,false)
  const a=restore(save(s));a.machines.reverse()
  const b=restore(save(a))
  for(const m of s.machines)if(F.water(s,m))assert.deepEqual(F.water(s,m),F.water(b,F.get(b,m.x,m.z)))
  up(s,118,15)
  up(s,118,12)
  assert.equal(F.water(s,F.get(s,118,12)).online,false)
  assert.equal(F.water(s,F.get(s,117,13)).online,true)
  add(s,116,13,'pump')
  assert.equal(F.hydro(s).networks[0].supply,12)
  assert.equal(F.hydro(s).networks[0].starved,0)
  add(s,127,0,'pipe')
  add(s,0,1,'pump')
  assert.equal(F.hydro(s).networks.length,3)
  assert.deepEqual(F.water(s,F.get(s,127,0)).ports,[])
})
test('燃油按时钟真实燃烧，断电不可自举，最后一桶耗尽后无虚构电力，供油恢复可重启',()=>{
  const s=stripped()
  ok(F.construct(s,'salt'))
  ok(F.remove(s,115,12))
  F.advance(s,12)
  assert.equal(F.power(s).capacity,0)
  add(s,115,12,'power')
  F.advance(s,7.5)
  ok(F.remove(s,115,12))
  assert.equal(F.power(s).capacity,48)
  const start=s.hydro.burned
  F.advance(s,20)
  assert.equal(s.hydro.burned-start,5)
  ok(F.remove(s,117,15))
  const m=F.get(s,118,15),before=s.hydro.burned,oil=m.buffer.oil
  assert.ok(oil>0)
  F.advance(s,20)
  assert.equal(s.hydro.burned,before+oil)
  assert.equal(F.power(s).capacity,0)
  assert.equal(F.status(s,m),'缺少原油')
  const salt=s.totals.salt
  F.advance(s,60)
  assert.equal(s.totals.salt,salt)
  ok(F.construct(s,'salt'))
  F.advance(s,10)
  assert.equal(F.power(s).thermal,48)
  assert.ok(s.totals.salt>salt)
})
test('六项试车顺序完整通关，真实改造、独立油源、锁定成绩、逾期重试及一次性奖金',t=>{
  let s=demo(),rewards=0
  for(let i=0;i<6;i++){
    if(i===1){
      ok(F.startHydro(s))
      F.advance(s,60)
      assert.equal(F.hydro(s).active,null)
      reject(s,()=>F.claimHydro(s))
      up(s,115,14);up(s,118,12)
    }
    if(i===2)up(s,118,15)
    if(i===3)second(s)
    if(i===4){
      up(s,115,14);up(s,118,15);up(s,118,12);up(s,117,13,2)
    }
    if(i===5){
      add(s,115,19,'miner');add(s,116,19,'steam');add(s,116,18,'pump')
      up(s,116,19,2)
    }
    const m=F.hydro(s).mission
    ok(F.startHydro(s))
    reject(s,()=>F.startHydro(s))
    s=restore(save(s),m.seconds)
    const h=F.hydro(s)
    assert.equal(h.ready,true,m.title)
    t.diagnostic([m.title,h.active.salt,h.active.burn,h.kw,m.seconds-h.active.seconds].join(' '))
    F.advance(s,60)
    assert.deepEqual(F.hydro(s).active,h.active)
    const before=s.coins
    ok(F.claimHydro(s));rewards+=m.reward
    assert.equal(s.coins,before+m.reward)
    reject(s,()=>F.claimHydro(s))
  }
  assert.equal(rewards,10590)
  assert.equal(F.hydro(s).done,true)
  reject(s,()=>F.startHydro(s))
  assert.deepEqual(restore(save(s)),s)
})
test('四种盐业联采轮换，单塔过一单，扩建后全过。旧港口报价和合同校验互相独立',()=>{
  for(const expand of [false,true]){
    let s=demo()
    const quotes=F.trade(s).offers
    first(s)
    assert.deepEqual(F.trade(s).offers.slice(0,4),quotes)
    if(expand){up(s,115,14,2);second(s);up(s,118,12,2);up(s,117,13,2)}
    for(let i=0;i<4;i++){
      const offer=F.trade(s).offers[4]
      assert.equal(offer.need.salt,[16,29,38,66][i])
      ok(F.sign(s,offer.id))
      const d=JSON.parse(save(s))
      d.state.commerce.active.id=offer.id.replace('h1-','n1-')
      assert.throws(()=>restore(JSON.stringify(d)))
      s=restore(save(s),offer.seconds)
      assert.equal(s.commerce.last.status,expand||!i?'won':'expired')
      assert.deepEqual(restore(save(s)),s)
    }
  }
})
test('格式 5 不自动改建，升级不改变旧厂，拒绝伪造的水务状态、设备和成绩',()=>{
  const old=JSON.parse(save(F.create()))
  old.version=5;delete old.state.hydro;delete old.state.totals.salt
  assert.deepEqual(restore(JSON.stringify(old)),F.create())
  old.state.tech.push('hydro')
  assert.throws(()=>restore(JSON.stringify(old)))
  const s=demo()
  ok(F.startHydro(s));F.advance(s,48)
  for(const bad of [h=>h.stage=7,h=>h.burned=-1,h=>h.active.finish.tick+=500,
    h=>h.active.finish.burn=h.burned+1,h=>h.active.finish.burn=8,h=>h.active.end=0,h=>h.active.salt=-1,h=>h.credit=1]){
    const obj=JSON.parse(save(s));bad(obj.state.hydro)
    assert.throws(()=>restore(JSON.stringify(obj)))
  }
})
test('八小时离线包含盐业联采、船队调度和试车，保留亚拍时间，停表、分段与逐拍状态一致',t=>{
  const s=demo()
  first(s);up(s,118,12)
  ok(V.launch(s,F.items,V.quote(s,F.items,0,1,1)))
  F.advance(s,30.12345);ok(V.collect(s,F.items,0))
  ok(D.configure(s,0,{ports:[1],strategy:'rate',reserve:0,min:0,batch:1}))
  ok(F.startHydro(s));ok(F.sign(s,F.trade(s).offers[4].id))
  s.paused=true
  assert.deepEqual(restore(save(s),28800),s)
  s.paused=false
  const bytes=save(s),a=restore(bytes,28800)
  const split=restore(save(restore(bytes,12.875)),28787.125)
  assert.deepEqual(a,split)
  t.diagnostic('盐晶增量 '+(a.totals.salt-s.totals.salt)+' 烧油 '+(a.hydro.burned-s.hydro.burned)+' 调度 '+a.dispatch.trips)
  assert.equal(a.commerce.last.status,'won')
  assert.ok(a.dispatch.trips>0&&F.hydro(a).ready)
  for(let i=0;i<115200;i++)F.advance(s,.25)
  assert.deepEqual(a,s)
})
