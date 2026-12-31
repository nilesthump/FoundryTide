// A dock buys back some already sold production at its base price. The
// finite export ledger is independent of factory deliveries and research.
;(function(root){
'use strict'
const ports=[
  {name:'灯塔湾',stage:0,seconds:18,cargo:{ore:8},fuel:1,origin:0,x:115,y:201,tag:'补给锚地'},
  {name:'红岩船台',stage:2,seconds:30,cargo:{gear:4,ingot:4},fuel:10,origin:4,x:98,y:71,tag:'机械维修'},
  {name:'云帆港',stage:13,seconds:48,cargo:{circuit:6,copper:4},fuel:32,origin:5,x:267,y:55,tag:'通讯站'},
  {name:'镜海浮城',stage:23,seconds:62,cargo:{engine:4,cell:5},fuel:93,origin:10,x:447,y:83,tag:'海上电厂'},
  {name:'鲸脊峡',stage:25,seconds:83,cargo:{vessel:2,chip:6},fuel:205,origin:11,x:446,y:221,tag:'破冰船队'},
  {name:'极光群岛',stage:36,seconds:108,cargo:{navigator:5,vessel:2,engine:4},fuel:315,origin:11,x:269,y:261,tag:'远洋测绘'}
]
const names=['白鹭号','海燕号','信天翁号']
const plans=[{gear:6,wire:6},{vessel:4,navigator:6},{gear:4,ingot:12},{engine:4,navigator:3}]
const SLOT=360, rates=[128,148,181,157,116,105,140,170]
const no=message=>({ok:false,message})
const ok=message=>({ok:true,message})
const keys=(obj,list)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===list.length&&list.every(k=>Object.hasOwn(obj,k))
const num=(v,min=0,max=1e12)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const empty=()=>ports.map(()=>0)
function init(){return {berths:[1],spent:{},orders:[],visits:empty(),last:ports.map(()=>-1),pressure:empty(),profit:0}}
const trips=f=>f.visits.reduce((a,b)=>a+b,0)
const seals=f=>f.visits.reduce((a,b)=>a+Number(b>=1)+Number(b>=3)+Number(b>=8),0)
const cargo=(id,n)=>Object.fromEntries(Object.entries(ports[id].cargo).map(([k,q])=>[k,n*q]))
const slot=tick=>Math.floor(tick/SLOT)
function demand(f,id,time){
  const elapsed=Math.max(0,slot(time)-slot(f.last[id]))
  return Math.max(0,f.pressure[id]-elapsed)
}
function rate(tick,id,penalty){return rates[(slot(tick)+3*id+Math.floor(slot(tick)/8))%rates.length]+5*id-8*penalty}
function price(s,id,shift=0){
  const at=s.tick+SLOT*shift
  return rate(at,id,demand(s.fleet,id,at))
}
const capacity=l=>[0,1,2,4][l]
const duration=(id,l)=>Math.ceil(ports[id].seconds*[0,1,.85,.7][l])
const ready=(s,o)=>s.tick>o.end||s.tick===o.end&&s.micros>=o.sub
const left=(s,o)=>Math.max(0,Math.ceil(((o.end-s.tick)*250000+o.sub-s.micros)/1e6))
const stock=(s,k)=>s.totals[k]-(s.fleet.spent[k]||0)
function costs(items,id,n,pct){
  const purchase=Object.entries(cargo(id,n)).reduce((a,[k,q])=>a+items[k].value*q,0)
  const fuel=ports[id].fuel*Math.ceil((n+1)/2)
  const cost=purchase+fuel
  const gross=Math.floor(purchase*pct/100)
  return {purchase,fuel,cost,gross,net:gross-cost}
}
function stats(s){return {trips:trips(s.fleet),seals:seals(s.fleet),profit:s.fleet.profit,refresh:Math.ceil((SLOT-s.tick%SLOT)/4)}}
function checkStock(s,items,need,cost){
  const missing=Object.entries(need).filter(([k,q])=>stock(s,k)<q).map(([k,q])=>items[k].name+' × '+(q-stock(s,k)))
  if(missing.length)return no('还缺 '+missing.join('、'))
  if(s.coins<cost)return no('资金还差 '+(cost-s.coins))
  return ok('可出航')
}
function purchaseStock(s,need,cost){
  for(const [k,q] of Object.entries(need))s.fleet.spent[k]=(s.fleet.spent[k]||0)+q
  s.coins-=cost
}
function quote(s,items,ship,id,n,automatic=false){
  const f=s.fleet
  if(!num(ship,0,f.berths.length-1)||!num(id,0,ports.length-1)||!num(n,1,capacity(f.berths[ship])))return no('船只或装载量无效')
  const p=ports[id],l=f.berths[ship],pct=price(s,id)
  const need=cargo(id,n),bill=costs(items,id,n,pct)
  const status=!automatic&&s.dispatch?.rules[ship]?no('该船已排班'):f.orders.some(o=>o.ship===ship)?no('船只尚未归港'):
    s.stage<p.stage?no('需完成主线第 '+p.stage+' 单'):
    id===5&&!s.tech.includes('navigation')?no('需研究星图导航'):
    checkStock(s,items,need,bill.cost)
  return {...status,ship,id,n,pct,need,...bill,seconds:duration(id,l),key:[ship,id,n,pct,l,slot(s.tick),f.pressure[id],f.last[id]].join('/')}
}
function launch(s,items,q,automatic=false){
  if(!q)return no('缺少船票')
  const book=quote(s,items,q.ship,q.id,q.n,automatic)
  if(!book.ok)return no(book.message)
  if(book.key!==q.key)return no('报价已更新，请核对新价格')
  const {ship,id,n}=book,f=s.fleet
  const pressure=demand(f,id,s.tick)
  purchaseStock(s,book.need,book.cost)
  f.orders.push({ship,id,n,start:s.tick,sub:s.micros,end:s.tick+4*book.seconds,pressure})
  f.pressure[id]=Math.min(6,pressure+n)
  f.last[id]=s.tick
  return ok(names[ship]+' 已离港，报价已锁定')
}
function manifest(s,items,o){
  const pct=rate(o.start,o.id,o.pressure)
  return {...costs(items,o.id,o.n,pct),pct,need:cargo(o.id,o.n),left:left(s,o),ready:ready(s,o),
    progress:Math.min(1,Math.max(0,(s.tick-o.start+(s.micros-o.sub)/250000)/(o.end-o.start)))}
}
function collect(s,items,ship,automatic=false){
  if(s.dispatch?.rules[ship]&&!automatic)return no('该船已排班')
  const f=s.fleet,i=f.orders.findIndex(o=>o.ship===ship)
  if(i<0||!ready(s,f.orders[i]))return no('尚无可结算货单')
  const o=f.orders.splice(i,1)[0],bill=manifest(s,items,o)
  const old=seals(f)
  f.visits[o.id]++
  f.profit+=bill.net
  s.coins+=bill.gross
  return {...ok(names[ship]+' 回款 '+bill.gross+' · 净收益 '+(bill.net>=0?'+':'')+bill.net+(seals(f)>old?' · 新增航印':'')),...bill}
}
function shipQuote(s,items,ship){
  const f=s.fleet
  if(!num(ship,0,2)||ship>f.berths.length)return no('无效泊位')
  const l=f.berths[ship]||0
  if(l>=3)return no('已满级')
  const i=!l?(ship===1?0:1):l+1
  const need={...plans[i]}
  const cost=[1600,24000,620,8800][i]+Object.entries(need).reduce((a,[k,q])=>a+items[k].value*q,0)
  const required=[2,7,1,4][i]
  const status=f.orders.some(o=>o.ship===ship)?no('请先结算当前航次'):
    seals(f)<required?no('还需 '+(required-seals(f))+' 枚航印'):checkStock(s,items,need,cost)
  return {...status,ship,level:l+1,cost,need,required}
}
function upgrade(s,items,ship,expected){
  const bill=shipQuote(s,items,ship)
  if(!bill.ok)return bill
  if(expected!==bill.level)return no('船只等级已变化')
  purchaseStock(s,bill.need,bill.cost)
  s.fleet.berths[ship]=bill.level
  return ok(names[ship]+(bill.level===1?' 已入列':' 已升至 '+bill.level+' 级'))
}
function validate(s,items=root.FT?.items){
  const f=s.fleet,check=cond=>{if(!cond)throw Error('存档损坏或版本不兼容 · 船队数据异常')}
  check(keys(f,Object.keys(init()))&&Array.isArray(f.berths)&&num(f.berths.length,1,3)&&f.berths.every(l=>num(l,1,3)))
  check(Array.isArray(f.orders)&&f.orders.length<=f.berths.length&&num(f.profit,-1e12,1e12))
  for(const list of [f.visits,f.pressure,f.last])check(Array.isArray(list)&&list.length===ports.length)
  check(f.spent&&typeof f.spent==='object'&&!Array.isArray(f.spent))
  for(const [k,n] of Object.entries(f.spent))check(Object.hasOwn(s.totals,k)&&num(n,1,s.totals[k]))
  const min={},add=need=>{for(const [k,n] of Object.entries(need))min[k]=(min[k]||0)+n}
  // Deduct each refit and new hull once. Level transitions are one-way.
  f.berths.forEach((l,i)=>{
    if(i>0)add(plans[i-1])
    if(l>=2)add(plans[2])
    if(l===3)add(plans[3])
  })
  const ships=new Set()
  let previous,low=0,high=0
  if(f.berths.includes(3)||f.berths.length===3)check(s.tech.includes('navigation'))
  for(const o of f.orders){
    check(keys(o,['ship','id','n','start','sub','end','pressure'])&&num(o.ship,0,f.berths.length-1)&&!ships.has(o.ship))
    ships.add(o.ship)
    check(num(o.id,0,ports.length-1)&&num(o.n,1,capacity(f.berths[o.ship]))&&num(o.pressure,0,6))
    check(num(o.start,0,s.tick)&&num(o.sub,0,249999)&&(o.start<s.tick||o.sub<=s.micros))
    check(o.end===o.start+4*duration(o.id,f.berths[o.ship])&&f.last[o.id]>=o.start)
    // Collection removes an order without reordering the others.
    if(previous)check(o.start>previous.start||o.start===previous.start&&o.sub>=previous.sub)
    previous=o
    add(cargo(o.id,o.n))
  }
  for(const [i,p] of ports.entries()){
    check(num(f.visits[i])&&num(f.pressure[i],0,6)&&num(f.last[i],-1,s.tick))
    const used=f.visits[i]>0||f.orders.some(o=>o.id===i)
    check(used===(f.last[i]>=0)&&used===(f.pressure[i]>0))
    if(used)check(s.stage>=p.stage&&(i!==5||s.tech.includes('navigation')))
    // Every cargo has one commodity exclusive to that route. From the
    // export ledger we can recover its total settled batches without an
    // unbounded per-voyage journal.
    const unique=['ore','gear','circuit','cell','chip','navigator'][i]
    const settled=((f.spent[unique]||0)-(min[unique]||0))/p.cargo[unique]
    check(num(settled,f.visits[i],f.visits[i]*Math.max(...f.berths.map(capacity))))
    if(settled){
      add(cargo(i,settled))
      // Historic quotes are not stored. Bound aggregate profit using the
      // lowest/highest rate and the fuel range of one to n units per trip.
      const value=costs(items,i,1,100).purchase
      const floor=Math.min(...rates)+5*i-8*6,ceiling=Math.max(...rates)+5*i
      low+=settled*(Math.floor(value*floor/100)-value-p.fuel)
      high+=settled*(Math.ceil(value*ceiling/100)-value)-f.visits[i]*p.fuel
    }
    const open=f.orders.filter(o=>o.id===i)
    // Between two known launches, pressure decays by one per slot. Any
    // increase above that floor consumes at least as many settled batches.
    // Later boats can have returned before an older, still open order.
    let spare=settled,post=0,stamp=-1
    const carry=at=>Math.max(0,post-(slot(at)-slot(stamp)))
    for(const o of open){
      const increase=o.pressure-carry(o.start)
      check(increase>=0&&increase<=spare)
      spare-=increase
      stamp=o.start
      post=Math.min(6,o.pressure+o.n)
    }
    const before=carry(f.last[i])
    check(f.pressure[i]>=before&&f.pressure[i]<=before+spare)
    if(f.last[i]>stamp||f.pressure[i]>before){
      // A missing final order must already have returned. It may have
      // launched in exactly the same tick as the last visible order.
      check(spare>0&&f.pressure[i]>=Math.min(6,before+1))
      check(f.berths.some((level,j)=>{
        const busy=f.orders.find(o=>o.ship===j)
        return (busy?.start??s.tick)-f.last[i]>=4*duration(i,level)
      }))
    }
  }
  check(f.profit>=low&&f.profit<=high)
  check(keys(f.spent,Object.keys(min)))
  for(const [k,n] of Object.entries(min))check(f.spent[k]===n)
  check(seals(f)>=[0,2,7][f.berths.length-1])
  check(f.berths.every(l=>seals(f)>=[0,0,1,4][l]))
}
root.Voyages={init,validate,ports,names,price,quote,launch,manifest,collect,upgrade,shipQuote,stats,stock,capacity,seals,ready,left,demand}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Voyages
})(globalThis)
