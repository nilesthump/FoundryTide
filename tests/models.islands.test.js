'use strict';
const assert=require('node:assert/strict');
global.THREE=require('../web/vendor/three.min.js');
require('../web/models.js');
require('../web/islands.js');
for(const kind of [...Islands.kinds,'cargo','ore','copperOre','sand','oil']){
  const create=()=>kind==='cargo'?Islands.ship():Islands.kinds.includes(kind)?Islands.build(kind):Islands.deposit(kind);
  const g=create(),copy=create();
  assert.ok(g.isGroup && g!==copy);
  assert.ok(g.children.length<=2);
  let triangles=0;
  for(const [i,m] of g.children.entries()){
    assert.ok(m.isMesh);
    assert.equal(m.geometry,copy.children[i].geometry);
    const pos=m.geometry.attributes.position;
    assert.ok(pos.array.every(Number.isFinite));
    triangles+=pos.count/3;
  }
  assert.ok(triangles<6000);
  console.log(kind,triangles,'triangles');
  const pos=g.position.set(12,-.42,13).clone();
  let moved=false;
  for(let j=0;j<40;j++){
    Islands.animate(g,j*.431);
    assert.deepEqual(g.position,pos);
    const bounds=new THREE.Box3().setFromObject(g,true).translate(pos.clone().negate());
    assert.ok(bounds.max.y<=2.4);
    assert.ok(Math.max(bounds.max.x,bounds.max.z,-bounds.min.x,-bounds.min.z)<1.2);
    const p=g.children[g.children.length-1];
    if(p.rotation.x || p.rotation.y || p.rotation.z || p.position.length())moved=true;
  }
  assert.equal(moved,kind==='cargo'||Islands.kinds.includes(kind));
}
for(let i=0;i<12;i++)assert.equal(Islands.build(i).userData.kind,Islands.kinds[i%4]);
assert.throws(()=>Islands.build('no-such-key'));
Islands.dispose();Models.dispose();
