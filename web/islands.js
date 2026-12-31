// Regional landmarks, cargo traffic, and exposed mineral beds. World units = cells.
(function(T, Models) {
  'use strict';
  const { PI, cos, sin } = Math, TAU=PI*2;
  const steel=0x71899b, stone=0x435666, dark=0x182e42, black=0x122438, ivory=0xfff2d7,
    white=0xfffcf6, orange=0xf76b2e, red=0xc43f23, teal=0x1ab4a5, jade=0x08766e,
    yellow=0xffb836, sky=0xa1f3ff, blue=0x2178c7;
  const sides=[-1,1], kinds=['lighthouse','crane','radar','rig'], library=new Map();
  const mat=()=>new T.Matrix4();
  const vec=(x,y,z)=>new T.Vector3(x,y,z);
  function rock(b,x,y,z,rx,ry,rz,c,turn=0) {
    const m=mat().makeRotationY(turn).scale(vec(rx,ry,rz)).setPosition(x,y,z);
    b.add(new T.DodecahedronGeometry(1),m,c);
  }
  function cache(key,create){
    if(!library.has(key))library.set(key,create());
    return library.get(key).clone();
  }
  function stack(b,x,y,z,c){
    b.box(x,y,z,.45,.19,.22,c,.012);
    for(const s of sides) {
      for(let i=-2;i<=2;i++)b.box(x+i*.075,y,z+s*.113,.019,.16,.013,c);
      b.box(x+s*.226,y,z,.012,.148,.177,stone);
      for(const q of sides)b.box(x+s*.235,y,z+q*.056,.008,.161,.009,ivory);
    }
  }
  function pine(b,x,y,z,size){
    b.drum(x,y+size*.22,z,.041,size*.44,0x894d34,6);
    for(let k=0;k<3;k++)b.drum(x,y+size*(.38+k*.192),z,size*(.223-k*.035),size*.39,[jade,0x128a68,0x62b269][k],7,.008);
  }
  function quay(b,rig){
    for (const x of sides) for(const z of sides){
      b.drum(x*.585,.17,z*.542,.115,.435,stone,8);
      b.drum(x*.585,.25,z*.542,.12,.085,orange,8);
      b.drum(x*.585,.389,z*.542,.143,.139,dark,8);
    }
    b.box(0,.393,0,1.59,.16,1.45,dark,.045);
    b.box(0,.491,0,1.555,.08,1.4,rig?0xe97732:steel,.021);
    for(const z of sides) for(let j=-3;j<=3;j++)
      b.box(.205*j,.524,.657*z,.114,.018,.077,rig?dark:yellow,0,0,.35);
  }
  function shoal(b) {
    b.drum(0,.148,0,.944,.37,stone,10,.733);
    b.drum(0,.33,0,.741,.103,0x97ae7c,10,.725);
    for(let j=0;j<10;j++) {
      const a=TAU*j/10;
      rock(b,.842*cos(a),.033,.842*sin(a),.256,.192+.065*sin(j*3.8),.235,j%3===0?0x8796a0:0x536679,a);
    }
    pine(b,-.53,.34,.169,.671);
    pine(b,-.398,.346,.389,.456);
    pine(b,.417,.346,-.389,.58);
  }
  function lighthouse(b,moving){
    shoal(b);
    b.drum(0,.417,0,.448,.158,dark,12,.4);
    for(let i=0;i<4;i++)b.drum(0,.621+.277*i,0,.35-i*.036,.28,i%2?red:white,16,.314-i*.036);
    b.box(0,.662,.333,.15,.311,.077,dark,.012);
    b.box(0,.653,.375,.109,.268,.014,teal);
    for(let i=0;i<4;i++)b.yaw(i*PI/2,()=>{
      b.box(0,1.212,.253,.087,.147,.033,dark,.01);
      b.box(0,1.212,.271,.063,.111,.011,sky);
    });
    b.drum(0,1.627,0,.368,.095,dark,16);
    b.drum(0,1.691,0,.361,.041,ivory,16);
    for(let i=0;i<10;i++)b.yaw(i*TAU/10,()=>{
      b.drum(.335,1.77,0,.011,.168,white,5);
      b.drum(.195,1.882,0,.015,.35,dark,5);
    });
    b.ring(0,1.849,0,.334,.016,ivory,18);
    b.drum(0,2.049,0,.268,.069,dark,16);
    b.drum(0,2.173,0,.287,.183,red,16,.037);
    b.drum(0,2.299,0,.036,.088,dark,8);
    moving.drum(0,1.877,0,.124,.27,yellow,12);
    moving.pipe([-.106,1.877,0],[.128,1.877,0],.125,white,12);
    moving.box(-.126,1.877,0,.046,.28,.266,steel,.017);
  }
  function crane(b,moving){
    quay(b,false);
    for(let j=0;j<3;j++)stack(b,-.418,.625,-.33+j*.266,[teal,ivory,orange][j]);
    stack(b,-.418,.819,-.33,orange);
    stack(b,-.418,.819,-.064,blue);
    for(const x of sides)for(const z of sides){
      b.beam([.123+.321*x,.532,.382*z],[.123+.192*x,1.487,.249*z],.105,.103,yellow);
      b.box(.123+.32*x,.61,.382*z,.147,.151,.154,dark,.01);
    }
    b.box(.115,1.472,0,1.45,.133,.617,yellow,.018);
    b.box(.111,1.521,0,1.519,.034,.637,dark);
    b.box(-.417,1.661,-.114,.363,.251,.304,ivory,.022);
    b.box(-.404,1.691,-.117,.372,.107,.312,jade,.011);
    for(const s of sides){
      b.beam([-.232,1.53,.187*s],[-.129,2.101,.122*s],.062,.058,yellow);
      b.pipe([-.129,2.101,.122*s],[.816,1.538,.237*s],.017,dark,6);
      b.pipe([-.129,2.101,.122*s],[-.584,1.538,.243*s],.015,dark,6);
      moving.pipe([0,1.411,.098*s],[0,.936,.118*s],.013,dark,6);
    }
    b.box(-.129,2.098,0,.117,.088,.318,yellow,.009);
    moving.box(0,1.368,0,.291,.101,.329,red,.011);
    moving.box(0,.972,0,.482,.067,.269,yellow,.008);
    stack(moving,0,.842,0,teal);
  }
  function radar(b,moving){
    shoal(b);
    b.box(0,.594,0,.72,.43,.68,ivory,.041);
    for(let i=0;i<4;i++)b.yaw(i*PI/2,()=>{
      b.box(0,.61,.344,.506,.141,.019,jade,.009);
      for(let j=-1;j<=1;j++)b.box(j*.124,.613,.362,.019,.165,.018,white);
    });
    b.box(0,.808,0,.796,.113,.735,teal,.023);
    b.drum(0,.976,0,.216,.278,steel,12,.173);
    b.drum(0,1.139,0,.237,.108,dark,12);
    moving.drum(0,1.218,0,.174,.121,orange,12);
    for(const s of sides)moving.beam([s*.119,1.187,0],[s*.218,1.54,-.116],.063,.117,teal);
    moving.local(mat().makeRotationX(.96).setPosition(0,1.595,-.046),()=>{
      moving.drum(0,-.095,0,.181,.157,steel,16,.547);
      moving.drum(0,-.009,0,.558,.064,ivory,20);
      moving.ring(0,.011,0,.539,.028,teal,20);
      for(let i=0;i<4;i++)moving.yaw(i*PI/2,()=>moving.pipe([.479,.012,0],[.037,.433,0],.012,steel,6));
      moving.drum(0,.423,0,.066,.128,red,10);
      moving.drum(0,.507,0,.036,.048,yellow,8);
    });
  }
  function rig(b,moving){
    quay(b,true);
    for(const x of sides)for(const z of sides)
      b.beam([.381*x,.513,.377*z],[.139*x,2.137,.137*z],.074,.074,yellow);
    for(let i=0;i<4;i++)b.yaw(i*PI/2,()=>{
      for(let k=0;k<4;k++){
        const p=.374-k*.06, q=p-.06, y=.562+k*.401;
        b.beam([-p,y,p],[q,y+.4,q],.034,.041,ivory);
        b.beam([p,y,p],[-q,y+.4,q],.034,.041,ivory);
        b.box(0,y,p,2*p,.044,.058,red);
      }
    });
    b.box(0,2.151,0,.417,.107,.411,dark,.011);
    b.box(0,2.22,0,.36,.051,.36,orange);
    b.drum(0,2.282,0,.057,.087,yellow,8);
    for(let j=-1;j<=1;j++) {
      b.drum(-.578,.735,.335*j,.14,.417,ivory,12);
      b.drum(-.578,.735,.335*j,.144,.096,orange,12);
      b.drum(-.578,.965,.335*j,.102,.061,steel,10);
    }
    b.box(.573,.742,0,.301,.412,.922,teal,.025);
    b.box(.573,.843,0,.315,.104,.935,dark,.008);
    b.box(.573,.959,0,.335,.057,.963,ivory);
    moving.drum(0,1.41,0,.041,1.289,steel,8);
    for(let j=0;j<3;j++)moving.drum(0,1+j*.328,0,.117,.226,orange,10);
  }
  function ship(){
    return cache('cargo',()=>{
      const g=new T.Group();
      g.userData.kind='cargo';
      g.add(Models.bake(b=>{
        const profile=[[-.712,-.191],[-.641,-.282],[.381,-.282],[.569,-.214],[.708,-.07],
          [.708,.07],[.569,.214],[.381,.282],[-.641,.282],[-.712,.191]];
        function hull(s,y,h,c) {
          const shape=new T.Shape(profile.map(([x,z])=>new T.Vector2(x*s,-z*s)));
          b.add(new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}),mat().makeRotationX(-PI/2).setPosition(0,y,0),c);
        }
        hull(.938,-.032,.154,red);
        hull(1,.121,.115,dark);
        hull(.98,.235,.044,ivory);
        for(const z of sides) {
          stack(b,-.08,.374,.117*z,z===1?orange:yellow);
          stack(b,.365,.374,.117*z,z===1?blue:teal);
          stack(b,-.08,.566,.117*z,z===1?teal:ivory);
        }
        b.box(-.503,.416,0,.241,.317,.407,ivory,.015);
        b.box(-.496,.608,0,.271,.124,.435,jade,.012);
        b.box(-.496,.683,0,.309,.051,.469,orange,.009);
        for(const s of sides)for(let i=-1;i<=1;i++)b.box(-.497+.138*s,.603,.118*i,.013,.101,.018,white);
        b.drum(-.525,.764,0,.029,.158,dark,8);b.drum(-.525,.867,0,.036,.045,yellow,8);
        b.drum(.634,.311,0,.05,.073,steel,8);
      }));return g;
    });
  }
  function build(kind) {
    if(typeof kind==='number')kind=kinds[((kind%4)+4)%4];
    if(!kinds.includes(kind))throw new RangeError('Unknown island landmark: '+kind);
    return cache(kind,()=>{
      const g=new T.Group();g.userData.kind=kind;
      let motion;
      g.add(Models.bake(b=>{motion=Models.bake(a=>({lighthouse,crane,radar,rig})[kind](b,a));}));
      g.add(motion);animate(g,0);
      return g;
    });
  }
  function animate(group,t){
    const part=group.children[1];
    switch(group.userData.kind) {
      case 'cargo': {
        const hull=group.children[0];hull.position.y=.018*sin(t*2.18);
        hull.rotation.x=.045*sin(t*1.23);hull.rotation.z=.039*sin(t*1.95);
        break;
      }
      case 'lighthouse':part.rotation.y=t*1.51;break;
      case 'crane':part.position.x=.455+.145*sin(t*.68);break;
      case 'radar':part.rotation.y=t*.743;break;
      case 'rig':part.position.y=.107*sin(t*2.21);break;
    }
  }
  function deposit(kind='ore'){
    return cache('deposit:'+kind,()=>{
      const g=new T.Group();g.userData.kind='deposit';
      g.add(Models.bake(b=>{
        b.drum(0,-.29,0,.62,.51,stone,9,.51);
        b.drum(0,-.06,0,.515,.112,kind==='sand'?0xe3bb79:0x8c8e7e,9,.46);
        if(kind==='oil'){
          b.drum(0,.012,0,.43,.063,black,11);
          for(let j=0;j<7;j++) {
            const a=TAU*j/7;
            rock(b,.342*cos(a),.066,.342*sin(a),.117,.158,.139,stone,j);
          }
          // A natural seep. Black jet, iridescent highlights.
          b.drum(0,.13,0,.103,.256,0x241c32,8,.047);
          for(let j=0;j<4;j++)b.yaw(TAU*j/4,()=>{
            b.pipe([0,.17,0],[.139,.344,0],.048,0x241c32,7);
            b.pipe([.139,.344,0],[.24,.27,0],.034,0x483751,7);
            b.drum(.265,.186,0,.036,.076,black,6,.01);
          });
          rock(b,0,.367,0,.083,.123,.079,0x402656,.24);
          rock(b,.027,.384,.041,.034,.055,.034,0x8a92cb,.332);
        } else {
          const pale=kind==='sand';
          const shades=pale?[0xe8c17e,ivory,white]:kind==='copperOre'?[0x077369,teal,0x67d5b5]:[0xbc613a,0xeb8c41,0x9e4827];
          for(let i=0;i<9;i++){
            const a=i*2.4,r=i===0?0:.33,s=i===0?.36:.215;
            if(pale)b.drum(cos(a)*r,s*.526,sin(a)*r,s*.65,s*1.127,shades[i%3],6,.014);
            else b.box(cos(a)*r,s*.296,sin(a)*r,s,.94*s,.89*s,shades[i%3],.045,a,a,.4);
          }
        }
      }));return g;
    });
  }
  function dispose(){
    for(const g of library.values())g.traverse(o=>{if(o.isMesh)o.geometry.dispose();});
    library.clear();
  }
  globalThis.Islands={build,ship,deposit,animate,dispose,kinds};
})(THREE, Models);
