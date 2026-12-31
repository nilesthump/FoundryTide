'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {gunzipSync}=require('node:zlib')
const {fixture,source,when,fingerprint}=require('./sim.navigation.fixtures.js')
const {digest}=require('./commerce.fixtures.js')
const {campaign}=require('./sim.demo.js')
const F=require('../web/sim.js'),P=require('../web/plans.js'),D=require('../web/diagnose.js')
const V=require('../web/voyages.js')
require('../web/empire.js')
const {chart,samples,sheet}=JSON.parse(gunzipSync(readFileSync(fixture)))
const save=s=>F.encode(s,0)
const decode=(raw,ms=0)=>F.decode(raw,ms).state
const sandbox=()=>decode(JSON.stringify(global.FTSeed))
const copy=s=>decode(save(s))
const ok=r=>assert.equal(r.ok,true,r.message)
const refuse=(s,cmd)=>{
  const before=save(s)
  assert.equal(cmd().ok,false)
  assert.equal(save(s),before)
}
const sign=s=>{
  const offer=F.trade(s).offers[3]
  assert.ok(offer.id.startsWith('n1-'))
  ok(F.sign(s,offer.id))
  return offer
}
test('v3 两代真实商会引擎与 854 台老厂在零时、60 秒、8 小时下逐字段一致，保留旧图纸和目录',()=>{
  assert.deepEqual(fingerprint(F,chart.counts),chart)
  assert.deepEqual(chart.counts,[12,11,36,21,18,17,164])
  assert.equal(samples.length,4)
  for(const {rule,commit,save:sample,expected,name} of samples){
    assert.equal(commit,source[rule])
    assert.equal(sample.version,3)
    assert.equal(expected.length,when.length)
    const raw=JSON.stringify(sample)
    for(const [i,ms] of when.entries()){
      const s=decode(raw,ms)
      assert.equal(digest(3,s),expected[i],name+' '+ms)
      assert.deepEqual(s.fleet,V.init())
      assert.equal(s.totals.navigator,0)
      assert.deepEqual(copy(s),s)
      assert.equal(F.routes(s).length,37)
      assert.equal(F.quote(s,'navigator').count,118)
      if(!ms&&name.endsWith('joint')){
        assert.equal(F.trade(s).active.seconds,rule==='g1'?130:75)
        assert.equal(F.order(s).number,37)
      }
    }
    const s=decode(raw)
    const old=P.decode(sheet)
    ok(old)
    assert.equal(P.encode(old.plan),sheet)
    assert.deepEqual(old.plan.tiles,P.copy(s,{x:103,z:97},{x:111,z:101}).tiles)
    assert.deepEqual(P.materials(s,old.plan).missing,[])
    if(s.paused)continue
    const oldOrder=F.order(s),book=F.trade(s).active
    ok(F.research(s,'navigation'))
    ok(F.construct(s,'navigator'))
    assert.deepEqual(F.order(s),oldOrder)
    assert.deepEqual(F.trade(s).active,book)
    const expanded=copy(s)
    F.advance(expanded,140)
    assert.equal(expanded.commerce.last.id,book.id)
    assert.equal(expanded.totals.navigator,10)
    assert.equal(F.trade(expanded).offers.length,4)
  }
})
test('主线正常通关后研究、建造、交付，原有长约和出货量不变，冲突可取消',()=>{
  const s=campaign(35)
  refuse(s,()=>F.research(s,'navigation'))
  refuse(s,()=>F.place(s,107,93,'compass'))
  F.advance(s,3600)
  ok(F.claim(s))
  assert.equal(s.stage,36)
  const oldOffers=F.trade(s).offers
  assert.equal(oldOffers.length,3)
  assert.deepEqual(F.quote(s,'navigator').missing,['navigation'])
  ok(F.research(s,'navigation'))
  assert.deepEqual(F.trade(s).offers.slice(0,3),oldOffers)
  refuse(s,()=>F.research(s,'navigation'))
  const old=copy(s),coins=s.coins
  ok(F.place(s,107,93,'belt'))
  ok(F.place(s,120,120,'sender'))
  ok(F.setChannel(s,120,120,38))
  const blockers=F.quote(s,'navigator').conflicts
  assert.ok(blockers.some(p=>p.x===107&&p.z===93))
  assert.ok(blockers.some(p=>p.x===120&&p.z===120))
  refuse(s,()=>F.construct(s,'navigator'))
  ok(F.remove(s,120,120))
  ok(F.remove(s,107,93))
  const q=F.quote(s,'navigator')
  assert.equal(q.count,118)
  assert.equal(q.cost,3913)
  ok(F.construct(s,'navigator'))
  refuse(s,()=>F.construct(s,'navigator'))
  assert.equal(s.coins,coins-q.cost)
  assert.equal(F.get(s,107,93).type,'compass')
  assert.equal(F.items.navigator.value,230)
  assert.deepEqual(F.types.compass.recipe,{chip:1,circuit:1})
  assert.equal(F.power(s).used-F.power(old).used,125)
  F.advance(s,61.75)
  assert.equal(s.totals.navigator,0)
  F.advance(s,.25)
  assert.equal(s.totals.navigator,1)
  F.advance(s,80)
  assert.equal(s.totals.navigator,11)
  F.advance(old,142)
  assert.equal(s.coins-old.coins,11*230-q.cost)
  assert.deepEqual(F.order(s),F.order(old))
  assert.deepEqual(s.totals,{...old.totals,navigator:11})
  assert.deepEqual(s.machines.slice(0,old.machines.length),old.machines)
})
test('航海仪双进料独立追踪，停航后背压，复航后继续生产。图纸预算、旋转、研发门槛与落地',()=>{
  const s=sandbox(),m=F.get(s,107,93),report=D.scan(s,m)
  assert.deepEqual(report.branches.map(b=>b.goods),[['chip'],['circuit']])
  assert.equal(report.lanes,8)
  assert.equal(report.cycles,0)
  for(const [channel,goods] of [[38,'chip'],[43,'circuit']]){
    const port=F.routes(s).find(p=>p.channel===channel).sender
    ok(F.setChannel(s,port.x,port.z,0))
    assert.deepEqual(D.scan(s,m).root.missing,[goods])
    F.advance(s,240)
    const count=s.totals.navigator
    assert.equal(port.item,goods)
    F.advance(s,80)
    assert.equal(s.totals.navigator,count)
    ok(F.setChannel(s,port.x,port.z,channel))
    F.advance(s,120)
    assert.ok(s.totals.navigator>count)
  }
  const section=P.named(P.copy(s,{x:103,z:91},{x:111,z:93}),'导航双进料')
  ok(section)
  const {plan}=P.decode(P.encode(section.plan))
  const budget=P.materials(s,plan)
  assert.equal(budget.counts.compass,1)
  assert.equal(budget.counts.receiver,2)
  assert.equal(budget.watts,18)
  assert.deepEqual(budget.missing,[])
  const pos={x:60,z:110}
  assert.deepEqual(P.layout(plan,pos,4),P.layout(plan,pos))
  const legacy=decode(JSON.stringify(samples[0].save))
  assert.deepEqual(P.materials(legacy,plan).missing,['navigation'])
  refuse(legacy,()=>P.apply(legacy,P.layout(plan,pos)))
  for(let dir=0;dir<4;dir++){
    const tiles=P.layout(plan,pos,dir),r=P.apply(s,tiles)
    ok(r)
    assert.equal(r.cost,budget.cost)
    const t=tiles.find(t=>t.type==='compass')
    assert.equal(F.get(r.state,t.x,t.z).dir,dir)
    assert.equal(F.routes(r.state).length,45)
  }
})
test('远洋特供四单轮换，实测装配台与上游产能瓶颈，扩产可连续履约',()=>{
  for(const [compass,lab,expected] of [[1,1,1],[2,1,3],[3,1,3],[3,2,4]]){
    let s=sandbox()
    for(const [z,level] of [[93,compass],[42,lab]])
      for(let n=1;n<level;n++)ok(F.upgrade(s,107,z))
    for(let round=0;round<8;round++){
      const offers=F.trade(s).offers
      assert.equal(offers.length,4)
      offers[3].need.navigator=0
      const offer=sign(s)
      assert.equal(offer.need.navigator,[8,11,14,20][round%4])
      assert.equal(offer.seconds,[72,75,90,96][round%4])
      assert.equal(offer.kind,'远洋特供')
      assert.equal(offer.rep,9)
      const before=s.coins
      assert.equal(F.trade(s).active.done.navigator,0)
      const result=F.decode(save(s),offer.seconds*1000)
      s=result.state
      const won=round%4<expected
      const sales=Object.entries(result.totals).reduce((v,[k,n])=>v+n*F.items[k].value,0)
      assert.equal(s.coins-before,sales+(won?offer.deposit+offer.reward:0))
      assert.equal(s.commerce.last.status,won?'won':'expired')
      refuse(s,()=>F.sign(s,offer.id))
    }
    assert.equal(s.commerce.won,expected*2)
    assert.equal(s.commerce.rep,18*expected)
  }
})
test('新单与航运同场，签约锁定宽限时间，离线 8 小时与逐拍完全相同，航次独立收款',()=>{
  const s=sandbox()
  ok(F.upgrade(s,107,93))
  for(let round=0;round<3;round++){
    const offer=sign(s)
    F.advance(s,offer.seconds)
    assert.equal(s.commerce.last.status,'won')
  }
  F.advance(s,0.111)
  ok(F.policy(s,'grace'))
  const offer=sign(s)
  assert.equal(offer.seconds,135)
  ok(F.policy(s,'premium'))
  assert.equal(F.trade(s).active.seconds,135)
  const ticket=V.quote(s,F.items,0,5,1)
  ok(ticket)
  ok(V.launch(s,F.items,ticket))
  assert.equal(F.trade(s).active.done.navigator,0)
  s.paused=true
  assert.deepEqual(decode(save(s),28800000),s)
  s.paused=false
  const offline=decode(save(s),28800000)
  for(let i=0;i<115200;i++)F.advance(s,.25)
  assert.deepEqual(s,offline)
  assert.equal(F.trade(s).last.status,'won')
  assert.equal(F.trade(s).last.coins,offer.reward)
  assert.equal(s.fleet.orders.length,1)
  assert.equal(s.fleet.visits[5],0)
  ok(V.collect(s,F.items,0))
  refuse(s,()=>V.collect(s,F.items,0))
  ok(F.claim(s))
  assert.equal(F.order(s).number,38)
  assert.deepEqual(copy(s),s)
})
test('拒绝 v3 冒用新字段、矿点、在途物，拒绝 v4 缺字段和错配报价',()=>{
  function reject(raw,mutate){
    const doc=JSON.parse(raw)
    mutate(doc.state)
    assert.throws(()=>decode(JSON.stringify(doc)))
  }
  const old=JSON.stringify(samples[0].save)
  for(const mutate of [
    s=>s.fleet=V.init(),s=>s.tech.push('navigation'),s=>s.totals.navigator=0,
    s=>s.machines.find(m=>m.type==='belt').item='navigator',
    s=>Object.assign(s.machines.find(m=>m.type==='miner'),{x:38,z:2})
  ])reject(old,mutate)
  const compressed=JSON.stringify(samples.find(r=>r.name==='g2-compact').save)
  reject(compressed,s=>s.machines.find(m=>m[0]==='belt')[5]='navigator')
  const fresh=save(F.create())
  reject(fresh,s=>s.totals.navigator=1)
  reject(fresh,s=>s.machines.find(m=>m.type==='belt').item='navigator')
  const s=sandbox()
  sign(s)
  const raw=save(s)
  for(const mutate of [
    s=>delete s.fleet,s=>delete s.totals.navigator,s=>s.fleet.spent.navigator=100,
    s=>s.commerce.active.id='g2-36-0-3-none',s=>s.commerce.active.id='n1-36-0-2-none',
    s=>s.commerce.active.id='n1-35-0-3-none',s=>s.commerce.active.id='n2-36-0-3-none',
    s=>s.commerce.active.base.navigator++,s=>s.machines.find(m=>m.type==='compass').buffer.chip=3
  ])reject(raw,mutate)
})
