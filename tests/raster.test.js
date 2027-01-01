'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const F=global.FT=require('../web/sim.js')
global.THREE=require('../web/vendor/three.min.js')
for(const mod of ['models','coast','islands','shift','raster','world','empire'])require('../web/'+mod+'.js')

// Only the browser canvas is substituted. Both renderers rasterize actual
// triangles. Change the backdrop on every frame to catch stale water/grid.
global.paintSea=(ctx,w,h,t)=>{ctx.background=23+Math.floor(t*13)%64}
function canvas(){
  const ctx={
    getImageData(x,y,w,h){return {data:new Uint8ClampedArray(4*w*h).fill(this.background)}},
    putImageData(frame){this.output=frame.data},
    fillRect(){this.background++},beginPath(){},moveTo(){},lineTo(){},stroke(){this.background+=17}
  }
  return {dataset:{},getContext(name){return name==='2d'?ctx:null}}
}
function compare(a,b,label){
  assert.equal(a.length,b.length)
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])assert.fail(label+' at '+i+' / '+a[i]+' vs '+b[i])
}
function fixture(s){
  global.innerWidth=504;global.innerHeight=288;global.devicePixelRatio=1
  const w=new World(canvas()),r=w.r,ref=new TideRaster(canvas())
  w.rebuild(s)
  // The reference renders the same updated scene in the original traversal
  // order, with no static mesh set and no reuse of samples across frames.
  const step=({dt=.18,selected=null,hint=null,grid=false}={})=>{
    F.advance(s,dt)
    const before=F.encode(s,0)
    w.draw(s,dt,selected,hint,grid)
    assert.equal(F.encode(s,0),before)
    if(ref.w!==r.w||ref.h!==r.h){
      ref.setPixelRatio(r.ratio)
      ref.setSize(innerWidth,innerHeight)
    }
    ref.night=r.night;ref.lights=r.lights
    ref.render(w.scene,w.camera)
    assert.equal(r.ready,true)
    compare(r.depth,ref.depth,'camera depth')
    compare(r.shadows,ref.shadows,'directional shadow depth')
    compare(r.ctx.output,ref.ctx.output,'final RGBA')
  }
  return {w,r,step}
}

test('固定镜头复用甲板和机体，不再读取静态三角形。活动货物、光照、网格、选框与预览逐像素等于全量绘制',()=>{
  const s=F.create(),{w,r,step}=fixture(s)
  step()
  const base=r.layer,prior=r.ctx.output
  const belt=w.entries.find(e=>e.m.type==='belt').obj
  const miner=w.entries.find(e=>e.m.type==='miner').obj
  assert.ok(r.fixed.has(belt)&&r.fixed.has(miner.children[0]))
  assert.ok(!r.fixed.has(miner.children[miner.userData.moving]))
  // Trap any traversal into the fixed mesh rasterizer on a warm frame.
  const attrs=belt.geometry.attributes,position=attrs.position
  Object.defineProperty(attrs,'position',{configurable:true,get(){throw Error('redundant static raster')}})
  try{w.draw(s,.15,null,null,false)}
  finally{Object.defineProperty(attrs,'position',{configurable:true,writable:true,value:position})}
  step({grid:true,hint:{x:12,z:9},selected:{x:9,z:9}})
  assert.equal(r.layer,base)
  assert.ok(r.ctx.output.some((n,i)=>n!==prior[i]))
  w.preview([{x:12,z:9,dir:0},{x:12,z:10,dir:1}]);w.lightMode='night'
  step()
  w.clearPlan();w.lightMode='day';s.paused=true
  step({selected:{x:9,z:9,bad:true}})
  w.lightMode='auto';s.paused=false
  step()
})

test('编辑、重建、镜头、照明投影及视窗变化使旧的深度和阴影失效',()=>{
  const s=F.create(),{w,r,step}=fixture(s)
  step()
  const edit=result=>{
    assert.ok(result.ok,result.message)
    w.rebuild(s)
    assert.equal(r.ready,false)
    step()
  }
  edit(F.place(s,12,9,'belt',0))
  edit(F.rotate(s,12,9,1))
  edit(F.remove(s,12,9))
  w.turn();step()
  w.scale(1.7,102,170);step()
  w.sun.position.x+=2;step()
  const base=r.layer
  global.innerWidth=315;global.innerHeight=480
  w.eco=true;w.resize()
  assert.equal(r.layer,null)
  step()
  assert.notEqual(base,r.layer)
  step()
})

test('跨区与沙盒造船坞在昼夜切换时复用静态几何。货船、设备与货物遮挡对照完整绘制',()=>{
  const s=F.decode(JSON.stringify(global.FTSeed),0).state,{w,step}=fixture(s)
  w.focus(F.regions[4],.52);step();step({dt:.5})
  w.lightMode='night';step()
  w.focus({x:107,z:99},1.5);step();step({dt:.65})
  w.lightMode='day';w.turn();step()
  w.center(11,11.5,true);step()
})

