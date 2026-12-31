'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const P=require('../web/plans.js')
const {campaign}=require('./sim.demo.js')
const p=(x,z)=>({x,z})
const tile=(x,z,type='belt',dir=0)=>({x,z,type,dir})
const save=s=>F.encode(s,0)
const ok=r=>assert.ok(r.ok,r.message)
function make(stage=0){
  const s=campaign(stage)
  for(const m of [...s.machines])ok(F.remove(s,m.x,m.z))
  return s
}
function place(s,x,z,type,dir=0){
  ok(F.place(s,x,z,type,dir))
  return F.get(s,x,z)
}
// Verify every proposed edge against the actual factory after the batch commit.
function built(s,tiles,from=null,to=null){
  const before=save(s),transaction=P.apply(s,tiles)
  ok(transaction)
  assert.equal(save(s),before)
  const result=transaction.state
  const points=[from,...tiles,to].filter(Boolean)
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    const d=F.D.findIndex(([dx,dz])=>a.x+dx===b.x&&a.z+dz===b.z)
    assert.ok(d>=0)
    assert.ok(F.ports(result,a).outputs.includes(d),JSON.stringify(a))
    assert.ok(F.ports(result,b).inputs.includes((d+2)%4),JSON.stringify(b))
  }
  return result
}

test('连铺绕开障碍，找到最短合法路线，设备端点原地保留并实际出货',()=>{
  const s=make(),a=place(s,3,2,'miner'),b=place(s,7,2,'hub',2)
  place(s,5,2,'power')
  const path=P.connect(s,a,b)
  assert.equal(path.length,5)
  assert.deepEqual([path[0].x,path[0].z],[4,2])
  assert.ok(path.every(m=>!F.get(s,m.x,m.z)&&!F.resource(m.x,m.z)))
  const next=built(s,path,a,b)
  assert.equal(next.coins,s.coins-5*F.types.belt.cost)
  F.advance(next,20)
  assert.ok(next.totals.ore>0)
  assert.equal(s.totals.ore,0)
})

test('连铺全程避开矿脉，包含起点、机器的首个出口格和终点',()=>{
  const s=make(),a=p(2,2),b=p(4,2),ore=p(3,2)
  const around=P.connect(s,a,b)
  assert.equal(around.length,5)
  assert.ok(around.every(m=>!F.resource(m.x,m.z)))
  built(s,around)
  assert.deepEqual(P.connect(s,ore,b),[])
  assert.deepEqual(P.connect(s,a,ore),[])
  place(s,2,2,'belt')
  assert.deepEqual(P.connect(s,a,b),[])
  const miner=place(s,3,2,'miner')
  built(s,P.connect(s,miner,b),miner)
  assert.deepEqual(P.connect(s,b,miner),[])
  assert.deepEqual(P.connect(s,miner,miner),[])
  assert.deepEqual(P.connect(s,p(-1,0),b),[])
  assert.deepEqual(P.connect(s,b,p(0,128)),[])
  assert.deepEqual(P.connect(s,p(.5,3),b),[])
})

test('末段避开相向出口，普通设备三面收货，分流器背进且允许从侧边引出',()=>{
  const s=make(),a=p(0,0),b=p(1,0)
  const back=P.connect(s,a,b,2)
  assert.equal(back.length,4)
  assert.equal(back.at(-1).dir,2)
  built(s,back)
  const press=place(s,1,0,'press',2)
  built(s,P.connect(s,a,press),null,press)
  const splitter=place(s,5,4,'splitter',1)
  const inbound=P.connect(s,p(4,4),splitter)
  assert.deepEqual(inbound.at(-1),tile(5,3,'belt',1))
  built(s,inbound,null,splitter)
  place(s,5,5,'power')
  const hub=place(s,8,4,'hub')
  const outbound=P.connect(s,splitter,hub)
  assert.deepEqual(outbound,[tile(6,4),tile(7,4)])
  built(s,outbound,splitter,hub)
  assert.deepEqual(P.connect(s,hub,a),[])
  assert.deepEqual(P.connect(s,splitter,p(5,5)),[])
  assert.deepEqual(P.connect(s,press,p(0,0),0),[])
})

test('地图边缘和密闭空间可安全预览，跨图连铺完整重建',()=>{
  const s=make()
  const a=p(0,127),b=p(127,127)
  const path=P.connect(s,a,b)
  assert.equal(path.length,128)
  built(s,path)
  assert.deepEqual(P.connect(s,a,a,3),[tile(0,127,'belt',3)])
  place(s,0,126,'power')
  place(s,1,127,'power')
  assert.deepEqual(P.connect(s,a,b),[])
  place(s,127,127,'belt',0)
  assert.deepEqual(P.connect(s,b,p(120,120)),[])
  const hub=place(s,2,0,'hub'),upstream=place(s,1,0,'belt')
  assert.deepEqual(P.connect(s,upstream,hub),[])
})

