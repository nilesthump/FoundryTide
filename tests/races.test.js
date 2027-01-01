'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const V=require('../web/voyages.js')
const D=require('../web/dispatch.js')
require('../web/empire.js')
const ok=r=>assert.ok(r.ok,r.message)
const from=s=>F.decode(s,0).state
const save=s=>F.encode(s,0)
const each=[0,1,2,3,4,5]
const rule=(ports=each,batch=1,strategy='rate')=>({ports,batch,strategy,reserve:0,min:0})
function play(){
  const s=from(JSON.stringify(global.FTSeed))
  ok(F.place(s,16,8,'miner',0))
  ok(F.place(s,17,8,'hub',0))
  F.advance(s,600)
  for(let i=0;i<8;i++)for(const id of each){
    const q=V.quote(s,F.items,0,id,1)
    ok(V.launch(s,F.items,q))
    F.advance(s,q.seconds)
    ok(V.collect(s,F.items,0))
  }
  assert.equal(V.seals(s.fleet),18)
  return save(s)
}
function invest(s){
  const before=s.coins
  for(let ship=0;ship<3;ship++)for(let lvl=ship?1:2;lvl<=3;lvl++)ok(V.upgrade(s,F.items,ship,lvl))
  assert.deepEqual(s.fleet.berths,[3,3,3])
  return before-s.coins
}
const base=play()
const schedule=[
  [rule([0],2)],
  [rule([1],2),rule([1])],
  [rule([0]),rule([1]),rule([2])],
  [rule([2],2),rule([3],2),rule([3],2)],
  [rule([3],2),rule([4],2),rule([4],2)],
  [rule([4],2),rule([5],2),rule([5],2)],
  [rule([3],2),rule([4],2),rule([5],2)],
  [rule([5,1],2,'cycle'),rule([4,2],2,'cycle'),rule([3,0],2,'cycle')],
  [rule([5,4,2],3,'cycle'),rule([5,1],2,'cycle'),rule([4,3],4)]
]
// A single unedited campaign sandbox can earn all 27 stars. Race 9 first,
// then carry the real pressure, inventory, visits and wallet into race 8, etc.
function equipped(){
  const s=from(base)
  assert.equal(invest(s),60970)
  F.advance(s,5675)
  assert.equal(s.tick,87583)
  return s
}
test('单档九场依次三星，跨局继承压价和库存，停排后手动结清剩余在途货单',t=>{
  let s=equipped(),rewards=0
  const wait=[180,0,90,0,0,90,90,90,0]
  const durations=[15,75,75,160,65,165,160,130,210]
  const income=[4,60,220,1566,1894,7936,7369,3019,15600]
  assert.equal(D.trials.length,schedule.length)
  for(let i=8;i>=0;i--){
    F.advance(s,wait[i])
    const ruleSet=schedule[i],trial=D.trials[i],start=s.tick
    const net=s.fleet.profit,visits=s.dispatch.visits.slice()
    ok(D.begin(s,i))
    ruleSet.forEach((r,j)=>ok(D.configure(s,j,r)))
    F.advance(s,10)
    assert.equal(s.dispatch.active.id,i)
    s=from(save(s))
    for(let j=0;s.dispatch.active&&j<=trial.seconds/5;j++)F.advance(s,5)
    const {won,elapsed,reward,id}=s.dispatch.last
    assert.equal(id,i)
    assert.equal(won,true,trial.name)
    assert.equal(elapsed,durations[i])
    assert.equal(s.dispatch.best[i],elapsed)
    assert.equal(reward,3*trial.reward)
    rewards+=reward
    assert.equal(D.stars(s),3*(9-i))
    assert.equal(s.fleet.profit-net,income[i])
    if(i===8)assert.deepEqual(s.dispatch.visits,[0,2,2,2,3,3])
    for(const [port,n] of Object.entries(trial.need))assert.ok(s.dispatch.visits[port]-visits[port]>=n)
    t.diagnostic([trial.name,'起始拍',start,'用时',elapsed,'净利',s.fleet.profit-net,'奖励',reward].join(' '))
    ruleSet.forEach((_,j)=>ok(D.stop(s,j)))
    F.advance(s,90)
    for(const o of [...s.fleet.orders])ok(V.collect(s,F.items,o.ship))
    s=from(save(s))
  }
  assert.equal(D.stars(s),27)
  assert.equal(rewards,3*D.trials.reduce((v,r)=>v+r.reward,0))
})
test('深蓝船团同一起点，利润优先未凑齐目标，整队均衡和赛程优先达标，分船编组可加快',t=>{
  for(const [strategy,won,elapsed,profit] of [['rate',false,360,44507],['target',true,340,28044],['cycle',true,330,28718]]){
    const s=equipped()
    for(const j of s.fleet.berths.keys())ok(D.configure(s,j,rule(each,4,strategy)))
    ok(D.begin(s,8))
    for(let i=0;s.dispatch.active&&i<74;i++)F.advance(s,5)
    const d=from(save(s)).dispatch
    assert.equal(d.last.won,won)
    assert.equal(d.last.elapsed,elapsed)
    assert.equal(d.gross-d.cost,profit)
    assert.equal(d.last.reward,won?D.trials[8].reward:0)
    t.diagnostic([strategy,d.last.elapsed,d.visits.join('/'),profit].join(' '))
  }
})