test('连续平移和穿越分区时只更新新入画的静态表面。拖动中遮挡对照同一投影的完整重绘，停稳恢复原投影',t=>{
  global.innerWidth=504;global.innerHeight=288;global.devicePixelRatio=1
  const s=F.decode(JSON.stringify(FTSeed),0).state
  const w=new World(canvas()),r=w.r,ref=new TideRaster(canvas())
  ref.setPixelRatio(1);ref.setSize(innerWidth,innerHeight)
  w.focus(F.regions[4],.78)
  w.rebuild(s)
  const draw=()=>{
    F.advance(s,.23)
    w.draw(s,.23,{x:11,z:54},{x:12,z:55},true)
    ref.night=r.night;ref.lights=r.lights
  }
  draw()
  const base=r.layer,initial=w.windowKey
  const start=w.target.clone()
  let changes=0,largest=0
  for(let i=1;i<=25;i++){
    if(i===9)w.lightMode='night'
    if(i===16)w.lightMode='day'
    w.center(start.x+i*.69,start.z+1.2*Math.sin(i*.7))
    draw()
    assert.equal(r.layer,base)
    assert.equal(r.layer.pan,true)
    const exact=r.pixels(w.camera,r.w,r.h),sun=r.pixels(r.lamp,r.size,r.size)
    for(const j of [12,13]){
      assert.ok(Math.abs(base.camera.elements[j]-exact.elements[j])<=.500001)
      assert.ok(Math.abs(base.light.elements[j]-sun.elements[j])<=.500001)
    }
    // Render every visible triangle from scratch, with the same subpixel
    // origin. Previously visible casters may still darken the outside edge.
    ref.pixels=cam=>(cam===w.camera?base.camera:base.light).clone()
    ref.render(w.scene,w.camera)
    compare(r.depth,ref.depth,'pan camera '+i)
    for(let j=0;j<ref.shadows.length;j++){
      if(r.shadows[j]>ref.shadows[j])assert.fail('missing shadow '+i+' / '+j)
    }
    let n=0
    for(let j=0;j<ref.ctx.output.length;j++)if(ref.ctx.output[j]!==r.ctx.output[j])n++
    changes+=n
    largest=Math.max(largest,n)
    assert.ok(n<.001*ref.ctx.output.length,'edge lighting '+i+' '+n)
  }
  t.diagnostic("25 帧运动中差异通道总数 "+changes+"，最大单帧 "+largest+"/"+ref.ctx.output.length)
  assert.notEqual(w.windowKey,initial)
  draw()
  assert.equal(r.layer.pan,false)
  delete ref.pixels
  ref.render(w.scene,w.camera)
  compare(r.depth,ref.depth,'rest camera')
  compare(r.shadows,ref.shadows,'rest shade')
  compare(r.ctx.output,ref.ctx.output,'rest color')
})

test('拖动时复用内部机身和深度。换向、缩放和厂房改造均重绘，超长拖动可重新建立深度基准',()=>{
  const s=F.create(),{w,r,step}=fixture(s)
  step()
  const belt=w.entries.find(e=>e.m.type==='belt'&&e.m.x===11&&e.m.z===9).obj
  const attrs=belt.geometry.attributes,position=attrs.position
  const draw=()=>w.draw(s,.02,null,null,false)
  Object.defineProperty(attrs,'position',{configurable:true,get(){throw Error('重新扫描了未受影响的传送带')}})
  try{
    for(const offset of [.1,.12,-.09,-.11,.03]){
      w.center(11+offset,11.5-offset*.2);draw()
      assert.equal(r.layer.pan,true)
    }
  }finally{Object.defineProperty(attrs,'position',{configurable:true,writable:true,value:position})}
  w.turn();step()
  w.center(11.3,11.5);draw()
  assert.equal(r.layer.pan,true)
  w.scale(1.1);step()
  assert.ok(F.place(s,12,9,'belt',0).ok)
  w.rebuild(s)
  assert.equal(r.ready,false)
  w.center(10.9,11.5);step()
  let rebased=false
  for(let i=0;i<65;i++){
    w.center(11+i,11.5);draw()
    if(i>3&&!r.layer.pan)rebased=true
    assert.ok(Math.abs(r.layer.light.elements[14]-r.pixels(r.lamp,640,640).elements[14])<=.6)
  }
  assert.ok(rebased,'rolling cache must rebase the shadow projection on long drags')
  step()
})

