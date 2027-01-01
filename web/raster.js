// Orthographic CPU renderer for WebViews/browsers where GPU contexts are unavailable.
// Uses the same mesh transforms and vertex colors. Rasterizes opaque triangle batches
// with a Z buffer, then samples a directional shadow map via an affine inverse.
(function(T){
'use strict'
const {min,max,ceil,floor,sqrt}=Math
const M=T.Matrix4, V=T.Vector3
const gamma=new Uint8ClampedArray(4097)
for(let i=0;i<=4096;i++)gamma[i]=255*T.ColorManagement.fromWorkingColorSpace(new T.Color(i/4096,0,0),T.SRGBColorSpace).r
const to8=c=>gamma[min(4096,max(0,c*4096|0))]

function raster(g,transform,normal,mat,depth,W,H,rgba){
  const p=g.attributes.position.array,n=g.attributes.normal.array
  const colors=g.attributes.color?.array, m=transform.elements, a=normal.elements
  const flat=mat.isMeshBasicMaterial
  // Opaque canvas. Until shade() restores 255, the fourth byte records
  // whether we wrote an emissive (254) or shaded (253) surface.
  const alpha=flat?254:253
  const paint=mat.color
  for(let i=0;i<p.length;i+=9){
    const x=p[i],y=p[i+1],z=p[i+2]
    const x1=p[i+3]-x,y1=p[i+4]-y,z1=p[i+5]-z,x2=p[i+6]-x,y2=p[i+7]-y,z2=p[i+8]-z
    const ax=m[0]*x1+m[4]*y1+m[8]*z1,ay=m[1]*x1+m[5]*y1+m[9]*z1
    const bx=m[0]*x2+m[4]*y2+m[8]*z2,by=m[1]*x2+m[5]*y2+m[9]*z2
    const area=ax*by-ay*bx
    if(area>=-1e-6)continue
    const u=m[0]*x+m[4]*y+m[8]*z+m[12]
    const left=max(0,ceil(u+min(0,ax,bx))), right=min(W-1,floor(u+max(0,ax,bx)))
    if(right<left)continue
    const v=m[1]*x+m[5]*y+m[9]*z+m[13]
    const top=max(0,ceil(v+min(0,ay,by))), bottom=min(H-1,floor(v+max(0,ay,by)))
    if(bottom<top)continue
    const d0=m[2]*x+m[6]*y+m[10]*z+m[14],az=m[2]*x1+m[6]*y1+m[10]*z1,bz=m[2]*x2+m[6]*y2+m[10]*z2
    const ia=1/area,ds=by*ia,dt=-ay*ia
    let red,green,blue
    if(rgba){
      let base=1,light=0
      if(!flat){
        const nx=n[i],ny=n[i+1],nz=n[i+2]
        const wx=nx*a[0]+ny*a[3]+nz*a[6],wy=nx*a[1]+ny*a[4]+nz*a[7],wz=nx*a[2]+ny*a[5]+nz*a[8]
        base=.48+.086*wy
        light=max(0,(-.447*wx+.894*wy+.358*wz))*.55
      }
      const use=mat.vertexColors&&colors
      red=to8((use?colors[i]:paint.r)*(base+light))
      green=to8((use?colors[i+1]:paint.g)*(base+light*.91))
      blue=to8((use?colors[i+2]:paint.b)*(base+light*.77))
    }
    for(let row=top;row<=bottom;row++){
      let s=((left-u)*by-(row-v)*bx)*ia
      let t=((row-v)*ax-(left-u)*ay)*ia
      let idx=row*W+left
      for(let col=left;col<=right;col++,idx++,s+=ds,t+=dt){
        if(s<-.00001||t<-.00001||s+t>1.00001)continue
        const depthHere=d0+s*az+t*bz
        if(depthHere>=depth[idx])continue
        depth[idx]=depthHere
        if(rgba){const j=idx*4;rgba[j]=red;rgba[j+1]=green;rgba[j+2]=blue;rgba[j+3]=alpha}
      }
    }
  }
}
// Orthographic translation changes only the final column. The tiny tolerance
// accounts for lookAt normalisation roundoff, never a change of zoom or angle.
function parallel(a,b){
  for(let i=0;i<12;i++)if(Math.abs(a.elements[i]-b.elements[i])>1e-9)return false
  return true
}
function edgeTest(matrix,w,h,dx,dy){
  const m=matrix.elements,p=new V()
  const sx=Math.hypot(m[0],m[4],m[8]),sy=Math.hypot(m[1],m[5],m[9])
  return sphere=>{
    p.copy(sphere.center).applyMatrix4(matrix)
    const r=sphere.radius
    return dx>0&&p.x-r*sx<dx+1||dx<0&&p.x+r*sx>=w+dx-1||
           dy>0&&p.y-r*sy<dy+1||dy<0&&p.y+r*sy>=h+dy-1
  }
}
function delta(a,b){
  return [Math.round(a.elements[12]-b.elements[12]),Math.round(a.elements[13]-b.elements[13])]
}
function offset(m,x,y){
  const out=m.clone()
  out.elements[12]+=x;out.elements[13]+=y
  return out
}
// The light atlas is 64 KiB. Check its contents so that even in-place
// lamp edits cannot reuse previous lighting in an unchanged projection.
function sameLights(a,b){
  if(!a||!b||a.length!==b.length)return false
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false
  return true
}
function shade(r,m,a,night,lights,rgb,words,layer){
  const {w,h,depth,shadows,size:N}=r
  const {receiver,lit}=layer||{}
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i++){
    const z=depth[i]
    if(z===2)continue
    // With an opaque canvas, alpha stays 255 behind all dynamic
    // geometry. Raster writes 253/254 even on a float32 depth tie.
    const fixed=receiver&&rgb[i*4+3]!==253&&rgb[i*4+3]!==254
    if(fixed){
      const texel=receiver[i]
      if(texel&&shadows[texel-1]===layer.shadow[texel-1]){
        words[i]=lit[i]
        continue
      }
      words[i]=layer.color[i]
    }
    const flat=rgb[i*4+3]===254
    rgb[i*4+3]=255
    if(flat)continue
    const u=Math.round(m[0]*x+m[4]*y+m[8]*z+m[12]),v=Math.round(m[1]*x+m[5]*y+m[9]*z+m[13])
    if(u<0||v<0||u>=N||v>=N)continue
    const sample=v*N+u
    const d=m[2]*x+m[6]*y+m[10]*z+m[14]
    const height=a[1]*x+a[5]*y+a[9]*z+a[13],underwater=height<-.42
    const j=i*4
    if(underwater){rgb[j]*=.45;rgb[j+1]=rgb[j+1]*.5+65;rgb[j+2]=rgb[j+2]*.5+87}
    else if(d>shadows[sample]+.0011){rgb[j]*=.72;rgb[j+1]*=.75;rgb[j+2]*=.8}
    if(night>.001&&lights){
      const wx=a[0]*x+a[4]*y+a[8]*z+a[12]+.409,wz=a[2]*x+a[6]*y+a[10]*z+a[14]+.407
      const u=Math.floor(wx),v=Math.floor(wz),dy2=(height-.645)**2
      let amber=0,cyan=0
      for(let l=v;l<=v+1;l++)for(let k=u;k<=u+1;k++){
        if(k<0||l<0||k>=128||l>=128)continue
        const offset=(k+128*l)*4
        if(!lights[offset]&&!lights[offset+1])continue
        const sq=(wx-k)**2+(wz-l)**2+dy2,falloff=max(0,1-.68*sq)
        const glow=falloff*falloff/(.48+sq)
        if(lights[offset])amber+=glow
        else cyan+=glow
      }
      rgb[j]=rgb[j]*(1-.58*night)+night*(amber*105+cyan*9)
      rgb[j+1]=rgb[j+1]*(1-.39*night)+night*(amber*59+cyan*88)
      rgb[j+2]=rgb[j+2]*(1-.18*night)+night*(amber*13+cyan*103)
    }
    // Only cache receivers unaffected by mobile cast shadows. Leave
    // the clean colour intact until a moving shadow clears the texel.
    if(fixed&&shadows[sample]===layer.shadow[sample]){
      receiver[i]=sample+1
      lit[i]=words[i]
    }
  }
}
function reserve(layer){
  if(layer.receiver)return
  layer.receiver=new Uint32Array(layer.depth.length)
  layer.lit=new Uint32Array(layer.depth.length)
}
// On successive long jumps the lighting buffers would be idle. Keep
// the most expensive full view there, plus one extra lamp depth map.
// A stationary frame immediately takes the buffers back for lighting.
function revisit(layer,matrix,light){
  let back=layer.back
  if(back?.weight&&back.camera.equals(matrix)&&back.light.equals(light)){
    layer.camera.copy(matrix);layer.light.copy(light)
    layer.depth.set(back.depth);layer.color.set(layer.lit)
    layer.shadow.set(back.shadow);layer.weight=back.weight
    return true
  }
  if(layer.weight>(back?.weight||0)){
    reserve(layer)
    back=layer.back||={
      camera:new M(),light:new M(),depth:new Float32Array(layer.receiver.buffer),
      shadow:new Float32Array(layer.shadow.length)
    }
    back.camera.copy(layer.camera);back.light.copy(layer.light)
    back.depth.set(layer.depth);layer.lit.set(layer.color)
    back.shadow.set(layer.shadow);back.weight=layer.weight
  }
  return false
}
class TideRaster {
  constructor(canvas){
    this.canvas=canvas
    this.ctx=canvas.getContext('2d',{willReadFrequently:true,alpha:false})
    if(!this.ctx)throw Error('Canvas 2D unavailable')
    this.shadowMap={};this.software=true
    this.lamp=new T.OrthographicCamera(-9,9,9,-9,1,65)
    this.size=640;this.shadows=new Float32Array(this.size**2)
  }
  // World identifies the meshes that cannot change until its next rebuild.
  // An unregistered scene (or setFixed(null)) uses the original full pass.
  setFixed(meshes,revision){
    // A sector swap can retain overlap when its layout was not edited.
    this.fixed=meshes
    if(!meshes||!revision||revision!==this.revision)this.ready=false
    if(!this.ready&&this.layer?.back)this.layer.back.weight=0
    this.revision=revision
    if(!meshes)this.layer=null
  }
  setPixelRatio(d){this.ratio=d}
  setSize(w,h){
    const f=min(this.ratio,1.6,sqrt(1250000/(w*h)))
    this.canvas.width=this.w=Math.round(w*f);this.canvas.height=this.h=Math.round(h*f)
    this.depth=new Float32Array(this.w*this.h)
    this.layer=null;this.ready=false;this.previous=null
  }
  pixels(camera,w,h){
    return new M().set(w/2,0,0,w/2-.5,0,-h/2,0,h/2-.5,0,0,1,0,0,0,0,1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
  }
  render(scene,camera){
    scene.updateMatrixWorld();camera.updateMatrixWorld()
    const w=this.w,h=this.h,ctx=this.ctx,depth=this.depth,lamp=this.lamp,N=this.size
    const sun=scene.children.find(o=>o.isDirectionalLight)
    lamp.position.copy(sun.position);lamp.lookAt(sun.target.position)
    const range=sun.shadow.camera.right
    Object.assign(lamp,{left:-range,right:range,top:range,bottom:-range})
    lamp.updateMatrixWorld();lamp.updateProjectionMatrix()
    const fixed=this.fixed
    const layer=fixed&&(this.layer||={
      camera:new M(),light:new M(),color:new Uint32Array(depth.length),
      depth:new Float32Array(depth.length),shadow:new Float32Array(N*N)
    })
    let matrix=this.pixels(camera,w,h),light=this.pixels(lamp,N,N)
    const previous=this.previous
    const pan=!!(layer&&this.ready&&previous&&!previous.equals(matrix)&&
      parallel(layer.camera,matrix)&&parallel(layer.light,light)&&
      Math.abs(layer.camera.elements[12]-matrix.elements[12])<=w*.25&&
      Math.abs(layer.camera.elements[13]-matrix.elements[13])<=h*.25&&
      Math.abs(layer.light.elements[12]-light.elements[12])<=N*.25&&
      Math.abs(layer.light.elements[13]-light.elements[13])<=N*.25&&
      // A long drag may travel the whole archipelago. Rebase Z before the
      // lamp's clip coordinates can approach the empty-depth sentinel (2).
      Math.abs(layer.light.elements[14]-light.elements[14])<=.6)
    this.previous=matrix
    const projection=new M().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const frustum=new T.Frustum().setFromProjectionMatrix(projection)
    const transform=new M(),normal=new T.Matrix3()
    const hit=layer&&this.ready&&!layer.pan&&layer.camera.equals(matrix)&&layer.light.equals(light)
    const restored=layer&&this.ready&&!layer.pan&&!hit&&!pan&&parallel(layer.camera,matrix)&&revisit(layer,matrix,light)
    let dx=0,dy=0,sx=0,sy=0
    if(pan){
      const cameraDelta=delta(matrix,layer.camera),lampDelta=delta(light,layer.light)
      dx=cameraDelta[0];dy=cameraDelta[1];sx=lampDelta[0];sy=lampDelta[1]
      // Snap all geometry (including cargo), waves and light sampling to
      // the same camera and shadow texel grids, at most .5 sample per axis.
      // Retaining the anchor's Z row avoids accumulated depth drift.
      matrix=offset(layer.camera,dx,dy)
      light=offset(layer.light,sx,sy)
    }
    const inverse=matrix.clone().invert()
    const project=(x,z,y=-.42)=>new V(x,y,z).applyMatrix4(matrix)
    const sea=scene.children.find(o=>o.material?.isShaderMaterial)
    paintSea(ctx,w,h,sea.material.uniforms.clock.value,project)
    const night=this.night||0,lights=this.lights
    if(night>.001){
      ctx.fillStyle='rgba(4,13,47,'+(.66*night)+')';ctx.fillRect(0,0,w,h)
    }
    if(scene.children.some(o=>o.isGridHelper&&o.visible)){
      ctx.strokeStyle='#e0ffff55';ctx.lineWidth=1;ctx.beginPath()
      for(let i=0;i<=FT.SIDE;i++)for(let f=0;f<2;f++){
        const a=f?project(i-.5,-.5,0):project(-.5,i-.5,0),b=f?project(i-.5,FT.SIDE-.5,0):project(FT.SIDE-.5,i-.5,0)
        ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)
      }
      ctx.stroke()
    }
    const canCache=hit&&(night===0||night===1)
    const frame=ctx.getImageData(0,0,w,h),rgb=frame.data
    const draw=(o,visible=true,casts=true)=>{
      if(visible){
        normal.getNormalMatrix(o.matrixWorld)
        raster(o.geometry,transform.multiplyMatrices(matrix,o.matrixWorld),normal,o.material,depth,w,h,rgb)
      }
      if(casts&&o.castShadow)raster(o.geometry,transform.multiplyMatrices(light,o.matrixWorld),normal,o.material,this.shadows,N,N,null)
    }
    // Restore base colors only where the fixed pass wrote depth, never the
    // old background. Dynamic geometry competes at the original depth in
    // both projections, so moving shadows affect fixed receivers and vice versa.
    const words=layer&&new Uint32Array(rgb.buffer,rgb.byteOffset,depth.length)
    if(hit||restored){
      depth.set(layer.depth);this.shadows.set(layer.shadow)
      if(!canCache)for(let i=0;i<depth.length;i++)if(depth[i]!==2)words[i]=layer.color[i]
      scene.traverseVisible(o=>{
        if(o.isMesh&&o!==sea&&!fixed.has(o)&&frustum.intersectsObject(o))draw(o)
      })
    }else{
      depth.fill(2);this.shadows.fill(2)
      const moving=[]
      if(layer)layer.weight=0
      if(pan){
        for(let y=max(0,dy),end=min(h,h+dy);y<end;y++){
          const first=y*w+max(0,dx),last=y*w+min(w,w+dx)
          for(let k=first,j=k-dy*w-dx;k<last;k++,j++){
            depth[k]=layer.depth[j]
            if(depth[k]!==2)words[k]=layer.color[j]
          }
        }
        for(let y=max(0,sy),end=min(N,N+sy);y<end;y++){
          const first=y*N+max(0,sx),last=y*N+min(N,N+sx),d=sy*N+sx
          this.shadows.set(layer.shadow.subarray(first-d,last-d),first)
        }
      }
      // Only the strips just entering the viewport are missing samples.
      // Test a conservative bounding sphere in *each* of the two projections.
      const sphere=new T.Sphere()
      const onScreen=pan&&edgeTest(matrix,w,h,dx,dy)
      const onLamp=pan&&edgeTest(light,N,N,sx,sy)
      scene.traverseVisible(o=>{
        if(!o.isMesh||o===sea||!frustum.intersectsObject(o))return
        if(layer&&!fixed.has(o))moving.push(o)
        else if(!pan){
          if(layer)layer.weight+=o.geometry.attributes.position.count
          draw(o)
        }
        else{
          sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld)
          const enters=!this.previousFrustum.intersectsSphere(sphere)
          draw(o,enters||onScreen(sphere),enters||onLamp(sphere))
        }
      })
      if(layer){
        layer.camera.copy(matrix);layer.light.copy(light)
        layer.color.set(words);layer.depth.set(depth);layer.shadow.set(this.shadows)
        layer.pan=pan
        this.ready=true
        for(const o of moving)draw(o)
      }
    }
    this.previousFrustum=frustum
    // Keep a single screen-space lighting cache only while stationary.
    // Dawn, dusk and motion use the direct shader.
    if(canCache){
      reserve(layer)
      if(layer.back)layer.back.weight=0
      if(layer.night!==night||night&&!sameLights(layer.lights,lights))layer.receiver.fill(0)
      layer.night=night
      if(night&&lights){
        if(layer.lights?.length===lights.length)layer.lights.set(lights)
        else layer.lights=new Uint8Array(lights)
      }else layer.lights=null
    }else if(layer)layer.night=null
    shade(this,light.multiply(inverse).elements,inverse.elements,night,lights,rgb,words,canCache?layer:null)
    ctx.putImageData(frame,0,0)
  }
}
globalThis.TideRaster=TideRaster
})(THREE)

