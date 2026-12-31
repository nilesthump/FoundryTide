'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const V=require('../web/voyages.js')
const {campaign,empire}=require('./sim.demo.js')
const save=s=>F.encode(s,0)
const read=s=>F.decode(save(s),0).state
const ok=r=>assert.equal(r.ok,true,r.message)
const quote=(s,ship=0,id=0,n=1)=>V.quote(s,F.items,ship,id,n)
const book=(s,q)=>V.launch(s,F.items,q)
const collect=(s,ship=0)=>V.collect(s,F.items,ship)
const inspect=(s,ship=0)=>V.manifest(s,F.items,s.fleet.orders.find(o=>o.ship===ship))
function reject(s,action){
  const before=save(s)
  const result=action()
  assert.equal(result.ok,false,result.message)
  assert.equal(save(s),before)
  return result.message
}
function depart(s,ship=0,id=0,n=1){
  const q=quote(s,ship,id,n)
  ok(q)
  ok(book(s,q))
  return q
}
function trip(s,ship=0,id=0,n=1){
  const q=depart(s,ship,id,n)
  F.advance(s,q.seconds)
  const result=collect(s,ship)
  ok(result)
  assert.equal(result.net,q.net)
  return q
}
function buy(s,ship){
  const offer=V.shipQuote(s,F.items,ship),money=s.coins
  ok(offer)
  const stock=Object.keys(offer.need).map(k=>[k,V.stock(s,k)])
  ok(V.upgrade(s,F.items,ship,offer.level))
  assert.equal(s.coins,money-offer.cost)
  for(const [k,before] of stock)assert.equal(V.stock(s,k),before-offer.need[k])
  return offer
}

// Normal campaign commands and production supply every ship and cargo lot.
// The starter iron line was converted to ingots during the campaign.
let factory
function equipped(){
  if(!factory){
    const s=empire()
    ok(F.place(s,16,8,'miner',0))
    ok(F.place(s,17,8,'hub',0))
    F.advance(s,600)
    factory=save(s)
  }
  return F.decode(factory,0).state
}

test('出航重算采购、燃料与回款，不能重复出货或提前结算',()=>{
  const s=F.create()
  assert.deepEqual(V.stats(s),{trips:0,seals:0,profit:0,refresh:90})
  assert.match(quote(s).message,/铁矿/)
  reject(s,()=>book(s,quote(s)))
  reject(s,()=>book(s,null))
  F.advance(s,12)
  for(const args of [[1,0,1],[0,6,1],[0,-1,1],[0,0,2],[0,0,.5],[0,0,0]]){
    reject(s,()=>book(s,quote(s,...args)))
  }
  for(let i=1;i<V.ports.length;i++)assert.match(quote(s,0,i).message,/主线/)
  const q=quote(s),before=read(s)
  ok(q)
  assert.deepEqual(q.need,{ore:8})
  assert.deepEqual([q.pct,q.purchase,q.fuel,q.cost,q.gross,q.net,q.seconds],[128,8,1,9,10,1,18])
  const poor=read(s)
  poor.coins=q.cost-1
  reject(poor,()=>book(poor,q))
  ok(book(s,{...q,need:{ore:1},cost:0,gross:1e6,seconds:0}))
  assert.deepEqual(s.totals,before.totals)
  assert.deepEqual(F.order(s),F.order(before))
  assert.deepEqual(s.commerce,before.commerce)
  assert.equal(V.stock(s,'ore'),0)
  assert.equal(s.coins,before.coins-9)
  assert.equal(inspect(s).progress,0)
  assert.equal(inspect(s).left,18)
  reject(s,()=>book(s,q))
  reject(s,()=>collect(s))
  F.advance(s,18)
  F.advance(before,18)
  const result=collect(s)
  ok(result)
  assert.equal(s.coins,before.coins+1)
  assert.deepEqual(s.totals,before.totals)
  assert.deepEqual(V.stats(s),{trips:1,seals:1,profit:1,refresh:60})
  reject(s,()=>collect(s))
  assert.deepEqual(read(s),s)
})

