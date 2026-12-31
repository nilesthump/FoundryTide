// Twenty simulation minutes per lighting cycle, independent of the four wind
// phases. One texel represents the work light at a facility's corner.
;(function(root,T){
'use strict'
const N=128
function phase(s,mode='auto'){
  const hour=(8+(s.tick+s.micros/250000)/200)%24
  const sun=Math.cos((hour-12)*Math.PI/12)
  const f=Math.min(1,Math.max(0,.5-sun*1.2))
  return {hour,dark:mode==='night'?1:mode==='day'?0:f*f*(3-2*f)}
}
const lampKind=m=>['hub','receiver','sender'].includes(m.type)?2:['belt','splitter','power'].includes(m.type)?0:1
const lightGrid=machines=>{
  const data=new Uint8Array(N*N*4)
  for(const m of machines){
    const k=lampKind(m)
    if(k)data[4*(m.x+m.z*N)+(k-1)]=255
  }
  return data
}
const fragment=`
  uniform sampler2D ftMap;
  uniform float ftNight;
  varying vec3 ftPos;
  vec3 ftLight(vec2 cell){
    vec2 d=ftPos.xz-cell+vec2(.409,.407);
    if(any(lessThan(cell,vec2(0.)))||any(greaterThanEqual(cell,vec2(128.))))return vec3(0.);
    vec2 source=texture2D(ftMap,(cell+0.5)/128.).rg;
    float h=ftPos.y-.645;
    float sq=dot(d,d)+h*h;
    float falloff=max(0.,1.-sq*.68);
    return (source.x*vec3(1.,.57,.18)+source.y*vec3(.04,.79,1.))*falloff*falloff/(.65+sq);
  }`
function setup(w){
  const tex=new T.DataTexture(new Uint8Array(N*N*4),N,N)
  tex.magFilter=tex.minFilter=T.NearestFilter
  tex.needsUpdate=true
  const darkness={value:0}
  const sky=w.scene.children.find(o=>o.isHemisphereLight)
  // Models share one material. Only one static light field is needed for all
  // islands. The light does not bypass the depth test or replace cast shadows.
  const mat=Models.bake(b=>b.box(0,0,0,.01,.01,.01,0)).material
  mat.onBeforeCompile=shader=>{
    shader.uniforms.ftMap={value:tex};shader.uniforms.ftNight=darkness
    shader.vertexShader='varying vec3 ftPos;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nftPos=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader=fragment+'\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    if(ftNight>.001){
      vec2 baseCell=floor(ftPos.xz+vec2(.409,.407));
      vec3 light=ftLight(baseCell)+ftLight(baseCell+vec2(1.,0.))+ftLight(baseCell+vec2(0.,1.))+ftLight(baseCell+vec2(1.));
      outgoingLight+=ftNight*light*(diffuseColor.rgb*.86+vec3(.056));
    }
    #include <opaque_fragment>`)
  }
  mat.needsUpdate=true
  const skyDay=sky.color.clone(),sunDay=w.sun.color.clone()
  const skyNight=new T.Color(0x8ac7ff),sunNight=new T.Color(0xabcaff)
  return {
    rebuild(s){tex.image.data=lightGrid(s.machines);tex.needsUpdate=true;w.r.lights=tex.image.data},
    apply(s){
      const {dark}=phase(s,w.lightMode)
      if(w.night===dark)return
      w.night=w.r.night=darkness.value=dark
      sky.intensity=1.85-1.03*dark;sky.color.copy(skyDay).lerp(skyNight,dark)
      w.sun.intensity=2.1-dark*.98;w.sun.color.copy(sunDay).lerp(sunNight,dark)
      w.sea.material.uniforms.night.value=dark
    }
  }
}
root.Shift={phase,setup,lampKind,lightGrid}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Shift
})(globalThis,globalThis.THREE)
