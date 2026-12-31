// Batch construction uses the editor's permissions, prices and connection rules.
(function(F){
'use strict'
const D=F.D,N=F.SIDE
function key(x,z){return x+N*z}
const point=p=>Number.isSafeInteger(p?.x)&&Number.isSafeInteger(p?.z)
const valid=(x,z)=>Number.isInteger(x)&&Number.isInteger(z)&&x>=0&&z>=0&&x<N&&z<N
const facing=n=>Number.isInteger(n)&&n>=0&&n<4
const extent=n=>Number.isInteger(n)&&n>0&&n<=32

function copy(s,a,b){
  if(!point(a)||!point(b))return {ok:false,message:'选区坐标无效'}
  const x=Math.max(0,Math.min(a.x,b.x)),z=Math.max(0,Math.min(a.z,b.z))
  const w=Math.min(N-1,Math.max(a.x,b.x))-x+1,h=Math.min(N-1,Math.max(a.z,b.z))-z+1
  if(w<1||h<1)return {ok:false,message:'选区超出海域'}
  if(!extent(w)||!extent(h))return {ok:false,message:'单张蓝图上限 32 × 32 格'}
  const tiles=s.machines.filter(m=>m.x>=x&&m.x<x+w&&m.z>=z&&m.z<z+h)
    .map(m=>({type:m.type,x:m.x-x,z:m.z-z,dir:m.dir}))
  if(!tiles.length)return {ok:false,message:'选区没有设备'}
  return {ok:true,w,h,tiles}
}

function layout(plan,pos,turn=0){
  if(!point(pos)||!Number.isSafeInteger(turn)||!extent(plan?.w)||!extent(plan?.h)||
      !Array.isArray(plan.tiles)||plan.tiles.length>plan.w*plan.h)return []
  turn=(turn%4+4)%4
  const tiles=[]
  for(const m of plan.tiles){
    if(!point(m)||m.x<0||m.z<0||m.x>=plan.w||m.z>=plan.h||!facing(m.dir)||
        typeof m.type!=='string'||!Object.prototype.hasOwnProperty.call(F.types,m.type))return []
    let {x,z}=m, {w,h}=plan
    for(let t=0;t<turn;t++){[x,z]=[h-1-z,x];[w,h]=[h,w]}
    tiles.push({x:x+pos.x,z:z+pos.z,type:m.type,dir:(m.dir+turn)%4})
  }
  return tiles
}

// The preview is synchronous. Reuse one small queue and one direction per tile
// instead of allocating a graph of up to 16,384 node objects for each tap.
const queue=new Uint16Array(N*N), incoming=new Int8Array(N*N)
const offset=D.map(([dx,dz])=>dx+dz*N)
function connect(s,start,end,dir=0){
  if(!point(start)||!point(end)||!valid(start.x,start.z)||!valid(end.x,end.z)||!facing(dir))return []
  const from=F.get(s,start.x,start.z),to=F.get(s,end.x,end.z)
  if(from&&(from===to||['hub','power','sender'].includes(from.type)))return []
  if(to?['miner','receiver','power'].includes(to.type):F.resource(end.x,end.z))return []
  const dest=key(end.x,end.z)
  // d is the direction of travel into the destination. An empty end cell
  // becomes a belt with the requested facing and cannot accept from its front.
  function accepts(d){
    if(!to)return (d+2)%4!==dir
    if(to.type==='splitter')return d===to.dir
    return to.type==='sender'||to.type==='hub'||(d+2)%4!==to.dir
  }
  let length=0
  incoming.fill(-1)
  function enqueue(x,z,d,first=false){
    if(!valid(x,z))return
    const k=key(x,z)
    if(incoming[k]!==-1)return
    if(k===dest){
      if(d!==undefined&&!accepts(d))return
    }else if(F.get(s,x,z)||F.resource(x,z))return
    incoming[k]=first?4:d
    queue[length++]=k
  }
  if(!from)enqueue(start.x,start.z,undefined,true)
  else{
    // Directly adjacent machines require no new construction.
    const dirs=from.type==='splitter'?[from.dir,(from.dir+1)%4,(from.dir+3)%4]:[from.dir]
    for(const d of dirs)enqueue(start.x+D[d][0],start.z+D[d][1],d,true)
  }
  for(let i=0;i<length;i++){
    const k=queue[i]
    if(k===dest){
      const tiles=[]
      let cur=k,facing=dir
      while(true){
        if(cur!==dest||!to)tiles.push({x:cur%N,z:Math.floor(cur/N),type:'belt',dir:facing})
        if(incoming[cur]===4)break
        facing=incoming[cur]
        cur-=offset[facing]
      }
      return tiles.reverse()
    }
    const x=k%N,z=Math.floor(k/N)
    for(let d=0;d<4;d++)enqueue(x+D[d][0],z+D[d][1],d)
  }
  return []
}

function quote(s,tiles){
  const fail=message=>({ok:false,message})
  if(!Array.isArray(tiles)||!tiles.length)return fail('没有可建造的路径')
  const seen=new Set()
  let cost=0
  for(const m of tiles){
    if(!point(m))return fail('蓝图坐标无效')
    const check=F.canPlace(s,m.x,m.z,m.type,m.dir)
    if(!check.ok)return fail('('+m.x+', '+m.z+') '+check.message)
    const k=key(m.x,m.z)
    if(seen.has(k))return fail('蓝图内有重叠地块')
    seen.add(k);cost+=F.types[m.type].cost
  }
  return s.coins<cost?fail('资金不足，还差 '+(cost-s.coins)):{ok:true,cost,count:tiles.length}
}

function apply(s,tiles){
  const q=quote(s,tiles)
  if(!q.ok)return q
  // Recheck the current factory at confirmation and install into a private
  // snapshot. Even failures after partial installation leave the original intact.
  const next=F.decode(F.encode(s,0),0).state
  for(const m of tiles){
    const result=F.place(next,m.x,m.z,m.type,m.dir)
    if(!result.ok)return result
  }
  return {...q,state:next,message:'建成 '+q.count+' 台设备 · 花费 '+q.cost}
}
globalThis.Plans={copy,layout,connect,quote,apply}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.Plans
})(globalThis.FT||(typeof require==='function'&&require('./sim.js')))