test('同港连续发运会压价，行情刷新时旧票失效，亏损航次按出航价结算',()=>{
  const s=F.create()
  F.advance(s,12)
  for(const [i,pct] of [128,120,112].entries()){
    const q=trip(s)
    assert.equal(q.pct,pct)
    assert.equal(V.demand(s.fleet,0,s.tick),i+1)
  }
  assert.equal(V.stats(s).profit,0)
  assert.equal(V.stats(s).seals,2)
  const previous=quote(s)
  ok(previous)
  assert.equal(previous.pct,104)
  assert.equal(V.price(s,0,1),132)
  F.advance(s,24)
  assert.equal(V.price(s,0),132)
  assert.equal(V.demand(s.fleet,0,s.tick),2)
  assert.match(reject(s,()=>book(s,previous)),/报价/)
  F.advance(s,449)
  assert.equal(V.demand(s.fleet,0,s.tick),0)
  const control=read(s)
  const loss=depart(s)
  assert.equal(loss.pct,105)
  assert.equal(loss.net,-1)
  F.advance(s,18)
  F.advance(control,18)
  assert.notEqual(V.price(s,0),loss.pct)
  assert.equal(inspect(s).pct,loss.pct)
  const bill=collect(s)
  ok(bill)
  assert.equal(bill.net,-1)
  assert.equal(s.coins,control.coins-1)
  assert.equal(V.stats(read(s)).profit,-1)
})

test('航次保留微秒余量，暂停与离线共用生产时钟，超时归港只允许一次人工结算',()=>{
  const s=F.create()
  F.advance(s,12.123456)
  const q=depart(s)
  assert.equal(s.fleet.orders[0].sub,123456)
  s.paused=true
  const frozen=save(s)
  F.advance(s,3600)
  assert.equal(save(s),frozen)
  assert.deepEqual(F.decode(frozen,86400000).state,s)
  s.paused=false
  const saved=save(s)
  const offline=F.decode(saved,17999).state
  F.advance(s,17.999)
  assert.deepEqual(offline,s)
  F.advance(s,.000999)
  assert.equal(s.tick,s.fleet.orders[0].end)
  assert.equal(s.micros,123455)
  assert.equal(inspect(s).ready,false)
  assert.equal(inspect(s).left,1)
  assert.ok(inspect(s).progress>.99999&&inspect(s).progress<1)
  reject(s,()=>collect(s))
  F.advance(s,.000001)
  assert.equal(inspect(s).ready,true)
  assert.equal(inspect(s).left,0)
  assert.equal(inspect(s).progress,1)
  ok(collect(s))
  const result=F.decode(saved,86400000)
  assert.equal(result.seconds,F.MAX_IDLE)
  const late=result.state
  assert.equal(inspect(late).ready,true)
  assert.equal(V.stats(late).trips,0)
  assert.equal(V.stats(late).profit,0)
  const wallet=late.coins
  ok(collect(late))
  assert.equal(late.coins,wallet+q.gross)
  const reloaded=read(late)
  reject(reloaded,()=>collect(reloaded))
})

test('升级消耗货物并改变时长和容量，多船同港使旧报价失效，归港可乱序结算',()=>{
  const s=equipped()
  reject(s,()=>V.upgrade(s,F.items,0,2))
  reject(s,()=>V.upgrade(s,F.items,1,1))
  reject(s,()=>V.upgrade(s,F.items,2,1))
  const q=depart(s)
  reject(s,()=>V.upgrade(s,F.items,0,2))
  F.advance(s,q.seconds)
  ok(collect(s))
  reject(s,()=>V.upgrade(s,F.items,0,3))
  const obsolete=quote(s,0,1)
  const level=buy(s,0)
  assert.deepEqual(level.need,{gear:4,ingot:12})
  assert.equal(level.cost,620+4*14+12*5)
  reject(s,()=>book(s,obsolete))
  assert.equal(quote(s,0,0,3).ok,false)
  const double=trip(s,0,1,2)
  assert.deepEqual(double.need,{gear:8,ingot:8})
  assert.equal(double.seconds,26)
  assert.equal(double.fuel,20)
  assert.equal(V.stats(s).seals,2)
  buy(s,1)
  assert.deepEqual(s.fleet.berths,[2,1])
  reject(s,()=>V.upgrade(s,F.items,2,1))
  const old=quote(s,1,0)
  ok(old)
  const first=depart(s,0,0,2)
  assert.match(reject(s,()=>book(s,old)),/报价/)
  const second=depart(s,1,0)
  assert.equal(second.pct,first.pct-16)
  assert.equal(inspect(s,0).pct,first.pct)
  assert.deepEqual(read(s),s)
  F.advance(s,16)
  ok(collect(s,0))
  reject(s,()=>collect(s,1))
  depart(s,0,5)
  F.advance(s,2)
  ok(collect(s,1))
  reject(s,()=>collect(s,0))
  assert.deepEqual(s.fleet.orders.map(o=>o.ship),[0])
  assert.deepEqual(read(s),s)
})

