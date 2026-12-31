'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {gunzipSync}=require('node:zlib')
const {source,when,fixture,digest}=require('./commerce.fixtures.js')
const F=require('../web/sim.js')
const ok=r=>assert.equal(r.ok,true,r.message)
const save=s=>F.encode(s,0)
const read=s=>F.decode(save(s),0).state
const repair=s=>ok(F.place(s,12,9,'belt',0))
const offer=(s,i=0)=>F.trade(s).offers[i]
function sign(s,i=0){const o=offer(s,i);ok(F.sign(s,o.id));return o}
function reject(s,action){
  const before=save(s)
  assert.equal(action().ok,false)
  assert.equal(save(s),before)
}
function career(){
  const s=F.create()
  repair(s)
  for(let i=0;i<3;i++){
    sign(s,2)
    F.advance(s,64)
    assert.equal(F.trade(s).last.status,'won')
  }
  assert.equal(s.commerce.rep,27)
  return s
}
test('R01 正式版旧档 8 份 × 3 组离线时长，保持旧引擎逐字段结果',t=>{
  const entries=JSON.parse(gunzipSync(readFileSync(fixture)))
  assert.equal(entries.length,8)
  for(const row of entries){
    const {name,save:sample,commit,expected}=row,v=sample.version
    assert.equal(commit,source[v])
    assert.equal(expected.length,when.length)
    if(name==='v2-compact')assert.ok(Array.isArray(sample.state.machines[0]))
    for(const [i,ms] of when.entries()){
      const s=F.decode(JSON.stringify(sample),ms).state
      assert.equal(digest(v,s),expected[i],name+' '+ms)
      const fresh=F.create()
      assert.deepEqual(s.commerce,fresh.commerce)
      assert.deepEqual(s.fleet,fresh.fleet)
      assert.equal(s.totals.navigator,0)
      assert.deepEqual(s,read(s))
      if(name==='v1-complete')assert.equal(F.order(s).number,7)
      if(name==='v2-endless')assert.equal(F.order(s).number,41)
    }
  }
  t.diagnostic('原版与迁移后布局、库存、进度、时钟、收入和在途商品均匹配')
})

test('新厂可直接签稳健单，按新交付计量，提前返还押金，拒绝重复、失效或无力支付的报价',()=>{
  const s=F.create(),old=save(s),b=F.trade(s)
  assert.deepEqual(b.offers.map(o=>o.kind),['稳健','加急','联合采购'])
  b.offers[0].need.ore=1
  b.policies[0].cost=1
  assert.equal(save(s),old)
  assert.equal(offer(s).need.ore,12)
  assert.notEqual(F.trade(s).policies[0].cost,1)
  F.advance(s,48)
  assert.ok(s.totals.ore>12)
  const copy=read(s),o=sign(s)
  assert.equal(s.coins,copy.coins-o.deposit)
  assert.deepEqual(F.trade(s).active.done,{ore:0})
  assert.equal(F.trade(s).offers.length,0)
  reject(s,()=>F.sign(s,o.id))
  reject(s,()=>F.policy(s,'insurance'))
  F.advance(s,18);F.advance(copy,18)
  const result=F.trade(s)
  assert.equal(result.active,null)
  assert.equal(result.last.status,'won')
  assert.equal(s.coins,copy.coins+o.reward)
  assert.equal(result.rep,o.rep)
  assert.equal(result.won,1)
  assert.equal(result.lost,0)
  assert.equal(result.offers.length,3)
  reject(s,()=>F.sign(s,o.id))
  reject(s,()=>F.abandon(s))
  const poor=read(s)
  poor.coins=0
  assert.ok(F.trade(poor).offers.every(x=>!x.ok))
  reject(poor,()=>F.sign(poor,offer(poor).id))
  reject(poor,()=>F.policy(poor,'insurance'))
})

test('同一批货物独立验收主线和联采，领取主线不清除另一种货物的交付基线',()=>{
  const s=F.create()
  repair(s)
  const q=sign(s,2)
  F.advance(s,20)
  assert.ok(F.order(s).ready)
  const progress=F.trade(s).active
  ok(F.claim(s))
  assert.deepEqual(F.trade(s).active,progress)
  assert.deepEqual(F.trade(read(s)).active,progress)
  F.advance(s,20)
  const during=F.trade(s).active
  assert.ok(during.done.ore>=during.need.ore&&during.done.ingot<during.need.ingot)
  F.advance(s,5)
  const r=F.trade(s)
  assert.equal(r.last.id,q.id)
  assert.equal(r.last.status,'won')
  assert.equal(F.order(s).number,2)
  assert.equal(s.commerce.rep,9)
  assert.deepEqual(s,read(s))
})

