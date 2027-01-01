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
const noExit=t=>t==='hub'||t==='power'||t==='sender'||FTHydro.fixed(t)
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
  const m=new T.ShaderMaterial({uniforms:{clock:{value:0},night:{value:0}},vertexShader:
    'varying vec2 p; void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:`
    varying vec2 p; uniform float clock; uniform float night;
    float hash(vec2 p){return fract(sin(dot(p,vec2(41.7,289.1)))*43758.54);}
    void main(){
      float t=clock*.54;
      vec2 centers=vec2(11.+clamp(floor((p.x+5.)/32.),0.,3.)*32.,p.y<33.?12.:(p.y<76.?54.:99.));
      vec2 k=p-(centers.x<12.&&centers.y<13.?vec2(11.,11.5):centers);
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
      c=mix(c,c*vec3(.24,.35,.51)+vec3(.014,.017,.046)+g*vec3(.048,.15,.20),night);
      gl_FragColor=vec4(c,1.);
    }`})
  const mesh=new T.Mesh(new T.PlaneGeometry(440,440),m)
  mesh.rotation.x=-Q; mesh.position.set(64,-.42,64)
  return mesh
}
function deck(b,tint) {
  b.box(0,-.29,0,1,.51,1,0x395667)
  b.box(0,-.045,0,.989,.09,.989,tint,.014)
  for(const i of [-1,1])for(const j of [-1,1])b.box(.427*i,.001,.427*j,.034,.004,.034,0x879fa1)
}
function rim(b,d,bollards){
  b.yaw(-Q*d,()=>{
    b.box(.488,-.13,0,.061,.31,.99,steel,.007)
    b.box(.497,-.211,0,.072,.074,.996,gold)
    b.box(.433,.024,0,.102,.052,.98,0xfff4cd,.01)
    for(let i=-1;i<=1;i++) b.box(.432,.052,i*.29,.104,.01,.13,dark,0,0,.23)
    b.box(.525,-.24,0,.112,.399,.18,dark,.02)
    if(bollards){
      b.drum(.393,.11,0,.075,.21,dark,8)
      b.drum(.393,.222,0,.085,.047,0xffa520,8)
    }
  })
}
// Four deck tints and eight edge variants cover every shoreline. Assemble
// them in a single non-indexed sector mesh for both WebGL and TideRaster.
let decks,rims
function floorMesh(cells,pad){
  if(!decks){
    decks=[0xc1ccca,0xc6cfcb,0xbccbc9,0xbfcac8].map(tint=>Models.bake(b=>deck(b,tint)))
    rims=Array.from({length:8},(_,i)=>Models.bake(b=>rim(b,i%4,i>=4)))
  }
  const parts=[]
  let size=0
  function add(tile,x,z){
    const data=tile.geometry.attributes
    parts.push({data,x,z})
    size+=data.position.array.length
  }
  for(const i of cells){
    const x=i%256,z=i>>8,bollards=(x+z)%3===1
    add(decks[(x*13+z*7)%4],x,z)
    for(let d=0;d<4;d++){
      if(!pad.has(i+D[d][0]+256*D[d][1]))add(rims[d+(bollards?4:0)],x,z)
    }
  }
  const mesh=decks[0].clone(false)
  mesh.geometry=new T.BufferGeometry()
  for(const name of ['position','normal','color']){
    const array=new Float32Array(size)
    let offset=0
    for(const {data,x,z} of parts){
      const source=data[name].array
      array.set(source,offset)
      if(name==='position')for(let p=offset;p<offset+source.length;p+=3){
        array[p]+=x;array[p+2]+=z
      }
      offset+=source.length
    }
    mesh.geometry.setAttribute(name,new T.BufferAttribute(array,3))
  }
  return mesh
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
    this.grid=new T.GridHelper(FT.SIDE,FT.SIDE,0xb0fffa,0xffffff);this.grid.position.set((FT.SIDE-1)/2,.017,(FT.SIDE-1)/2)
    this.grid.material.transparent=true;this.grid.material.opacity=.28;this.grid.material.depthWrite=false
    this.mark=reticle();this.hint=reticle();this.mark.visible=this.hint.visible=false
    this.scene.add(this.base,this.factory,this.cargo,this.sea,this.coast,this.mark,this.hint,this.grid)
    this.lighting=globalThis.Shift?.setup(this)
    this.time=0;this.rot=0;this.angle=.364
    this.zoom=1;this.resize()
  }
  resize() {
    const w=innerWidth,h=innerHeight
    this.r.setPixelRatio(min(devicePixelRatio||1,w>980?1.6:1.85)*(this.eco?.72:1))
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
    cam.near=.05;cam.far=320
    cam.position.copy(this.target).add(new V(85*sin(this.angle),70,85*cos(this.angle)))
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
    this.zoom=clamp(this.zoom*factor,.29,3.1);this.view()
    this.shift(old.sub(this.ground(x,y)))
  }
  shift(v) {
    this.target.add(v)
    this.target.x=clamp(this.target.x,0,FT.SIDE-1);this.target.z=clamp(this.target.z,0,FT.SIDE-1);this.view()
  }
  district(){
    return FT.regions.reduce((a,b)=>Math.hypot(a.x-this.target.x,a.z-this.target.z)<Math.hypot(b.x-this.target.x,b.z-this.target.z)?a:b)
  }
  focus(r,zoom=.85){
    this.zoom=zoom
    this.center(r.x,r.z)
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
  clearPlan(){
    if(!this.plan)return
    this.scene.remove(this.plan);this.plan.geometry.dispose();this.plan=null
  }
  preview(tiles){
    this.clearPlan()
    if(!tiles?.length)return
    const ahead=new Map(tiles.map(m=>[m.x+256*m.z,m]))
    const wet=(t,d)=>t&&FTHydro.utility(t.type)&&(t.type!=='crystal'||t.dir!==d)
    this.plan=Models.bake(b=>{
      for(const t of tiles){
        const {x,z,dir,type}=t
        const utility=FTHydro.utility(type)
        b.box(x,.082,z,.88,.045,.88,utility?0x3192cb:0x50dfc6)
        if(utility){
          b.drum(x,.135,z,.14,.05,cream,8)
          for(let d=0;d<4;d++){
            const [dx,dz]=D[d],key=x+dx+256*(z+dz)
            const neighbour=ahead.get(key)||FT.get(this.state,x+dx,z+dz)
            if(wet(t,d)&&wet(neighbour,(d+2)%4))
              b.box(x+dx*.25,.131,z+dz*.25,dx ? .5 : .11,.034,dz ? .5 : .11,0x6dfef5)
          }
        }
        if(dir!=null&&!noExit(type))b.box(x+D[dir][0]*.31,.12,z+D[dir][1]*.31,.18,.05,.18,gold)
      }
    })
    this.scene.add(this.plan)
  }
  rebuild(s){
    this.factory.clear();this.cargo.clear();this.base.clear()
    this.state=s
    this.lighting?.rebuild(s)
    this.tiles ||= new Map()
    const previous=this.pad
    // Cell and chunk keys are independent of the previous 24-cell world.
    const key=(x,z)=>x+z*256
    const pad=this.pad=new Set()
    for(const r of FT.regions)for(let x=r.x-4;x<=r.x+4;x++)for(let z=r.z-3;z<=r.z+4;z++){
      if(!FT.resource(x,z))pad.add(key(x,z))
    }
    for(const m of s.machines)pad.add(key(m.x,m.z))
    // A shoreline can change on either side of a sector border. Invalidate
    // only the edited cells and their four neighbours, even across that seam.
    if(previous){
      const invalidate=(x,z)=>{
        const k=(x>>3)+32*(z>>3),obj=this.tiles.get(k)
        if(obj){obj.geometry.dispose();this.tiles.delete(k)}
      }
      const changed=(a,b)=>{
        for(const i of a)if(!b.has(i)){
          const x=i%256,z=i>>8
          invalidate(x,z)
          for(const [dx,dz] of D)invalidate(x+dx,z+dz)
        }
      }
      changed(previous,pad);changed(pad,previous)
    }
    this.sectors=new Map()
    const sector=(x,z)=>{
      const k=(x>>3)+32*(z>>3)
      if(!this.sectors.has(k))this.sectors.set(k,{floor:[],machines:[],rocks:[]})
      return this.sectors.get(k)
    }
    for(const i of pad)sector(i%256,i>>8).floor.push(i)
    for(const p of FT.deposits)if(!FT.get(s,p.x,p.z))sector(p.x,p.z).rocks.push(p)
    for(const m of s.machines)sector(m.x,m.z).machines.push(m)
    this.architecture=[];this.ships=[]
    if(globalThis.Islands){
      for(const r of FT.regions){
        const x=r.x+7,z=r.z-3
        if(FT.deposits.some(p=>Math.hypot(x-p.x,z-p.z)<1.8)||s.machines.some(m=>Math.hypot(m.x-x,m.z-z)<1.95))continue
        const obj=Islands.build(r.id%4)
        obj.position.set(x,this.sea.position.y,z);this.architecture.push(obj)
      }
      for(const route of FT.routes(s)){
        if(!route.sender||!route.receiver)continue
        const ship=Islands.ship()
        this.ships.push({route,ship})
      }
    }
    this.obstacles=this.architecture.map(o=>({x:o.position.x,z:o.position.z,clearance:1.95}))
    for(const obj of this.coast.children)if(obj.userData.radius) {
      obj.visible=!s.machines.some(m=>Math.hypot(m.x-obj.position.x,m.z-obj.position.z)<obj.userData.radius+.75)
      if(obj.visible)this.obstacles.push({x:obj.position.x,z:obj.position.z,clearance:obj.userData.radius+.85})
    }
    this.windowKey=''
    this.stream(s)
  }
  stream(s){
    // Only instantiate the viewport plus a margin of one cell and half a sector.
    const half=this.camera.top-this.camera.bottom,wide=this.camera.right
    const a=Math.abs(cos(this.angle)),b=Math.abs(sin(this.angle))
    const dx=a*wide+b*half*.96+2,dz=b*wide+a*half*.96+2
    const xa=max(0,(this.target.x-dx)>>3),xb=min(15,(this.target.x+dx)>>3)
    const za=max(0,(this.target.z-dz)>>3),zb=min(15,(this.target.z+dz)>>3)
    const id=[xa,xb,za,zb].join('/')
    if(this.windowKey===id)return
    this.windowKey=id
    this.factory.clear();this.cargo.clear();this.base.clear()
    // Only geometry owned by this stream is fixed until the next stream().
    // Moving landmark parts, ships, coast, cargo and overlays stay live.
    const fixed=this.r.software?new WeakSet():null
    const freeze=o=>{if(o.isMesh)fixed.add(o)}
    for(const marker of this.architecture){
      this.base.add(marker)
      // Islands.build puts the mast/base first, the animated part second.
      fixed?.add(marker.children[0])
    }
    for(const {ship} of this.ships)this.base.add(ship)
    const seen=new Set(),machines=[]
    for(let u=xa;u<=xb;u++)for(let v=za;v<=zb;v++){
      const k=u+32*v,region=this.sectors.get(k)
      if(!region)continue
      machines.push(...region.machines)
      if(region.floor.length){
        seen.add(k)
        if(!this.tiles.has(k)){
          this.tiles.set(k,floorMesh(region.floor,this.pad))
        }
        this.base.add(this.tiles.get(k))
        fixed?.add(this.tiles.get(k))
      }
      for(const p of region.rocks){
        const rock=globalThis.Islands?Islands.deposit(p.item||'ore'):mineral()
        rock.position.set(p.x,0,p.z);this.base.add(rock)
        if(fixed)rock.traverse(freeze)
      }
    }
    for(const [k,obj] of this.tiles)if(!seen.has(k)){obj.geometry.dispose();this.tiles.delete(k)}
    this.entries=machines.map(m=>{
      const ports=FT.ports(s,m)
      const supply=FTHydro.utility(m.type)?FT.water(s,m):null
      const obj=m.type==='belt'?belt(ports.inputs,m.dir):Models.machine(m.type,supply,m.dir)
      if(m.type!=='belt')obj.rotation.y=-Q*m.dir
      obj.position.set(m.x,0,m.z);obj.userData.cell={x:m.x,z:m.z}
      this.factory.add(obj)
      // Couplers meet at one edge. The upstream object owns each bridge.
      if(!noExit(m.type)){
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
      const kind=globalThis.Shift?.lampKind(m)
      if(kind){
        const mast=asset('fitting',b=>{
          b.box(0,.055,0,.1,.11,.1,dark,.01)
          b.box(0,.314,0,.036,.548,.036,steel)
          b.box(0,.592,0,.084,.055,.084,dark,.009)
          b.box(0,.71,0,.102,.029,.102,steel,.006)
        })
        const bulb=asset('beacon'+kind,b=>b.box(0,.657,0,.084,.095,.084,kind===1?0xfff2ad:0x67f9ff,.012))
        // Unlit housing inserts are opaque geometry (one cached material).
        if(!bulb.material.isMeshBasicMaterial){
          const beacon=assets.get('beacon'+kind)
          beacon.material=bulb.material=new T.MeshBasicMaterial({vertexColors:true})
        }
        mast.add(bulb);mast.position.set(m.x-.409,0,m.z-.407)
        this.base.add(mast)
        if(fixed)mast.traverse(freeze)
      }
      if(fixed){
        freeze(obj)
        const moving=obj.children[obj.userData.moving]
        for(const child of obj.children)if(child!==moving)child.traverse(freeze)
      }
      return {m,obj}
    })
    if(fixed)this.r.setFixed(fixed,this.sectors)
    this.scene.updateMatrixWorld()
  }
  draw(s,dt,selected,hint,grid) {
    const t=this.time+=s.paused?0:dt
    this.lighting?.apply(s)
    this.sea.material.uniforms.clock.value=t
    this.stream(s)
    Coast.animate(this.coast,t)
    if(globalThis.Islands){
      for(const o of this.architecture)Islands.animate(o,t)
      for(const {route,ship} of this.ships){
        const a=route.sender,b=route.receiver,dx=b.x-a.x,dz=b.z-a.z
        const travel=max(5,Math.hypot(dx,dz)/2.8)
        const phase=(s.tick*.25+s.micros/1e6+route.channel*2.3)%(2*travel)/travel
        const f=phase>1?2-phase:phase
        const x=a.x+dx*f,z=a.z+dz*f
        ship.position.set(x,this.sea.position.y,z)
        ship.rotation.y=-Math.atan2(dz,dx)+(phase>1?PI:0)
        ship.visible=!this.obstacles.some(o=>(x-o.x)**2+(z-o.z)**2<o.clearance**2)
        for(let j=-1;ship.visible&&j<=1;j++)for(let i=-1;i<=1;i++){
          const cx=Math.round(x)+i,cz=Math.round(z)+j
          if(this.pad.has(cx+256*cz)||FT.resource(cx,cz)){ship.visible=false;break}
        }
        if(ship.visible)Islands.animate(ship,t)
      }
    }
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

