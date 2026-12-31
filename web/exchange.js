// The trading desk only owns presentation. Projected output uses a disposable
// simulation, including in-flight cargo, changes in wind, and saturated links.
;(function(root,F){
'use strict'
const $=id=>document.getElementById(id)
const money=n=>Number(n).toLocaleString('zh-CN')
const clock=sec=>Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')
const icon=k=>'<img alt="" src="icons/'+(k==='motor'?'item-motor':k)+'.png">'
const line=(text,value)=>'<div class="tradeLine"><span>'+text+'</span><b>'+value+'</b></div>'
const btn=(id,text,css='')=>'<button class="action '+css+'" id="'+id+'">'+text+'</button>'
const ids=spec=>Object.keys(spec.need)
const total=spec=>ids(spec).reduce((n,k)=>n+spec.need[k],0)
const done=spec=>ids(spec).reduce((n,k)=>n+Math.min(spec.done[k],spec.need[k]),0)
const activeHTML=a=>ids(a).map(k=>'<div class="manifestLine">'+icon(k)+'<b>'+F.items[k].name+'</b><span class="strip"><i style="width:'+Math.min(100,a.done[k]/a.need[k]*100)+'%"></i></span><strong>'+Math.min(a.need[k],a.done[k])+' / '+a.need[k]+'</strong></div>').join('')
function prediction(state){
  const sim=F.decode(F.encode(state,0),0).state
  sim.paused=false
  const base={...sim.totals}
  let elapsed=0
  return {
    advance(target){
      if(target<elapsed)throw RangeError('Projection must move forward')
      F.advance(sim,target-elapsed)
      elapsed=target
    },
    output(k){return sim.totals[k]-base[k]},
    get elapsed(){return elapsed}
  }
}
function install(game){
  const {dialog,close,save,update,toast,cue}=game
  const current=()=>game.state
  const trade=()=>F.trade(current())
  const bind=(id,fn)=>{const el=$(id);if(el)el.onclick=fn}
  const set=(id,str)=>{const el=$(id);if(el&&el.textContent!==str)el.textContent=str}
  const frame=(label,html)=>{
    dialog(label,html)
    $('veil').classList.add('wide','trading')
  }
  const signed=n=>(n>0?'+':'')+money(n)
  function result(last){
    if(!last)return ''
    const label={won:'如期交付',expired:'逾期未交',abandoned:'已解约'}[last.status]
    return '<div class="conclusion '+(last.status==='won'?'paid':'')+'"><strong>'+label+'</strong>　'+last.title+'<span>净额 '+signed(last.coins)+'　声望 +'+last.rep+'</span></div>'
  }
  function reputation(t){
    return '<div class="tradeTop"><div><small>商会等级 '+t.level+'</small><strong>'+t.rank+'</strong></div><div><small>声望</small><strong>'+money(t.rep)+(t.nextRep?' / '+money(t.nextRep):' · 满级')+'</strong></div><div><small>等级加成</small><strong>+'+t.bonus+'%</strong></div><div><small>可用资金</small><strong id="available">'+money(current().coins)+'</strong></div></div>'
  }
  function terms(o){
    return line('履约时限',clock(o.seconds))+line('签约押金',money(o.deposit))+line('违约损失','−'+money(o.deposit-o.refund))+
      '<div class="bounty"><small>额外净奖金</small><strong>+'+money(o.reward)+'</strong><b>声望 +'+o.rep+'</b></div>'
  }
  function freight(o){
    return ids(o).map(k=>'<div class="freight">'+icon(k)+' '+F.items[k].name+' × '+o.need[k]+'</div>').join('')
  }
  function preview(orders){
    if(!orders.length)return
    const container=$('quotes')
    const sim=prediction(current())
    const times=[...new Set(orders.map(o=>o.seconds))].sort((a,b)=>a-b)
    const budget=current().machines.length>2048?1:6
    function step(){
      if(container!==$('quotes')||$('veil').hidden)return
      // Yield between chunks on dense maps. Applying a forecast never writes a slot.
      const target=times[0]
      sim.advance(Math.min(target,sim.elapsed+budget))
      if(sim.elapsed===target){
        for(const [idx,o] of orders.entries())if(o.seconds===target){
          const missing=ids(o).filter(k=>sim.output(k)<o.need[k])
          const el=$('estimate'+idx)
          el.classList.toggle('enough',!missing.length)
          el.textContent=missing.length?'预计缺 '+missing.map(k=>F.items[k].name+' × '+(o.need[k]-sim.output(k))).join('、'):'现有产线预计可交付'
        }
        times.shift()
      }
      if(times.length)setTimeout(step,0)
    }
    setTimeout(step,0)
  }
  function desk(){
    const t=trade(),a=t.active
    const activePolicy=t.policies.find(p=>p.selected)?.name||'未启用'
    const header=reputation(t)+'<div class="deskNav"><b>'+(a?'履约中':'选择一份委托')+'</b><button id="policies" class="mini">经营专精 · '+activePolicy+' ↗</button></div>'
    if(a){
      frame('港务商会',header+'<div class="consignment" id="liveOrder"><div class="deskNav"><b>'+a.title+' · '+a.kind+'</b><strong id="remaining">'+clock(a.remaining)+'</strong></div><div id="voyage">'+activeHTML(a)+'</div>'+
        '<div class="billTerms">'+terms(a)+'</div><p>主线和委托共享交付进度，限时按模拟时间计算。倍速会同时加快倒计时，暂停时停止计时，离线时按正常速度结算。</p></div>'+
        '<div class="pair">'+btn('breakContract','放弃委托','danger')+btn('returnDesk','返回产线','primary')+'</div>')
      bind('breakContract',()=>quit(a))
      bind('returnDesk',close)
    }else{
      const cards=t.offers.map((o,i)=>'<section class="offer tone'+i+'"><div class="deskNav"><b>'+o.kind+'</b><small>'+F.regions[o.region].name+'</small></div><strong>'+o.title.split(' · ').pop()+'</strong><div class="freights">'+freight(o)+'</div>'+terms(o)+'<div class="estimate" id="estimate'+i+'">推算现有产能…</div>'+btn('quote'+i,'核对条款 →',i===0?'primary':'')+'</section>').join('')
      frame('港务商会',header+'<div id="quotes">'+cards+'</div>'+result(t.last)+'<p class="fine">'+(current().stage?'加急与联采时限随采购港的船期变化。':'')+'预计产量按打开面板时的工厂推算，计入潮汐供电和在途货物。每批货也计入主线，另付奖金。签约后开始计时。</p>')
      t.offers.forEach((o,i)=>bind('quote'+i,()=>confirm(o.id)))
      preview(t.offers)
    }
    bind('policies',policies)
  }
  function confirm(id){
    const t=trade(),o=t.offers.find(x=>x.id===id)
    if(!o)return desk()
    dialog('签约确认','<div class="consignment"><div class="deskNav"><b>'+o.title+'</b><strong>'+o.kind+'</strong></div>'+freight(o)+terms(o)+'</div>'+
      '<p>只计算签约后的出货。履约返还押金并自动发奖，逾期或放弃损失 '+money(o.deposit-o.refund)+'。限时按模拟时间计算，倍速及离线生产也会推进倒计时。</p>'+
      '<div id="offerCheck"></div><div class="pair">'+btn('chooseAgain','返回商会')+btn('sign','付押金 '+money(o.deposit),'primary')+'</div>')
    bind('chooseAgain',desk)
    bind('sign',()=>{
      const res=F.sign(current(),id)
      if(!res.ok){toast(res.message);return}
      save();close();cue('place');update()
      toast(current().paused?'已签约 · 恢复生产后开始计时':'已签约 · '+o.title+' · '+clock(o.seconds))
    })
    $('offerCheck').dataset.bid=id
    refresh(t)
  }
  function quit(a){
    dialog('解除委托','<p>'+a.title+' 将停止计时。已出货的收入保留，本次退回 '+money(a.refund)+' 押金，损失 '+money(a.deposit-a.refund)+'。本次无法获得声望。</p><div class="pair">'+btn('retain','继续履约','primary')+btn('forfeit','确认放弃','danger')+'</div>')
    $('forfeit').dataset.bid=a.id
    bind('retain',desk)
    bind('forfeit',()=>{
      if(trade().active?.id!==a.id)return desk()
      const r=F.abandon(current())
      if(!r.ok)return toast(r.message)
      save();update();desk()
    })
  }
  function policies(){
    const t=trade()
    const cards=t.policies.map((p,i)=>'<section class="offer tone'+i+'"><div class="deskNav"><b>'+p.name+'</b><small>'+(p.selected?'使用中':p.owned?'已购买':'需 '+p.rep+' 声望')+'</small></div><p>'+p.desc+'</p>'+
      '<div class="estimate">'+(p.owned?'已拥有 · 免费切换':'购入 '+money(p.cost)+' 金币')+'</div>'+btn('policy'+i,p.selected?'停用':p.owned?'启用':p.ok?'购买并启用':'查看条件',p.ok&&!p.selected?'primary':'')+'</section>').join('')
    frame('经营专精',reputation(t)+'<p>已履约 '+money(t.won)+' 单 · 逾期或解约 '+money(t.lost)+' 单</p><p>每次只能启用一种专精，购买后可自由切换。已签合同沿用签约时的条款。</p><div class="policyDeck">'+cards+'</div>'+btn('toTrade','返回商会'))
    bind('toTrade',desk)
    t.policies.forEach((p,i)=>bind('policy'+i,()=>{
      if(!p.ok&&!p.selected){toast(p.message);return}
      const apply=()=>{
        const r=F.policy(current(),p.selected?'none':p.id)
        if(r.ok){save();update();policies()}
        toast(r.message)
      }
      if(p.owned)return apply()
      dialog('购买'+p.name,'<p>'+p.desc+' 本次支付 '+money(p.cost)+' 金币，购买后立即启用，下次签约时生效。</p><div class="pair">'+btn('backPolicy','取消')+btn('buyPolicy','确认购买','primary')+'</div>')
      bind('backPolicy',policies);bind('buyPolicy',apply)
    }))
  }
  function refresh(t=trade()){
    const a=t.active,hud=$('exchange')
    hud.classList.toggle('running',!!a)
    hud.classList.toggle('urgent',!!a&&a.remaining<=10&&!current().paused)
    set('bidTitle',a?(current().paused?'已暂停':clock(a.remaining)):'港务商会')
    set('bidSubtitle',a?done(a)+' / '+total(a)+' 件':t.rank+' · '+t.rep+' 声望')
    $('bidProgress').style.width=a?100*done(a)/total(a)+'%':100*(t.nextRep?Math.min(1,t.rep/t.nextRep):1)+'%'
    if($('veil').hidden)return
    set('available',money(current().coins))
    if($('offerCheck')){
      const o=t.offers.find(x=>x.id===$('offerCheck').dataset.bid)
      $('sign').disabled=!o?.ok
      set('offerCheck',o?.ok?'签约后可用资金 '+money(current().coins-o.deposit):o?.message||'签约条件已变化，请返回商会')
    }
    if($('liveOrder')||$('forfeit')){
      if(!a){desk();return}
      set('remaining',(current().paused?'暂停 · ':'')+clock(a.remaining))
      if($('voyage')){
        const key=ids(a).map(k=>a.done[k]).join('/')
        if($('voyage').dataset.progress!==key){$('voyage').innerHTML=activeHTML(a);$('voyage').dataset.progress=key}
      }
    }
  }
  bind('exchange',desk)
  return {desk,refresh,policies}
}
root.Exchange={install,prediction}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Exchange
})(globalThis,globalThis.FT||(typeof require==='function'&&require('./sim.js')))
