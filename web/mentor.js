// The first voyage is a live view of real progress, with no separate tutorial save.
;(function(root,F,V){
'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('zh-CN')
const signed=n=>(n>=0?'+':'')+fmt(n)
const labels=['接通产线','首单交付','装船启航','结算回款']
const cargo=V.ports[0].cargo.ore
const buildCost=F.types.miner.cost+F.types.hub.cost
const draw=k=>'<img alt="" src="icons/'+k+'.png">'
const coord=m=>m.x+', '+m.z

// A furnace changes the commodity. Follow only routes that can carry raw ore
// including paired ports. Structural reachability is not a rate guarantee.
function oreHub(s){
  const queue=s.machines.filter(m=>F.output(m)==='ore')
  const seen=new Set(queue),remote=new Map(F.routes(s).map(r=>[r.sender,r.receiver]))
  for(let i=0;i<queue.length;i++){
    const m=queue[i]
    if(m.type==='hub')return m
    const visit=t=>{
      if(!t||seen.has(t)||!['hub','belt','splitter','sender','receiver'].includes(t.type))return
      seen.add(t);queue.push(t)
    }
    if(m.type==='sender')visit(remote.get(m))
    for(const d of F.ports(s,m).outputs)visit(F.get(s,m.x+F.D[d][0],m.z+F.D[d][1]))
  }
}

// Keep example projects and ore nodes available. Avoid taking existing outputs
// by placing a new hub where an unattached belt could feed it.
function stockPlan(s){
  for(const v of F.deposits){
    if(v.region!==0||v.item!=='ore'||F.get(s,v.x,v.z))continue
    for(let dir=0;dir<4;dir++){
      const x=v.x+F.D[dir][0],z=v.z+F.D[dir][1]
      if(F.get(s,x,z)||F.resource(x,z)||F.D.some(([dx,dz])=>F.get(s,x+dx,z+dz)))continue
      return {miner:{x:v.x,z:v.z,dir},hub:{x,z}}
    }
  }
}
function status(s){
  const ticket=s.fleet.orders[0],paid=s.fleet.visits.some(n=>n>0)
  const order=s.stage===0?F.order(s):null
  const done=[!order?.hint,!order,paid||!!ticket,paid]
  return {ticket,paid,order,done,step:done.indexOf(false)}
}
function lesson(s,{ticket,order,step}){
  const available=V.stock(s,'ore')
  const panel=(title,icon,value,unit,text,button,action)=>({title,icon,value,unit,text,button,action})
  if(step===-1){
    const stats=V.stats(s)
    return panel('首航达成 · 自动调度已解锁','vessel',stats.seals+' / 18','航印',
      '已结算 '+fmt(stats.trips)+' 航次，航运净利 '+signed(stats.profit)+' 金。在船队里选择「自动调度」，为船只安排下一班。','前往自动调度','control')
  }
  if(step===0){
    const h=order.hint,belt=h.type==='belt'&&h.action==='place'
    return panel(belt?'补上断带，送铁锭进仓':'检查首单示范线',h.type,coord(h),'建议坐标',
      belt?'定位后点金色加号，花 '+F.types.belt.cost+' 金补一格传送带。箭头朝出货仓，铁锭送到才算交付。':
      h.text+'。定位后在工厂内操作，也可用自己的布局交足首单。',belt?'定位传送带缺口':'定位建议改造点','locate')
  }
  if(step===1){
    if(order.ready)return panel('首单达标 · 领取奖励','ingot',order.need+' / '+order.need,'铁锭入仓',
      '主线的奖励要手动领取。中间一排还在供应铁矿，先留着它，为白鹭号备货。','领取首单奖励 +'+order.reward,'claim')
    const power=F.power(s)
    return panel('等铁锭进入出货仓','ingot',order.done+' / '+order.need,'铁锭入仓',
      (power.ratio<1?'供电不足，检查海上风机。':'每两份铁矿熔成一块铁锭。')+'可以在此等待，也能回厂点顶部 1× 切换倍速。','回厂查看产线','watch')
  }
  if(step===2){
    if(available<cargo){
      const hub=oreHub(s)
      if(hub)return panel('给白鹭号备货','ore',available+' / '+cargo,'铁矿可购',
        '还缺 '+(cargo-available)+' 份铁矿。已找到原矿通往出货仓的路线，等入仓或定位检查堵塞。经过熔炉的铁矿只算铁锭。','定位出货仓 · '+coord(hub),'hub')
      const plan=stockPlan(s)
      return panel('缺少原矿直售线','ore',available+' / '+cargo,'铁矿可购',
        '铁矿需直接进入出货仓。'+(plan?'可在初潮港的空矿位加建一台采矿机和一座出货仓，预算 '+buildCost+' 金。':'初潮港没有合适的空位，可将采矿机出口接到出货仓。'),
        plan?'预览直售线 · '+buildCost+' 金':'去初潮港检查','supply')
    }
    const q=V.quote(s,F.items,0,0,1)
    return panel('白鹭号 → 灯塔湾','ore',fmt(available)+' / '+cargo,'铁矿可购',
      (q.ok?'':'资金还差 '+fmt(q.cost-s.coins)+' 金。')+'原价购回 '+q.purchase+' 金，燃料 '+q.fuel+' 金，预计回款 '+q.gross+' 金，净利 '+signed(q.net)+' 金。'+(q.net<0?'本轮会亏损，可等下轮再发船。':'每件限购回一次，启航时锁价。'),
      '去船队核对报价','lighthouse')
  }
  const m=V.manifest(s,F.items,ticket)
  return panel(m.ready?'已到港 · 等待结算':V.names[ticket.ship]+' · '+V.ports[ticket.id].name,'vessel',m.ready?fmt(m.gross)+' 金':m.left+' 秒',m.ready?'待收货款':'距离回港',
    m.ready?'点「结算回款」收取货款和首枚航印，本次净利 '+signed(m.net)+' 金。结算后可开启自动调度。':'回款已锁定为 '+fmt(m.gross)+' 金。航行时可继续建厂，离线也会推进。到港后手动收款。',
    m.ready?'去船队结算回款':'查看船只位置','fleet')
}
function install(game){
  let rendered=''
  function open(){
    game.dialog('首航向导','<div id="mentorPanel"><ol></ol><div class="mentorCargo"><span></span><strong id="mentorValue"></strong><em></em></div>'+
      '<h3 id="mentorTitle" aria-live="polite"></h3><p id="mentorText"></p><div id="mentorPause" hidden>已暂停 · 工厂和船只都会停下</div>'+
      '<button id="mentorNext" class="action primary"></button><button id="mentorResume" class="action" hidden>继续生产与航行</button></div>')
    rendered=''
    refresh()
    $('mentorResume').onclick=()=>{if(game.state.paused)game.togglePause()}
  }
  function preview(){
    const s=game.state,plan=stockPlan(s)
    if(!plan)return game.ops.go(F.regions[0])
    const {miner,hub}=plan
    game.dialog('原矿直售线 · 施工预览','<div id="stockPreview"><div>'+draw('miner')+'采矿机<small>'+coord(miner)+'</small></div><b>→</b>'+
      '<div>'+draw('hub')+'出货仓<small>'+coord(hub)+'</small></div></div><p>在初潮港占用两格空地，增加 '+F.types.miner.watts+' kW 负荷。新出货仓直接接收铁矿，不经过熔炉。</p>'+
      '<button id="stockBuild" class="action primary"></button><button class="action" id="stockCancel">取消并返回向导</button>')
    $('stockCancel').onclick=open
    $('stockBuild').onclick=()=>{
      const live=game.state
      if(live!==s||live.coins<buildCost||oreHub(live)||V.stock(live,'ore')>=cargo||
         status(live).step!==2||JSON.stringify(plan)!==JSON.stringify(stockPlan(live)))return open()
      const next=F.decode(F.encode(live,0),0).state
      const a=F.place(next,miner.x,miner.z,'miner',miner.dir)
      const b=F.place(next,hub.x,hub.z,'hub',0)
      if(!a.ok||!b.ok){open();game.toast(a.ok?b.message:a.message);return}
      game.close();game.mode('select');game.commit(next)
      game.ops.go({...hub,name:'铁矿直售线已接通'},1.18)
    }
    refresh()
  }
  function act(action){
    const s=game.state,progress=status(s)
    if(lesson(s,progress).action!==action)return refresh()
    if(action==='locate'){game.close();game.locate(progress.order.hint)}
    if(action==='claim')game.claim()
    if(action==='watch')game.ops.go({x:12,z:9,name:'铁锭入仓后可领首单奖励'},1.16)
    if(action==='hub')game.ops.go({...oreHub(s),name:'铁矿出货仓'},1.16)
    if(action==='supply')preview()
    if(action==='lighthouse')game.fleet.open(0)
    if(action==='fleet')game.fleet.open()
    if(action==='control')game.fleet.control()
  }
  function refresh(){
    const s=game.state,chip=$('mentorChip'),panel=$('mentorPanel'),visible=!$('veil').hidden
    if(visible&&$('stockBuild')){
      $('stockBuild').disabled=s.coins<buildCost
      $('stockBuild').textContent=s.coins<buildCost?'还差 '+(buildCost-s.coins)+' 金':'支付 '+buildCost+' 金并建造'
    }
    if($('coach').hidden&&!(visible&&panel))return
    const progress=status(s),{done,step,ticket}=progress
    chip.hidden=step===-1
    const chipLabel=step===3&&V.ready(s,ticket)?'到港领款':step===2?'首航装船':'首航向导'
    if(chip.dataset.label!==chipLabel){
      chip.dataset.label=chipLabel
      chip.setAttribute('aria-label',chipLabel==='首航向导'?chipLabel:'首航向导 · '+chipLabel)
      chip.innerHTML=chipLabel.slice(0,2)+'<span>'+chipLabel.slice(2)+'</span>'
    }
    if(!visible||!panel)return
    const row=lesson(s,progress),key=done.join('')+row.action+row.icon
    if(rendered!==key){
      panel.querySelector('ol').innerHTML=labels.map((label,i)=>'<li class="'+(done[i]?'checked':i===step?'current':'')+'"'+(i===step?' aria-current="step"':'')+'><b>'+(done[i]?'✓':i+1)+'</b>'+label+'</li>').join('')
      panel.querySelector('.mentorCargo span').innerHTML=draw(row.icon)
      $('mentorNext').onclick=()=>act(row.action)
      rendered=key
    }
    const set=(el,t)=>{if(el.textContent!==t)el.textContent=t}
    set($('mentorTitle'),row.title);set($('mentorText'),row.text)
    set(panel.querySelector('em'),row.unit);set($('mentorValue'),row.value)
    set($('mentorNext'),row.button)
    $('mentorResume').hidden=$('mentorPause').hidden=!s.paused
  }
  $('mentorChip').onclick=open
  return {open,refresh}
}
root.Mentor={install}
})(globalThis,globalThis.FT,globalThis.Voyages)
