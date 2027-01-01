// Harbour Guild. FT owns production, the Guild only reads recorded hub shipments.
// Old g1/g2 offers retain their own terms. The navigation slot uses a separate rule n1.
;(function (root) {
'use strict'
function createGuild({items,regions,STEP,check,numeric,exactKeys}){
  const ranks=[
    [0,'初航商户',0],[6,'驻港商户',5],[18,'航线经纪',12],
    [45,'群岛代理',18],[90,'远洋合伙人',25]
  ]
  const policies=[
    {id:'insurance',name:'港区保险',rep:3,cost:95,desc:'逾期或放弃时返还 80% 押金，向下取整。'},
    {id:'premium',name:'订单溢价',rep:12,cost:460,desc:'按声望计算奖金后，再增加 35%。'},
    {id:'grace',name:'宽限时间',rep:21,cost:780,desc:'履约期限延长 40%，向上取整到秒。'}
  ]
  // Product, earliest cleared stage, steady quantity, rush quantity.
  // Stage-specific removals reflect the starter factory changing its outputs.
  const lots=[
    ['ore',0,24,36],['ingot',0,8,18],['gear',2,4,8],['wire',3,12,22],['core',4,6,11],
    ['copperOre',7,34,43],['copper',8,16,22],['sand',9,34,43],['glass',10,16,22],
    ['oil',11,34,43],['plastic',12,16,22],['circuit',13,12,17],['panel',15,8,11],
    ['gear',16,12,17],['motor',17,8,11],['wire',18,16,22],['cell',19,7,11],
    ['chip',21,8,11],['core',22,16,23],['engine',23,8,11],['vessel',25,4,6]
  ]
  const kinds=['稳健','加急','联合采购','远洋特供','盐业联采'], gains=[3,6,9,9,6]
  // Index 4 remains stable when navigation is researched during a salt order.
  const salterns=[
    ['海水净化',2,72,{salt:16,glass:14}],
    ['防腐涂层',3,84,{salt:29,plastic:16}],
    ['耐蚀零件',4,68,{salt:38,ingot:16}],
    ['储能盐浴',6,75,{salt:66,plastic:18,glass:12}]
  ]
  const saltTrade=s=>s.hydro.stage>=1&&s.tech.includes('hydro')
  // Increasing rate targets. The final customer needs both a faster compass
  // and more chips than the standard upstream lab can supply continuously.
  const charters=[
    ['星图校准',7,72,{navigator:8,chip:10}],
    ['引航中继',5,75,{navigator:11,circuit:14}],
    ['潮汐浮标',6,90,{navigator:14,panel:12,cell:11}],
    ['极夜领航',11,96,{navigator:20,vessel:7,engine:13}]
  ]
  const navigation=s=>s.stage>=36&&s.tech.includes('navigation')
  const yes=message=>({ok:true,message}),no=message=>({ok:false,message})
  const init=()=>({rep:0,won:0,lost:0,owned:[],policy:'none',active:null,last:null})
  const hasPolicy=(c,id)=>id==='none'||c.owned.includes(id)
  const rankOf=rep=>ranks.filter(r=>rep>=r[0]).length-1
  const lotKeys=need=>Object.keys(need)
  function demand(stage,round,index){
    if(!stage){
      const n=round%3
      return [{ore:12+3*n},{ingot:8+2*n},{ore:25+3*n,ingot:16+2*n}][index]
    }
    const pool=new Map()
    for(const row of lots){
      const [key,unlock]=row
      if(unlock>stage||key==='ore'&&stage>1||key==='wire'&&stage>=4&&stage<18||
         key==='gear'&&stage===4)continue
      pool.delete(key)
      pool.set(key,row)
    }
    const choices=[...pool.values()].reverse()
    const pick=i=>choices[i%choices.length]
    const [item,,steady,rush]=pick(round+index)
    if(index!==2)return {[item]:index?rush:steady}
    const [other,,amount]=pick(round+index+1)
    const need={[item]:Math.ceil(steady*1.25),[other]:Math.ceil(amount*1.25)}
    if(stage>=12){
      const [third,,count]=pick(round+index+2)
      need[third]=count
    }
    return need
  }
  // Customer berthing windows vary by destination. Once booked, the window
  // never rolls with the current tide or with changes to the player's factory.
  const schedules=[
    [66,72,64,60,72,64,69,60,66,70,63,68],
    [56,68,55,59,72,57,75,54,60,56,68,58]
  ]
  function request(stage,round,index,rule){
    if(rule==='h1'){
      const [name,region,duration,need]=salterns[round%salterns.length]
      return {name,region,duration,need:{...need}}
    }
    if(rule==='n1'){
      const [name,region,duration,need]=charters[round%charters.length]
      return {name,region,duration,need:{...need}}
    }
    const region=stage?((round%12)*5+stage%12+index*3)%12:[0,4,5][index]
    const original=(stage?[90,60,130]:[45,32,64])[index]
    const duration=rule==='g2'&&stage&&index?schedules[index-1][region]:original
    return {name:['常备补给','限时专送','联采清单'][index],region,duration,need:demand(stage,round,index)}
  }
  function terms(stage,round,index,policy,rep,rule){
    const {name,region,duration,need}=request(stage,round,index,rule)
    const kind=kinds[index],title=regions[region].name+' · '+name
    const value=lotKeys(need).reduce((sum,key)=>sum+items[key].value*need[key],0)
    const deposit=Math.ceil([6,8,10,80,65][index]+value*[.25,.8,.45,.7,.6][index])
    const seconds=policy==='grace'?Math.ceil(duration*1.4):duration
    const bonus=ranks[rankOf(rep)][2],base=[14,30,55,180,125][index]+value*[.5,1.3,.85,1.5,1.4][index]
    const reward=Math.ceil(base*(100+bonus)*(policy==='premium'?135:100)/10000)
    return {id:[rule,stage,round,index,policy].join('-'),kind,title,region,need,seconds,
      deposit,reward,rep:gains[index],refund:policy==='insurance'?Math.floor(deposit*.8):0,policy}
  }
  // Store the offer key, never an arbitrary amount to be credited on load.
  function resolve(s,id,previous=false,status=''){
    const c=s.commerce
    check(typeof id==='string'&&id.length<=60)
    const [rule,stage,round,index,policy]=id.split('-')
    if(rule==='n1')check(+index===3&&+stage>=36&&navigation(s))
    else if(rule==='h1')check(+index===4&&+stage>=12&&saltTrade(s))
    else check((rule==='g1'||rule==='g2')&&[0,1,2].includes(+index))
    check(numeric(+stage)&&+stage<=s.stage&&+round===c.won+c.lost-Number(previous))
    check(hasPolicy(c,policy))
    const rep=c.rep-(status==='won'?gains[+index]:0)
    const p=policies.find(x=>x.id===policy)
    check(rep>=0&&(!p||rep>=p.rep))
    const result=terms(+stage,+round,+index,policy,rep,rule)
    check(result.id===id)
    return result
  }
  function ability(s,p){
    const c=s.commerce
    if(c.policy===p.id)return no('已启用')
    if(c.owned.includes(p.id))return yes('切换专精')
    if(c.rep<p.rep)return no('还需 '+(p.rep-c.rep)+' 声望')
    if(s.coins<p.cost)return no('还差 '+(p.cost-s.coins)+' 资金')
    return yes('购买并启用')
  }
  function policy(s,id){
    const c=s.commerce,p=policies.find(x=>x.id===id)
    if(id==='none'){c.policy='none';return yes('已停用专精')}
    if(!p)return no('未知专精')
    const decision=ability(s,p)
    if(!decision.ok)return decision
    if(!c.owned.includes(id)){s.coins-=p.cost;c.owned.push(id)}
    c.policy=id
    return yes('已启用'+p.name+(c.active?' · 下次签约生效':''))
  }
  function offers(s){
    const c=s.commerce
    if(c.active)return []
    const slots=[0,1,2]
    if(navigation(s))slots.push(3)
    if(saltTrade(s))slots.push(4)
    return slots.map(index=>{
      const offer=terms(s.stage,c.won+c.lost,index,c.policy,c.rep,index===4?'h1':index===3?'n1':'g2')
      return {...offer,...(s.coins>=offer.deposit?yes('签约'):no('押金还差 '+(offer.deposit-s.coins)))}
    })
  }
  function sign(s,id){
    const c=s.commerce
    if(c.active)return no('已有委托在执行')
    const quote=offers(s).find(o=>o.id===id)
    if(!quote)return no('报价已变更，请重新选择')
    if(!quote.ok)return no(quote.message)
    const base=Object.fromEntries(lotKeys(quote.need).map(k=>[k,s.totals[k]]))
    c.active={id,start:s.tick,sub:s.micros,base}
    s.coins-=quote.deposit
    return yes('已签约 · 预付押金 '+quote.deposit)
  }
  const remaining=(s,a,job)=>Math.ceil(((a.start+job.seconds*4-s.tick)*STEP+a.sub-s.micros)/1e6)
  function outcome(s){
    const c=s.commerce,r=c.last
    if(!r)return null
    const offer=resolve(s,r.id,true,r.status)
    const won=r.status==='won'
    const coins=won?offer.reward:offer.refund-offer.deposit
    const rep=won?offer.rep:0
    const message=won?'委托达成 · 押金已退 · 奖金 +'+coins+' · 声望 +'+rep:
      (r.status==='expired'?'委托逾期':'已放弃委托')+' · 损失 '+(-coins)+(offer.refund?' · 保险返还 '+offer.refund:'')
    return {...r,title:offer.title,coins,rep,message}
  }
  function trade(s){
    const c=s.commerce,rank=rankOf(c.rep)
    const a=c.active
    let active=null
    if(a){
      const job=resolve(s,a.id)
      const done=Object.fromEntries(lotKeys(job.need).map(k=>[k,s.totals[k]-a.base[k]]))
      active={...job,done,remaining:remaining(s,a,job),...yes('执行中')}
    }
    return {level:rank+1,rank:ranks[rank][1],bonus:ranks[rank][2],nextRep:ranks[rank+1]?.[0]??null,
      rep:c.rep,won:c.won,lost:c.lost,policy:c.policy,active,last:outcome(s),offers:offers(s),
      policies:policies.map(p=>({...p,selected:c.policy===p.id,owned:c.owned.includes(p.id),...ability(s,p)}))}
  }
  function settle(s,job,status){
    const c=s.commerce
    c.active=null
    if(status==='won'){
      s.coins+=job.deposit+job.reward
      c.rep+=job.rep
      c.won++
    }else{
      s.coins+=job.refund
      c.lost++
    }
    c.last={id:job.id,status,tick:s.tick}
  }
  function abandon(s){
    if(!s.commerce.active)return no('当前没有执行中的委托')
    settle(s,resolve(s,s.commerce.active.id),'abandoned')
    return yes(outcome(s).message)
  }
  // The final tick may still supply goods. A fractional deadline falls between
  // two tick boundaries and must close before the next production step starts.
  function watch(s){
    const a=s.commerce.active,job=resolve(s,a.id),keys=lotKeys(job.need)
    const end=a.start+job.seconds*4
    return fraction=>{
      let success=true
      for(const k of keys)if(s.totals[k]-a.base[k]<job.need[k]){success=false;break}
      if(success)settle(s,job,'won')
      else if(s.tick>end||s.tick===end&&fraction>=a.sub)settle(s,job,'expired')
      return s.commerce.active===null
    }
  }
  function validate(s){
    const c=s.commerce
    check(exactKeys(c,Object.keys(init()))&&numeric(c.rep)&&numeric(c.won)&&numeric(c.lost))
    check(c.won+c.lost<=1e12&&c.rep%3===0&&c.rep>=3*c.won&&c.rep<=9*c.won)
    check(Array.isArray(c.owned)&&c.owned.length<=policies.length&&new Set(c.owned).size===c.owned.length)
    for(const id of c.owned)check(policies.some(p=>p.id===id&&p.rep<=c.rep))
    check(hasPolicy(c,c.policy))
    check((c.last===null)===(c.won+c.lost===0))
    if(c.last!==null){
      const r=c.last
      check(exactKeys(r,['id','status','tick'])&&numeric(r.tick)&&r.tick<=s.tick)
      check(['won','expired','abandoned'].includes(r.status))
      const result=outcome(s),previousRep=c.rep-result.rep,previousWon=c.won-Number(r.status==='won')
      check(previousRep>=3*previousWon&&previousRep<=9*previousWon)
      check(r.status==='won'?c.won>0:c.lost>0)
    }
    if(c.active!==null){
      const a=c.active
      check(exactKeys(a,['id','start','sub','base'])&&numeric(a.start)&&numeric(a.sub)&&a.sub<STEP)
      check(a.start<=s.tick&&(a.start!==s.tick||a.sub<=s.micros)&&(!c.last||c.last.tick<=a.start))
      const job=resolve(s,a.id),keys=lotKeys(job.need)
      check(remaining(s,a,job)>0&&exactKeys(a.base,keys))
      check(keys.every(k=>numeric(a.base[k])&&a.base[k]<=s.totals[k]))
      check(keys.some(k=>s.totals[k]-a.base[k]<job.need[k]))
    }
  }
  return {init,sign,trade,policy,abandon,watch,validate}
}
root.FTCommerce=createGuild
if(typeof module!=='undefined'&&module.exports)module.exports=createGuild
})(globalThis)
