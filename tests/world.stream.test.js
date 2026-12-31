'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const T = global.THREE = require('../web/vendor/three.min.js')
const F = global.FT = require('../web/sim.js')
require('../web/models.js')
require('../web/coast.js')
require('../web/islands.js')
require('../web/world.js')

// Exercise the normal World constructor, scene graph and CPU raycaster. Only the
// final rasterization is stubbed. No browser, network, timers or GPU are needed.
global.innerWidth=1440
global.innerHeight=900
global.devicePixelRatio=1
global.TideRaster=class {
  constructor(){ this.shadowMap={} }
  setPixelRatio(){}
  setSize(){}
  render(scene){ scene.updateMatrixWorld() }
}
function fixture(){
  const s=F.create()
  s.coins=1e7
  s.tech=F.tech.map(t=>t.id)
  const w=new World({dataset:{},getContext(){return null}})
  const draw=(dt=.016)=>w.draw(s,dt,null,null,false)
  const entry=(x,z)=>w.entries.find(e=>e.m.x===x&&e.m.z===z)
  const place=(x,z,type,dir=0)=>assert.ok(F.place(s,x,z,type,dir).ok,type+' @ '+[x,z])
  const rebuild=()=>{w.rebuild(s);draw()}
  return {s,w,draw,entry,place,rebuild}
}

test('越过分区和地图边界时，正确加载可见设备、清除远处货物并释放旧地板',()=>{
  const {s,w,draw,entry,place,rebuild}=fixture()
  const last=F.SIDE-1
  const corners=[[0,0],[last,0],[last,last],[0,last]]
  for(const [x,z] of corners)place(x,z,'power')
  rebuild()
  const before=F.encode(s,0)
  assert.ok(w.cargo.children.length)
  let released=0
  for(const mesh of w.tiles.values())mesh.geometry.addEventListener('dispose',()=>released++)
  w.focus({x:last,z:last},1)
  draw()
  assert.ok(released>0)
  assert.equal(w.cargo.children.length,0)
  assert.ok(!entry(8,9))
  for(const [x,z] of corners){
    w.center(x,z)
    draw()
    assert.deepEqual(w.entries.filter(e=>e.m.type==='power'&&corners.some(([a,b])=>e.m.x===a&&e.m.z===b)).map(e=>e.m),[F.get(s,x,z)])
    assert.deepEqual(entry(x,z).obj.userData.cell,{x,z})
    const p=w.screen(x,z)
    assert.deepEqual(w.pick(p.x,p.y,true),{x,z})
    const mesh=entry(x,z).obj
    draw()
    assert.equal(entry(x,z).obj,mesh,'unchanged viewport should reuse scene nodes')
  }
  w.center(11,11.5,true)
  draw()
  assert.ok(entry(8,9)&&w.cargo.children.length)
  assert.equal(F.encode(s,0),before)
})

test('新档每个岛区旁有独立地标，海上建造和回收会隐藏与恢复地标',()=>{
  const {s,w,place,rebuild}=fixture()
  rebuild()
  assert.equal(w.architecture.length,F.regions.length)
  assert.deepEqual(new Set(w.architecture.map(g=>g.userData.kind)),new Set(Islands.kinds))
  for(const r of F.regions){
    const matches=w.architecture.filter(g=>Math.hypot(g.position.x-r.x,g.position.z-r.z)<11)
    assert.equal(matches.length,1,r.name)
    const mark=matches[0]
    assert.equal(mark.position.y,w.sea.position.y)
    assert.ok(F.deposits.every(p=>Math.hypot(p.x-mark.position.x,p.z-mark.position.z)>=1.8))
  }
  const mark=w.architecture.at(-1),x=Math.round(mark.position.x),z=Math.round(mark.position.z)
  w.center(x,z)
  place(x,z,'power')
  rebuild()
  assert.ok(!w.architecture.some(g=>g.visible&&g.position.equals(mark.position)))
  assert.ok(F.remove(s,x,z).ok)
  rebuild()
  assert.ok(w.architecture.some(g=>g.visible&&g.position.equals(mark.position)))
})

test('原油矿被采矿机接管时换成甲板，回收后矿脉在原坐标恢复',()=>{
  const {s,w,entry,place,rebuild}=fixture()
  const {x,z}=F.deposits.find(p=>p.item==='oil')
  w.center(x,z)
  const rock=()=>w.base.children.find(o=>o.userData.kind==='deposit'&&o.position.x===x&&o.position.z===z)
  rebuild()
  const geometry=rock().children[0].geometry
  assert.equal(geometry,Islands.deposit('oil').children[0].geometry)
  place(x,z,'miner')
  rebuild()
  assert.equal(rock(),undefined)
  assert.equal(entry(x,z).obj.name,'miner')
  assert.ok(F.remove(s,x,z).ok)
  rebuild()
  assert.equal(rock().children[0].geometry,geometry)
  assert.equal(F.resource(x,z),'oil')
})

