// World-space view. This module only reads the simulation.
(function(T){
'use strict'
const {sin,cos,PI,min,max}=Math, Q=PI/2, D=FT.D, V=T.Vector3
const clamp=(a,b,c)=>max(b,min(c,a))
const assets=new Map()
function asset(key,draw) {
  if(!assets.has(key)) assets.set(key,Models.bake(draw))
  return assets.get(key).clone()
}
const dark=0x203649, steel=0x5d7887, gold=0xffb627, cream=0xfff3d4
function belt(ins=[2],out=0) {
  const ports=[...new Set([out,...(ins.length?ins:[(out+2)%4])])]
  return asset('b'+out+':'+ports.join(''), b=>{
    b.box(0,.09,0,.69,.18,.69,dark,.025)
    b.box(0,.182,0,.56,.016,.56,0x384d5c)
    for(let d=0;d<4;d++) b.yaw(-Q*d,()=>{
      if(ports.includes(d)) {
        b.box(.417,.103,0,.166,.164,.66,dark)
        b.box(.39,.185,0,.22,.01,.55,0x384d5c)
        for(const x of [.308,.454]) b.box(x,.192,0,.038,.012,.535,steel,.004)
        for(const s of [-1,1]) b.box(.381,.192,.308*s,.23,.065,.062,0x95a9ad,.008)
      } else b.box(.31,.19,0,.072,.08,.62,0x869daa,.01)
      for(const s of [-1,1]) b.box(.29,.23,.29*s,.072,.024,.068,gold,.006)
    })
    b.yaw(-Q*out,()=>{for(const s of [-1,1])b.beam([-.099,.204,s*.172],[.093,.204,0],.062,.023,gold)})
  })
}
function lights(scene,shadow) {
  scene.add(new T.HemisphereLight(0xfff7ee,0xc3d6f2,1.85))
  const sun=new T.DirectionalLight(0xffedd6,2.1)
  sun.position.set(-10,20,8);sun.castShadow=shadow
  if(shadow) {
    const res=devicePixelRatio<.8?512:innerWidth<1024?1024:2048
    sun.shadow.mapSize.set(res,res)
    Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:65})
    sun.shadow.bias=-.00028;sun.shadow.normalBias=.012;sun.shadow.radius=2
  }
  scene.add(sun,sun.target)
  return sun
}
// Shallow coastal water. glints follow two wave trains at different angles.
function water(){
  const m=new T.ShaderMaterial({uniforms:{clock:{value:0}},vertexShader:
    'varying vec2 p; void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`
    varying vec2 p; uniform float clock;
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,289.1)))*43758.54);}
    void main(){
      float t=clock*.54;
      vec2 k=p-vec2(11.,11.5);
      float coast=length(max(abs(k)-vec2(4.5,4.),0.));
      float h=sin(p.y*3.2+p.x*1.3+t*2.)+.52*sin(p.x*4.-p.y+t*1.5)+.35*sin(p.y*8.+t);
      float f=clamp(.98-coast*.19+h*.048,0.,1.);
      vec3 c=mix(vec3(.033,.36,.54),vec3(.105,.73,.765),f);
      c+=.027*floor(h*1.65);
      vec2 s=vec2(p.x*.93+p.y*.35,p.y*2.5+sin(p.x*1.4+t)*.15);
      vec2 cell=floor(s);vec2 uv=fract(s)-.5;
      float n=hash(cell);
      float a=abs(uv.y+.24*sin(n*51.+t*1.5));
      float g=1.-smoothstep(.021,.058,a+pow(abs(uv.x)*2.8,4.));
      c+=g*vec3(.43,.48,.46)*smoothstep(.18,.92,sin(53.*n+t*2.2));
      c+=vec3(.26,.22,.18)*(1.-smoothstep(.015,.064,abs(coast-.22-.065*h)));
      gl_FragColor=vec4(c,1.);
    }`})
  const mesh=new T.Mesh(new T.PlaneGeometry(180,180),m)
  mesh.rotation.x=-Q; mesh.position.set(11,-.42,11.5)
  return mesh
}
function deck(b,x,z,faces) {
  const tint=[0xc1ccca,0xc6cfcb,0xbccbc9,0xbfcac8][(x*13+z*7)%4]
  b.box(x,-.29,z,1,.51,1,0x395667)
  b.box(x,-.045,z,.989,.09,.989,tint,.014)
  for(const i of [-1,1])for(const j of [-1,1])b.box(x+.427*i,.001,z+.427*j,.034,.004,.034,0x879fa1)
  for(const d of faces) b.local(new T.Matrix4().makeTranslation(x,0,z).multiply(new T.Matrix4().makeRotationY(-Q*d)),()=>{
    b.box(.488,-.13,0,.061,.31,.99,steel,.007)
    b.box(.497,-.211,0,.072,.074,.996,gold)
    b.box(.433,.024,0,.102,.052,.98,0xfff4cd,.01)
    for(let i=-1;i<=1;i++) b.box(.432,.052,i*.29,.104,.01,.13,dark,0,0,.23)
    b.box(.525,-.24,0,.112,.399,.18,dark,.02)
    if((x+z)%3===1){
      b.drum(.393,.11,0,.075,.21,dark,8)
      b.drum(.393,.222,0,.085,.047,0xffa520,8)
    }
  })
}
function mineral(){
  return asset('rock',b=>{
    b.drum(0,-.29,0,.62,.51,0x42596a,9,.51)
    b.drum(0,-.06,0,.515,.112,0x8c8e7e,9,.46)
    for(let i=0;i<9;i++){
      const a=i*2.4,r=i===0?0:.33, s=i===0?.39:.22
      b.box(cos(a)*r,s*.245,sin(a)*r,s,.94*s,.89*s,[0xbc613a,0xeb8c41,0x9e4827][i%3],.045,a,a,.4)
    }
  })
}
function reticle() {
  const base=Models.bake(b=>{
    for(const i of [-1,1])for(const j of [-1,1]){
      b.box(i*.466,.012,j*.346,.066,.033,.30,0xffffff)
      b.box(i*.346,.012,j*.466,.30,.033,.066,0xffffff)
    }
  },true)
  base.material=new T.MeshBasicMaterial({color:gold})
  return base
}
class World {
  constructor(canvas) {
    this.canvas=canvas
    const options={antialias:true,alpha:false,powerPreference:'high-performance'}
    const context=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options)
    this.r=context?new T.WebGLRenderer({canvas,context,...options}):new TideRaster(canvas)
    canvas.dataset.render=context?'webgl':'cpu'
    this.r.shadowMap.enabled=true;this.r.shadowMap.type=T.PCFShadowMap
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-8,8,5,-5,.1,100)
    this.ray=new T.Raycaster();this.plane=new T.Plane(new V(0,1,0),0)
    this.target=new V(11,0,11.5)
    this.sun=lights(this.scene,true)
    this.sea=water();this.coast=Coast.build()
    this.base=new T.Group();this.factory=new T.Group();this.cargo=new T.Group()
    this.grid=new T.GridHelper(24,24,0xb0fffa,0xffffff);this.grid.position.set(11.5,.017,11.5)
    this.grid.material.transparent=true;this.grid.material.opacity=.28;this.grid.material.depthWrite=false
    this.mark=reticle();this.hint=reticle();this.mark.visible=this.hint.visible=false
    this.scene.add(this.base,this.factory,this.cargo,this.sea,this.coast,this.mark,this.hint,this.grid)
    this.time=0;this.rot=0;this.angle=.364
    this.zoom=1;this.resize()
  }
  resize() {
    const w=innerWidth,h=innerHeight
    this.r.setPixelRatio(min(devicePixelRatio||1,w>980?1.6:1.85))
    this.r.setSize(w,h,false)
    this.span=max(9.8,11.8*h/w)
    if(h<540&&w>h)this.span=10.6
    this.view()
  }
  view(){
    const w=innerWidth,h=innerHeight,cam=this.camera
    const half=this.span/this.zoom/2
    const offset=h<540?.015:h>w?-.055:.02
    Object.assign(cam,{left:-half*w/h,right:half*w/h,top:half*(1-offset*2),bottom:-half*(1+offset*2)})
    cam.position.copy(this.target).add(new V(17*sin(this.angle),14,17*cos(this.angle)))
    cam.lookAt(this.target);cam.updateProjectionMatrix();cam.updateMatrixWorld()
    this.sun.position.copy(this.target).add(new V(-10,20,8));this.sun.target.position.copy(this.target)
    const range=clamp(half*1.9,6,21)
    Object.assign(this.sun.shadow.camera,{left:-range,right:range,top:range,bottom:-range})
    this.sun.shadow.camera.updateProjectionMatrix()
  }
  center(x=11,z=11.5,home=false) {
    if(home){this.zoom=1;this.rot=0;this.angle=.364}
    this.target.set(x,0,z);this.view()
  }
  turn(){this.rot=(this.rot+1)%4;this.angle=.364+this.rot*Q;this.view()}
  scale(factor,x=innerWidth/2,y=innerHeight/2) {
    const old=this.ground(x,y)
    this.zoom=clamp(this.zoom*factor,.38,3.1);this.view()
    this.shift(old.sub(this.ground(x,y)))
  }
  shift(v) {
    this.target.add(v)
    this.target.x=clamp(this.target.x,0,23);this.target.z=clamp(this.target.z,0,23);this.view()
  }
  ground(x,y) {
    this.ray.setFromCamera({x:2*x/innerWidth-1,y:1-2*y/innerHeight},this.camera)
    return this.ray.ray.intersectPlane(this.plane,new V())
  }
  pick(x,y,strict=false) {
    const v=this.ground(x,y)
    if(!strict) {
      const hit=this.ray.intersectObjects(this.factory.children,true)[0]
      if(hit) {
        let node=hit.object
        while(node.parent&&node.parent!==this.factory)node=node.parent
        if(node.userData.cell)return node.userData.cell
      }
    }
    return {x:Math.round(v.x),z:Math.round(v.z)}
  }
  screen(x,z,y=0) {
    const p=new V(x,y,z).project(this.camera)
    return {x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2}
  }
  rebuild(s) {
    this.factory.clear();this.cargo.clear();this.base.clear()
    if(this.floor)this.floor.geometry.dispose()
    const pad=new Set(),key=(x,z)=>x+z*100
    for(let x=7;x<=15;x++)for(let z=8;z<=15;z++)pad.add(key(x,z))
    for(const m of s.machines)pad.add(key(m.x,m.z))
    for(const p of FT.deposits) {
      if(FT.get(s,p.x,p.z))continue
      const rocks=mineral();rocks.position.set(p.x,0,p.z);this.base.add(rocks)
    }
    this.floor=Models.bake(b=>{
      for(const i of pad) {
        const x=i%100,z=Math.floor(i/100)
        deck(b,x,z,[0,1,2,3].filter(d=>!pad.has(key(x+D[d][0],z+D[d][1]))))
      }
    })
    this.base.add(this.floor)
    for(const obj of this.coast.children)if(obj.userData.radius) {
      obj.visible=!s.machines.some(m=>Math.hypot(m.x-obj.position.x,m.z-obj.position.z)<obj.userData.radius+.75)
    }
    this.entries=s.machines.map(m=>{
      const ports=FT.ports(s,m)
      const obj=m.type==='belt'?belt(ports.inputs,m.dir):Models.machine(m.type)
      if(m.type!=='belt')obj.rotation.y=-Q*m.dir
      obj.position.set(m.x,0,m.z);obj.userData.cell={x:m.x,z:m.z}
      this.factory.add(obj)
      // Couplers meet at one edge. The upstream object owns each bridge.
      if(m.type!=='hub'&&m.type!=='power'){
        const exits=m.type==='splitter'?[m.dir,(m.dir+1)%4,(m.dir+3)%4]:[m.dir]
        for(const d of exits){
          const linked=ports.outputs.includes(d)
          const joint=asset(linked?'joint':'cap',b=>{
            b.box(.491,.122,0,.06,.128,.52,dark)
            for(const z of [-.255,.255]){
              b.box(.478,.189,z,.069,.055,.081,steel,.006)
              b.box(.48,.22,z,.046,.017,.056,linked?0x39edba:0xff531e)
            }
            if(!linked)b.box(.489,.204,0,.035,.05,.427,0xf86b27,.006)
          })
          joint.rotation.y=-Q*(d-(m.type==='belt'?0:m.dir))
          obj.add(joint)
        }
      }
      if(m.level>1) {
        const plate=asset('upgrade'+m.level,b=>{
          for(let i=0;i<m.level;i++)b.box(-.32+i*.1,.03,.46,.063,.055,.08,0xffb016)
        })
        obj.add(plate)
      }
      return {m,obj}
    })
    this.scene.updateMatrixWorld()
  }
  draw(s,dt,selected,hint,grid) {
    const t=this.time+=s.paused?0:dt
    this.sea.material.uniforms.clock.value=t
    Coast.animate(this.coast,t)
    this.grid.visible=grid
    for(const [o,p] of [[this.hint,hint],[this.mark,selected]]) {
      o.visible=!!p
      if(!p)continue
      o.position.set(p.x,.047,p.z)
      o.scale.setScalar(o===this.hint?1+.065*sin(t*4):1.04)
      o.material.color.setHex(p.bad?0xff503b:o===this.hint?0xffb912:0x19ffe0)
    }
    for(const e of this.entries) {
      const m=e.m
      if(m.type!=='belt') Models.animate(e.obj,t,FT.working(s,m))
      if(m.type!=='belt'&&m.type!=='splitter')continue
      if(e.kind!==m.item) {
        if(e.item)e.item.removeFromParent()
        e.item=m.item?Models.item(m.item):null;e.kind=m.item
        if(e.item)this.cargo.add(e.item)
      }
      if(e.item) {
        const a=D[m.from], b=D[FT.exitDir(s,m)], f=FT.progress(s,m)
        const reach=.46
        const start=max(0,1-f*2)*reach,end=max(0,2*f-1)*reach
        e.item.position.set(m.x+a[0]*start+b[0]*end,m.type==='belt'?.208:.213,m.z+a[1]*start+b[1]*end)
      }
    }
    this.r.render(this.scene,this.camera)
  }
}
globalThis.World=World
})(THREE)

