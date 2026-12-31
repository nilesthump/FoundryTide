// Foundry Tide • single-cell industrial machinery. Coordinates in tile units.
(function (T) {
  'use strict';
  const PI = Math.PI, TAU = PI * 2;
  const {sin, cos} = Math;
  const black = 0x132536, rubber = 0x223847, dark = 0x334c5e, metal = 0x718694,
    steel = 0xbbcbd0, ivory = 0xfff2d9, white = 0xfffdf5, gold = 0xffb523,
    vermilion = 0xfb561f, red = 0xbc3c27, turquoise = 0x15aca6, deep = 0x066d77,
    blue = 0x2873c4, navy = 0x204a78, copper = 0xeb712b;
  const signs = [-1, 1];
  const cache = new Map(), materials = new Map();
  const up = new T.Vector3(0, 1, 0), point = new T.Vector3(), normal = new T.Vector3();
  const color = new T.Color();
  const identity = () => new T.Matrix4();
  const translation = (x,y,z) => identity().makeTranslation(x,y,z);
  const vec = a => new T.Vector3(...a);

  // Chamfer the twelve edges of a solid, leaving flat panels for paint and markings.
  function cuboid(w,h,d,b) {
    if (!b) return new T.BoxGeometry(w,h,d);
    const v = [], s = [w/2,h/2,d/2];
    b = Math.min(b, ...s.map(n => n*.93));
    function face(a, b, c, d) {
      const p = vec(a);
      const cross = vec(b).sub(p).cross(vec(c).sub(p));
      if (cross.dot(p) > 0) {
        v.push(...a,...b,...c);
        if (d) v.push(...a,...c,...d);
      } else {
        v.push(...a,...c,...b);
        if (d) v.push(...a,...d,...c);
      }
    }
    function vertex(i, ax, ay, az) {
      return [ax,ay,az].map((sign,j) => sign * (s[j] - (j === i ? 0 : b)));
    }
    for (let i=0; i<3; ++i) {
      const j=(i+1)%3, k=(i+2)%3;
      for (const a of signs) {
        const p = (axis,x,y) => {
          const f = [];
          f[i] = a; f[j] = x; f[k] = y;
          return vertex(axis,...f);
        };
        face(p(i,-1,-1), p(i,1,-1), p(i,1,1), p(i,-1,1));
        for (const x of signs) {
          face(p(i,x,-1), p(i,x,1), p(j,x,1), p(j,x,-1));
          if (i===0) for (const y of signs) face(p(i,x,y),p(j,x,y),p(k,x,y));
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(v,3));
    g.computeVertexNormals();
    return g;
  }

  // Bake a rigid assembly into one vertex-coloured mesh. No renderer dependencies.
  class Batch {
    constructor() {
      this.points = []; this.normals = []; this.colors = []; this.frame = identity();
    }
    local(matrix,fn) {
      const previous = this.frame;
      this.frame = previous.clone().multiply(matrix);
      fn();
      this.frame = previous;
    }
    yaw(angle,fn) { this.local(identity().makeRotationY(angle),fn); }
    add(g,m,c) {
      const {position:p,normal:n} = g.attributes;
      const matrix = this.frame.clone().multiply(m);
      const normalMatrix = new T.Matrix3().getNormalMatrix(matrix);
      color.setHex(c);
      const count = g.index ? g.index.count : p.count;
      for (let i=0;i<count;i++) {
        const k = g.index ? g.index.getX(i) : i;
        point.fromBufferAttribute(p,k).applyMatrix4(matrix);
        normal.fromBufferAttribute(n,k).applyNormalMatrix(normalMatrix);
        this.points.push(point.x,point.y,point.z);
        this.normals.push(normal.x,normal.y,normal.z);
        this.colors.push(color.r,color.g,color.b);
      }
      g.dispose();
    }
    box(x,y,z,w,h,d,c,b=0,rx=0,ry=0,rz=0) {
      const m = translation(x,y,z);
      if (rx || ry || rz) m.multiply(identity().makeRotationFromEuler(new T.Euler(rx,ry,rz)));
      this.add(cuboid(w,h,d,b),m,c);
    }
    drum(x,y,z,r,h,c,n=12,top=r) {
      this.add(new T.CylinderGeometry(top,r,h,n),translation(x,y,z),c);
    }
    ring(x,y,z,r,t,c,n=16) {
      this.add(new T.TorusGeometry(r,t,5,n),translation(x,y,z).multiply(identity().makeRotationX(PI/2)),c);
    }
    span(a,b,fn) {
      const delta = vec(b).sub(vec(a)), length = delta.length();
      const rotation = new T.Quaternion().setFromUnitVectors(up,delta.normalize());
      const matrix = identity().makeRotationFromQuaternion(rotation);
      matrix.setPosition(vec(a).lerp(vec(b),.5));
      this.local(matrix,() => fn(length));
    }
    pipe(a,b,r,c,n=8) { this.span(a,b,h => this.drum(0,0,0,r,h,c,n)); }
    beam(a,b,w,d,c,k=0) { this.span(a,b,h => this.box(0,0,0,w,h,d,c,k)); }
    mesh(lit) {
      const g = new T.BufferGeometry();
      for (const [name,data] of [['position',this.points],['normal',this.normals],['color',this.colors]]) {
        g.setAttribute(name,new T.Float32BufferAttribute(data,3));
      }
      if (!materials.has(lit)) materials.set(lit,lit ?
        new T.MeshBasicMaterial({vertexColors:true}) :
        new T.MeshStandardMaterial({vertexColors:true,metalness:.14,roughness:.57}));
      const m = new T.Mesh(g,materials.get(lit));
      m.castShadow = m.receiveShadow = !lit;
      return m;
    }
  }

  function stripes(b,x,y,z,n,spacing,vertical=.06) {
    for (let i=0;i<n;i++) b.box(x+(i-(n-1)/2)*spacing,y,z,spacing*.43,vertical,.008,rubber,0,0,0,-.43);
  }

  function base(b,type) {
    b.box(0,.055,0,.92,.11,.92,rubber,.026);
    b.box(0,.122,0,.952,.062,.952,metal,.016);
    b.box(0,.169,0,.88,.043,.88,dark,.012);
    for (const x of signs) for (const z of signs) {
      b.box(.385*x,.207,.385*z,.155,.168,.155,dark,.018);
      b.drum(.395*x,.298,.395*z,.03,.018,steel,6);
    }
    for (let dir=0;dir<4;dir++) b.yaw(dir*PI/2,()=>{
      if ((type==='miner' && dir!==0) || type==='power') {
        b.box(.442,.202,0,.04,.114,.6,rubber,.008);
        b.box(.466,.197,0,.011,.036,.35,type==='miner'?gold:turquoise);
        return;
      }
      const out = type==='splitter' ? dir!==2 : dir===0 && type!=='hub';
      b.box(.421,.168,0,.138,.044,.552,black,.008);
      for (const z of signs) {
        b.box(.419,.203,z*.283,.129,.097,.053,out?gold:steel,.009);
      }
      if (type!=='splitter') {
        b.box(.38,.252,0,.055,.136,.515,black);
        b.box(.41,.305,0,.112,.052,.651,dark,.01);
        b.box(.469,.306,0,.009,.026,.246,out?gold:turquoise);
      }
    });
  }

  function miner(b,light,a) {
    base(b,'miner');
    b.drum(0,.251,0,.369,.155,black,12);
    b.drum(0,.312,0,.34,.062,metal,12);
    b.drum(0,.342,0,.279,.027,rubber,12);
    for (const x of signs) {
      b.box(x*.342,.387,0,.222,.164,.714,gold,.025);
      for (const z of signs) {
        b.beam([.352*x,.393,.25*z],[.251*x,1.124,.144*z],.103,.114,gold,.009);
        b.box(.342*x,.477,z*.26,.15,.073,.156,dark,.01);
      }
      b.pipe([x*.37,.42,0],[x*.28,1.061,0],.045,dark);
      b.pipe([x*.33,.719,0],[x*.281,1.107,0],.032,steel);
      stripes(b,x*.342,.393,.361,3,.053,.091);
    }
    b.box(0,1.112,0,.746,.155,.49,gold,.025);
    b.box(0,1.196,0,.645,.038,.386,dark,.009);
    b.drum(0,1.241,0,.17,.108,metal,10);
    b.drum(0,1.308,0,.178,.05,gold,10);
    b.drum(0,1.342,0,.107,.03,rubber,10);
    for (let i=-1;i<=1;i++) b.box(i*.047,1.36,0,.019,.009,.13,steel);
    b.box(0,1.112,.244,.481,.109,.019,gold);
    stripes(b,0,1.112,.257,5,.084,.084);
    for (const x of signs) light.box(x*.297,1.116,.25,.084,.064,.017,0xfff299);
    b.pipe([-.268,1.19,-.116],[-.268,1.277,-.116],.035,rubber);
    light.drum(-.268,1.29,-.116,.044,.088,0xff5d1f,8);

    a.drum(0,.957,0,.085,.475,steel,12);
    a.drum(0,.858,0,.151,.132,dark,12);
    a.drum(0,.89,0,.167,.05,gold,12);
    a.drum(0,.595,0,.089,.427,metal,12,.128);
    const thread = i=>[.148*cos(i*.52),.431+i*.011,.148*sin(i*.52)];
    for(let i=0;i<32;i++) a.beam(thread(i),thread(i+1),.065,.063,i%12<2?gold:steel);
  }

  function furnace(b,light,a) {
    base(b,'furnace');
    b.box(0,.365,0,.84,.112,.816,dark,.021);
    b.box(0,.614,0,.781,.513,.712,red,.052);
    for (const x of signs) {
      b.box(x*.317,.638,.347,.116,.47,.117,vermilion,.023);
      b.box(x*.328,.627,-.306,.128,.481,.138,metal,.023);
      b.box(x*.393,.624,0,.048,.357,.421,rubber,.012);
      for(let j=-2;j<=2;j++) b.box(x*.424,.623,j*.074,.035,.289,.034,metal,.005);
      b.box(0,.6,.357*x,.512,.343,.061,black,.029);
      light.box(0,.607,.391*x,.449,.212,.015,0xff672a,.007);
      light.box(0,.558,.4*x,.399,.096,.012,0xffda56);
      for(let j=-2;j<=2;j++) b.box(j*.082,.609,.414*x,.023,.251,.028,rubber,.004);
    }
    b.box(0,.85,0,.831,.11,.79,vermilion,.029);
    b.box(0,.919,0,.756,.064,.712,dark,.019);
    for (let j=0;j<2;j++) {
      const x=j ? .203 : -.162, y=j ? 1.28 : 1.512;
      b.drum(x,.955,-.111,.172,.112,metal,12,.146);
      b.drum(x,(y+.966)/2,-.111,.13,y-.966,red,14,.098);
      b.drum(x,y-.164,-.111,.122,.078,ivory,14);
      b.drum(x,y-.051,-.111,.136,.092,rubber,14);
      b.drum(x,y,-.111,.136,.036,metal,14);
      b.drum(x,y+.021,-.111,.102,.013,black,14);
      light.drum(x,y+.029,-.111,.066,.007,0xff6623,14);
    }
    b.box(.124,.972,.208,.389,.069,.159,rubber,.018);
    for(let i=-2;i<=2;i++) b.box(.124+i*.062,1.009,.21,.025,.012,.117,steel);
    // Roof cooling fan.
    b.drum(-.214,.957,.20,.135,.074,black,16);
    for(let i=0;i<5;i++) a.yaw(i*TAU/5,()=>a.box(.064,0,0,.106,.018,.045,steel,.004,.25,0,0));
    a.drum(0,.011,0,.035,.049,gold,8);
  }

  function cog(b,x,y,z,r,h,c,n=8) {
    b.local(translation(x,y,z),()=>{
      b.drum(0,0,0,.798*r,h,c,n*2);
      for(let i=0;i<n;i++) b.yaw(i*TAU/n,()=>b.box(.845*r,0,0,.305*r,h,.311*r,c,.009));
      b.drum(0,h*.54,0,.469*r,h*.37,c,n*2);
      b.drum(0,h*.742,0,.26*r,h*.07,rubber,n);
    });
  }

  function press(b,light,a) {
    base(b,'press');
    b.box(0,.381,0,.86,.156,.758,blue,.032);
    b.box(0,.467,0,.523,.079,.523,dark,.021);
    b.box(0,.506,0,.422,.038,.427,steel,.012);
    for(const x of signs) {
      for (const z of signs) {
        b.drum(x*.304,.72,z*.247,.052,.582,steel,10);
        for(const y of [.494,.933]) b.drum(x*.304,y,z*.247,.088,.151,navy,10);
      }
      b.box(x*.342,.718,0,.123,.559,.282,blue,.018);
      b.box(x*.401,.713,0,.049,.314,.174,dark,.014);
      for(let i=-1;i<=1;i++) b.box(x*.428,.715+i*.061,0,.012,.021,.136,metal);
    }
    b.box(0,.998,0,.846,.119,.748,navy,.025);
    b.box(0,1.124,0,.864,.213,.787,blue,.035);
    b.box(0,1.217,0,.761,.078,.68,ivory,.028);
    b.box(0,1.124,.393,.49,.134,.02,navy,.009);
    for(let i=-2;i<=2;i++) b.box(i*.079,1.125,.407,.038,.078,.018,ivory);
    for(const x of signs) light.box(x*.338,1.125,.397,.071,.055,.013,0x8df5ee);
    b.drum(0,1.252,0,.248,.047,navy,16);
    cog(b,0,1.294,0,.214,.045,ivory);
    a.drum(0,.233,0,.114,.468,steel,12);
    a.drum(0,.113,0,.172,.124,navy,12);
    a.box(0,0,0,.428,.117,.449,gold,.018);
    a.box(0,-.07,0,.365,.055,.374,rubber,.012);
    for (const z of signs) stripes(a,0,0,z*.228,5,.072,.078);
  }

  function coil(b,light,a) {
    base(b,'coil');
    b.box(0,.381,0,.838,.149,.804,deep,.024);
    b.box(0,.441,0,.802,.088,.751,turquoise,.017);
    b.drum(-.038,.482,0,.333,.061,rubber,18);
    b.drum(-.038,.52,0,.214,.044,metal,16);
    b.box(.338,.739,-.15,.154,.621,.317,ivory,.024);
    b.box(.338,1.031,-.15,.166,.142,.339,turquoise,.025);
    b.pipe([.336,1.023,-.15],[-.038,1.023,-.15],.052,dark,10);
    b.drum(.335,1.13,-.204,.051,.067,rubber,8);
    light.drum(.335,1.175,-.204,.045,.065,0x64ff92,8);
    b.pipe([.336,.693,-.093],[.235,.81,.188],.024,copper);
    b.box(.323,.57,.117,.171,.177,.217,dark,.018);
    for (let i=-1;i<=1;i++) b.box(.323,.576+i*.034,.229,.113,.016,.016,steel);
    a.drum(0,.766,0,.227,.413,copper,18);
    for(let i=0;i<7;i++) a.ring(0,.588+i*.06,0,.218,.033,i%2?0xf67a35:0xff9342);
    for(const y of [.548,.986]) {
      a.drum(0,y,0,.303,.051,ivory,20);
      a.drum(0,y+.026,0,.263,.023,dark,20);
    }
    a.drum(0,1.07,0,.131,.15,turquoise,14);
    a.drum(0,1.153,0,.075,.029,black,10);
    for(let i=0;i<4;i++) a.yaw(i*PI/2,()=>a.box(.204,1.035,0,.114,.038,.049,gold,.008));
  }

  function assembler(b,light,a) {
    base(b,'assembler');
    b.box(0,.377,0,.852,.162,.835,turquoise,.031);
    b.box(0,.463,0,.809,.126,.792,ivory,.031);
    b.drum(0,.526,0,.36,.074,rubber,16);
    b.drum(0,.565,0,.324,.032,dark,16);
    b.drum(0,.595,0,.242,.077,metal,12);
    for (let i=0;i<4;i++) b.yaw(i*PI/2,()=>{
      b.box(.314,.524,.316,.142,.182,.144,deep,.018);
      light.box(.314,.622,.316,.094,.025,.092,0x6dffec,.011);
      b.box(0,.443,.402,.415,.075,.046,dark,.008);
      for (let j=-1;j<=1;j++) b.box(j*.102,.443,.433,.055,.035,.011,turquoise);
    });
    a.drum(0,.644,0,.196,.11,turquoise,12);
    a.drum(0,.703,0,.159,.058,rubber,12);
    const joints = [[0,.762,0],[-.219,1.211,0],[.237,1.057,0]];
    a.beam(joints[0],joints[1],.198,.184,ivory,.024);
    a.beam(joints[1],joints[2],.149,.161,gold,.023);
    a.pipe([-.077,.773,-.092],[-.306,1.159,-.092],.038,rubber);
    a.pipe([-.306,1.159,-.092],[-.21,1.309,-.092],.038,rubber);
    a.pipe([-.21,1.309,-.092],[.258,1.136,-.092],.034,rubber);
    for (const [x,y] of joints) {
      a.pipe([x,y,-.128],[x,y,.128],.116,dark,12);
      a.pipe([x,y,-.142],[x,y,.142],.076,turquoise,12);
      a.pipe([x,y,-.149],[x,y,.149],.041,ivory,6);
    }
    a.drum(.237,.941,0,.069,.169,steel,10);
    a.box(.237,.864,0,.122,.084,.225,dark,.012);
    for (const z of signs) {
      a.beam([.237,.848,z*.087],[.237,.727,z*.056],.066,.048,gold,.008);
    }
  }

  function hub(b,light,a) {
    base(b,'hub');
    b.box(0,.411,0,.892,.206,.843,deep,.03);
    b.box(0,.497,0,.918,.093,.877,ivory,.018);
    b.box(0,.548,0,.824,.058,.775,rubber,.012);
    for(let i=0;i<4;i++) b.yaw(i*PI/2,()=>{
      b.box(0,.409,.439,.462,.135,.033,black,.009);
      for(let j=0;j<3;j++) light.box(-.123+j*.123,.408,.461,.076,.041,.016,0x89ffee);
    });
    function container(x,y,z,c,s) {
      b.box(x,y,z,.732,.265,.35,c,.022);
      for(const dir of signs) {
        b.box(x,y,z+dir*.172,.654,.181,.025,s,.009);
        for(let j=-3;j<=3;j++) b.box(x+j*.084,y,z+dir*.19,.034,.196,.026,c,.005);
        b.box(x+dir*.361,y,z,.027,.204,.283,s);
        for(const side of signs) {
          b.box(x+dir*.383,y,z+side*.084,.022,.211,.019,steel);
          b.box(x+dir*.313,y+.132,z+side*.127,.063,.017,.05,rubber);
        }
      }
    }
    container(0,.695,-.213,gold,0xc97327);
    container(0,.695,.204,turquoise,deep);
    container(-.033,.975,-.207,ivory,steel);
    // Rooftop identification tile with a recessed arrow pointing into inventory.
    b.box(-.034,1.114,-.207,.373,.028,.253,deep,.021);
    b.box(-.033,1.131,-.227,.048,.011,.111,white);
    for(const side of signs) b.box(-.033+side*.047,1.132,-.17,.136,.012,.039,white,0,0,side*.681);
    b.drum(.216,.9,.207,.101,.141,dark,10);
    b.drum(.216,1.105,.207,.044,.391,ivory,10,.029);
    b.drum(.216,1.308,.207,.079,.077,rubber,10);
    light.drum(.216,1.379,.207,.055,.082,0xff7f32,10);
    a.box(0,0,0,.441,.075,.062,ivory,.011);
    for(const x of signs) a.box(x*.183,0,0,.065,.082,.065,vermilion,.009);
  }

  function power(b,light,a) {
    base(b,'power');
    b.box(0,.286,0,.718,.194,.696,ivory,.039);
    b.box(0,.379,0,.748,.071,.723,turquoise,.02);
    b.drum(0,.447,-.057,.198,.112,dark,12,.158);
    b.drum(0,.812,-.057,.103,.742,ivory,12,.057);
    b.drum(0,.547,-.057,.106,.079,vermilion,12,.099);
    b.box(0,1.106,-.075,.219,.2,.407,ivory,.047);
    b.box(0,1.103,-.237,.222,.161,.122,turquoise,.027);
    for (const x of signs) {
      b.box(.111*x,1.114,-.091,.012,.085,.143,rubber,.004);
      b.box(.237*x,.464,-.156,.124,.154,.272,dark,.012);
      for(let j=-1;j<=1;j++) b.box(.237*x,.544,-.156+j*.071,.103,.01,.023,steel);
    }
    b.box(0,.292,.354,.338,.082,.032,dark,.01);
    light.box(0,.292,.376,.252,.032,.011,0x62ffe6);
    b.pipe([0,1.106,.116],[0,1.106,.188],.057,rubber,12);
    for(let i=0;i<3;i++) a.local(identity().makeRotationZ(i*TAU/3),()=>{
      a.box(.015,.223,0,.08,.325,.039,ivory,.013,.066,.181,-.089);
      a.box(.035,.414,.013,.077,.061,.038,vermilion,.009,.066,.181,-.089);
    });
    a.pipe([0,0,-.037],[0,0,.051],.092,turquoise,14);
    a.pipe([0,0,.05],[0,0,.077],.05,ivory,12);
  }

  function splitter(b,light,a) {
    base(b,'splitter');
    b.drum(0,.178,0,.35,.023,black,16);
    for (let i=0;i<4;i++) b.yaw(i*PI/2,()=>{
      b.box(.38,.191,0,.192,.008,.461,rubber);
      for (const z of signs) {
        b.box(.395,.239,z*.355,.147,.114,.159,gold,.019);
        b.box(.361,.298,z*.369,.071,.012,.119,dark,.004,0,z*.275);
        b.box(.351,.199,z*.071,.093,.006,.04,i===2?turquoise:gold,0,0,z*(i===2?-.675:.675));
      }
    });
    a.drum(0,.194,0,.276,.015,dark,16);
    a.drum(0,.202,0,.217,.006,metal,16);
    for(let i=0;i<4;i++) a.yaw(i*PI/2,()=>a.box(.242,.202,0,.041,.005,.103,gold));
  }

  function ore(b) {
    b.drum(0,.041,0,.157,.082,dark,7,.147);
    const rock = (x,y,z,r,c,angle) => b.add(new T.DodecahedronGeometry(r,0),
      translation(x,y,z).multiply(identity().makeRotationFromEuler(new T.Euler(angle,.4,.66))),c);
    rock(-.051,.126,-.024,.119,0x854c36,-.67);
    rock(.073,.097,.043,.092,0xbb6136,.32);
    rock(-.065,.08,.095,.065,0xdf863d,.88);
    rock(.067,.13,-.082,.069,0x653a33,1.13);
    rock(-.079,.204,-.041,.052,0xffaf60,.71);
  }

  function ingot(b) {
    b.box(0,.052,0,.34,.104,.238,metal,.022);
    b.box(0,.118,0,.315,.088,.219,0xe4edf2,.021);
    for(const x of signs) b.box(x*.086,.163,0,.017,.006,.133,steel);
  }

  function gear(b) {
    cog(b,0,.044,0,.175,.088,gold,8);
    b.drum(0,.113,0,.061,.04,ivory,12);
    b.drum(0,.136,0,.035,.006,rubber,8);
  }

  function wire(b) {
    b.drum(0,.109,0,.108,.19,copper,12);
    for (const y of [.017,.209]) b.drum(0,y,0,.14,.034,ivory,12);
    for(let i=0;i<3;i++) b.ring(0,.062+i*.052,0,.102,.023,i===1?0xe75d1d:0xff882c,12);
    b.drum(0,.236,0,.078,.03,metal,12);
    b.drum(0,.252,0,.043,.006,rubber,8);
  }

  function core(b,light) {
    for (const y of [.027,.222]) b.box(0,y,0,.253,.054,.245,rubber,.014);
    light.box(0,.119,0,.221,.164,.217,0x44fbe7,.01);
    for (const x of signs) for(const z of signs) b.box(x*.096,.123,z*.091,.048,.176,.043,deep,.007);
    b.drum(0,.26,0,.091,.036,turquoise,8);
    light.drum(0,.28,0,.056,.012,0x91fff9,8);
  }

  // Each movable unit is in its own pivot space. One draw per rigid mesh.
  const machines = {miner, furnace, press, coil, assembler, hub, power, splitter};
  const goods = {ore, ingot, gear, wire, core};
  const pivots = {
    furnace: [-.214,1,.20], coil: [-.038,0,0],
    hub: [.216,1.241,.207], power:[0,1.106,.199]
  };
  function create(table,kind) {
    if (!Object.prototype.hasOwnProperty.call(table,kind)) throw new RangeError('Unknown model: '+kind);
    if (!cache.has(kind)) {
      const group = new T.Group();
      const b = new Batch(), light = new Batch(), a = new Batch();
      table[kind](b,light,a);
      group.name = kind;
      group.userData.modelKind = kind;
      group.add(b.mesh(false));
      if (light.points.length) group.add(light.mesh(true));
      if (a.points.length) {
        const part = a.mesh(false);
        if (pivots[kind]) part.position.set(...pivots[kind]);
        group.userData.moving = group.children.length;
        group.add(part);
        animate(group,0,true);
        delete group.userData.last;
      }
      cache.set(kind,group);
    }
    return cache.get(kind).clone();
  }

  function animate(group,time,working=true) {
    const data = group.userData;
    const part = group.children[data.moving];
    if (!part) return;
    const elapsed = data.last == null ? time : time-data.last;
    data.last = time;
    if (working) data.phase = (data.phase || 0) + elapsed;
    const t = data.phase || 0;
    switch(data.modelKind) {
      case 'miner':
        part.rotation.y = -t*5.2;
        part.position.y = .044*sin(t*3.4);
        break;
      case 'furnace': part.rotation.y = t*6; break;
      case 'press': part.position.y = .807-.181*Math.pow(.5+.5*cos(t*4.1),3); break;
      case 'coil': part.rotation.y = t*3.2; break;
      case 'assembler': part.rotation.y = sin(t*2.1)*1.22; break;
      case 'hub': part.rotation.y = t*1.62; break;
      case 'power': part.rotation.z = -t*1.84; break;
      case 'splitter': part.rotation.y = t*1.45; break;
    }
  }

  function dispose() {
    for(const group of cache.values()) for(const child of group.children) child.geometry.dispose();
    for(const mat of materials.values()) mat.dispose();
    cache.clear();
    materials.clear();
  }

  globalThis.Models = {
    machine: type => create(machines,type),
    item: kind => create(goods,kind),
    bake(draw, lit=false) { const batch = new Batch(); draw(batch); return batch.mesh(lit); },
    animate, dispose
  };
})(globalThis.THREE);
