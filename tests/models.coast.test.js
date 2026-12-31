'use strict';
const assert = require('node:assert/strict');
global.THREE = require('../web/vendor/three.min.js');
require('../web/models.js');
require('../web/coast.js');
require('../web/sim.js');
const coast = Coast.build();
const floating = coast.children.filter(c=>c.userData.radius);
const flying = coast.children.filter(c=>!c.userData.radius);
assert.equal(floating.length,4);
assert.ok(flying.length>=2);
const initial = coast.children.map(c=>c.position.clone());
floating[0].visible=false;
for(let step=0;step<80;step++) {
  Coast.animate(coast,step*.973);
  assert.equal(floating[0].visible,false);
  for (const c of floating) {
    const {x,y,z} = c.position;
    const r = c.userData.radius;
    assert.ok(Math.abs(-.42-y)<.11);
    assert.ok(x+r<6.5 || x-r>15.5 || z+r<7.5 || z-r>15.5);
    for (const ore of FT.deposits) assert.ok(Math.hypot(ore.x-x,ore.z-z)>r+.72);
  }
  for (const c of flying) {
    assert.ok(c.position.y>1.7);
    assert.ok(Number.isFinite(c.rotation.y));
  }
}
for(let i=0;i<coast.children.length;i++) assert.ok(!initial[i].equals(coast.children[i].position));
let batches=0, triangles=0;
coast.traverse(child=>{
  if (!child.isMesh) return;
  ++batches;
  triangles+=child.geometry.attributes.position.count/3;
});
assert.ok(batches<24 && triangles<18000);
console.log('Harbor OK', batches, 'batches', triangles, 'triangles');
Coast.dispose();
Models.dispose();
