'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const T=global.THREE=require('../web/vendor/three.min.js')
const F=require('../web/sim.js')
require('../web/models.js')

test('导航装配台随朝向旋转，黄标始终匹配出口，其余三边保留入口',()=>{
  const s=F.create()
  s.tech=F.tech.map(t=>t.id)
  s.coins=1000
  const model=Models.machine('compass')
  const x=30,z=30
  assert.equal(F.types.compass.output,'navigator')
  assert.ok(F.place(s,x,z,'compass').ok)
  const m=F.get(s,x,z)
  for(const [i,[dx,dz]] of F.D.entries())assert.ok(F.place(s,x+dx,z+dz,'belt',(i+2)%4).ok)
  for(let d=0;d<4;d++){
    assert.equal(m.dir,d)
    model.rotation.y=-d*Math.PI/2
    model.updateMatrixWorld(true)
    const [ox,oz]=F.D[d]
    assert.ok(F.remove(s,x+ox,z+oz).ok)
    assert.deepEqual(F.ports(s,m).outputs,[])
    assert.ok(F.place(s,x+ox,z+oz,'belt',d).ok)
    const p=F.ports(s,m)
    assert.deepEqual(p.outputs,[d])
    assert.deepEqual(p.inputs.sort(),[0,1,2,3].filter(i=>i!==d))
    for(const [i,[dx,dz]] of F.D.entries()){
      const ray=new T.Raycaster(new T.Vector3(dx,.306,dz),new T.Vector3(-dx,0,-dz))
      const hit=ray.intersectObject(model,true)[0]
      const colors=hit.object.geometry.attributes.color
      const paint=new T.Color().fromBufferAttribute(colors,hit.face.a)
      assert.equal(paint.getHex(),i===d?0xffb523:0x15aca6)
    }
    assert.ok(F.remove(s,x+ox,z+oz).ok)
    assert.ok(F.place(s,x+ox,z+oz,'belt',(d+2)%4).ok)
    assert.ok(F.rotate(s,x,z).ok)
  }
})

test('装配台按四方位校准，针轴始终垂直于盘面，停机恢复时不补转',()=>{
  const model=Models.machine('compass')
  const hand=model.children[model.userData.moving]
  const axis=()=>new T.Vector3(0,1,0).applyQuaternion(hand.quaternion)
  const bearing=()=>new T.Vector3(1,0,0).applyQuaternion(hand.quaternion)
  const initial=axis(),tip=bearing(),pivot=hand.position.clone()
  const quarter=2*Math.PI/5
  assert.ok(initial.z>.3)
  for(let i=0;i<=40;i++){
    Models.animate(model,i*quarter/10,true)
    assert.ok(axis().distanceTo(initial)<1e-6)
    assert.ok(hand.position.equals(pivot))
    if(i%10===0)assert.ok(bearing().distanceTo(tip.clone().applyAxisAngle(initial,i*Math.PI/20))<1e-6)
  }
  Models.animate(model,100,false)
  Models.animate(model,100.01,true)
  assert.ok(bearing().distanceTo(tip)<.001)
})
