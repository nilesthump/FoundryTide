// Freight scheduling. Only the simulation clock has authority to settle or launch.
// All amounts are integer gold. Rules are per berth and never enabled on migration.
;(function(root){
'use strict'
const V=root.Voyages||(typeof require==='function'&&require('./voyages.js'))
const INTERVAL=20 // allow five seconds per port call, aligned to the factory clock
const empty=()=>V.ports.map(()=>0)
const stamp=s=>Math.floor(s.tick/INTERVAL)*INTERVAL
const next=s=>stamp(s)+INTERVAL
const init=()=>({rules:[null,null,null],trips:0,cost:0,gross:0,visits:empty(),log:[],active:null,last:null,best:trials.map(()=>0)})
const available=(s,id)=>s.stage>=V.ports[id].stage&&(id!==5||s.tech.includes('navigation'))
const trials=[
  ['灯塔值班',120,0,{0:1},1,80],
  ['红岩快线',150,2,{1:2},12,240],
  ['群岛邮路',240,3,{0:1,1:1,2:1},20,420],
  ['双城电网',270,3,{2:1,3:2},120,800],
  ['破冰远征',330,4,{3:1,4:2},320,1400],
  ['星图勘测',360,5,{4:1,5:2},600,2200],
  ['三海联运',300,7,{3:2,4:2,5:2},1500,3600],
  ['环岛接力',240,10,{0:1,1:1,2:1,3:1,4:1,5:1},1700,5500],
  ['深蓝船团',360,15,{1:2,2:2,3:2,4:3,5:3},6400,9500]
].map(([name,seconds,seals,need,profit,reward],id)=>({id,name,seconds,seals:Math.max(1,seals),need,profit,reward}))
const points=(t,seconds)=>!seconds?0:seconds<=t.seconds*.6?3:seconds<=t.seconds*.8?2:1
const stars=s=>trials.reduce((n,t)=>n+points(t,s.dispatch.best[t.id]),0)
const requirement=(s,t)=>{
  if(!t)return '无此赛程'
  if(V.seals(s.fleet)<t.seals)return '需要 '+t.seals+' 枚航印'
  const id=Object.keys(t.need).find(i=>!available(s,+i))
  return id?'需开放'+V.ports[id].name:''
}
const ok=message=>({ok:true,message}),no=message=>({ok:false,message})
const num=(n,max=1e12,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const fields=(x,list)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===list.length&&list.every(k=>Object.hasOwn(x,k))
const valid=(s,i,r)=>num(i,s.fleet.berths.length-1)&&V.seals(s.fleet)>0&&
 fields(r,['ports','batch','min','reserve','strategy'])&&Array.isArray(r.ports)&&r.ports.length>=1&&r.ports.length<=6&&
 r.ports.every(id=>num(id,5)&&available(s,id))&&new Set(r.ports).size===r.ports.length&&
 num(r.batch,V.capacity(s.fleet.berths[i]),1)&&num(r.min,99999)&&num(r.reserve,99999999)&&['rate','cycle','target'].includes(r.strategy)
function configure(s,ship,r){
  if(!valid(s,ship,r))return no('请先取得航印，再检查港口、批量与资金限制')
  if(s.fleet.orders.some(o=>o.ship===ship))return no('请先结算本次航行')
  s.dispatch.rules[ship]={...r,ports:[...r.ports]}
  return ok(V.names[ship]+' 已排班 · 每 5 秒检查一次')
}
function stop(s,i){
  if(!num(i,s.fleet.berths.length-1)||!s.dispatch.rules[i])return no('当前为手动模式')
  s.dispatch.rules[i]=null
  return ok('已停排'+(s.fleet.orders.some(o=>o.ship===i)?' · 在途货款需手动领取':''))
}
function begin(s,id){
  if(!num(id,trials.length-1))return no('无效赛程')
  const d=s.dispatch,t=trials[id]
  if(d.active)return no('已有赛程进行中')
  if(requirement(s,t))return no(requirement(s,t))
  d.active={id,start:next(s),visits:empty(),net:0}
  return ok(t.name+' · 下轮调度开始计时')
}
function abandon(s){
  if(!s.dispatch.active)return no('当前没有赛程')
  s.dispatch.active=null
  return ok('已退出赛程 · 保留调度与在途订单')
}
// Rank all feasible destinations. No borrowing, no sales below the floor,
// and an exact batch count so separate boats can protect scarce production.
function choose(s,items,i,r=s.dispatch.rules[i]){
  if(!r)return no('手动调度')
  if(s.fleet.orders.some(o=>o.ship===i))return no('等待返港')
  const d=s.dispatch,a=d.active,t=a&&trials[a.id]
  const list=[],blocked=[]
  for(const id of r.ports){
    const q=V.quote(s,items,i,id,r.batch,true)
    let reason=!q.ok?q.message:s.coins-q.cost<r.reserve?'需保留 '+r.reserve+' 金':q.net<r.min?'净利 '+q.net+'，低于 '+r.min:''
    if(reason){blocked.push({id,reason});continue}
    const first=r.strategy==='target'&&a&&a.visits[id]<(t.need[id]||0)
    const weight=r.strategy==='cycle'?-s.fleet.visits[id]:q.net/Math.ceil(q.seconds/5)
    list.push({q,weight,first:Number(!!first)})
  }
  list.sort((a,b)=>b.first-a.first||b.weight-a.weight||b.q.net-a.q.net||a.q.id-b.q.id)
  return {ok:!!list.length,q:list[0]?.q,blocked,message:list.length?'可发船':blocked[0]?.reason||'没有可用港口'}
}
function judge(s){
  const d=s.dispatch,a=d.active
  if(!a||a.start>s.tick)return
  const t=trials[a.id],elapsed=(s.tick-a.start)/4
  const won=a.net>=t.profit&&Object.entries(t.need).every(([id,n])=>a.visits[id]>=n)
  if(!won&&elapsed<t.seconds)return
  const old=d.best[t.id],reward=won?(points(t,elapsed)-Math.min(points(t,old),points(t,elapsed)))*t.reward:0
  if(won&&(!old||elapsed<old))d.best[t.id]=elapsed
  s.coins+=reward
  d.last={id:t.id,tick:s.tick,won,elapsed,reward}
  d.active=null
}
function run(s,items){
  const d=s.dispatch
  for(let i=0;i<3;i++){
    if(!d.rules[i])continue
    const o=s.fleet.orders.find(o=>o.ship===i)
    if(!o||!V.ready(s,o))continue
    const b=V.collect(s,items,i,true)
    if(!b.ok)throw Error('调度回款失败')
    d.trips++;d.visits[o.id]++;d.cost+=b.cost;d.gross+=b.gross
    d.log.unshift({tick:s.tick,ship:i,id:o.id,n:o.n,cost:b.cost,gross:b.gross})
    if(d.log.length>12)d.log.pop()
    if(d.active&&o.start>=d.active.start){d.active.visits[o.id]++;d.active.net+=b.net}
  }
  judge(s)
  // All receipts clear before any new dispatch. Reprice each subsequent berth.
  for(let i=0;i<3;i++){
    if(!d.rules[i]||s.fleet.orders.some(o=>o.ship===i))continue
    const {q}=choose(s,items,i)
    if(q&&!V.launch(s,items,q,true).ok)throw Error('调度发船失败')
  }
}
function validate(s,items,check){
  const d=s.dispatch
  const vector=(v,n)=>Array.isArray(v)&&v.length===n
  check(fields(d,Object.keys(init()))&&vector(d.rules,3)&&vector(d.visits,6)&&vector(d.best,trials.length))
  check(d.rules.every((r,i)=>r===null||valid(s,i,r)))
  for(const o of s.fleet.orders){
    const r=d.rules[o.ship]
    if(r)check(o.start%20===0&&!o.sub&&o.n===r.batch&&r.ports.includes(o.id)&&
      V.manifest(s,items,o).net>=r.min&&o.end>stamp(s))
  }
  check(num(d.trips)&&num(d.cost)&&num(d.gross)&&d.gross>=d.cost&&d.visits.every((n,i)=>num(n,s.fleet.visits[i])))
  check(d.visits.reduce((a,b)=>a+b,0)===d.trips&&Array.isArray(d.log)&&d.log.length===Math.min(12,d.trips))
  const used=empty()
  let costs=0,paid=0
  d.log.forEach((e,j)=>{
    check(fields(e,['tick','ship','id','n','cost','gross'])&&num(e.ship,s.fleet.berths.length-1)&&num(e.id,5)&&
      num(e.tick,s.tick,20)&&e.tick%20===0&&num(e.n,V.capacity(s.fleet.berths[e.ship]),1)&&num(e.cost)&&num(e.gross)&&e.gross>=e.cost)
    if(j)check(e.tick<d.log[j-1].tick||e.tick===d.log[j-1].tick&&e.ship<d.log[j-1].ship)
    const p=V.ports[e.id],purchase=Object.entries(p.cargo).reduce((a,[id,n])=>a+items[id].value*n*e.n,0)
    check(e.cost===purchase+p.fuel*Math.ceil((e.n+1)/2)&&e.gross<=Math.floor(purchase*2.06))
    costs+=e.cost;paid+=e.gross;used[e.id]++
  })
  check(used.every((n,i)=>n<=d.visits[i])&&costs<=d.cost&&paid<=d.gross)
  if(d.trips<=12)check(costs===d.cost&&paid===d.gross)
  else check(d.cost>costs&&d.gross-paid>=d.cost-costs&&d.gross<=d.cost*2.06)
  const shortest=id=>5*Math.ceil(V.ports[id].seconds*.7/5)
  const possible=(visits,elapsed)=>visits.every((n,i)=>n<=s.fleet.berths.length*Math.floor(elapsed/shortest(i)))&&
    visits.reduce((sum,n,i)=>sum+n*shortest(i),0)<=s.fleet.berths.length*elapsed
  const enough=t=>Object.entries(t.need).every(([id,n])=>d.visits[id]>=n)
  check(d.best.every((n,i)=>num(n,trials[i].seconds)&&n%5===0&&(!n||!requirement(s,trials[i])&&enough(trials[i])&&possible(empty().map((_,j)=>trials[i].need[j]||0),n))))
  const a=d.active
  if(a!==null){
    check(fields(a,['id','start','visits','net'])&&num(a.id,trials.length-1)&&!requirement(s,trials[a.id])&&num(a.start,next(s),20)&&
      ! (a.start%20)&&s.tick<a.start+4*trials[a.id].seconds&&vector(a.visits,6)&&a.visits.every((n,i)=>num(n,d.visits[i]))&&num(a.net,d.gross-d.cost))
    check(possible(a.visits,Math.max(0,(s.tick-a.start)/4)))
    const limit=a.visits.reduce((sum,n,id)=>sum+n*4*Object.entries(V.ports[id].cargo).reduce((v,[k,q])=>v+q*items[k].value,0)*1.06,0)
    check(a.net<=limit)
  }
  const b=d.last
  if(b!==null){
    check(fields(b,['id','tick','won','elapsed','reward'])&&num(b.id,trials.length-1)&&!requirement(s,trials[b.id])&&typeof b.won==='boolean')
    const t=trials[b.id]
    check(num(b.tick,s.tick)&&b.tick%20===0&&num(b.elapsed,t.seconds,5)&&b.elapsed%5===0&&num(b.reward,3*t.reward)&&b.reward%t.reward===0)
    check(b.won?d.best[b.id]>0&&d.best[b.id]<=b.elapsed&&b.reward<=t.reward*points(t,b.elapsed):b.elapsed===t.seconds&&!b.reward)
  }
}
root.Dispatch={init,configure,stop,choose,run,validate,begin,abandon,trials,requirement,points,stars,available,next,INTERVAL}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Dispatch
})(globalThis)
