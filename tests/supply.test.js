'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const F=require('../web/sim.js'),S=require('../web/supply.js'),V=require('../web/voyages.js')
require('../web/empire.js')
const empire=()=>F.decode(JSON.stringify(global.FTSeed),0).state
const ok=r=>assert.ok(r.ok,r.message)
function blank(){
  const s=F.create()
  s.machines=[]
  s.coins=1e8
  s.tech=F.tech.map(t=>t.id)
  return s
}
function place(s,x,z,t='belt',dir=0,channel=0){
  ok(F.place(s,x,z,t,dir))
  if(channel)ok(F.setChannel(s,x,z,channel))
  return F.get(s,x,z)
}
function mine(){
  const s=blank()
  place(s,20,5,'miner')
  place(s,20,7,'power')
  return s
}
const first=(s,k='ore')=>S.snapshot(s,k).lines[0]

test('按回购后余量计算多种物料缺口，读报告不动模拟、调度或存档',()=>{
  const s=empire(),q=V.quote(s,F.items,0,0,1)
  ok(q);ok(V.launch(s,F.items,q))
  const before=F.encode(s,0),ore=s.totals.ore
  assert.deepEqual(S.stock(s,{ore:8,vessel:4}),[
    {item:'ore',qty:8,have:ore-8,short:Math.max(0,16-ore)},
    {item:'vessel',qty:4,have:s.totals.vessel,short:0}])
  for(const item of Object.keys(F.items)){
    const report=S.snapshot(s,item)
    assert.equal(report.have,V.stock(s,item))
    assert.ok(report.lines.length)
    if(item!=='ore')assert.ok(report.ready>0,item)
  }
  assert.equal(before,F.encode(s,0))
})

test('同一种货优先直达出货仓的自建点，加工支线与错配分别定位',()=>{
  const s=mine()
  place(s,21,5,'splitter');place(s,22,5,'press');place(s,21,4,'furnace')
  assert.equal(first(s).kind,'used')
  assert.equal(first(s).issue.at.type,'furnace')
  ok(F.remove(s,21,4))
  assert.equal(first(s).kind,'wrong')
  place(s,21,6,'hub')
  const line=first(s)
  assert.equal(line.kind,'clear');assert.equal(line.demo,null)
  assert.equal(line.hops,2);assert.deepEqual(line.hub,{type:'hub',x:21,z:6})
  F.advance(s,10)
  assert.ok(s.totals.ore>0)
  ok(F.remove(s,21,6))
  assert.equal(first(s).kind,'wrong')
  assert.equal(line.kind,'clear')
})

test('替代示范工程的自建线不依赖固定坐标，缺料和滞留旧货会拦截',()=>{
  const s=mine()
  assert.equal(S.snapshot(s,'gear').lines.length,0)
  place(s,22,5,'furnace');place(s,23,5,'press');place(s,24,5,'hub')
  assert.equal(first(s,'gear').kind,'missing')
  const belt=place(s,21,5)
  assert.equal(first(s,'gear').kind,'clear')
  belt.item='gear';belt.age=4
  assert.equal(first(s,'gear').kind,'wrong')
  belt.item=null;belt.age=0
  F.advance(s,25)
  assert.ok(s.totals.gear>0)
  ok(F.remove(s,20,7))
  assert.equal(first(s,'gear').kind,'power')
})

test('跨海运到仓，解绑后定位两端断航，暂停时仍能分析连接',()=>{
  const s=mine()
  place(s,21,5,'sender',0,42);place(s,72,65,'receiver',0,42);place(s,73,65,'hub')
  const a=first(s)
  assert.equal(a.kind,'clear');assert.equal(a.hops,3)
  F.advance(s,15);assert.ok(s.totals.ore>0)
  ok(F.setChannel(s,72,65,0));s.paused=true
  const b=first(s)
  assert.equal(b.kind,'broken')
  assert.match(b.issue.why,/#42/)
  assert.equal(b.issue.at.type,'sender')
  ok(F.remove(s,73,65));place(s,73,65);place(s,74,65,'furnace');place(s,75,65,'hub')
  const c=first(s,'ingot')
  assert.equal(c.kind,'broken')
  assert.equal(c.issue.at.type,'receiver')
  ok(F.setChannel(s,72,65,42))
  assert.equal(first(s,'ingot').kind,'clear')
})

test('在制品消耗完之前也能指出缺失的远端供料，不将上游正常待料误报为故障',()=>{
  const s=empire(),compass=first(s,'navigator')
  assert.equal(compass.demo,'navigator');assert.equal(compass.kind,'clear')
  const branch=F.projects.navigator.tiles.find(t=>t.type==='sender')
  ok(F.setChannel(s,branch.x,branch.z,0))
  const line=first(s,'navigator')
  assert.equal(line.kind,'broken')
  assert.equal(line.issue.at.type,'receiver')
  assert.match(line.issue.why,new RegExp('#'+branch.channel+' '))
})

test('结晶塔用水与电站用油独立，电站缺油不影响风机供电下的盐产线',()=>{
  const s=blank()
  ok(F.construct(s,'salt'))
  const start=S.snapshot(s,'salt')
  assert.equal(start.utilities[0].kind,'oil');assert.equal(start.ready,1)
  F.advance(s,20)
  assert.equal(S.snapshot(s,'salt').utilities.length,0)
  ok(F.remove(s,115,14))
  const dry=S.snapshot(s,'salt')
  assert.equal(dry.utilities[0].kind,'water')
  assert.equal(dry.lines[0].kind,'water')
  assert.equal(dry.ready,0)
})

test('堵塞路径和可绕行分流分开处理，闭合输送环不算交付',()=>{
  const s=mine()
  place(s,21,5,'splitter')
  const a=place(s,22,5),b=place(s,23,5)
  place(s,24,5,'hub')
  a.item=b.item='ore';a.age=4;b.age=1
  assert.equal(first(s).kind,'queue')
  place(s,21,6,'hub');assert.equal(first(s).kind,'clear')
  const ring=mine()
  place(ring,21,5);place(ring,22,5,'belt',1);place(ring,22,6,'belt',2);place(ring,21,6,'belt',3)
  const line=first(ring)
  assert.equal(line.kind,'broken');assert.match(line.issue.why,/环路/)
})

test('长距离输送不递归，无须每台设备单独重建全图',()=>{
  const s=blank()
  place(s,16,21,'miner',1);place(s,16,20,'power')
  let x=16,z=22,d=0
  for(;z<110;z++){
    const edge=d===0?120:5
    for(;x!==edge;x+=d===0?1:-1)place(s,x,z,'belt',d)
    place(s,x,z,'belt',1)
    d=d===0?2:0
  }
  place(s,x,z,'hub')
  const line=first(s)
  assert.equal(line.kind,'clear');assert.ok(line.hops>10000)
})