const baseline=from(base)
function trade({line=false,batch=4,expand=true,strategy='rate',upgrade=false}={}){
  const s=from(base)
  const capital=expand?invest(s):0
  const before=s.coins
  if(upgrade){
    ok(F.upgrade(s,107,93));ok(F.upgrade(s,107,93));ok(F.upgrade(s,107,42))
  }
  const works=before-s.coins
  for(const ship of s.fleet.berths.keys())ok(D.configure(s,ship,rule(line?[5]:each,batch,strategy)))
  const cruise=save(s)
  const curve=[],cash=[]
  const toFirst=(D.next(s)-s.tick)/4
  let idle=0,short=0,buyback=0,fuel=0
  for(let i=0;i<360;i++){
    F.advance(s,i===0?toFirst:5)
    assert.equal(s.tick%20,0)
    curve.push(s.dispatch.gross-s.dispatch.cost)
    cash.push(s.coins)
    // Only newly settled manifests count here. Outstanding payments are
    // debited at launch and tracked separately in the wallet reconciliation.
    for(const e of s.dispatch.log){
      if(e.tick!==s.tick)break
      const p=V.ports[e.id]
      fuel+=p.fuel*Math.ceil((e.n+1)/2)
      for(const [k,q] of Object.entries(p.cargo))buyback+=e.n*q*F.items[k].value
    }
    for(const ship of s.fleet.berths.keys()){
      if(s.fleet.orders.some(o=>o.ship===ship))continue
      assert.equal(D.choose(s,F.items,ship).ok,false)
      idle++
      if(line){
        const q=V.quote(s,F.items,ship,5,batch,true)
        if(V.stock(s,'navigator')<5*batch)short++
        else assert.ok(q.ok&&q.net<0,'unexpected cause of delay')
      }
    }
  }
  F.advance(s,5-toFirst)
  const d=s.dispatch,pending=s.fleet.orders.reduce((n,o)=>n+V.manifest(s,F.items,o).cost,0)
  const sales=Object.keys(F.items).reduce((n,k)=>n+(s.totals[k]-baseline.totals[k])*F.items[k].value,0)
  assert.equal(d.cost,buyback+fuel)
  assert.equal(s.coins-baseline.coins,sales-capital-works-pending+d.gross-d.cost)
  const long=F.decode(cruise,28800000).state
  assert.deepEqual(from(save(long)).dispatch,long.dispatch)
  return {capital,works,curve,cash,idle,short,trips:d.trips,visits:d.visits,gross:d.gross,buyback,fuel,net:d.gross-d.cost,pending,sales,
    longTrips:long.dispatch.trips,longNet:long.dispatch.gross-long.dispatch.cost}
}
test('同一工厂相同开航相位比较四批单线、利润优先、均衡轮航和扩产，核对资金、回购、燃料与回收时间',t=>{
  const sample=[
    ['一级单船',{batch:1,expand:false},18,25525,412818,null,null],
    ['三级每船一批',{batch:1},78,55058,822614,null,null],
    ['极光单线',{line:true},29,88717,622356,1139.25,1139.25],
    ['利润优先',{},88,176303,1381512,619.25,859.25],
    ['均衡轮航',{strategy:'cycle'},120,139365,1232574,819.25,819.25],
    ['改造导航产线',{upgrade:true},82,202798,1402373,679.25,549.25]
  ]
  const first=(D.next(baseline)-baseline.tick)/4
  const time=i=>i<0?null:5*i+first
  let ref
  for(const [name,params,trips,net,longNet,recovery,wallet] of sample){
    const {curve,cash,...r}=trade(params)
    assert.deepEqual([r.trips,r.net,r.longNet],[trips,net,longNet],name)
    assert.equal(r.works,params.upgrade?1009:0)
    assert.equal(r.sales,(params.upgrade?356289:304769)+450*F.items.salt.value)
    assert.deepEqual([r.idle,r.short],params.line?[616,397]:[0,0])
    if(ref){
      assert.equal(time(curve.findIndex((n,i)=>n-ref.curve[i]>=r.capital+r.works)),recovery,name)
      assert.equal(time(cash.findIndex((n,i)=>n>=ref.cash[i])),wallet,name)
    }else ref={curve,cash}
    t.diagnostic(name+' '+JSON.stringify({...r,recovery,wallet}))
  }
})

test('刚扩编后不等换价，三船各两批也能完成深蓝船团三星',()=>{
  const s=from(base)
  invest(s)
  assert.equal(s.tick,64883)
  schedule[8].forEach((r,i)=>ok(D.configure(s,i,{...r,batch:2})))
  ok(D.begin(s,8))
  // Leave during the race. The port call due at tick 65740 both scores the
  // finishing delivery and may book the next voyage at its current price.
  const d=F.decode(save(s),215000).state.dispatch
  assert.deepEqual(d.last,{id:8,tick:65740,won:true,elapsed:210,reward:28500})
  assert.equal(d.gross-d.cost,14664)
})
