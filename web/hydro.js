// Water is a reserved flow, not an item. Only totals and trial progress are saved.
;(function(root){
'use strict'
const utility=t=>t==='pipe'||t==='pump'||t==='steam'||t==='crystal'
const fixed=t=>t==='pipe'||t==='pump'||t==='steam'
const kw=m=>24*(m.level+1)
const init=()=>({burned:0,stage:0,active:null})
const missions=[
  ['盐田试车','让燃油电站和结晶塔同时运转。示范线可直接达标。',48,9,9,420],
  ['提高浓度','提升结晶塔的等级。先给水泵升级，可为后续扩建留出流量。',60,20,14,780],
  ['高压蒸汽','把电站升到二级。缺水时优先给电站供水，请检查结晶塔。',60,20,20,1160],
  ['复线晒盐','单塔产量有限。试着在干管旁加一座结晶塔，给它独立的出货仓。',60,34,20,1680],
  ['峰值联试','两座满级塔和一座满级电站一起试车。保证总供水至少 13，别让出货仓堵住。',60,56,28,2350],
  ['双炉海岸','再建一座有独立油源的电站。可以用另一组水泵分担负荷，所有水网合并计分。',90,82,70,4200]
].map(([title,desc,seconds,salt,burn,reward])=>({title,desc,seconds,salt,burn,reward}))

// Bidirectional fittings meet only on exposed faces. A tower reserves its
// export face for cargo. All other fittings form one undirected manifold.
function compile(cells,grid,D,side){
  const networks=[],cache={networks,firing:new Set(),thermal:0}
  const nodes=cells.filter(c=>utility(c.m.type)).sort((a,b)=>a.m.z-b.m.z||a.m.x-b.m.x)
  const open=(m,d)=>m.type!=='crystal'||m.dir!==d
  for(const root of nodes){
    if(root.water)continue
    const n={id:networks.length+1,supply:0,demand:0,used:0,members:[],pumps:0,plants:0,towers:0,starved:0}
    const queue=[root]
    root.water={network:n,ports:[],need:0,online:false}
    networks.push(n)
    for(let i=0;i<queue.length;i++){
      const c=queue[i],m=c.m
      n.members.push(m)
      if(m.type==='pump'){n.pumps++;n.supply+=2+4*m.level}
      if(m.type==='steam'){n.plants++;c.water.need=2+m.level}
      if(m.type==='crystal'){n.towers++;c.water.need=1+m.level}
      n.demand+=c.water.need
      for(let d=0;d<4;d++){
        const x=m.x+D[d][0],z=m.z+D[d][1]
        if(x<0||z<0||x>=side||z>=side||!open(m,d))continue
        const dst=grid.get(z*side+x)
        if(!dst||!utility(dst.m.type)||!open(dst.m,(d+2)%4))continue
        c.water.ports.push(d)
        if(!dst.water){
          dst.water={network:n,ports:[],need:0,online:false}
          queue.push(dst)
        }
      }
    }
  }
  // Allocate complete reservations in world order, never save/insertion order.
  for(const rank of [true,false])for(const c of nodes){
    if((c.m.type==='steam')!==rank)continue
    const w=c.water,n=w.network
    w.online=!!n.supply&&n.supply>=n.used+w.need
    if(w.online){
      n.used+=w.need
      if(rank&&c.m.buffer.oil)ignite(cache,c)
    }else if(w.need)n.starved++
  }
  return cache
}
function info(w){
  if(!w)return null
  const {id,supply,demand,used}=w.network
  return {id,supply,demand,used,need:w.need,online:w.online,ports:w.ports.slice()}
}
// Render and diagnostics frequently read power for every visible cell.
// Track transitions between empty and fuelled rather than scanning all plants.
function ignite(cache,c){
  if(!c.water.online||cache.firing.has(c))return
  cache.firing.add(c)
  cache.thermal+=kw(c.m)
}
// Fuel already in the chamber powers the next wall-clock tick, even on a
// stopped electric grid. Deliveries in that tick can only power the next one.
function fire(s,cache,wake){
  const sum=cache.thermal
  for(const c of cache.firing){
    const m=c.m
    if(++m.age===c.cycle){
      if(--m.buffer.oil===0){
        cache.firing.delete(c)
        cache.thermal-=kw(m)
      }
      m.age=0
      s.hydro.burned++
      wake(cache,c)
    }
    m.progress=m.age/c.cycle
  }
  return sum
}
function view(s,cache){
  const {stage,burned,active:a}=s.hydro,mission=missions[stage]||null
  const active=a&&{seconds:Math.ceil((a.end-s.tick)/4),salt:s.totals.salt-a.salt,burn:burned-a.burn}
  if(a&&a.finish){
    active.seconds=Math.ceil((a.end-a.finish.tick)/4)
    active.salt=a.finish.salt
    active.burn=a.finish.burn
  }
  return {total:missions.length,networks:cache.networks.map(n=>({...n,members:n.members.slice()})),kw:cache.thermal,burned,
    salt:s.totals.salt,stage,mission:mission&&{...mission},active,ready:!!a?.finish,done:!mission}
}
function start(s){
  const h=s.hydro,m=missions[h.stage]
  if(!s.tech.includes('hydro'))return {ok:false,message:'请先研究海水热电'}
  if(!m||h.active)return {ok:false,message:m?'已有试车任务':'全部试车已完成'}
  h.active={end:s.tick+4*m.seconds,salt:s.totals.salt,burn:h.burned,finish:null}
  return {ok:true,message:'试车开始 · '+m.title}
}
function watch(s){
  const h=s.hydro,a=h.active,m=missions[h.stage]
  if(!a||a.finish)return
  const salt=s.totals.salt-a.salt,burn=h.burned-a.burn
  if(salt>=m.salt&&burn>=m.burn)a.finish={tick:s.tick,salt,burn}
  else if(s.tick>=a.end)h.active=null
}
function claim(s){
  const h=s.hydro
  if(!h.active?.finish)return {ok:false,message:'试车未达标'}
  const {reward}=missions[h.stage++]
  s.coins+=reward
  h.active=null
  return {ok:true,message:'试车达标，获得 '+reward+' 金币'}
}
function validate(s,check,exact,numeric){
  const h=s.hydro
  check(exact(h,['stage','burned','active'])&&numeric(h.burned)&&numeric(h.stage)&&h.stage<=missions.length)
  if(!s.tech.includes('hydro'))check(!s.totals.salt&&!h.stage&&!h.burned&&!h.active)
  let salt=0,burn=0
  for(let i=0;i<h.stage;i++){salt+=missions[i].salt;burn+=missions[i].burn}
  check(s.totals.salt>=salt&&h.burned>=burn)
  const a=h.active,m=missions[h.stage]
  if(a===null)return
  check(m&&exact(a,['end','salt','burn','finish'])&&numeric(a.end)&&numeric(a.salt)&&numeric(a.burn))
  const from=a.end-4*m.seconds
  check(from>=0&&from<=s.tick&&a.salt>=salt&&a.salt<=s.totals.salt&&a.burn>=burn&&a.burn<=h.burned)
  const f=a.finish
  if(f===null)check(s.tick<a.end&&(s.totals.salt-a.salt<m.salt||h.burned-a.burn<m.burn))
  else check(exact(f,['tick','salt','burn'])&&numeric(f.tick)&&f.tick>from&&f.tick<=s.tick&&f.tick<=a.end&&
    numeric(f.salt)&&f.salt>=m.salt&&f.salt<=s.totals.salt-a.salt&&numeric(f.burn)&&f.burn>=m.burn&&f.burn<=h.burned-a.burn)
}
root.FTHydro={utility,fixed,kw,init,compile,info,ignite,fire,view,start,claim,watch,validate}
if(typeof module!=='undefined'&&module.exports)module.exports=root.FTHydro
})(globalThis)