test('极光群岛还需星图导航和五份实际交付的航海仪，船货回购不冲减研发与交付',()=>{
  const s=campaign(36)
  assert.match(reject(s,()=>book(s,quote(s,0,5))),/星图导航/)
  ok(F.research(s,'navigation'))
  ok(F.construct(s,'navigator'))
  assert.match(reject(s,()=>book(s,quote(s,0,5))),/航海仪 × 5/)
  F.advance(s,100)
  const delivered={...s.totals},order=F.order(s)
  const q=depart(s,0,5)
  assert.equal(q.seconds,108)
  assert.deepEqual(q.need,{navigator:5,vessel:2,engine:4})
  assert.equal(q.purchase,2490)
  assert.equal(q.cost,2805)
  assert.equal(V.stock(s,'navigator'),0)
  assert.deepEqual(s.totals,delivered)
  assert.deepEqual(F.order(s),order)
  assert.ok(F.unlocked(read(s),'compass'))
})

test('由正常主线与产线装满六港，三船升满级，48 次结算获得全部 18 枚航印',t=>{
  let s=equipped()
  const start=s.tick
  assert.equal(s.stage,36)
  assert.ok(s.tech.includes('navigation'))
  assert.deepEqual(s.fleet,V.init())
  assert.equal(V.ports.length,6)
  let net=0
  for(let round=1;round<=8;round++){
    for(let id=0;id<6;){
      const tickets=[]
      for(let ship=0;ship<s.fleet.berths.length&&id<6;ship++){
        tickets.push(depart(s,ship,id++))
      }
      F.advance(s,Math.max(...tickets.map(q=>q.seconds)))
      for(const q of tickets.reverse()){
        const result=collect(s,q.ship)
        ok(result)
        assert.equal(result.net,q.net)
        net+=q.net
      }
      const seals=V.stats(s).seals
      if(seals>=2&&s.fleet.berths.length===1)buy(s,1)
      if(seals>=7&&s.fleet.berths.length===2)buy(s,2)
      for(const ship of s.fleet.berths.keys()){
        if(s.fleet.berths[ship]===1)buy(s,ship)
        if(seals>=4&&s.fleet.berths[ship]===2)buy(s,ship)
      }
    }
    s=read(s)
    const stats=V.stats(s)
    assert.deepEqual(s.fleet.visits,Array(6).fill(round))
    assert.equal(stats.trips,round*6)
    assert.equal(stats.seals,round<3?6:round<8?12:18)
    assert.equal(stats.profit,net)
  }
  assert.deepEqual(s.fleet.berths,[3,3,3])
  assert.deepEqual(s.fleet.orders,[])
  assert.deepEqual(s.fleet.spent,{
    ore:64,gear:50,wire:6,ingot:68,circuit:48,copper:32,engine:76,
    cell:40,vessel:36,chip:48,navigator:55
  })
  t.diagnostic('48 次航行共用 '+(s.tick-start)/4+' 模拟秒，航运净利 '+net+' 金')
  reject(s,()=>V.upgrade(s,F.items,0,4))
  reject(s,()=>V.upgrade(s,F.items,3,1))
  F.advance(s,630)
  const initial=V.price(s,0)
  for(let ship=0;ship<3;ship++){
    const q=depart(s,ship,0,4)
    assert.equal(q.pct,initial-8*Math.min(ship*4,6))
    assert.equal(q.fuel,3)
    assert.equal(q.seconds,13)
    assert.deepEqual(q.need,{ore:32})
  }
  s=read(s)
  assert.equal(V.demand(s.fleet,0,s.tick),6)
  F.advance(s,13)
  for(const ship of [1,2,0])ok(collect(s,ship))
  assert.equal(V.stats(s).seals,18)
  assert.equal(V.stats(read(s)).trips,51)
})

