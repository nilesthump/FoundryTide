// Foundry Tide • ambient harbour. Object transforms never feed back into production.
(function (T,Models) {
  'use strict';
  const PI = Math.PI, {sin,cos} = Math;
  const coal = 0x192b39, slate = 0x334c5e, rim = 0x728b96, ivory = 0xfff4de,
    white = 0xfffcf2, orange = 0xfb5727, red = 0xb63124, teal = 0x0a9e9f, gold = 0xffb523;
  const sides = [-1,1], assets = new Map();
  const water = -.42;
  const matrix = () => new T.Matrix4();
  function asset(id,draw) {
    if (!assets.has(id)) assets.set(id,draw());
    return assets.get(id).clone();
  }

  function tug() {
    return Models.bake(b=>{
      // Hexagonal stern, rounded bow and a dark rubber rubbing strake.
      const profile = [[-1,-.297],[-.897,-.422],[.524,-.422],[.803,-.341],
        [.956,-.187],[1.003,0],[.956,.187],[.803,.341],[.524,.422],[-.897,.422],[-1,.297]];
      function hull(y,h,scale,c) {
        const contour = new T.Shape(profile.map(([x,z])=>new T.Vector2(scale*x,-scale*z)));
        const body = new T.ExtrudeGeometry(contour,{depth:h,bevelThickness:.011,bevelSize:.009,bevelSegments:1});
        b.add(body,matrix().makeRotationX(-PI/2).setPosition(0,y,0),c);
      }
      hull(.01,.166,.924,red);
      hull(.155,.095,.977,orange);
      hull(.241,.08,1,coal);
      hull(.319,.034,.967,ivory);
      hull(.352,.015,.878,slate);

      // Enclosed wheelhouse with panes on all four sides.
      b.box(.192,.506,0,.718,.32,.547,ivory,.032);
      b.box(.197,.649,0,.72,.053,.565,orange,.009);
      b.box(.214,.773,0,.598,.223,.474,0x165161,.013);
      for (const side of sides) {
        for(let j=0;j<4;++j) b.box(-.076+j*.193,.771,.236*side,.028,.214,.031,ivory);
        for(let j=0;j<3;++j) {
          b.box(.215+side*.298,.772,-.221+j*.221,.03,.218,.029,ivory);
          b.box(.174+j*.127,.518,.274*side,.078,.087,.019,coal,.008);
        }
        b.box(.223,.844,.245*side,.501,.016,.015,0x74cbd2);
        b.box(-.032,.489,.277*side,.15,.25,.028,rim,.007);
        b.box(-.032,.53,.293*side,.094,.097,.012,slate);
        // Circular fenders secured to the gunwales.
        for(const x of [-.765,-.31,.324,.671]) {
          const z = (x>.6?.396:.431)*side;
          b.pipe([x,.269,z],[x,.372,z*.852],.013,rim,6);
          b.local(matrix().makeRotationX(PI/2).setPosition(x,.237,z),()=>{
            b.ring(0,0,0,.091,.033,coal,12);
            b.drum(0,0,0,.063,.033,slate,10);
          });
        }
        // Guard rails, red and green running lights.
        for(const x of [.565,.782]) b.pipe([x,.351,.308*side],[x,.513,.308*side],.012,ivory,6);
        b.pipe([.555,.51,.308*side],[.802,.51,.308*side],.013,ivory,6);
        b.pipe([.802,.51,.308*side],[.924,.51,0],.013,ivory,6);
        b.drum(.331,.965,.223*side,.034,.051,side===1?red:teal,8);
      }
      b.box(.216,.902,0,.724,.073,.612,orange,.019);
      b.box(.216,.942,0,.667,.028,.557,ivory,.012);
      b.drum(.163,.974,0,.069,.096,slate,10);
      b.drum(.163,1.137,0,.029,.324,ivory,8,.017);
      b.box(.163,1.16,0,.032,.033,.339,ivory);
      b.drum(.163,1.308,0,.037,.057,orange,8);
      b.box(.074,1.244,0,.167,.082,.016,teal);
      b.drum(.734,.413,0,.063,.09,coal,8);
      b.drum(.734,.465,0,.098,.028,gold,12);

      // Stack, stern winch and a flotation ring.
      b.drum(-.349,.598,-.046,.119,.486,orange,12,.101);
      b.drum(-.349,.752,-.046,.111,.063,ivory,12);
      b.drum(-.349,.841,-.046,.122,.096,coal,12);
      b.drum(-.349,.895,-.046,.085,.012,slate,12);
      b.box(-.687,.407,0,.391,.091,.459,rim,.022);
      b.pipe([-.681,.503,-.155],[-.681,.503,.155],.118,coal,12);
      for (const side of sides) b.pipe([-.681,.503,.143*side],[-.681,.503,.18*side],.145,gold,12);
      for(let j=-2;j<=2;j++) b.pipe([-.681,.503,j*.052-.016],[-.681,.503,j*.052+.016],.123,0xc6a06e,10);
      for(const side of sides) b.local(matrix().makeRotationX(PI/2).setPosition(-.318,.498,side*.265),()=>{
        b.ring(0,0,0,.112,.031,orange,16);
        for(let i=0;i<4;i++) b.yaw(i*PI/2,()=>b.box(.11,0,0,.067,.061,.039,ivory,.009));
      });
    });
  }

  function buoy(paint) {
    const g = new T.Group();
    g.add(Models.bake(b=>{
      b.drum(0,.082,0,.184,.164,coal,12,.22);
      b.drum(0,.159,0,.21,.067,paint,12,.175);
      b.drum(0,.192,0,.158,.037,ivory,12);
      b.drum(0,.224,0,.158,.054,paint,12,.123);
      for (let j=0;j<3;j++) b.yaw(j*PI*2/3,()=>b.pipe([.106,.242,0],[.046,.517,0],.018,paint,6));
      b.drum(0,.509,0,.084,.044,coal,10);
      b.drum(0,.606,0,.069,.033,paint,10,.032);
    }));
    g.add(Models.bake(b=>b.drum(0,.561,0,.053,.082,0xffe159,10),true));
    return g;
  }

  function gull() {
    const g = new T.Group();
    g.add(Models.bake(b=>{
      b.add(new T.IcosahedronGeometry(1,0),matrix().makeScale(.138,.045,.054),white);
      b.add(new T.IcosahedronGeometry(.044,0),matrix().makeTranslation(.098,.026,0),white);
      b.beam([.123,.023,0],[.185,.014,0],.023,.025,gold);
      for(const z of sides) b.add(new T.IcosahedronGeometry(.009,0),matrix().makeTranslation(.111,.04,.034*z),coal);
      for(const z of sides) b.beam([-.08,.002,0],[-.187,.031,z*.045],.021,.052,ivory);
    }));
    for (const side of sides) {
      const wing = Models.bake(b=>{
        b.beam([-.007,0,0],[.061,.042,.178*side],.092,.022,white,.007);
        b.beam([.047,.042,.161*side],[-.056,-.002,.326*side],.063,.016,0xe1eaed,.004);
        b.beam([-.052,-.002,.319*side],[-.104,-.02,.367*side],.039,.011,slate);
      });
      wing.position.z = side*.024;
      g.add(wing);
    }
    return g;
  }

  function build() {
    const coast = new T.Group();
    coast.name = 'harbour';
    function moor(o,name,x,z,yaw,radius) {
      o.name = name;
      o.userData.radius = radius;
      o.position.set(x,water-.062,z);
      o.rotation.order = 'YXZ';
      o.rotation.y = yaw;
      coast.add(o);
    }
    moor(asset('tug',tug),'tug',4.81,11.94,-1.994,1.1);
    moor(asset('red',()=>buoy(orange)),'buoy',5.11,8.39,0,.26);
    moor(asset('green',()=>buoy(teal)),'buoy',16.88,11.98,0,.26);
    moor(asset('red',()=>buoy(orange)),'buoy',9.44,16.84,0,.26);
    for (let i=0;i<3;i++) {
      const bird = asset('gull',gull);
      bird.name='gull';
      bird.userData.index=i;
      coast.add(bird);
    }
    animate(coast,0);
    return coast;
  }

  function animate(coast,t) {
    for (const o of coast.children) {
      if (o.userData.radius) {
        const phase = o.position.x*1.573+o.position.z+t*1.926;
        const roll = o.name==='tug' ? .035 : .119;
        o.position.y = water-.062+.022*sin(phase);
        o.rotation.x = roll*cos(phase*.718);
        o.rotation.z = roll*.551*sin(phase*.919);
        if (o.name==='buoy') o.children[1].visible = cos(phase*1.3)>-.61;
      } else {
        const i=o.userData.index;
        const a=t*.21+1.342-i*.156;
        const rx=6.312+(i===1?.581:-.218*i);
        const rz=4.874+(i===1?.449:-.243*i);
        o.position.set(11+rx*cos(a),2.207+.18*sin(a*3+i)+.065*i,11.5+rz*sin(a));
        o.rotation.order='YXZ';
        o.rotation.y=Math.atan2(-rz*cos(a),-rx*sin(a));
        o.rotation.x=-.117+.082*sin(a*4);
        const flap=.091+.54*sin(t*6.76+i*1.57)*Math.pow(.5+.5*sin(t*1.082+i),2);
        o.children[1].rotation.x=flap;
        o.children[2].rotation.x=-flap;
      }
    }
  }

  function dispose() {
    for(const base of assets.values()) base.traverse(o=>{if(o.isMesh) o.geometry.dispose();});
    assets.clear();
  }
  globalThis.Coast={build,animate,dispose};
})(globalThis.THREE,globalThis.Models);
