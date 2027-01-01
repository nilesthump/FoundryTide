'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const V=require('../web/voyages.js')
const D=require('../web/dispatch.js')
const {empire}=require('./sim.demo.js')
const ok=r=>assert.equal(r.ok,true,r.message)
const save=s=>F.encode(s,0)
const read=s=>F.decode(save(s),0).state
const rule=(p={})=>({ports:[0],strategy:'rate',reserve:0,min:0,batch:1,...p})
const play=(s,i,id)=>V.launch(s,F.items,V.quote(s,F.items,i,id,1))
const stop=(s,i=0)=>D.stop(s,i)
const setup=(s,r={},i=0)=>D.configure(s,i,rule(r))
const reject=(s,act)=>{
  const before=save(s)
  assert.equal(act().ok,false)
  assert.equal(save(s),before)
}
function start(){
  const s=F.create()
  F.advance(s,12)
  ok(play(s,0,0))
  F.advance(s,18)
  ok(V.collect(s,F.items,0))
  return s
}
function automatic(){
  const s=start()
  ok(setup(s))
  return s
}
function replay(s,seconds,part){
  const text=save(s),a=F.decode(text,seconds*1000)
  const x=F.decode(text,0).state
  let n=Math.round(seconds*1e6)
  while(n){
    const dt=Math.min(n,part)
    F.advance(x,dt/1e6)
    n-=dt
  }
  assert.deepEqual(a.state,x,'离线回放与分段执行不一致，起始拍 '+s.tick+'，余数 '+s.tick%20)
  assert.deepEqual(read(a.state),x)
  assert.equal(a.sails,x.dispatch.trips-s.dispatch.trips)
  assert.equal(a.coins,x.coins-s.coins)
  for(const k of Object.keys(F.items))assert.equal(a.totals[k],x.totals[k]-s.totals[k])
  return a
}
test('未取得首枚航印、未开港、重复港口、越级订单均不能排班，拒绝不扣款',()=>{
  const s=F.create()
  reject(s,()=>setup(s));reject(s,()=>D.begin(s,0))
  F.advance(s,12);ok(play(s,0,0));F.advance(s,18)
  reject(s,()=>setup(s))
  ok(V.collect(s,F.items,0))
  reject(s,()=>stop(s,'length'))
  reject(s,()=>D.begin(s,'constructor'))
  reject(s,()=>setup(s,{},1));reject(s,()=>D.begin(s,1))
  const r=rule()
  for(const bad of [{ports:[1]},{ports:[0,0]},{ports:[]},{ports:['0']},{ports:[6]},{ports:null},
    {reserve:-1},{reserve:1e8},{min:1.2},{min:1e5},{batch:2},{batch:0},{strategy:'free'},{enabled:true}]){
    reject(s,()=>setup(s,bad))
  }
  ok(D.configure(s,0,r))
  r.ports[0]=3
  assert.deepEqual(s.dispatch.rules[0],rule())
  reject(s,()=>play(s,0,0))
  ok(D.begin(s,0));reject(s,()=>D.begin(s,0));ok(D.abandon(s))
  assert.equal(s.dispatch.active,null)
  assert.deepEqual(s.dispatch.rules[0],rule())
})
test('格式 4 合同与在途船迁移后仍需手动结算，未授权不得自动买货',()=>{
  const s=F.create()
  F.advance(s,12.1789)
  ok(play(s,0,0))
  ok(F.sign(s,F.trade(s).offers[0].id))
  const old=JSON.parse(save(s))
  old.version=4;delete old.state.dispatch;delete old.state.hydro;delete old.state.totals.salt
  const raw=JSON.stringify(old)
  assert.deepEqual(F.decode(raw,0).state,s)
  const recovered=F.decode(raw,8*3600*1000)
  assert.deepEqual(recovered.state.dispatch,D.init())
  assert.deepEqual(recovered.state.fleet,s.fleet)
  assert.equal(recovered.sails,0)
  assert.equal(F.trade(recovered.state).last.status,'won')
  ok(V.collect(recovered.state,F.items,0))
  assert.equal(V.seals(recovered.state.fleet),1)
})
test('保留金额和单航净利底线独立生效。冲突时无消费，调度时重报价',()=>{
  const s=start()
  ok(setup(s,{min:1}))
  assert.match(D.choose(s,F.items,0).message,/净利/)
  F.advance(s,5)
  assert.equal(s.fleet.orders.length,0)
  ok(setup(s,{reserve:99999999}))
  assert.match(D.choose(s,F.items,0).message,/保留/)
  const spent={...s.fleet.spent}
  F.advance(s,3600)
  assert.deepEqual(s.fleet.spent,spent)
  assert.equal(s.dispatch.trips,0)
  ok(setup(s,{min:1}))
  F.advance(s,720)
  assert.ok(s.dispatch.trips>0)
  assert.ok(s.dispatch.log.every(e=>e.gross-e.cost>=1))
})
test('仅调度边界操作，不吞拍内微秒。停排船只能手动结算一次，重新排班要等回款',()=>{
  const s=automatic()
  F.advance(s,4.999999)
  assert.equal(s.fleet.orders.length,0)
  F.advance(s,.000001)
  const [o]=s.fleet.orders
  assert.equal(o.start,140);assert.equal(o.sub,0)
  F.advance(s,18.123456)
  assert.equal(s.micros,123456)
  assert.equal(V.ready(s,o),true)
  reject(s,()=>V.collect(s,F.items,0))
  ok(stop(s));reject(s,()=>setup(s))
  const loaded=F.decode(save(s),28800000).state
  assert.deepEqual(loaded.fleet,s.fleet)
  assert.deepEqual(loaded.dispatch,D.init())
  ok(V.collect(loaded,F.items,0))
  reject(loaded,()=>V.collect(loaded,F.items,0))
  ok(setup(loaded))
})
test('商会、压价、赛程与离线补算同时运行，20 种起始相位逐拍核对',t=>{
  let trips=0
  for(let phase=0;phase<20;phase++){
    const s=automatic()
    F.advance(s,phase/4+.249999)
    assert.equal(s.tick%20,phase)
    ok(F.sign(s,F.trade(s).offers[0].id))
    ok(D.begin(s,0))
    const {state:x}=replay(s,1200,.25e6)
    assert.equal(F.trade(x).last.status,'won')
    assert.equal(x.dispatch.last.won,true)
    assert.equal(x.dispatch.last.reward,D.points(D.trials[0],x.dispatch.best[0])*D.trials[0].reward)
    assert.equal(x.dispatch.log.length,12)
    trips+=x.dispatch.trips
  }
  t.diagnostic('20 组逐拍回放，'+trips+' 次自动回款')
})
test('冻结首航订单、调度和合同时钟。八小时上限，离线不得再次结算',()=>{
  const s=automatic()
  ok(F.sign(s,F.trade(s).offers[0].id))
  ok(D.begin(s,0));F.advance(s,8.723)
  s.paused=true
  const frozen=F.decode(save(s),5e8)
  assert.deepEqual(frozen.state,s)
  assert.equal(frozen.sails,0)
  assert.equal(frozen.seconds,0)
  s.paused=false
  const {state:x}=replay(s,F.MAX_IDLE,250000)
  assert.deepEqual(F.decode(save(s),5e8).state,x)
  assert.deepEqual(read(x),x)
})
test('赛程只统计开始后签发的自动航次，旧单不抢奖。无航次时准确到期',()=>{
  const s=automatic()
  F.advance(s,10)
  assert.ok(s.fleet.orders.length)
  ok(D.begin(s,0))
  F.advance(s,15)
  assert.equal(s.dispatch.trips,1)
  assert.equal(s.dispatch.active.visits[0],0)
  assert.equal(s.dispatch.active.net,0)
  ok(stop(s));ok(D.abandon(s));ok(D.begin(s,0))
  const at=s.tick+20+4*D.trials[0].seconds
  F.advance(s,124.999999)
  assert.ok(s.dispatch.active)
  F.advance(s,.000001)
  assert.equal(s.dispatch.active,null)
  assert.equal(s.dispatch.last.tick,at)
  assert.equal(s.dispatch.last.won,false)
  assert.equal(D.stars(s),0)
})
let grown
function expanded(){
  if(grown)return F.decode(grown,0).state
  const s=empire()
  ok(F.place(s,16,8,'miner',0));ok(F.place(s,17,8,'hub',0))
  F.advance(s,600)
  for(const id of [0,1,2,3,4,5,1,1]){
    ok(play(s,0,id));F.advance(s,V.ports[id].seconds)
    ok(V.collect(s,F.items,0))
  }
  for(let i=0;i<3;i++){
    if(i)ok(V.upgrade(s,F.items,i,1))
    ok(V.upgrade(s,F.items,i,2))
    ok(V.upgrade(s,F.items,i,3))
  }
  grown=save(s)
  return s
}
test('大厂三船并发、远洋特供、非整拍余数与 8 小时分段回放完全一致',t=>{
  const s=expanded()
  F.advance(s,2.83476)
  const ports=[0,1,2,3,4,5]
  for(const [i,strategy] of ['target','cycle','rate'].entries())ok(setup(s,{ports,strategy,batch:i+1,reserve:24000,min:i},i))
  ok(D.begin(s,6))
  ok(F.sign(s,F.trade(s).offers[3].id))
  const x=replay(s,28800,13333333)
  assert.equal(x.state.dispatch.log.length,12)
  assert.equal(x.state.dispatch.active,null)
  assert.ok(x.state.dispatch.visits.every(n=>n>0))
  assert.equal(x.state.dispatch.gross-x.state.dispatch.cost,x.state.fleet.profit-s.fleet.profit)
  t.diagnostic('986 + 2 台，'+x.sails+' 次自动回款，航运净利 '+(x.state.dispatch.gross-x.state.dispatch.cost))
})
test('损坏的调度规则、航行、赛程和票据不能作为存档读回',()=>{
  const s=automatic()
  ok(D.begin(s,0))
  function damage(change){
    const data=JSON.parse(save(s))
    change(data.state.dispatch,data.state)
    assert.throws(()=>F.decode(JSON.stringify(data),0),/损坏/)
  }
  damage(d=>{d.active.id=8})
  damage(d=>{d.active.start++})
  damage(d=>{d.active.net=99})
  damage(d=>{d.rules[0].min=-1})
  damage(d=>{d.rules[0].ports=[1]})
  damage(d=>{d.rules[1]=rule()})
  damage(d=>{d.rules.pop()})
  damage(d=>{d.trips=9})
  F.advance(s,5)
  damage(d=>{d.rules[0].min=4})
  F.advance(s,115)
  damage(d=>{d.last.reward+=1})
  damage(d=>{d.best[0]=135})
  damage(d=>{d.best[0]=5})
  damage(d=>{d.log[0].cost+=1})
  damage(d=>{d.log[0].n=3})
  damage(d=>{d.log[0].tick++})
  damage(d=>{d.visits[0]++})
  damage(d=>{d.gross+=1})
  ok(D.begin(s,0))
  damage(d=>{d.active.visits[0]=1})
  F.advance(s,5)
  damage(d=>{d.active.visits[0]=1})
})