test('精确到签约微秒的截止时刻，暂停和回拨不前进，逾期后的新到货不能挽回订单',()=>{
  const s=F.create()
  F.advance(s,.1875)
  const o=sign(s,1)
  s.paused=true
  assert.deepEqual(F.decode(save(s),28800000).state,s)
  s.paused=false
  assert.deepEqual(F.decode(F.encode(s,333),0).state,s)
  F.advance(s,o.seconds-.000001)
  assert.equal(F.trade(s).active.remaining,1)
  const deadline=read(s)
  F.advance(deadline,.000001)
  assert.equal(deadline.commerce.last.status,'expired')
  assert.equal(F.trade(deadline).last.coins,-o.deposit)
  assert.equal(deadline.commerce.lost,1)
  repair(s)
  const restored=F.decode(save(s),28800000)
  assert.equal(restored.state.commerce.last.status,'expired')
  assert.ok(restored.totals.ingot>o.need.ingot)
  assert.equal(restored.state.commerce.rep,0)
  const snap=F.decode(F.encode(restored.state,28800000),28800000)
  assert.equal(snap.coins,0)
  assert.deepEqual(snap.state,restored.state)
})

test('达标与截止同拍，交付优先，晚一拍则只结算普通销售',()=>{
  const s=F.create()
  // The starter ore line ships at tick 4 and then every 6 ticks. Pause its
  // production with zero power until tick 110, then restore it for 70 ticks.
  ok(F.remove(s,10,12));ok(F.remove(s,11,13))
  sign(s)
  F.advance(s,110/4)
  const late=read(s)
  for(const q of [s,late]){
    if(q===late)F.advance(q,.25)
    ok(F.place(q,10,12,'power'))
    ok(F.place(q,11,13,'power'))
    F.advance(q,3600)
    assert.equal(q.commerce.last.tick,180)
    assert.equal(q.commerce.last.status,q===late?'expired':'won')
  }
})

test('政策购买与切换互斥，签约锁价，放弃不额外退款，升级增加奖金',()=>{
  const s=career()
  F.advance(s,300)
  const r=F.trade(s)
  assert.equal(r.bonus,12)
  assert.equal(r.level,3)
  const prices=Object.fromEntries(r.policies.map(p=>[p.id,p.cost]))
  const balance=s.coins
  const quote=offer(s)
  ok(F.policy(s,'insurance'))
  reject(s,()=>F.policy(s,'insurance'))
  reject(s,()=>F.sign(s,quote.id))
  const q=sign(s,1)
  ok(F.policy(s,'grace'))
  assert.equal(F.trade(s).active.policy,'insurance')
  assert.equal(F.trade(read(s)).active.seconds,q.seconds)
  ok(F.abandon(s))
  assert.equal(s.coins,balance-prices.insurance-prices.grace-q.deposit+Math.floor(q.deposit*.8))
  assert.equal(F.trade(s).last.status,'abandoned')
  assert.equal(s.commerce.lost,1)
  reject(s,()=>F.abandon(s))
  const grace=offer(s)
  ok(F.policy(s,'none'))
  const baseline=offer(s)
  assert.equal(grace.seconds,Math.ceil(baseline.seconds*1.4))
  ok(F.policy(s,'premium'))
  const extra=sign(s)
  assert.ok(extra.reward>baseline.reward)
  const wallet=s.coins
  ok(F.policy(s,'insurance'))
  assert.equal(s.coins,wallet)
  assert.equal(F.trade(s).policies.filter(p=>p.selected).length,1)
  const copy=read(s)
  F.advance(copy,1000)
  assert.equal(F.trade(copy).last.coins,extra.reward)
  assert.equal(copy.commerce.policy,'insurance')
  reject(copy,()=>F.policy(copy,'constructor'))
  assert.deepEqual(copy,read(copy))
})

test('8 小时跨周期快进与逐拍结果完全一致，签约、保费和奖金只结算一次',()=>{
  for(const repaired of [false,true]){
    const s=career()
    ok(F.policy(s,'insurance'))
    if(!repaired)ok(F.remove(s,12,9))
    F.advance(s,15.111)
    const offer=sign(s,1)
    const start=s.coins
    const fast=F.decode(save(s),28800000)
    for(let t=0;t<115200;t++)F.advance(s,.25)
    assert.deepEqual(s,fast.state)
    const expected=repaired?offer.deposit+offer.reward:offer.refund
    const income=Object.entries(fast.totals).reduce((a,[k,n])=>a+n*F.items[k].value,0)
    assert.equal(s.coins,start+income+expected)
    assert.equal(s.commerce.last.status,repaired?'won':'expired')
    assert.equal(fast.coins,income+expected)
  }
})

