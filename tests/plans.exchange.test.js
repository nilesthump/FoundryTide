'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const F=require('../web/sim.js'),P=require('../web/plans.js')
const belt={type:'belt',x:0,z:0,dir:0}
const bare={ok:true,w:2,h:1,tiles:[belt,{type:'sender',x:1,z:0,dir:1}]}
const sheet={format:'FoundryTide.plan',version:1,name:'东锻 1 号线',w:2,h:1,tiles:bare.tiles}

test('旧图纸簿迁移，限额 20，跳过坏条目，无需升级主存档',()=>{
  const restored=P.restore(JSON.stringify([null,bare,sheet,{},...Array(24).fill(bare)]))
  assert.equal(restored.length,P.LIMIT)
  assert.deepEqual(restored[0],{...sheet,name:'图纸 1'})
  assert.deepEqual(restored[1],sheet)
  assert.deepEqual(P.restore(JSON.stringify(restored)),restored)
  for(const bad of ['null','false','{}','[1,',JSON.stringify([{...bare,ok:false},{...bare,coins:100}])]){
    assert.deepEqual(P.restore(bad),[])
  }
})

test('名称、去空格、规范化与文本交换。导入不扣款，不改工厂，不添加机内字段',()=>{
  const s=F.create(),before=F.encode(s,0)
  const fresh=P.named(bare,' 东锻 1 号线  ')
  assert.deepEqual(fresh.plan,sheet)
  assert.deepEqual(P.decode(P.encode(fresh.plan)),fresh)
  assert.equal(P.named(bare,'Cafe\u0301').plan.name,'Café')
  assert.ok(P.named(bare,'钢'.repeat(24)).ok)
  for(const name of [null,1,{},false,'','  ','钢'.repeat(25),'a\nb','a\u202eb','\u200b','<img src=x>','\u0000','\ud800']){
    assert.equal(P.named(bare,name).ok,false)
    assert.equal(P.decode(JSON.stringify({...sheet,name})).ok,false)
  }
  assert.equal(F.encode(s,0),before)
  const separate=P.named(bare,'新名称')
  separate.plan.tiles[0].dir=2
  assert.equal(bare.tiles[0].dir,0)
})

test('严格拒绝旧文本、存档、伪造状态、坏坐标、重复格、未知种类、无效版本、过长文本',()=>{
  for(const text of ['','{','[]',' '.repeat(131073)+JSON.stringify(sheet),F.encode(F.create(),0)])assert.equal(P.decode(text).ok,false)
  for(const obj of [bare,{...sheet,format:'misc'},{...sheet,version:2},{...sheet,h:33},{...sheet,w:0},{...sheet,w:1.5},
      {...sheet,tiles:[belt,belt]},{...sheet,tiles:[]},{...sheet,tiles:Array(1025).fill(belt)}, {...sheet,coins:1}, {...sheet,cost:0},
      ...[null,[],{...belt,type:'constructor'},{...belt,type:'__proto__'},{...belt,x:-1},{...belt,z:1},{...belt,x:.1},
        {...belt,dir:4},{...belt,channel:2},{...belt,item:'ore'},{...belt,level:3},{...belt,age:1},{...belt,buffer:{}}]
        .map(v=>({...sheet,tiles:[v]}))]){
    assert.equal(P.decode(JSON.stringify(obj)).ok,false)
    assert.throws(()=>P.encode(obj))
  }
})

test('最大 32×32 图纸可跨槽交换，材料清单与施工前预算分开，四转回到原布局',()=>{
  const grid={...sheet,w:32,h:32,tiles:Array.from({length:1024},(_,i)=>({...belt,x:i%32,z:i>>5}))}
  const view=P.decode(P.encode(grid)).plan
  assert.deepEqual(view,grid)
  const s=F.create(),before=F.encode(s,0)
  assert.deepEqual(P.materials(s,sheet),{counts:{belt:1,sender:1},missing:['freight'],cost:103,watts:2,turbines:0})
  assert.equal(P.materials(s,view).cost,3072)
  assert.equal(P.apply(s,P.layout(view,{x:60,z:60})).ok,false)
  assert.equal(F.encode(s,0),before)
  let rotated=sheet
  for(let i=0;i<4;i++)rotated={...rotated,w:rotated.h,h:rotated.w,tiles:P.layout(rotated,{x:0,z:0},1)}
  assert.deepEqual(rotated,sheet)
})