function corrupt(s,change){
  const data=JSON.parse(save(s))
  change(data.state.fleet)
  assert.throws(()=>F.decode(JSON.stringify(data),0),undefined,String(change))
}
test('拒绝越界的船只、载量、时钟、库存、航印、报价记录和重复船单',()=>{
  const s=F.create()
  F.advance(s,22.123456)
  depart(s)
  assert.deepEqual(read(s),s)
  for(const change of [
    f=>delete f.spent,f=>f.unknown=0,f=>f.berths=[],f=>f.berths=[4],
    f=>f.berths.push(1),f=>f.berths[0]=3,f=>f.spent.ore=7,
    f=>f.spent.ore=s.totals.ore+1,f=>f.spent.unknown=1,
    f=>f.orders[0].ship=1,f=>f.orders[0].n=0,f=>f.orders[0].n=2,
    f=>f.orders[0].start++,f=>f.orders[0].end--,f=>f.orders[0].sub++,
    f=>f.orders[0].sub=-1,f=>f.orders[0].sub=250000,
    f=>f.orders[0].id=6,f=>f.orders[0].pressure=7,f=>f.orders[0].extra=1,
    f=>f.visits[0]=-1,f=>f.visits[1]=1,f=>f.visits.pop(),
    f=>f.pressure[0]=0,f=>f.last[0]=-1,f=>f.profit=.25
  ])corrupt(s,change)
  const pair=equipped()
  trip(pair)
  trip(pair,0,1)
  buy(pair,1)
  depart(pair)
  depart(pair,1,1)
  assert.deepEqual(read(pair),pair)
  corrupt(pair,f=>f.orders[1].ship=0)
})

test('账本核对船坞用料、各港批量、同港首次压价和无结算时的利润',()=>{
  const s=F.create()
  F.advance(s,22)
  depart(s)
  F.advance(s,1)
  for(const change of [
    f=>f.profit=1,f=>f.orders[0].pressure=6,f=>f.pressure[0]=6,
    f=>f.last[0]++,f=>f.spent.ore++,f=>f.spent.ingot=1
  ])corrupt(s,change)
  F.advance(s,17)
  ok(collect(s))
  corrupt(s,f=>f.berths[0]=2)
  depart(s)
  assert.deepEqual(read(s),s)
  for(const change of [
    f=>f.orders[0].pressure=6,f=>f.pressure[0]=1,
    f=>f.profit=1e12,f=>f.profit=-1e12
  ])corrupt(s,change)
  const p=equipped()
  trip(p)
  trip(p,0,1)
  buy(p,1)
  buy(p,0)
  assert.deepEqual(read(p),p)
  for(const change of [
    f=>f.spent.gear--,f=>f.spent.gear+=4,f=>f.spent.ingot++,
    f=>f.spent.ore+=16,f=>delete f.spent.wire,f=>f.spent.motor=1,
    f=>f.berths[0]=1
  ])corrupt(p,change)
})

test('同一时刻两船出航后先收快船，压力保留已回款的批次，慢船可跨槽再结算',()=>{
  let s=equipped()
  trip(s)
  trip(s,0,1)
  buy(s,1)
  buy(s,1)
  const slow=depart(s,0,2)
  const fast=depart(s,1,2,2)
  assert.equal(fast.pct,slow.pct-8)
  assert.equal(s.fleet.orders[0].start,s.fleet.orders[1].start)
  assert.equal(s.fleet.orders[0].sub,s.fleet.orders[1].sub)
  F.advance(s,fast.seconds)
  ok(collect(s,1))
  reject(s,()=>collect(s,0))
  s=read(s)
  assert.equal(s.fleet.pressure[2],3)
  assert.equal(inspect(s).pct,slow.pct)
  F.advance(s,180-fast.seconds)
  s=read(s)
  assert.equal(V.demand(s.fleet,2,s.tick),1)
  assert.equal(collect(s).pct,slow.pct)
  assert.equal(read(s).fleet.visits[2],2)
})

