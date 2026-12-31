// Orthographic sea for the software renderer. All 2D paths are in world units.
(function () {
  'use strict';
  let shelf, waves;
  const {PI, sin, cos, min, max, abs} = Math;
  function texture(ctx, width) {
    const c = ctx.canvas.ownerDocument
      ? ctx.canvas.ownerDocument.createElement('canvas')
      : new OffscreenCanvas(width,width);
    c.width=c.height=width;
    return c;
  }
  function init(ctx) {
    // Cache the distance bands around the original pier. Outer corners are circular.
    shelf=texture(ctx,840);
    const b=shelf.getContext('2d',{willReadFrequently:true});
    b.setTransform(40,0,0,40,420,420);
    b.fillStyle='#085c8a'; b.fillRect(-11,-11,22,22);
    for(let i=0;i<=75;i++) {
      const f=i/75, r=5.25*(1-f)+.001;
      b.fillStyle='rgb('+Math.round(8+19*f)+','+Math.round(92+94*f)+','+Math.round(138+57*f)+')';
      b.beginPath();
      b.moveTo(-4.5,-4-r);
      b.arcTo(4.5+r,-4-r,4.5+r,4,r);
      b.arcTo(4.5+r,4+r,-4.5,4+r,r);
      b.arcTo(-4.5-r,4+r,-4.5-r,-4,r);
      b.arcTo(-4.5-r,-4-r,4.5,-4-r,r);
      b.fill();
    }
    // Seamless shallow ripples made from two families of elongated lobes.
    waves=texture(ctx,512);
    const p=waves.getContext('2d',{willReadFrequently:true});
    p.setTransform(64,0,0,64,0,0);
    let seed=307;
    function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
    for(let i=0;i<59;i++){
      const x=random()*8,z=random()*8,r=.4+random()*.76;
      const angle=-.22+random()*.25;
      p.fillStyle=i%2?'rgba(0,36,76,.060)':'rgba(192,255,247,.062)';
      for(let dx=-8;dx<=8;dx+=8)for(let dz=-8;dz<=8;dz+=8){
        const u=x+dx,v=z+dz;
        if(u<-1.3||v<-1.3||u>9.3||v>9.3)continue;
        for(const scale of [1,.69,.34]) {
          p.beginPath();p.ellipse(u,v,r*scale,r*.38*scale,angle,0,PI*2);p.fill();
        }
      }
    }
  }
  function foam(ctx,t) {
    ctx.beginPath();
    for(let side=0;side<4;side++) {
      const a=side*PI/2, vx=cos(a), vz=sin(a);
      const w=side%2?4:4.5,h=side%2?4.5:4;
      for(let i=0;i<=36;i++){
        const s=w*(2*i/36-1), x=11+vx*s+vz*h,z=11.5+vz*s-vx*h;
        const r=.22+.054*sin(3.2*z+1.3*x+t*2)+.036*sin(4*x-z+t*1.5);
        ctx.lineTo(x+vz*r,z-vx*r);
        if(i===36) for(let k=1;k<=6;k++) {
          const b=a+k*PI/12;
          ctx.lineTo(x+sin(b)*r,z-cos(b)*r);
        }
      }
    }
    ctx.closePath();ctx.lineJoin='round';
    ctx.lineWidth=.115;ctx.strokeStyle='rgba(141,248,241,.26)';ctx.stroke();
    ctx.lineWidth=.052;ctx.strokeStyle='rgba(164,255,241,.50)';ctx.stroke();
  }
  globalThis.paintSea=function(ctx,w,h,clock,project) {
    if(!shelf)init(ctx);
    const o=project(0,0,-.42), x=project(1,0,-.42), z=project(0,1,-.42);
    const a=x.x-o.x,b=x.y-o.y,c=z.x-o.x,d=z.y-o.y,det=a*d-b*c,t=clock*.54;
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#085c8a';ctx.fillRect(0,0,w,h);
    if(abs(det)<.00001){ctx.restore();return}
    ctx.setTransform(a,b,c,d,o.x,o.y);
    for(const r of FT.regions)ctx.drawImage(shelf,r.x-10.5,r.z-10,21,21);
    const ux=w*.5-o.x,uy=h*.5-o.y;
    const cx=(ux*d-uy*c)/det,cz=(uy*a-ux*b)/det;
    const dx=(w*abs(d)+h*abs(c))*.5/abs(det), dz=(h*abs(a)+w*abs(b))*.5/abs(det);
    const left=cx-dx,right=cx+dx,top=cz-dz,bottom=cz+dz;
    const driftX=.22*sin(t*.93),driftZ=(-t*.47)%8;
    for(let i=Math.floor((left-driftX)/8)*8+driftX;i<right;i+=8) {
      for(let j=Math.floor((top-driftZ)/8)*8+driftZ;j<bottom;j+=8)ctx.drawImage(waves,i,j,8,8);
    }
    for(const r of FT.regions){
      if(r.x<left-6||r.x>right+6||r.z<top-6||r.z>bottom+6)continue
      ctx.save();ctx.translate(r.x-11,r.z-11);foam(ctx,t);ctx.restore()
    }
    // Group all whitecaps into three paths. Thin distant glints are sampled more sparsely.
    const step=max(1,Math.ceil(Math.sqrt(dx*dz/136)));
    const paths=[new Path2D(),new Path2D(),new Path2D()];
    for(let i=Math.floor(left/step)-1;i<=right/step;i++)for(let j=Math.floor(top*2.5/step)-1;j<=bottom*2.5/step;j++){
      const n=sin(i*41.7+j*289.1)*43758.54, u=n-Math.floor(n);
      const f=sin(53*u+t*2.2);
      if(f<.18) continue;
      const px=(i+.12+.76*u)*step,pz=(j+.52-.24*sin(u*51+t*1.5)-.15*sin(px*1.4+t))*step*.4;
      const len=(.04+.12*f)*step;
      const path=paths[f>.90?2:f>.63?1:0];
      path.moveTo(px-len,pz);path.lineTo(px+len,pz);
    }
    ctx.lineWidth=min(.09,.022*step);ctx.lineCap='round';
    for(let i=0;i<3;i++){
      ctx.strokeStyle=['rgba(197,255,255,.11)','rgba(197,255,255,.38)','rgba(197,255,255,.75)'][i];
      ctx.stroke(paths[i]);
    }
    ctx.restore();
  };
})();