test('夜间水网指示灯保留本色，动态叶片、盐晶及断管重连的深度遮挡逐像素等于全量绘制',()=>{
  const s=F.decode(JSON.stringify(global.FTSeed),0).state,{w,r,step}=fixture(s)
  w.focus({x:118,z:13.5},1.74)
  w.lightMode='night'
  const bands=()=>{
    let blue=0,amber=0
    const out=r.ctx.output
    for(let i=0;i<out.length;i+=4){
      if(r.depth[i/4]===2)continue
      assert.equal(out[i+3],255)
      if(out[i]===69&&out[i+1]===255&&out[i+2]===248)blue++
      if(out[i]===255&&out[i+1]===107&&out[i+2]===48)amber++
    }
    return {blue,amber}
  }
  step()
  const wet=bands()
  assert.ok(wet.blue>0&&wet.amber===0)
  for(const {obj,m} of w.entries)if(F.water(s,m)){
    for(const [i,c] of obj.children.entries())assert.equal(r.fixed.has(c),i!==obj.userData.moving)
  }
  step({dt:2.1})
  assert.ok(F.remove(s,116,14).ok)
  w.rebuild(s)
  step()
  assert.ok(bands().amber>0&&bands().blue<wet.blue)
  const rotors=w.entries.filter(({m})=>F.water(s,m)&&!F.water(s,m).online)
    .map(({obj})=>obj.children[obj.userData.moving])
  const atRest=rotors.map(o=>o.matrix.clone())
  assert.ok(atRest.length>=4)
  step({dt:2.4})
  assert.ok(rotors.every((o,i)=>o.matrix.equals(atRest[i])))
  assert.ok(F.place(s,116,14,'pipe').ok)
  w.rebuild(s)
  w.turn()
  step()
  assert.equal(bands().amber,0)
  w.lightMode='day'
  step()
})

test('固定镜头复用光照，活动投影与遮挡退去后恢复原色，日暮和原地改灯不会残留旧颜色',()=>{
  const s=F.create(),{w,r,step}=fixture(s)
  w.lightMode='night'
  s.paused=true
  step()
  const layer=r.layer
  assert.equal(layer.receiver,undefined,'the first frame does not allocate the lighting cache')
  assert.ok(w.architecture.length)
  for(const marker of w.architecture){
    assert.ok(r.fixed.has(marker.children[0]))
    assert.ok(!r.fixed.has(marker.children[1]))
  }
  step()
  const {lit,receiver}=layer
  assert.equal(receiver.length,r.w*r.h)
  assert.equal(lit.length,r.w*r.h)
  // Confirm actual reuse, rather than just a populated but unread buffer.
  let reads=0
  layer.lit=new Proxy(lit,{get(array,key){reads++;return array[key]}})
  try{step({selected:{x:8,z:9}})}finally{layer.lit=lit}
  assert.ok(reads>1000)
  step()
  const clean=r.ctx.output
  const probe=Models.bake(b=>b.box(11,2.4,11.5,2,.3,2,0xc55d40))
  w.scene.add(probe)
  step()
  let shade=0,cover=0
  for(let i=0;i<receiver.length;i++){
    const sample=receiver[i]-1
    if(sample<0)continue
    if(r.depth[i]<layer.depth[i])cover++
    else if(r.shadows[sample]!==layer.shadow[sample]&&clean[i*4]!==r.ctx.output[i*4])shade++
  }
  assert.ok(shade>100&&cover>100,'both a silhouette and its cast shadow cross cached surfaces')
  probe.removeFromParent()
  probe.geometry.dispose()
  step()
  compare(clean,r.ctx.output,'after obstruction')
  const lamps=r.lights.slice()
  r.lights.fill(0)
  step()
  assert.ok(r.ctx.output.some((n,i)=>n!==clean[i]))
  r.lights.set(lamps)
  step()
  compare(clean,r.ctx.output,'after lamp edit')
  w.lightMode='auto'
  s.tick=2000
  step()
  assert.ok(r.night>0&&r.night<1)
  assert.equal(layer.night,null)
  w.lightMode='day'
  step();step()
  assert.equal(layer.night,0)
  assert.equal(layer.lit,lit)
  assert.equal(layer.receiver,receiver)
  w.lightMode='night'
  step();step()
  assert.equal(layer.night,1)
  w.turn();step()
  assert.equal(layer.night,null)
  step();step()
  assert.equal(layer.night,1)
})

test('连续跨港跳转借用光照内存，回访大港恢复静态面，停留后重新着色，编辑后清除旧港',()=>{
  const s=F.decode(JSON.stringify(FTSeed),0).state,{w,r,step}=fixture(s)
  w.lightMode='night'
  const jump=i=>{w.focus(F.regions[i],.62);step()}
  jump(4)
  const layer=r.layer
  jump(5)
  const {receiver,lit,back}=layer
  assert.ok(back.weight>0)
  assert.equal(back.depth.buffer,receiver.buffer)
  const anchor=back.camera.clone()
  jump(8);jump(11)
  assert.ok(back.camera.equals(anchor))
  const attrs=w.architecture[4].children[0].geometry.attributes,p=attrs.position
  Object.defineProperty(attrs,'position',{configurable:true,get(){throw Error('a return jump should restore the static shell')}})
  try{w.focus(F.regions[4],.62);w.draw(s,.03,null,null,false)}
  finally{Object.defineProperty(attrs,'position',{configurable:true,writable:true,value:p})}
  assert.ok(layer.camera.equals(anchor))
  step()
  assert.equal(back.weight,0)
  assert.equal(layer.lit,lit)
  assert.equal(layer.receiver,receiver)
  jump(5)
  assert.ok(back.weight>0)
  w.rebuild(s)
  assert.equal(back.weight,0)
  jump(4)
  step()
})
