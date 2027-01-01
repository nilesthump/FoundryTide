'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const F=require('../web/sim.js'),D=require('../web/drills.js')
require('../web/empire.js')
const seed=JSON.stringify(global.FTSeed)
const ok=result=>assert.equal(result.ok,true,result.message)
const copy=s=>F.decode(F.encode(s,0),0).state

// Independent walkthroughs using only the same commands as the inspector,
// construction palette and channel selector. A single spin is one quarter turn.
const repairs=[
  [s=>F.rotate(s,107,93)],
  [s=>F.place(s,76,10,'belt',0)],
  [s=>F.place(s,117,14,'pipe')],
  [s=>F.setChannel(s,39,58,13)],
  [s=>F.setChannel(s,39,99,7),s=>F.place(s,43,98,'belt',1)],
  [s=>F.rotate(s,107,99),s=>F.place(s,106,101,'belt',0),s=>F.setChannel(s,103,97,30)]
]
const shipments=[4,10,12,11,13,10]
for(const [i,fix] of repairs.entries()){
  test('检修 '+(i+1)+' · '+D.levels[i].name+'，停产、暂停检修和连续交付',()=>{
    const {item,need,seconds,par}=D.levels[i]
    assert.equal(par,fix.length)
    const s=D.create(i)
    assert.equal(s.paused,false)
    assert.deepEqual(D.verify(i,s),{ok:false,units:0})
    const start=s.totals[item]
    F.advance(s,seconds*2+.125)
    assert.equal(s.totals[item],start,'在制品已排空')
    assert.deepEqual(D.verify(i,s),{ok:false,units:0})

    const fresh=D.create(i)
    fresh.paused=true
    for(const edit of fix)ok(edit(fresh))
    const paused=F.encode(fresh,0)
    assert.deepEqual(D.verify(i,fresh),{ok:true,units:shipments[i]})
    assert.equal(F.encode(fresh,0),paused,'试算不改变暂停、时间、库存或资金')

    // A delayed repair can miss the early surge from stocked inputs.
    // Require the entire window to pass again after the line settles.
    for(const edit of fix)ok(edit(s))
    for(const delay of [0,180.25]){
      F.advance(s,delay)
      const result=D.verify(i,s),before=s.totals[item]
      F.advance(s,seconds)
      const actual=s.totals[item]-before
      assert.ok(actual>=need)
      assert.deepEqual(result,{ok:true,units:actual})
    }
  })
}

test('复合故障的每个不完整修复组合都不能通过，船坞清库存最多七艘',()=>{
  for(const i of [4,5]){
    const s=D.create(i),fix=repairs[i],all=(1<<fix.length)-1
    let max=0
    for(let mask=1;mask<all;mask++){
      const partial=copy(s)
      fix.forEach((edit,k)=>{if(mask&(1<<k))ok(edit(partial))})
      const result=D.verify(i,partial)
      assert.equal(result.ok,false)
      max=Math.max(max,result.units)
      F.advance(partial,150)
      assert.deepEqual(D.verify(i,partial),{ok:false,units:0})
    }
    assert.equal(max,i===4?0:7)
  }
})

test('允许新建出货仓、修改发运端频道两种替代方案',()=>{
  const glass=D.create(1),chips=D.create(3)
  ok(F.place(glass,76,10,'hub'))
  assert.ok(D.verify(1,glass).ok)
  ok(F.setChannel(chips,110,6,93))
  assert.ok(D.verify(3,chips).ok)
  assert.equal(F.get(chips,39,58).channel,93)
})

test('演练重开可复现，不共享设备或覆盖默认沙盒，拒绝无效题号',()=>{
  assert.equal(D.levels.length,repairs.length)
  const a=D.create(0),b=D.create(0)
  assert.equal(F.encode(a,0),F.encode(b,0))
  assert.notEqual(F.get(a,107,93),F.get(b,107,93))
  ok(F.rotate(a,107,93))
  assert.equal(F.get(b,107,93).dir,3)
  assert.equal(JSON.stringify(global.FTSeed),seed)
  for(const i of [-1,6,1.5,'0']){
    assert.throws(()=>D.create(i),RangeError)
    assert.throws(()=>D.verify(i,b),RangeError)
  }
})
