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
