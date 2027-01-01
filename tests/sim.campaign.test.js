'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=require('../web/sim.js')
const {campaign,empire}=require('./sim.demo.js')
const ok=r=>assert.ok(r.ok,r.message)
const put=(s,x,z,type,dir=0)=>{ok(F.place(s,x,z,type,dir));return F.get(s,x,z)}
const save=s=>F.encode(s,0)
const from=s=>F.decode(s,0).state

test('矿物、岛屿与目录自洽，示范工程不可占用同一位置或重复预留航线',()=>{
  assert.equal(F.SIDE,128)
  assert.equal(F.regions.length,12)
  assert.equal(F.tech.length,13)
  assert.equal(F.orders.length,36)
  assert.equal(Object.keys(F.items).length,20)
  assert.equal(Object.keys(F.types).length,26)
  assert.equal(Object.keys(F.projects).length,19)
  assert.equal(F.deposits.length,169)
  const tiles=Object.values(F.projects).flatMap(p=>p.tiles)
  const pos=new Set(),freight=new Set(),deposits=new Set()
  for(const r of F.regions)assert.ok(F.deposits.some(p=>p.item===r.resource&&p.region===r.id))
  for(const t of tiles) {
    const key=t.x+t.z*128
    assert.ok(!pos.has(key)&&t.x>=0&&t.x<128&&t.z>=0&&t.z<128)
    pos.add(key)
    if(t.type==='miner')assert.ok(F.resource(t.x,t.z))
    if(t.channel) {
      assert.ok(!freight.has(t.type+t.channel))
      freight.add(t.type+t.channel)
    }
  }
  assert.equal(freight.size,90)
  for(let i=1;i<=45;i++)for(const type of ['sender','receiver'])assert.ok(freight.has(type+i))
  for(const p of F.deposits) {
    assert.equal(F.resource(p.x,p.z),p.item)
    assert.ok(!deposits.has(p.x+p.z*128))
    deposits.add(p.x+p.z*128)
  }
  assert.equal(F.resource(128,0),null)
  assert.equal(F.resource(-1,1),null)
})
test('v1 迁移保留原厂与在途物料，首章完结后接续第七单',()=>{
  for(const n of [0,3,5,6]) {
    const old=campaign(n),want=from(save(old))
    const keys=['ore','ingot','gear','wire','core']
    const blank=Object.fromEntries(keys.map(k=>[k,0]))
    for(const m of old.machines){delete m.channel;m.buffer={...blank,...m.buffer}}
    delete old.dispatch
    delete old.hydro
    delete old.fleet
    delete old.commerce
    delete old.tech
    old.totals=Object.fromEntries(keys.map(k=>[k,old.totals[k]]))
    const saved=JSON.stringify({version:1,at:0,state:old})
    const s=from(saved)
    assert.deepEqual(s,want)
    assert.equal(F.order(s).number,n+1)
    const migrated=F.decode(saved,13000)
    F.advance(want,13)
    assert.deepEqual(migrated.state,want)
    assert.equal(JSON.parse(save(s)).version,6)
    const bad=JSON.parse(saved)
    bad.state.machines[0].buffer.plastic=20
    assert.throws(()=>from(JSON.stringify(bad)))
  }
})
test('科技验收使用累计出货，工程报价能拒绝冲突与缺资，失败不会覆盖现场',()=>{
  const s=F.create(),initial=save(s)
  assert.equal(F.unlocked(s,'sender'),false)
  assert.equal(F.research(s,'freight').ok,false)
  assert.equal(F.place(s,69,98,'sender').ok,false)
  assert.equal(F.construct(s,'vessel').ok,false)
  assert.equal(F.construct(s,'__proto__').ok,false)
  assert.equal(F.construct(s,'oil').ok,true)
  const poor=save(s)
  assert.equal(F.construct(s,'copperOre').ok,false)
  assert.equal(F.construct(s,'sand').ok,false)
  assert.equal(F.construct(s,'oil').ok,false)
  assert.equal(save(s),poor)
  const next=campaign(2),before=next.totals.ingot
  ok(F.research(next,'freight'))
  assert.equal(F.research(next,'freight').ok,false)
  assert.equal(next.totals.ingot,before)
  const t=F.projects.oil.tiles[0]
  put(next,t.x,t.z,'belt')
  const blocked=save(next)
  assert.equal(F.quote(next,'oil').conflicts.length,1)
  assert.equal(F.construct(next,'oil').ok,false)
  assert.equal(save(next),blocked)
  ok(F.remove(next,t.x,t.z))
  const price=F.quote(next,'oil'),wallet=next.coins
  ok(F.construct(next,'oil'))
  assert.equal(next.coins,wallet-price.cost)
  assert.equal(F.quote(next,'oil').count,0)
  assert.deepEqual(from(initial),F.create())
})
test('海运频道一发一收、断线背压与恢复，机内货物总量保持',()=>{
  const s=campaign(2)
  ok(F.research(s,'freight'))
  for(const m of [...s.machines])ok(F.remove(s,m.x,m.z))
  put(s,0,0,'power')
  put(s,8,9,'miner')
  const sender=put(s,9,9,'sender')
  const receiver=put(s,123,123,'receiver')
  const duplicate=put(s,15,15,'sender')
  ok(F.setChannel(s,9,9,1))
  for(const k of [-1,100,1.2,'1',true])assert.equal(F.setChannel(s,123,123,k).ok,false)
  assert.equal(F.setChannel(s,15,15,1).ok,false)
  assert.equal(duplicate.channel,0)
  assert.equal(F.routes(s)[0].receiver,null)
  F.advance(s,80)
  assert.equal(sender.item,'ore')
  assert.equal(receiver.item,null)
  ok(F.setChannel(s,123,123,1));F.advance(s,80)
  assert.equal(sender.item,'ore');assert.equal(receiver.item,'ore')
  const m=F.get(s,8,9)
  assert.equal(m.item,'ore')
  ok(F.setChannel(s,9,9,0))
  ok(F.rotate(s,8,9,2))
  put(s,124,123,'hub')
  let old=s.totals.ore
  F.advance(s,80)
  assert.equal(s.totals.ore,old+1)
  assert.equal(sender.item,'ore')
  ok(F.setChannel(s,9,9,1))
  F.advance(s,80)
  assert.equal(s.totals.ore,old+2)
  assert.equal(m.item,'ore')
  assert.equal(sender.item,null)
  assert.equal(receiver.item,null)
  const changed=JSON.parse(save(s))
  changed.state.machines.find(m=>m.x===15).channel=1
  assert.throws(()=>from(JSON.stringify(changed)))

  // Merge two real mines on opposite sides. Compare the exact accepted and
  // delivered item sequences, including a mid-route save and reload.
  let mixed=campaign(2)
  ok(F.research(mixed,'freight'))
  for(const m of [...mixed.machines])ok(F.remove(mixed,m.x,m.z))
  put(mixed,0,0,'power')
  put(mixed,3,2,'miner')
  put(mixed,38,12,'miner',3)
  for(let z=11;z>2;z--)put(mixed,38,z,'belt',3)
  for(let x=38;x>4;x--)put(mixed,x,2,'belt',2)
  put(mixed,4,2,'sender')
  put(mixed,0,4,'receiver')
  put(mixed,1,4,'hub')
  ok(F.setChannel(mixed,4,2,99))
  ok(F.setChannel(mixed,0,4,99))
  const received=[],delivered=[]
  for(let i=0;i<600;i++) {
    if(i===300)mixed=from(save(mixed))
    const input=F.get(mixed,4,2),before=input.item
    const {ore,copperOre}=mixed.totals
    F.advance(mixed,.25)
    if(!before&&input.item)received.push(input.item)
    if(mixed.totals.ore>ore)delivered.push('ore')
    if(mixed.totals.copperOre>copperOre)delivered.push('copperOre')
  }
  assert.ok(delivered.filter(id=>id==='copperOre').length>=10)
  assert.ok(delivered.filter(id=>id==='ore').length>=10)
  assert.deepEqual(delivered,received.slice(0,delivered.length))
  assert.equal(received.length-delivered.length,mixed.machines.filter(m=>m.channel&&m.item).length)
})
test('全部订单、生产线与研究使用正常命令达成，终局合约滚动，跨海离线与短步推进一致',t=>{
  const s=empire()
  assert.equal(s.stage,36)
  assert.ok(F.order(s).complete&&F.order(s).endless)
  assert.equal(F.order(s).number,37)
  assert.equal(s.machines.length,986)
  assert.equal(s.totals.vessel,656)
  assert.equal(s.totals.navigator,1)
  const json=save(s)
  const start=performance.now(),r=F.decode(json,28800000)
  t.diagnostic('986 台八小时离线恢复 '+(performance.now()-start).toFixed(1)+' ms，增产远洋船 '+r.totals.vessel+' 艘')
  assert.equal(r.totals.vessel,2216)
  assert.equal(r.totals.navigator,3600)
  const short=F.decode(json,400000)
  for(let i=0;i<400;i++)F.advance(s,1)
  assert.deepEqual(s,short.state)
  const resumed=from(save(r.state))
  assert.deepEqual(resumed,r.state)
  for(let i=0;i<10;i++) {
    if(!F.order(resumed).ready)F.advance(resumed,1800)
    ok(F.claim(resumed))
    assert.equal(F.order(resumed).number,38+i)
    assert.equal(F.order(resumed).done,0)
    assert.ok(F.order(resumed).endless)
  }
})