test('同一拍按微秒记录出航顺序，拒绝逆序、降压与归港过早的隐含航次',()=>{
  const s=equipped()
  trip(s)
  trip(s,0,1)
  buy(s,1)
  depart(s,0,2)
  F.advance(s,.000001)
  depart(s,1,1)
  F.advance(s,.000001)
  assert.deepEqual(read(s),s)
  corrupt(s,f=>f.orders.reverse())
  corrupt(s,f=>f.orders[1].pressure=3)
  F.advance(s,.25)
  corrupt(s,f=>{
    f.orders[1].pressure=0
    f.pressure[1]=2
    f.last[1]++
  })
})

test('同港初航跨过报价边界，后发船先结算并重开，未结算的旧票始终保留原价',()=>{
  let s=equipped()
  trip(s)
  trip(s,0,1)
  buy(s,1)
  // Depart one microsecond before a new slot. The next ship launches one
  // microsecond later, after the first pressure increment has rolled off.
  F.advance(s,(360-s.tick%360)/4-s.micros/1e6-.000001)
  assert.equal(s.micros,249999)
  const old=depart(s,0,2)
  F.advance(s,.000001)
  const fresh=depart(s,1,2)
  assert.notEqual(old.pct,fresh.pct)
  assert.deepEqual(s.fleet.orders.map(o=>o.pressure),[0,0])
  assert.equal(s.fleet.pressure[2],1)
  corrupt(s,f=>f.orders[1].pressure++)
  corrupt(s,f=>f.orders.reverse())
  s=read(s)
  F.advance(s,fresh.seconds)
  ok(collect(s,1))
  s=read(s)
  const again=depart(s,1,2)
  s=read(s)
  assert.equal(inspect(s,0).pct,old.pct)
  assert.equal(inspect(s,1).pct,again.pct)
  F.advance(s,again.seconds)
  ok(collect(s,1))
  s=read(s)
  assert.equal(collect(s,0).pct,old.pct)
  assert.equal(read(s).fleet.visits[2],3)
})

test('固定随机序列覆盖船队扩编、混装、重叠航次和乱序回款，每次操作后校验账本',t=>{
  let s=equipped(),seed=0x52e31,checks=0,receipts=0,profit=0,reordered=0
  const pick=n=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return Math.floor(seed*n/4294967296)
  }
  const audit=()=>{
    checks++
    assert.doesNotThrow(()=>V.validate(s,F.items),'操作 '+checks+' 之后拒绝了合法船队存档')
    if(checks%41===0){
      const restored=read(s)
      assert.deepEqual(restored.fleet,s.fleet)
      s=restored
    }
  }
  const cash=ship=>{
    const bill=inspect(s,ship)
    if(s.fleet.orders[0].ship!==ship)reordered++
    const result=collect(s,ship)
    ok(result)
    assert.equal(result.gross,bill.gross)
    profit+=bill.net
    receipts++
    audit()
  }
  for(let i=0;i<500;i++){
    F.advance(s,pick(35000000)/1e6)
    const ready=s.fleet.orders.filter(o=>V.ready(s,o))
    if(ready.length&&pick(4))cash(ready[pick(ready.length)].ship)
    for(let ship=0;ship<3;ship++){
      if(V.shipQuote(s,F.items,ship).ok&&pick(2)){
        buy(s,ship)
        audit()
      }
      if(ship>=s.fleet.berths.length||s.fleet.orders.some(o=>o.ship===ship))continue
      const id=pick(V.ports.length),n=1+pick(V.capacity(s.fleet.berths[ship]))
      const q=quote(s,ship,id,n)
      if(q.ok){
        ok(book(s,q))
        audit()
      }
    }
  }
  F.advance(s,108)
  while(s.fleet.orders.length)cash(s.fleet.orders[pick(s.fleet.orders.length)].ship)
  const restored=read(s)
  assert.deepEqual(restored.fleet.berths,[3,3,3])
  assert.equal(V.stats(restored).trips,receipts)
  assert.equal(V.stats(restored).profit,profit)
  assert.equal(V.stats(restored).seals,18)
  assert.ok(receipts>200&&reordered>30)
  t.diagnostic(checks+' 次账本检查，'+receipts+' 笔回款，其中 '+reordered+' 笔乱序')
})
