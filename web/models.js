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
      if (((type==='miner'||type==='receiver') && dir!==0) || type==='power') {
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

  // Archipelago expansion. All docks use the same 0.19-high conveyor seam.
  const aqua=0x69dceb, violet=0x7552bf, purple=0x473885, mint=0x8cd555, forest=0x166b4d;
  function plinth(b,body,trim=dark){
    b.box(0,.38,0,.864,.165,.837,body,.028);
    b.box(0,.469,0,.821,.056,.788,trim,.018);
  }
  function signal(b,light,x,y,z,c=0x62fff4){
    b.drum(x,y,z,.048,.061,dark,9);
    light.drum(x,y+.066,z,.04,.075,c,9);
  }
  function smelter(b,light,a){
    base(b,'smelter');plinth(b,deep);
    b.drum(0,.624,0,.356,.286,deep,12,.406);
    b.drum(0,.763,0,.416,.091,copper,12);
    b.drum(0,.889,0,.378,.189,rubber,12,.351);
    b.drum(0,.991,0,.39,.082,metal,16);
    b.drum(0,1.037,0,.334,.045,red,16);
    light.drum(0,1.067,0,.299,.032,0xff7326,16);
    light.drum(0,1.087,0,.204,.015,0xffda46,16);
    for(let j=0;j<8;j++)b.yaw(j*PI/4,()=>{
      b.box(.36,.793,0,.08,.442,.067,turquoise,.009);
      b.box(.398,.931,0,.037,.066,.079,ivory,.006);
      b.box(.415,.621,0,.037,.104,.104,copper,.006);
    });
    b.box(0,.642,.367,.344,.25,.106,rubber,.01);
    light.box(0,.642,.424,.291,.11,.019,0xffad3a);
    for(const s of signs)b.box(.065*s,.642,.439,.035,.167,.022,dark);
    a.drum(0,.009,0,.064,.102,steel,12);
    for(let j=0;j<3;j++)a.yaw(j*TAU/3,()=>{
      a.box(.138,.013,0,.216,.044,.046,ivory,.01);
      a.box(.223,-.027,0,.062,.106,.069,steel,.009);
    });
  }

  function kiln(b,light,a){
    base(b,'kiln');plinth(b,0x956037,ivory);
    for(const s of signs){
      b.box(.359*s,.79,0,.13,.657,.668,0xe9a457,.025);
      b.box(.36*s,.699,.338,.149,.371,.052,red,.014);
      b.drum(.31*s,1.12,-.212,.117,.309,0xbb5738,10,.098);
      b.drum(.31*s,1.245,-.212,.13,.062,ivory,10);
      b.drum(.31*s,1.285,-.212,.082,.027,black,10);
      b.pipe([s*.286,.81,0],[s*.452,.81,0],.171,dark,12);
      b.pipe([s*.403,.81,0],[s*.469,.81,0],.095,ivory,10);
      light.box(.357*s,.828,.369,.087,.102,.011,0xffcd47);
    }
    b.box(0,.571,.338,.391,.143,.138,copper,.013);
    light.box(0,.636,.338,.338,.026,.085,0xff9231);
    a.pipe([-.292,0,0],[.292,0,0],.239,0xe5762e,16);
    for(const s of signs)a.pipe([s*.204,0,0],[s*.269,0,0],.266,ivory,16);
    for(let i=0;i<8;i++)a.local(identity().makeRotationX(i*PI/4),()=>{
      a.box(0,.235,0,.371,.021,.107,0xffc742);
      a.box(0,.252,0,.343,.011,.042,0xfff7cc);
    });
  }

  function refinery(b,light,a){
    base(b,'refinery');plinth(b,vermilion,rubber);
    const tanks=[[-.191,-.131,.174,1.524],[.191,-.13,.156,1.173],[-.254,.223,.113,1.051]];
    for(const [x,z,r,h] of tanks){
      b.drum(x,(h+.452)/2,z,r,h-.452,ivory,12);
      b.drum(x,h-.126,z,r+.008,.149,vermilion,12);
      b.drum(x,h-.032,z,r+.016,.054,dark,12);
      b.drum(x,h+.028,z,r,.083,steel,12,.076);
      b.drum(x,h+.076,z,.065,.041,black,10);
      for(const y of [.584,.791])b.drum(x,y,z,r+.017,.045,metal,12);
    }
    b.pipe([-.389,.487,-.126],[-.389,1.426,-.126],.032,copper);
    b.pipe([-.389,1.426,-.126],[-.245,1.426,-.126],.035,copper);
    b.pipe([.369,.481,-.126],[.369,1.075,-.126],.032,copper);
    b.pipe([.369,1.075,-.126],[.25,1.075,-.126],.032,copper);
    b.pipe([-.18,1.263,.052],[-.18,1.263,.218],.034,steel);
    b.pipe([-.18,1.263,.218],[-.18,.972,.218],.034,steel);
    b.box(.131,.683,.223,.425,.39,.294,vermilion,.029);
    b.pipe([.131,.702,.344],[.131,.702,.389],.169,rubber,16);
    signal(b,light,.261,.893,.198,0xffd851);
    for(let i=0;i<5;i++)a.local(identity().makeRotationZ(i*TAU/5),()=>a.box(.071,0,0,.131,.047,.032,steel,.004,0,.261));
    a.pipe([0,0,-.013],[0,0,.031],.049,ivory,10);
  }

  function etcher(b,light,a){
    base(b,'etcher');plinth(b,forest,turquoise);
    b.box(0,.528,.03,.644,.085,.589,black,.012);
    b.box(0,.59,.03,.491,.042,.435,0x50b873,.011);
    for(let i=-2;i<=2;i++)b.box(.071*i,.616,.059,.021,.012,.316,gold);
    b.box(-.043,.63,.053,.148,.031,.176,dark,.01);
    for(const s of signs){
      b.box(s*.329,.739,-.243,.111,.529,.173,forest,.017);
      b.box(.327*s,.918,-.226,.135,.141,.176,mint,.012);
      b.box(.333*s,.731,.225,.126,.459,.147,deep,.012);
      b.pipe([-.321,.927,.221*s],[.321,.927,.221*s],.039,steel);
      light.box(.336*s,.81,.301,.059,.033,.025,0xa9ff8a);
      b.box(.329*s,.992,.229,.131,.064,.144,mint,.012);
    }
    b.box(0,1.064,-.287,.806,.186,.183,forest,.018);
    b.box(0,1.064,-.185,.455,.114,.022,dark);
    for(let j=-1;j<=1;j++)light.box(.126*j,1.065,-.165,.077,.052,.022,0xb2ff80);
    a.box(0,.985,0,.151,.115,.552,ivory,.021);
    a.box(0,.912,.019,.194,.294,.187,mint,.019);
    a.drum(0,.759,.019,.061,.083,rubber,10);
    a.drum(0,.68,.019,.018,.082,0x86fff9,8);
  }

  function solar(b,light,a){
    base(b,'solar');plinth(b,navy);
    for(const s of signs){
      b.box(s*.29,.719,0,.109,.506,.163,steel,.015);
      b.box(s*.29,.541,0,.206,.108,.36,blue,.012);
      b.pipe([s*.235,.977,0],[s*.361,.977,0],.109,rubber,12);
    }
    b.pipe([-.362,.977,0],[.362,.977,0],.059,metal);
    b.box(0,.579,.295,.464,.187,.151,ivory,.009);
    b.box(0,.588,.377,.359,.111,.018,navy,.006);
    for(let j=0;j<4;j++)light.box(-.12+.079*j,.588,.392,.051,.054,.014,0x86ffff);
    a.box(0,0,0,.844,.073,.731,ivory,.019);
    a.box(0,.036,0,.79,.029,.673,steel,.007);
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
      const x=(i-1.5)*.192,z=(j-1)*.215;
      a.box(x,.061,z,.171,.029,.196,(i+j)%3===0?0x4059ac:0x225d9e,.007);
      a.box(x,.079,z,.01,.01,.17,aqua);
    }
  }

  function motorPlant(b,light,a){
    base(b,'motor');plinth(b,blue);
    b.box(0,.612,0,.731,.238,.491,navy,.021);
    for(const s of signs){
      b.box(.331*s,.774,-.047,.145,.509,.511,blue,.026);
      b.box(.331*s,.691,.229,.144,.266,.074,dark,.017);
      light.box(.331*s,.757,.269,.082,.084,.012,0x79f7e5);
    }
    b.pipe([0,.924,-.379],[0,.924,.249],.305,navy,18);
    for(let i=-3;i<=3;i++)b.pipe([0,.924,i*.066-.056],[0,.924,i*.066-.029],.338,blue,16);
    b.pipe([0,.924,.217],[0,.924,.284],.31,ivory,16);
    b.pipe([0,.924,.284],[0,.924,.298],.266,black,16);
    b.box(0,1.264,.028,.259,.122,.207,blue,.019);
    b.box(0,1.326,.028,.268,.039,.226,ivory,.008);
    a.pipe([0,0,-.046],[0,0,.042],.173,copper,16);
    a.pipe([0,0,.023],[0,0,.073],.12,metal,16);
    a.pipe([0,0,.07],[0,0,.139],.065,steel,8);
    for(let j=0;j<8;j++)a.local(identity().makeRotationZ(TAU*j/8),()=>{
      a.box(.206,0,.003,.081,.084,.067,copper,.009);
      a.box(.091,0,.067,.016,.027,.019,gold);
    });
  }

  function battery(b,light,a){
    base(b,'battery');plinth(b,forest,ivory);
    for(const x of signs)for(const z of signs){
      const cx=.191*x,cz=.191*z;
      b.drum(cx,.731,cz,.162,.533,forest,12);
      b.drum(cx,.695,cz,.169,.348,mint,12);
      b.drum(cx,.936,cz,.17,.123,black,12);
      b.drum(cx,1.011,cz,.13,.041,steel,12);
      b.drum(cx,1.065,cz,.071,.087,x===z?vermilion:blue,10);
      if(z===1){
        b.box(cx,.711,.364,.159,.041,.026,ivory,.005);
        if(x===1)b.box(cx,.713,.367,.044,.164,.026,ivory,.005);
      }
    }
    b.box(0,.815,-.389,.193,.729,.11,dark,.018);
    for(const s of signs)light.box(.062*s,1.105,-.322,.041,.082,.028,0x8aff59);
    a.box(0,.052,0,.137,.09,.637,ivory,.012);
    for(const s of signs){
      a.box(0,0,s*.192,.531,.076,.086,copper,.009);
      for(const x of signs)a.drum(x*.191,-.056,s*.191,.047,.102,steel,8);
    }
  }

  function lab(b,light,a){
    base(b,'lab');plinth(b,purple,ivory);
    b.drum(0,.552,0,.366,.176,purple,16);
    b.drum(0,.648,0,.356,.063,violet,16);
    b.drum(0,.685,0,.296,.039,dark,16);
    for(let j=0;j<4;j++)b.yaw(j*PI/2,()=>{
      b.box(.324,.768,.309,.117,.558,.145,ivory,.018);
      b.box(.324,.922,.309,.132,.121,.164,violet,.012);
      b.box(.193,1.049,.318,.281,.088,.122,purple,.014);
      b.box(0,1.101,.317,.192,.144,.179,violet,.012);
      light.box(0,1.065,.41,.131,.049,.011,0x94faff);
      b.box(0,1.05,.19,.068,.05,.168,steel);
    });
    b.drum(0,1.061,0,.115,.17,dark,12);
    b.drum(0,.939,0,.062,.098,steel,12);
    light.drum(0,.828,0,.017,.138,0x79fffc,8);
    signal(b,light,.324,1.076,-.309);
    a.drum(0,.716,0,.228,.037,steel,16);
    a.box(0,.749,0,.232,.036,.232,dark,.008);
    a.box(0,.778,0,.133,.031,.133,0x976bfc,.007);
    for(let j=0;j<4;j++)a.yaw(j*PI/2,()=>{
      for(let k=-1;k<=1;k++)a.box(.13,.75,.057*k,.058,.02,.022,gold);
    });
  }

  function turbine(b,light,a){
    base(b,'turbine');plinth(b,red,metal);
    b.box(0,.607,-.032,.668,.222,.497,rubber,.034);
    b.pipe([0,.977,-.378],[0,.977,.215],.357,vermilion,20);
    b.pipe([0,.977,-.414],[0,.977,-.331],.371,dark,20);
    b.pipe([0,.977,-.202],[0,.977,-.109],.366,ivory,20);
    b.pipe([0,.977,.183],[0,.977,.333],.396,steel,24);
    b.pipe([0,.977,.333],[0,.977,.345],.349,black,24);
    b.box(0,1.341,-.034,.244,.112,.384,dark,.014);
    for(let i=-2;i<=2;i++)b.box(0,1.401,-.034+i*.067,.155,.017,.03,metal);
    for(const s of signs){
      b.pipe([.339*s,.528,0],[.339*s,.903,0],.057,red,10);
      light.box(s*.296,.42,.409,.084,.058,.028,0xffaf46);
    }
    for(let j=0;j<11;j++)a.local(identity().makeRotationZ(TAU*j/11),()=>{
      a.box(.211,0,0,.233,.071,.048,ivory,.007,.47,.052,.22);
    });
    a.pipe([0,0,-.013],[0,0,.076],.121,vermilion,14);
    a.pipe([0,0,.077],[0,0,.104],.076,dark,12);
  }

  function shipyard(b,light,a){
    base(b,'shipyard');plinth(b,navy,metal);
    b.box(0,.52,0,.814,.074,.53,deep,.012);
    b.box(.036,.598,0,.666,.142,.313,red,.024);
    b.box(.018,.681,0,.733,.098,.366,navy,.023);
    b.box(.018,.739,0,.712,.046,.352,ivory,.012);
    b.box(-.183,.835,0,.172,.164,.277,ivory,.018);
    b.box(-.183,.863,0,.178,.066,.29,deep,.01);
    for(const s of signs){
      for(const x of signs)b.box(.32*x,.882,.333*s,.103,.871,.093,gold,.013);
      b.box(0,1.292,.333*s,.842,.149,.121,gold,.016);
      b.box(0,1.383,s*.333,.872,.052,.126,rubber,.01);
      light.box(s*.312,1.291,.397,.119,.065,.015,0xffee79);
    }
    stripes(b,0,1.292,.397,6,.066,.086);
    a.box(0,1.411,0,.224,.122,.807,vermilion,.019);
    a.box(0,1.484,.113,.201,.059,.442,ivory,.009);
    for (const z of signs)a.drum(0,1.218,.08*z,.015,.31,rubber,6);
    a.box(0,1.064,0,.239,.062,.216,dark,.011);
    a.box(0,.956,0,.217,.154,.171,turquoise,.01);
    for (let i=-2;i<=2;i++)a.box(.039*i,.956,.087,.009,.138,.02,deep);
  }

  // Both instruments share a brass dial and a folded two-colour needle. The
  // reference plane is the dial face, with one local unit per outer radius.
  const navTilt=.47, navBearing=.936, navPivot=[0,1.018,0], navRadius=.39;
  function dial(b,r,compact){
    const facets=compact?12:24;
    b.local(identity().makeScale(r,r,r),()=>{
      b.drum(0,-.19,0,.9,.26,compact?deep:turquoise,facets,1);
      b.drum(0,-.035,0,1,.15,gold,facets,.977);
      b.drum(0,.045,0,.86,.04,black,facets);
      b.drum(0,.069,0,.787,.018,navy,facets);
      const n=compact?8:16;
      for(let i=0;i<n;i++)b.yaw(i*TAU/n,()=>{
        const major=i%(n/4)===0;
        b.box(major ? .635 : .711,.089,0,major ? .267 : .105,.021,major ? .076 : .041,major?ivory:aqua);
      });
    });
  }
  function needle(b,r){
    b.local(identity().makeScale(r,r,r),()=>{
      for(const end of signs)b.yaw(end===1?0:PI,()=>{
        const tip=[.759,.12,0], left=[0,.12,-.242], right=[0,.12,.242], peak=[0,.25,0];
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute([
          ...tip,...left,...peak, ...tip,...peak,...right, ...tip,...right,...left
        ],3));
        g.computeVertexNormals();
        b.add(g,identity(),end===1?0xff3e29:ivory);
      });
      b.drum(0,.177,0,.139,.211,gold,10,.118);
      b.drum(0,.288,0,.066,.033,black,8);
    });
  }
  function compass(b,light,a){
    base(b,'compass');plinth(b,deep,ivory);
    // Two trunnions share the face's X axis. Leave all four belt seams clear.
    for(const s of signs){
      b.box(s*.376,.557,0,.147,.154,.556,navy,.018);
      b.beam([s*.392,.588,-.186],[s*.429,navPivot[1],0],.094,.116,deep,.011);
      b.beam([s*.392,.588,.186],[s*.429,navPivot[1],0],.094,.116,turquoise,.011);
      b.pipe([.345*s,navPivot[1],0],[.466*s,navPivot[1],0],.11,navy,12);
      b.pipe([.465*s,navPivot[1],0],[.488*s,navPivot[1],0],.077,gold,10);
      b.box(.489*s,navPivot[1],0,.002,.071,.024,dark,0,.47);
      b.box(.452*s,.553,0,.012,.082,.38,metal);
      for(let i=-1;i<=1;i++)b.box(.461*s,.553,i*.084,.01,.083,.033,rubber,0,.35);
    }
    b.drum(0,.565,0,.27,.151,navy);
    b.drum(0,.639,0,.239,.051,steel);
    b.drum(0,.712,0,.18,.132,rubber);
    // Front readout and rear cooling louvers.
    b.box(0,.57,.31,.587,.169,.169,deep,.02);
    b.box(-.072,.572,.396,.354,.11,.017,black,.006);
    for(let i=0;i<5;i++){
      light.box(-.201+i*.061,.571,.407,.04,.031+.012*i,.009,i===4?gold:aqua);
    }
    b.pipe([.189,.573,.383],[.189,.573,.431],.062,gold,10);
    b.box(0,.602,-.322,.571,.224,.152,navy,.027);
    for(let i=-2;i<=2;i++)b.box(.091*i,.602,-.402,.049,.146,.027,metal,0,.12);
    b.local(translation(...navPivot).multiply(identity().makeRotationX(navTilt)),()=>{
      b.drum(0,-.173,0,.184,.133,deep,16,.335);
      b.drum(0,-.128,0,.359,.038,dark,20);
      dial(b,navRadius,false);
    });
    needle(a,navRadius);
  }
  function navigatorItem(b){
    const radius=.182;
    b.local(translation(0,radius*.32,0),()=>{
      dial(b,radius,true);
      b.yaw(navBearing,()=>needle(b,radius));
      b.pipe([0,-.021,-.165],[0,-.021,-.216],.036,gold,8);
      b.box(0,-.021,-.217,.101,.052,.032,copper,.006);
    });
  }

  function port(b,light,a,exporting){
    const paint=exporting?vermilion:blue,shade=exporting?red:navy;
    base(b,exporting?'hub':'receiver');plinth(b,shade,steel);
    for(const s of signs){
      b.box(-.074,.694,.289*s,.546,.394,.121,paint,.024);
      b.box(-.074,.856,.289*s,.594,.09,.155,shade,.009);
      b.box(-.074,.698,.353*s,.429,.162,.023,ivory,.012);
      b.box(-.074,.698,.371*s,.288,.046,.02,shade);
      const d=exporting?1:-1;
      for(const up of signs){
        b.beam([-.074+.149*d,.698,.376*s],[-.074+.067*d,.698+.054*up,.376*s],.031,.022,shade);
      }
      light.box(-.287,.936,.269*s,.096,.063,.087,exporting?0xffcb46:0x89fff6,.008);
    }
    b.box(.277,.699,-.153,.176,.477,.268,ivory,.023);
    b.box(.277,.84,-.153,.181,.095,.281,deep,.009);
    b.box(.277,.954,-.153,.219,.068,.318,paint,.009);
    b.drum(-.061,.564,0,.17,.162,dark,12);
    b.drum(-.061,.721,0,.117,.302,ivory,12);
    b.drum(-.061,.857,0,.169,.096,shade,12);
    a.box(-.172,.034,0,.161,.201,.276,paint,.012);
    a.box(0,.251,0,.681,.09,.121,paint,.008);
    a.box(-.221,.125,0,.181,.082,.213,ivory);
    a.box(-.05,.156,0,.121,.315,.131,shade,.012);
    a.beam([-.041,.303,0],[.063,.529,0],.044,.042,ivory);
    a.pipe([.063,.529,0],[.292,.289,0],.015,dark,6);
    a.pipe([.063,.529,0],[-.264,.289,0],.015,dark,6);
    a.box(.196,.312,0,.227,.045,.125,ivory,.009);
    a.drum(.253,.114,0,.016,.213,dark,6);
    a.box(.253,.015,0,.148,.061,.154,black,.007);
    a.box(.253,-.079,0,.191,.133,.147,exporting?gold:turquoise,.011);
    for(let j=-1;j<=1;j++)a.box(.253+j*.047,-.079,.081,.019,.112,.018,exporting?copper:deep);
  }

  function copperOre(b){
    b.drum(0,.031,0,.159,.062,deep,8);
    for(let i=0;i<4;i++){
      const a=TAU*i/4;
      b.add(new T.DodecahedronGeometry(i===0?.108:.089),translation(.084*cos(a),.104+i*.012,.084*sin(a)),[turquoise,0x0a817b,0x68debd,0x95e7c8][i]);
    }
    b.add(new T.DodecahedronGeometry(.063),translation(.017,.213,.042),turquoise);
  }
  function sand(b){
    b.drum(0,.024,0,.159,.048,0xe6b67e,8);
    for(let i=0;i<5;i++)b.yaw(i*TAU/5,()=>b.drum(.098,.072,0,.069,.128,i%2?ivory:0xe9d6ac,6,.024));
    b.drum(0,.137,0,.108,.221,white,6,.018);
  }
  function oil(b){
    b.drum(0,.129,0,.117,.258,dark,12);
    for(let i=0;i<3;i++)b.drum(0,.016+i*.113,0,.124,.032,black,12);
    b.drum(0,.129,0,.128,.057,vermilion,12);
    b.drum(.052,.267,0,.029,.022,steel,8);
  }
  function copperBar(b){
    b.box(0,.053,0,.339,.106,.246,0xb9542a,.021);
    b.box(0,.119,0,.311,.088,.218,0xf48744,.021);
    b.box(0,.163,0,.052,.012,.207,0xffd29a);
  }
  function glass(b){
    for(let j=0;j<3;j++)b.box(0,.026+j*.048,0,.327,.052,.233,j===1?turquoise:aqua,.012);
    for(const s of signs)b.box(.084*s,.158,0,.031,.01,.218,white,0,0,.35);
  }
  function plastic(b){
    for (const s of signs)b.drum(.083*s,.096,0,.081,.192,ivory,10);
    b.box(0,.098,0,.327,.061,.176,vermilion,.011);
    for (const s of signs)b.drum(.083*s,.204,0,.052,.031,red,10);
  }
  function circuit(b){
    b.box(0,.034,0,.329,.068,.264,forest,.013);
    for(let j=-2;j<=2;j++)b.box(.053*j,.071,.011,.021,.014,.233,gold);
    b.box(-.045,.101,.018,.163,.062,.136,rubber,.01);
    b.box(.094,.096,-.025,.055,.049,.144,ivory);
  }
  function panel(b){
    b.box(0,.033,0,.364,.066,.256,steel,.009);
    for(let j=-1;j<=1;j++)for(const s of signs)b.box(.111*j,.082,.06*s,.098,.041,.104,j===0?blue:navy,.006);
  }
  function motorItem(b){
    b.box(0,.043,0,.277,.086,.181,dark,.008);
    b.pipe([0,.13,-.161],[0,.13,.103],.117,blue,12);
    for(let i=0;i<3;i++)b.pipe([0,.13,-.118+i*.071],[0,.13,-.095+i*.071],.128,navy,12);
    b.pipe([0,.13,.104],[0,.13,.132],.092,ivory,12);
    b.pipe([0,.13,.131],[0,.13,.185],.037,steel,8);
  }
  function cell(b){
    b.box(0,.102,0,.272,.204,.189,forest,.019);
    b.box(0,.113,0,.277,.088,.199,mint,.008);
    b.box(0,.208,0,.279,.045,.191,dark,.009);
    for(const s of signs)b.drum(.08*s,.24,0,.037,.029,s===1?red:steel,8);
  }
  function chip(b){
    b.box(0,.047,0,.237,.094,.231,black,.015);
    b.box(0,.102,0,.144,.041,.144,violet,.008);
    for(let i=0;i<4;i++)b.yaw(i*PI/2,()=>{
      for(let j=-1;j<=1;j++)b.box(.136,.044,.062*j,.061,.027,.026,gold);
    });
  }
  function engine(b){
    b.box(0,.027,0,.244,.054,.244,dark,.009);
    b.pipe([0,.158,-.17],[0,.158,.113],.136,vermilion,12);
    b.pipe([0,.158,.092],[0,.158,.152],.15,steel,12);
    b.pipe([0,.158,.151],[0,.158,.161],.113,rubber,12);
    for(let j=0;j<7;j++)b.local(translation(0,.158,.17).multiply(identity().makeRotationZ(TAU*j/7)),()=>{
      b.box(.066,0,0,.084,.025,.019,ivory,0,0,0,.19);
    });
    b.pipe([0,.158,.161],[0,.158,.196],.042,copper,10);
  }
  function vessel(b){
    b.box(0,.041,0,.37,.082,.181,red,.018);
    b.box(0,.081,0,.409,.056,.202,navy,.019);
    b.box(0,.115,0,.397,.027,.188,ivory,.009);
    b.box(-.106,.165,0,.112,.094,.136,ivory,.009);
    b.box(-.106,.18,0,.121,.033,.147,deep,.005);
    b.box(-.106,.217,0,.131,.023,.159,vermilion,.007);
    b.box(.009,.157,0,.091,.071,.139,turquoise,.005);
    b.box(.108,.157,0,.085,.071,.139,gold,.005);
  }

  // Seawater runs above the 0.19-high cargo seam. Port masks are local to
  // each body, so all four rotations share the same cached fittings.
  const cyan=0x0b96de, enamel=0x0a638f, ice=0xc4fbff;
  function impeller(a,r,n,paint){
    for(let k=0;k<n;k++)a.yaw(k*TAU/n,()=>{
      a.box(.56*r,0,0,.75*r,.089*r,.284*r,k===0?gold:paint,.008,.38,.24);
    });
    a.drum(0,.016,0,.25*r,.08,steel,12);
    a.drum(0,.062,0,.156*r,.02,rubber,6);
  }
  function pipe(b,light,a){
    b.box(0,.064,0,.624,.128,.624,dark,.036);
    b.box(0,.141,0,.569,.067,.569,metal,.025);
    for(const x of signs)for(const z of signs)b.drum(x*.218,.185,z*.218,.035,.03,steel,6);
    b.drum(0,.244,0,.18,.14,enamel,10,.136);
    b.drum(0,.369,0,.126,.194,navy,10);
    b.drum(0,.454,0,.15,.211,cyan,12);
    // Sight glass with a two-colour paddle wheel.
    b.drum(0,.557,0,.166,.052,steel,12);
    b.drum(0,.591,0,.135,.022,black,12);
    for(let i=0;i<4;i++)a.yaw(i*PI/2,()=>a.box(.066,0,0,.106,.022,.036,i%2?white:gold));
    a.drum(0,.005,0,.033,.042,metal,8);
  }
  function pump(b,light,a){
    base(b,'power');
    b.drum(0,.29,0,.385,.207,dark,16,.339);
    for(let k=0;k<4;k++)b.yaw(k*PI/2,()=>{
      b.box(.345,.409,.345,.097,.329,.097,navy,.014);
      b.box(.345,.545,.345,.112,.072,.112,enamel,.008);
    });
    b.drum(0,.446,0,.36,.239,enamel,16);
    b.drum(0,.599,0,.371,.093,ivory,16,.337);
    b.drum(0,.738,0,.261,.239,cyan,16);
    for(let i=0;i<12;i++)b.yaw(i*TAU/12,()=>{
      b.box(.264,.742,0,.039,.207,.043,enamel);
    });
    for(const s of signs){
      b.pipe([s*.336,.546,-.077],[s*.336,.803,-.077],.057,steel,10);
      b.pipe([s*.336,.803,-.077],[s*.247,.916,-.077],.057,ivory,10);
      b.drum(s*.336,.754,-.077,.066,.051,vermilion,10);
      b.box(0,.75,.279*s,.22,.151,.065,navy,.012);
      for(let k=-1;k<=1;k++)b.box(.06*k,.75,.316*s,.027,.08,.018,ice,0,0,0,-.45);
    }
    b.drum(0,.911,0,.345,.141,cyan,18,.395);
    b.drum(0,.984,0,.409,.06,ivory,18);
    b.drum(0,1.018,0,.354,.021,navy,18);
    b.ring(0,1.074,0,.369,.031,turquoise,18);
    for(let i=0;i<6;i++)b.yaw(i*TAU/6,()=>{
      b.box(.365,1.034,0,.077,.064,.071,dark,.009);
      b.drum(.367,1.101,0,.027,.026,steel,6);
    });
    impeller(a,.326,6,ice);
  }
  function steam(b,light,a){
    base(b,'hub');
    b.box(0,.438,0,.773,.231,.773,red,.041);
    b.box(0,.573,0,.831,.08,.816,dark,.02);
    const x=-.112,z=-.103;
    b.drum(x,.671,z,.312,.166,rubber,16,.345);
    // Cooling tower throat, banded flare and forced-draft fan.
    b.drum(x,.896,z,.346,.333,ivory,16,.246);
    b.drum(x,1.101,z,.246,.084,vermilion,16,.236);
    b.drum(x,1.206,z,.236,.128,ivory,16,.248);
    b.drum(x,1.347,z,.248,.155,vermilion,16,.292);
    b.drum(x,1.446,z,.292,.045,ivory,16,.314);
    b.drum(x,1.497,z,.33,.061,dark,16);
    b.drum(x,1.533,z,.273,.013,black,16);
    b.ring(x,1.548,z,.298,.023,steel,16);
    impeller(a,.251,7,metal);
    for(const u of [.253,.354]){
      b.pipe([u,.671,.15],[u,1.056,.15],.04,copper);
      b.pipe([u,1.056,.15],[u,1.056,-.288],.04,copper);
      b.pipe([u,1.056,-.288],[u,.611,-.288],.04,copper);
      b.drum(u,.713,-.288,.053,.077,steel,8);
    }
    b.box(.296,.744,-.108,.216,.302,.421,vermilion,.021);
    for(let i=-2;i<=2;i++)b.box(.407,.75,-.108+.065*i,.024,.18,.033,dark);
    b.box(.045,.78,.292,.673,.366,.217,vermilion,.022);
    b.box(-.085,.786,.406,.354,.249,.042,black,.015);
    for(let j=0;j<5;j++)b.box(-.212+.064*j,.787,.437,.027,.176,.022,red,0,0,0,-.12);
    b.box(.237,.823,.397,.213,.273,.071,navy,.012);
    b.beam([.271,.932,.44],[.186,.811,.44],.045,.017,gold);
    b.box(.234,.823,.44,.123,.043,.018,gold);
    b.beam([.279,.835,.44],[.203,.711,.44],.045,.017,gold);
  }
  function crystals(b){
    b.box(-.047,.16,-.041,.154,.164,.159,ice,.009,.13,.31,.27);
    b.box(.071,.133,.043,.132,.142,.125,white,.009,-.18,-.26,-.29);
    b.box(-.052,.119,.078,.104,.09,.099,aqua,.007,.07,.44,.07);
    b.box(.059,.115,-.091,.077,.08,.08,0xbcb8ff,.008,.24,.11,.14);
  }
  function salt(b){
    b.box(0,.037,0,.337,.074,.326,navy,.018);
    b.box(0,.07,0,.339,.039,.327,cyan,.012);
    crystals(b);
  }
  function crystal(b,light,a){
    base(b,'receiver');
    b.box(0,.445,0,.713,.251,.713,purple,.03);
    b.drum(0,.605,0,.394,.112,violet,16,.424);
    b.drum(0,.671,0,.435,.078,ivory,16);
    b.drum(0,.711,0,.345,.052,enamel,16);
    for(let j=0;j<4;j++)b.yaw(PI*.25+j*PI/2,()=>{
      b.drum(.414,.91,0,.046,.803,steel,8);
      for(const h of [.692,1.246])b.drum(.414,h,0,.066,.127,purple,8);
      b.drum(.414,1.317,0,.058,.061,gold,8);
      b.box(.342,1.243,0,.168,.067,.089,violet,.01);
    });
    b.drum(0,1.201,0,.283,.067,navy,12);
    b.drum(0,1.255,0,.333,.063,ivory,12);
    b.drum(0,1.335,0,.316,.112,violet,12,.198);
    b.drum(0,1.406,0,.203,.047,purple,12);
    b.drum(0,1.451,0,.147,.046,ice,10);
    // A rotating sample basket below a stationary condenser.
    a.drum(0,.761,0,.313,.046,turquoise,16);
    a.ring(0,.792,0,.306,.021,gold);
    a.local(translation(0,.669,0).multiply(identity().makeScale(1.53,1.65,1.53)),()=>crystals(a));
    for(let j=0;j<3;j++)a.yaw(j*TAU/3,()=>a.box(.29,.833,0,.045,.129,.079,enamel,.009));
  }

  function waterFittings(group,kind,water,dir){
    const line=kind==='pipe', outlet=kind==='crystal';
    let mask=0;
    for(const d of water?.ports||[])mask|=1<<((d+4-dir)%4);
    if(outlet)mask&=14; // Keep the crystal cargo exit clear.
    const online=!!water?.online;
    const key='water:'+mask+':'+online+':'+(line?'line':outlet?'outlet':'plant');
    if(!cache.has(key)){
      const fitting=new T.Group(),b=new Batch(),light=new Batch();
      const paint=online?cyan:metal,lit=online?0x45fff8:0xff6b30,y=.45;
      const bend=[3,6,12,9].indexOf(mask);
      if(line){
        light.drum(0,.582,0,.155,.021,lit,12);
        if(bend>=0){
          // Quarter circle through the two connected half-edges. Rigid
          // couplings meet the arc tangentially at its two endpoints.
          const r=.304;
          b.yaw(-bend*PI/2,()=>{
            const arc=new T.TorusGeometry(r,.096,8,8,PI/2);
            b.add(arc,translation(r,y,r).multiply(identity().makeRotationX(PI/2)).multiply(identity().makeRotationZ(PI)),paint);
          });
        }
      }else{
        for(let i=0;i<4;i++)light.yaw(-i*PI/2,()=>light.box(.348,.604,.351,.104,.086,.11,lit,.009));
      }
      for(let d=0;d<4;d++)b.yaw(-d*PI/2,()=>{
        const joined=!!(mask&(1<<d));
        if(!joined){
          if(outlet&&d===0)return;
          // Plug the unused process sockets and the far end of a stub.
          if(line&&mask&&mask!==(1<<((d+2)%4)))return;
          const x=line ? .175 : .398;
          b.pipe([x-.065,y,0],[x,y,0],.098,enamel,10);
          b.pipe([x,y,0],[x+.033,y,0],.111,steel,10);
          b.pipe([x+.033,y,0],[x+.056,y,0],.072,dark,6);
          return;
        }
        const start=line?(bend>=0 ? .301 : .068):.325;
        b.pipe([start,y,0],[.5,y,0],.095,paint,12);
        b.pipe([.448,y,0],[.487,y,0],.121,enamel,12);
        if(line)b.pipe([.291,y,0],[.326,y,0],.107,ivory,12);
        light.yaw(-d*PI/2,()=>light.pipe([.398,y,0],[.433,y,0],.103,lit,12));
      });
      fitting.add(b.mesh(false),light.mesh(true));
      cache.set(key,fitting);
    }
    for(const part of cache.get(key).children)group.add(part.clone());
  }


  // Each movable unit is in its own pivot space. One draw per rigid mesh.
  const machines = {pipe, pump, steam, crystal, miner, furnace, press, coil, assembler, hub, power, splitter,
    smelter, kiln, refinery, etcher, solar, motor:motorPlant, battery, lab, turbine, shipyard, compass,
    sender:(b,l,a)=>port(b,l,a,true), receiver:(b,l,a)=>port(b,l,a,false)};
  const goods = {salt, ore, ingot, gear, wire, core, copperOre, sand, oil, copper:copperBar,
    glass, plastic, circuit, panel, motor:motorItem, cell, chip, engine, vessel, navigator:navigatorItem};
  const pivots = {
    pipe:[0,.625,0], pump:[0,1.092,0], steam:[-.112,1.576,-.103],
    smelter:[0,1.136,0],kiln:[0,.81,0],refinery:[.131,.702,.398],
    solar:[0,1.042,0],motor:[0,.924,.298],turbine:[0,.977,.365],
    sender:[-.061,.935,0], receiver:[-.061,.935,0], compass:navPivot,
    furnace: [-.214,1,.20], coil: [-.038,0,0],
    hub: [.216,1.241,.207], power:[0,1.106,.199]
  };
  function create(table,kind) {
    if (!Object.prototype.hasOwnProperty.call(table,kind)) throw new RangeError('Unknown model: '+kind);
    const key=(table===machines?'machine:':'item:')+kind;
    if (!cache.has(key)) {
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
      cache.set(key,group);
    }
    return cache.get(key).clone();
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
      case 'pipe': part.rotation.y = t*2.9; break;
      case 'pump': part.rotation.y = -t*3.26; break;
      case 'steam': part.rotation.y = t*3.07; break;
      case 'crystal': part.rotation.y = -t*1.78; break;
      case 'smelter': part.rotation.y = -t*2.31; break;
      case 'kiln': part.rotation.x = t*1.42; break;
      case 'refinery': part.rotation.z = t*5.47; break;
      case 'etcher': part.position.x = .176*sin(t*3.88); break;
      case 'solar': part.rotation.x = .23+.311*sin(t*1.31); break;
      case 'motor': part.rotation.z = -t*3.76; break;
      case 'battery': part.position.y = 1.247+.042*cos(3.8*t); break;
      case 'lab': part.rotation.y = .785*(1+sin(t*2.48)); break;
      case 'turbine': part.rotation.z = t*3.31; break;
      case 'shipyard': part.position.x = .207+.098*sin(t*1.83); break;
      // Index one quarter-turn at a time in the tilted dial's plane.
      case 'compass': part.rotation.set(navTilt,navBearing+1.25*t-.24*sin(5*t),0); break;
      case 'sender': part.rotation.y = .67*sin(t*1.19); break;
      case 'receiver': part.rotation.y = PI-.67*sin(t*1.19); break;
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
    machine(type,water,dir=0) {
      const group=create(machines,type);
      if(type==='pipe'||type==='pump'||type==='steam'||type==='crystal')waterFittings(group,type,water,dir);
      return group;
    },
    item: kind => create(goods,kind),
    bake(draw, lit=false) { const batch = new Batch(); draw(batch); return batch.mesh(lit); },
    animate, dispose
  };
})(globalThis.THREE);
