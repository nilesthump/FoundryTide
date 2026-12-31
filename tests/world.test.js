'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
global.THREE=require('../web/vendor/three.min.js')
global.FT=require('../web/sim.js')
require('../web/models.js')
require('../web/coast.js')
require('../web/world.js')
const T=global.THREE

// Instantiate the real scene builder with a render sink to exercise geometry in Node.
function rig(s){
  const w=Object.create(World.prototype)
  w.scene=new T.Scene()
  w.camera=new T.OrthographicCamera(-8,8,5,-5,.1,100)
  w.ray=new T.Raycaster()
  w.plane=new T.Plane(new T.Vector3(0,1,0),0)
  w.target=new T.Vector3(11,0,11.5)
  w.sun=new T.DirectionalLight(0xffffff)
  w.grid={}
  w.base=new T.Group()
  w.factory=new T.Group()
  w.cargo=new T.Group()
  w.coast=Coast.build()
  w.sea={material:{uniforms:{clock:{value:0}}}}
  w.mark=new T.Group();w.hint=new T.Group()
  w.scene.add(w.base,w.factory,w.cargo,w.coast)
  w.r={setPixelRatio(){},setSize(){},render(){}}
  w.time=0;w.rot=0;w.angle=.364;w.zoom=1
  global.innerWidth=1360;global.innerHeight=850;global.devicePixelRatio=1
  w.resize();w.rebuild(s)
  return w
}
test('三种屏幕四个朝向按格心完成投影和反投影，指针缩放保持落点',()=>{
  const s=FT.create(),w=rig(s)
  for(const [x,y] of [[1440,900],[390,844],[844,390]]){
    global.innerWidth=x;global.innerHeight=y;w.resize()
    for(let rot=0;rot<4;rot++){
      const a=w.screen(11,11),b=w.screen(12,11)
      assert.equal(Math.sign(b.x-a.x),[1,-1,-1,1][rot])
      assert.equal(Math.sign(b.y-a.y),[1,1,-1,-1][rot])
      for(const m of s.machines){
        const p=w.screen(m.x,m.z)
        assert.deepEqual(w.pick(p.x,p.y,true),{x:m.x,z:m.z})
      }
      const p=w.screen(12,9)
      w.scale(1.1,p.x,p.y)
      const q=w.screen(12,9)
      assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<1e-4)
      w.center(11,11.5);w.turn()
    }
  }
})
test('出料挡板接通、旋转断开、拆除还原，动态场景不修改仿真',()=>{
  const s=FT.create(),w=rig(s)
  const joint=()=>w.entries.find(e=>e.m.x===11&&e.m.z===9).obj.children[0].geometry
  const cap=joint()
  assert.ok(FT.place(s,12,9,'belt',0).ok)
  w.rebuild(s)
  const link=joint()
  assert.notEqual(link,cap)
  assert.ok(FT.rotate(s,12,9,2).ok)
  w.rebuild(s)
  assert.equal(joint(),cap)
  FT.rotate(s,12,9,0);w.rebuild(s);assert.equal(joint(),link)
  FT.remove(s,12,9);w.rebuild(s);assert.equal(joint(),cap)
  const before=FT.encode(s,0)
  w.draw(s,.2,null,null,false)
  assert.equal(FT.encode(s,0),before)
  assert.ok(w.cargo.children.length>0)
  assert.ok(w.cargo.children.every(c=>c.position.y>=.19))
})
test('海面建造替换拖船占用的水域，回收恢复原景',()=>{
  const s=FT.create(),w=rig(s)
  const ship=w.coast.children.filter(c=>c.userData.radius).sort((a,b)=>b.userData.radius-a.userData.radius)[0]
  const x=Math.round(ship.position.x),z=Math.round(ship.position.z)
  assert.ok(ship.visible)
  assert.ok(FT.place(s,x,z,'power',0).ok)
  w.rebuild(s);assert.equal(ship.visible,false)
  FT.remove(s,x,z);w.rebuild(s);assert.equal(ship.visible,true)
})

