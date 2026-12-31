'use strict';
const assert = require('node:assert/strict');
global.THREE = require('../web/vendor/three.min.js');
require('../web/models.js');
const machines = ['miner', 'furnace', 'press', 'coil', 'assembler', 'hub', 'power', 'splitter'];
const items = ['ore', 'ingot', 'gear', 'wire', 'core'];
const box = new THREE.Box3(), size = new THREE.Vector3();
const assets = new Set();
const transform = group => {
  group.updateMatrixWorld();
  return group.children.map(o => o.matrix.elements.slice());
};
for (const kind of machines.concat(items)) {
  const isMachine = machines.includes(kind);
  const create = () => (isMachine ? Models.machine : Models.item)(kind);
  const model = create(), copy = create();
  assert.ok(model.isGroup && model.children.length, kind);
  assert.ok(model.children.length <= (isMachine ? 4 : 2), kind + ' batches');
  let count = 0;
  model.children.forEach((mesh, index) => {
    assert.ok(mesh.isMesh);
    assert.notEqual(mesh, copy.children[index]);
    assert.equal(mesh.geometry, copy.children[index].geometry);
    assert.equal(mesh.material, copy.children[index].material);
    assert.ok(mesh.material.depthTest && mesh.material.depthWrite);
    const g = mesh.geometry;
    count += (g.index || g.getAttribute('position')).count / 3;
    for (const attr of ['position', 'normal', 'color']) {
      const a = g.getAttribute(attr);
      assert.equal(a.count, g.getAttribute('position').count);
      assert.ok(a.array.every(Number.isFinite));
    }
    assets.add(g);
    assets.add(mesh.material);
  });
  assert.ok(count <= (isMachine ? 6000 : 1200), kind + ' triangles ' + count);
  const rest = transform(model);
  let moved = false, height = 0;
  for (let n = 0; n < 100; ++n) {
    Models.animate(model, n / 17, true);
    box.setFromObject(model, true);
    box.getSize(size);
    height = Math.max(height, size.y);
    if (JSON.stringify(rest) !== JSON.stringify(transform(model))) moved = true;
    const limit = isMachine ? .49001 : .24999;
    assert.ok(Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z) <= limit, kind + ' ' + JSON.stringify(box));
    assert.ok(Math.abs(box.min.y) < 1e-5 && box.max.y < 1.65, kind + ' ' + JSON.stringify(box));
  }
  assert.equal(moved, isMachine);
  assert.deepEqual(transform(copy), rest);
  const stop = transform(model);
  Models.animate(model, 40, false);
  assert.deepEqual(transform(model), stop);
  console.log(kind, count, 'triangles,', model.children.length, 'batches, height', height.toFixed(2));
}
let released = 0;
for (const asset of assets) asset.addEventListener('dispose', () => ++released);
Models.dispose();
assert.equal(released, assets.size);
assert.ok(Models.machine('press').children.every(mesh => !assets.has(mesh.geometry) && !assets.has(mesh.material)));
Models.dispose();
console.log('Models OK');