test('跨八格分区接通传送带会封闭甲板接缝，拆除后恢复外沿与出料挡板',()=>{
  const {s,w,entry,place,rebuild}=fixture()
  const x=31,z=79
  w.center(x,z)
  place(x,z,'belt')
  rebuild()
  const joint=()=>entry(x,z).obj.children[0].geometry
  const outerEdge=()=>Math.min(...Array.from(w.tiles.values(),mesh=>new T.Box3().setFromObject(mesh,true).max.x))
  const cap=joint(),rim=outerEdge()
  assert.ok(rim>x+.52)
  place(x+1,z,'belt')
  rebuild()
  assert.deepEqual(F.ports(s,F.get(s,x+1,z)).inputs,[2])
  assert.notEqual(joint(),cap)
  assert.equal(outerEdge(),x+.5,'no sea wall through the conveyor seam')
  assert.ok(F.remove(s,x+1,z).ok)
  rebuild()
  assert.equal(joint(),cap)
  assert.equal(outerEdge(),rim)
})

test('前景厂房遮挡后方传送带时，选取实体命中前景，建造模式仍按地格投影',()=>{
  const {w,place,rebuild}=fixture()
  const x=65,z=80
  w.center(x,z)
  place(x,z,'belt')
  place(x,z+1,'shipyard')
  rebuild()
  const p=w.screen(x,z)
  assert.deepEqual(w.pick(p.x,p.y),{x,z:z+1})
  assert.deepEqual(w.pick(p.x,p.y,true),{x,z})
  w.turn();w.turn()
  const q=w.screen(x,z)
  assert.deepEqual(w.pick(q.x,q.y),{x,z})
})

test('航船在成对配置港口后出现，连续穿越海面，避开甲板，断航时移除',()=>{
  const {s,w,draw,place,rebuild}=fixture()
  const x=24,z=31,far=39
  w.center(31,z)
  place(x,z,'sender')
  place(far,z,'receiver')
  assert.ok(F.setChannel(s,x,z,1).ok)
  rebuild()
  assert.equal(w.ships.length,0)
  assert.ok(F.setChannel(s,far,z,1).ok)
  rebuild()
  assert.equal(w.ships.length,1)
  const ship=w.ships[0].ship
  assert.ok(ship.visible)
  const first=ship.position.clone()
  assert.equal(first.y,w.sea.position.y)
  assert.ok(first.x>x&&first.x<far&&first.z===z)
  F.advance(s,.08)
  draw(.08)
  assert.ok(ship.position.x>first.x&&ship.position.x-first.x<.5,'interpolate within a simulation tick')
  const at=Math.round(ship.position.x)
  place(at,z,'power')
  rebuild()
  assert.ok(!w.ships[0].ship.visible)
  assert.ok(F.remove(s,at,z).ok)
  rebuild()
  assert.ok(w.ships[0].ship.visible)
  assert.ok(F.setChannel(s,far,z,0).ok)
  rebuild()
  assert.equal(w.ships.length,0)
  assert.ok(!w.base.children.some(o=>o.userData.kind==='cargo'))
})

test('仅改变设备朝向时沿用原分块地板，网格保持法线和逐顶点颜色',()=>{
  const {s,w,rebuild}=fixture()
  rebuild()
  const first=new Map(w.tiles)
  assert.ok(F.rotate(s,11,9,1).ok)
  rebuild()
  assert.equal(w.tiles.size,first.size)
  for(const [key,tile] of w.tiles){
    assert.equal(tile,first.get(key))
    const {position,color,normal}=tile.geometry.attributes
    assert.equal(position.count,color.count)
    assert.equal(position.count,normal.count)
    assert.equal(position.count%3,0)
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(normal.array.every(Number.isFinite))
    assert.ok(color.array.every(v=>v>=0&&v<=1))
  }
})

test('航船与灯塔重合时隐藏，越过地标后重新显示',()=>{
  const {s,w,draw,place,rebuild}=fixture()
  w.center(18,8)
  place(12,8,'sender')
  place(32,8,'receiver')
  assert.ok(F.setChannel(s,12,8,1).ok)
  assert.ok(F.setChannel(s,32,8,1).ok)
  rebuild()
  const ship=w.ships[0].ship
  assert.ok(!ship.visible)
  F.advance(s,2)
  draw(2)
  assert.ok(ship.visible)
})
