// Read-only snapshots of local conveyor edges and paired sea lanes.
;(function(F){
'use strict'
const id=m=>m.z*F.SIDE+m.x
const transit=new Set(['belt','splitter','receiver','sender'])
const port=m=>m.type==='receiver'||m.type==='sender'
const names=keys=>keys.map(k=>F.items[k].name).join('、')

function network(s){
  const graph=new Map(),work=[]
  for(const m of s.machines){
    const v={m,key:id(m),up:[],down:[],goods:new Set(),channelMate:null}
    const item=F.output(m)
    if(item){v.goods.add(item);work.push([v,item])}
    graph.set(v.key,v)
  }
  function edge(a,b){a.down.push(b);b.up.push(a)}
  for(const v of graph.values()){
    const {x,z}=v.m
    for(const d of F.ports(s,v.m).outputs){
      const [dx,dz]=F.D[d],to=F.get(s,x+dx,z+dz)
      if(to)edge(v,graph.get(id(to)))
    }
  }
  for(const pair of F.routes(s))if(pair.sender&&pair.receiver){
    const a=graph.get(id(pair.sender)),b=graph.get(id(pair.receiver))
    edge(a,b);a.channelMate=b;b.channelMate=a
  }
  // Reachability means an installed source exists, not that it has enough stock.
  // A relay forwards each possible cargo once even in a ring or a merged line.
  for(let i=0;i<work.length;i++){
    const [v,item]=work[i]
    for(const to of v.down)if(transit.has(to.m.type)&&!to.goods.has(item)){
      to.goods.add(item);work.push([to,item])
    }
  }
  return graph
}

// A second visit can be a diamond. Only a back edge into an active DFS path
// closes a loop. Iteration also keeps a map-wide conveyor off the JS call stack.
function loops(start,next){
  const active=new Set([start]),done=new Set(),ends=new Set()
  const todo=[{node:start,index:0}]
  while(todo.length){
    const top=todo[todo.length-1],v=top.node,other=next(v)[top.index++]
    if(!other){active.delete(v);done.add(v);todo.pop();continue}
    if(active.has(other)){ends.add(v);continue}
    if(done.has(other))continue
    active.add(other);todo.push({node:other,index:0})
  }
  return ends
}

function snapshot(s,v,depth,parent,cycle){
  const m=v.m,t=m.type,recipe=F.types[t].recipe,status=F.status(s,m)
  const warnings=[],inputs=[],feed=new Set(),reject=[]
  for(const n of v.up)for(const k of n.goods){
    // A splitter skips a direct incompatible input if another exit takes
    // this cargo. An intermediate belt, in contrast, accepts every item.
    if(n.m.type==='splitter'&&!recipe[k]&&n.down.some(other=>{
      const type=other.m.type
      return other!==v&&(transit.has(type)||type==='hub'||F.types[type].recipe[k])
    }))continue
    feed.add(k)
  }
  for(const [item,need] of Object.entries(recipe)){
    inputs.push({item,need,stock:m.buffer[item],routed:feed.has(item)})
  }
  if(port(m)&&!v.channelMate)warnings.push(m.channel?'频道 #'+m.channel+' 缺少'+(t==='sender'?'接收港':'发运港'):'未设置航线频道')
  if(!v.up.length&&!['miner','power','receiver','pump','pipe','crystal'].includes(t))warnings.push('未接入上游')
  if(!v.down.length&&!['hub','power','sender','pump','pipe','steam'].includes(t))warnings.push('出口未连接')
  const water=F.water(s,m)
  if(water&&!water.online)warnings.push(water.supply?'水量不足 · 加泵或升级':'水路未接海水泵')
  const missing=inputs.filter(a=>!a.routed).map(a=>a.item)
  if(missing.length)warnings.push('无供料路线 · '+names(missing))
  if(inputs.length){
    for(const k of feed)if(!recipe[k])reject.push(k)
    if(reject.length)warnings.push('混入不兼容物料 · '+names(reject))
  }
  if(status==='下游配方不匹配')warnings.push(status)
  if(cycle)warnings.push('环路回接点')
  const pressure=['对岸满载','下游堵塞'].includes(status)
  if(pressure)warnings.push(status)
  return {key:v.key,x:m.x,z:m.z,type:t,level:m.level,channel:m.channel,partner:v.channelMate?.key??null,
    depth,parent,cycle,pressure,item:m.item,status,inputs,product:F.output(m),goods:[...v.goods],
    missing,reject,warnings}
}

function scan(s,at,direction='up',branch=null){
  if(!at||!F.get(s,at.x,at.z))return null
  const graph=network(s),start=graph.get(id(at)),dir=direction==='down'?'down':'up'
  const legs=start[dir],chosen=legs.find(n=>n.key===branch)
  const heads=chosen?[chosen]:legs
  const next=v=>v===start?heads:v[dir]
  const loopEnds=loops(start,next),seen=new Set([start]),lanes=new Set()
  const nodes=[],queue=[{v:start,depth:0,parent:null}]
  for(let i=0;i<queue.length;i++){
    const {v,depth,parent}=queue[i]
    const row=snapshot(s,v,depth,parent,loopEnds.has(v))
    nodes.push(row)
    for(const n of next(v)){
      if(v.channelMate===n)lanes.add(v.m.channel)
      if(seen.has(n))continue
      seen.add(n);queue.push({v:n,depth:depth+1,parent:v.key})
    }
  }
  return {nodes,root:nodes[0],direction:dir,branch:chosen?.key??null,
    branches:legs.map(v=>({key:v.key,type:v.m.type,x:v.m.x,z:v.m.z,goods:[...v.goods]})),
    lanes:lanes.size,cycles:loopEnds.size,issues:nodes.filter(n=>n.warnings.length),
    power:F.power(s),paused:s.paused,tick:s.tick}
}

function path(report,key){
  const rows=new Map(report.nodes.map(n=>[n.key,n]))
  let row=rows.get(key)
  const route=[]
  while(row){route.push(row);row=rows.get(row.parent)}
  return route.reverse()
}
globalThis.Diagnose={scan,path,network,isRelay:m=>transit.has(m.type)}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.Diagnose
})(globalThis.FT||(typeof require==='function'&&require('./sim.js')))