test('框选接受任意对角顺序并裁剪至地图，矩形旋转保持方向与空格，超界粘贴整体拒绝',()=>{
  const s=make()
  place(s,0,0,'belt')
  place(s,2,1,'press',1)
  place(s,3,1,'coil',2)
  const original=P.copy(s,p(2,1),p(-2,-3))
  assert.deepEqual(original,{ok:true,w:3,h:2,tiles:[tile(0,0),tile(2,1,'press',1)]})
  assert.deepEqual(original,P.copy(s,p(0,0),p(2,1)))
  const at=p(6,10)
  assert.deepEqual(P.layout(original,at,1),[tile(7,10,'belt',1),tile(6,12,'press',2)])
  assert.deepEqual(P.layout(original,at,2),[tile(8,11,'belt',2),tile(6,10,'press',3)])
  assert.deepEqual(P.layout(original,at,3),[tile(6,12,'belt',3),tile(7,10,'press',0)])
  assert.deepEqual(P.layout(original,at,4),P.layout(original,at))
  assert.deepEqual(P.layout(original,at,-1),P.layout(original,at,3))
  assert.equal(P.copy(s,p(2,1),p(34,1)).ok,false)
  assert.equal(P.copy(s,p(0,0),p(31,31)).ok,true)
  assert.equal(P.copy(s,p(4,4),p(5,5)).ok,false)
  assert.equal(P.copy(s,p(-1,-1),p(-3,4)).ok,false)
  const before=save(s)
  const out=P.layout(original,p(126,127))
  assert.equal(P.apply(s,out).ok,false)
  assert.equal(save(s),before)
  assert.deepEqual(P.layout({...original,tiles:[tile(3,0)]},at),[])
  assert.deepEqual(P.layout({...original,tiles:[null]},at),[])
})

test('蓝图仅复制布局。新厂保留采矿条件、科技门槛，重新配对航线并按一级计费',()=>{
  const s=make(2)
  ok(F.research(s,'freight'))
  place(s,3,2,'miner')
  place(s,4,2,'sender')
  place(s,4,3,'receiver')
  place(s,2,3,'power')
  ok(F.setChannel(s,4,2,11))
  ok(F.setChannel(s,4,3,11))
  ok(F.upgrade(s,4,2))
  F.advance(s,20)
  assert.ok(F.get(s,4,2).item)
  const plan=P.copy(s,p(3,2),p(4,3))
  assert.equal(P.quote(s,P.layout(plan,p(6,6))).ok,false)
  const valid=P.layout(plan,p(5,6))
  assert.equal(P.quote(make(),valid).ok,false)
  const q=P.quote(s,valid)
  assert.deepEqual(q,{ok:true,cost:220,count:3})
  const result=P.apply(s,valid)
  ok(result)
  assert.equal(result.state.coins,s.coins-q.cost)
  assert.equal(F.routes(result.state).length,1)
  for(const {x,z} of valid){
    const m=F.get(result.state,x,z)
    assert.equal(m.channel,0)
    assert.equal(m.age,0)
    assert.equal(m.level,1)
    assert.equal(m.item,null)
  }
  assert.equal(F.get(result.state,4,2).channel,11)
  assert.equal(F.get(result.state,4,2).item,'ore')
})

test('整批预算、重复地块、预览后冲突、非法输入均不修改现场',()=>{
  const s=F.create(),before=save(s)
  const tooMuch=Array.from({length:5},(_,x)=>tile(x,0,'power'))
  const result=P.quote(s,tooMuch)
  assert.equal(result.ok,false)
  assert.match(result.message,/50/)
  for(const batch of [tooMuch,[tile(0,0),tile(0,0)],[],[null],[tile(1,2,'__proto__')],[tile(0,1,'belt',4)]]){
    assert.equal(P.apply(s,batch).ok,false)
    assert.equal(save(s),before)
  }
  const path=P.connect(s,p(1,0),p(6,0))
  ok(P.quote(s,path))
  place(s,4,0,'power')
  const changed=save(s)
  assert.equal(P.apply(s,path).ok,false)
  assert.equal(save(s),changed)
})

test('中途建造失败时私有工厂被丢弃，原有产线、库存和余额完整保留',()=>{
  const s=F.create(),before=save(s)
  const tiles=P.connect(s,p(0,0),p(4,0))
  ok(P.quote(s,tiles))
  const original=F.place
  let calls=0
  try{
    F.place=(next,...args)=>{
      assert.notEqual(next,s)
      if(++calls===3)return {ok:false,message:'模拟拒建'}
      return original(next,...args)
    }
    const failure=P.apply(s,tiles)
    assert.equal(failure.ok,false)
    assert.equal(failure.state,undefined)
    assert.equal(calls,3)
  }finally{
    F.place=original
  }
  assert.equal(save(s),before)
  const accepted=P.apply(s,tiles)
  ok(accepted)
  F.advance(accepted.state,50)
  assert.equal(save(s),before)
})