test('拒绝无效合同、基线、过期委托、伪造政策、非法结果和 v2 字段混入',()=>{
  const s=career()
  sign(s,2)
  const raw=save(s)
  for(const mutate of [
    (c,d)=>d.version=2,c=>c.extra=1,c=>c.owned.push('insurance','insurance'),c=>c.policy='premium',
    c=>c.rep++,c=>c.last.status='invalid',c=>c.last.tick=-1,c=>c.last=false,c=>c.last.id='g1-1-9-1-none',
    c=>c.active.id='g1-0-3-2-insurance',c=>c.active.id='g1-0-3-2-none-suffix',
    c=>c.active.reward=1e7,c=>c.active.base.ore=1e7,c=>c.active.sub=250000,c=>c.active.start++,
    c=>c.active.base={},c=>c.active.base.ingot=-1,c=>c.active=false,
    (c,d)=>d.state.tick+=1e6
  ]){
    const data=JSON.parse(raw)
    mutate(data.state.commerce,data)
    assert.throws(()=>F.decode(JSON.stringify(data),0),/存档损坏或版本不兼容/)
  }
  assert.equal(save(s),raw)
})

test('同一沙盒三种风险真实分化，签委托不影响远洋长约、实际产量及原有航线',()=>{
  const {empire}=require('./sim.demo.js')
  const baseline=empire()
  const clean=read(baseline)
  F.advance(clean,130)
  for(const [index,status] of ['won','expired','won'].entries()){
    const s=read(baseline)
    const q=sign(s,index)
    if(index===2)assert.deepEqual(q.need,{core:20,chip:10,cell:7})
    const online=read(s)
    for(let n=0;n<520;n++)F.advance(online,.25)
    const offline=F.decode(save(s),130000).state
    assert.deepEqual(offline,online)
    assert.equal(F.trade(online).last.status,status)
    assert.equal(F.order(online).number,37)
    assert.deepEqual(F.order(online),F.order(clean))
    assert.equal(online.coins,clean.coins+(status==='won'?q.reward:-q.deposit))
    assert.deepEqual({...online,commerce:clean.commerce,coins:clean.coins},clean)
  }
})

test('不同进度、轮次、各数量组合的物品和采购方都有定义，最高声望与赤字保护正常',()=>{
  const s=F.create()
  let max=0
  for(let stage=0;stage<=42;stage++){
    s.stage=stage
    for(let j=0;j<18;j++){
      const board=F.trade(s)
      assert.equal(board.offers.length,3)
      for(const o of board.offers){
        assert.ok(F.regions[o.region])
        assert.ok(Number.isSafeInteger(o.deposit)&&o.deposit>o.refund&&o.reward>0)
        assert.ok(Object.keys(o.need).length===(o.kind==='联合采购'?(stage>=12?3:2):1))
        for(const [k,n] of Object.entries(o.need)){
          assert.ok(F.items[k])
          assert.ok(Number.isInteger(n)&&n>0)
        }
      }
      // Force a new round through actual signing and abandonment. All targets
      // are inspected and no synthetic state is used as an old-save oracle.
      s.coins=1e6
      sign(s,j%3)
      ok(F.abandon(s))
      max=Math.max(max,s.commerce.lost)
    }
  }
  assert.equal(max,43*18)
  const c=career()
  for(let n=0;n<7;n++){
    sign(c,2)
    F.advance(c,64)
  }
  const top=F.trade(c)
  assert.equal(top.rep,90)
  assert.equal(top.level,5)
  assert.equal(top.nextRep,null)
  assert.equal(top.bonus,25)
  const q=sign(c)
  c.coins=0
  reject(c,()=>F.policy(c,'premium'))
  ok(F.abandon(c))
  assert.equal(c.coins,0)
  assert.equal(F.trade(c).last.coins,-q.deposit)
})

test('g1 旧约保持 130 秒，g2 新船期只影响新签合同，未识别版本拒绝导入',()=>{
  const {campaign}=require('./sim.demo.js')
  const s=campaign(1),q=sign(s,2)
  assert.equal(q.id,'g2-1-0-2-none')
  assert.equal(q.seconds,54)
  const old=F.decode(save(s).replace(q.id,'g1-1-0-2-none'),0).state
  assert.equal(F.trade(old).active.seconds,130)
  assert.throws(()=>F.decode(save(s).replace(q.id,'g3-1-0-2-none'),0))
  ok(F.remove(old,12,9))
  F.advance(old,70)
  const resume=read(old)
  assert.equal(F.trade(resume).active.remaining,60)
  F.advance(resume,60)
  assert.equal(F.trade(resume).last.status,'expired')
  assert.ok(F.trade(read(resume)).offers.every(o=>o.id.startsWith('g2-')))
})
