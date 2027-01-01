// Schedule the same iterator on HTTPS, file://, and Android assets.
// The inspector receives only complete reports, never an in-progress factory.
;(function(root){
'use strict'
const $=id=>document.getElementById(id)
const fmt=x=>x.toLocaleString('zh-CN')
const sign=x=>(x>0?'+':'')+fmt(x)
const clock=x=>[Math.floor(x/3600),Math.floor(x/60)%60,Math.floor(x)%60].map(n=>String(n).padStart(2,'0')).join(':')
function install(game){
  const panel=$('recovery'),channel=new MessageChannel()
  let pending=null,queued=false,report=null
  panel.oncancel=e=>e.preventDefault()
  function schedule(){
    if(queued)return
    queued=true
    channel.port2.postMessage(0)
  }
  function work(){
    queued=false
    if(!pending||pending.sleeping||document.hidden)return
    const {job,commit}=pending
    const until=performance.now()+8
    const result=job.run(()=>performance.now()>=until)
    if(result){
      pending=null
      if(panel.open)panel.close()
      commit(result)
      return
    }
    if(!panel.open){
      $('recSlot').textContent=game.slot()+'　/　'+fmt(job.machines)+' 台设备'
      panel.showModal()
      game.quiet()
    }
    const p=job.progress
    $('recClock').textContent=clock(p*job.seconds)+' / '+clock(job.seconds)
    $('recPercent').textContent=Math.floor(p*100)+'%'
    $('recProgress').value=p
    schedule()
  }
  channel.port1.onmessage=work
  function restore(source,commit){
    if(pending)throw Error('恢复任务仍在运行')
    pending={...source,commit,sleeping:document.hidden}
    work()
  }
  function suspend(){
    if(!pending)return false
    pending.sleeping=true
    return true
  }
  function resume(){
    if(!pending)return false
    if(pending.sleeping&&!document.hidden){
      // Rebase on the original checkpoint so another absence shares the same cap.
      if(pending.job.seconds<FT.MAX_IDLE)pending.job=FT.prepareRestore(pending.raw)
      pending.sleeping=false
    }
    schedule()
    return true
  }
  function announce(r){
    const {ledger:l,seconds,coins,totals,sails}=r
    if(seconds<12){
      if(l.contract)game.toast(l.contract,5400)
      return
    }
    const units=Object.values(totals).reduce((a,b)=>a+b,0)
    report={l,seconds,coins,totals,sails,units}
    game.toast((l.contract||'离线 '+clock(seconds)+' · 出货 '+fmt(units)+' 件 · 资金 '+sign(coins))+' ',8500)
    const button=document.createElement('button')
    button.id='readShift';button.textContent='查看交班单 ›'
    button.onclick=show
    $('message').append(button)
  }
  function show(){
    if(!report)return
    $('message').hidden=true
    const {l,seconds,coins,totals,sails,units}=report
    const row=(label,n)=>'<div class="recEntry"><span>'+label+'</span><b>'+sign(n)+'</b></div>'
    const goal=FT.order(game.state).item
    const list=Object.keys(totals).sort((a,b)=>Number(b===goal)-Number(a===goal)||totals[b]-totals[a])
    const cells=list.map(k=>'<button data-shipment="'+k+'"><img alt="" src="icons/'+(k==='motor'?'item-motor':k)+'.png"><span>'+FT.items[k].name+
      (k===goal?'<small>当前订单</small>':'')+'</span><b>'+fmt(totals[k])+' ›</b></button>').join('')
    const trial={ready:'联合试车达标，可到水务中心领奖',running:'联合试车仍在进行',expired:'联合试车超时，可重新挑战'}
    const notices=[l.contract,l.trial&&trial[l.trial],l.race&&Dispatch.trials[l.race.id].name+(l.race.won?' · 挑战成功':' · 挑战结束')].filter(Boolean)
    game.dialog('离线交班单','<section id="recBill"><div class="recHead"><div><small>'+game.slot()+' · '+clock(seconds)+(l.capped?' · 已达上限':'')+'</small><strong>资金 '+sign(coins)+'</strong></div>'+
      '<div>出货 '+fmt(units)+' 件<br>消耗原油 '+fmt(l.burned)+' 份</div></div>'+
      row('出货收入',l.sold)+row('自动回款 · '+fmt(sails)+' 航次',l.receipts)+row('新发船采购与燃料',-l.departures||0)+
      (l.guild?row('委托退押与奖励',l.guild):'')+(l.award?row('赛程奖励',l.award):'')+
      notices.map(t=>'<p>'+t+'</p>').join('')+
      '<h3>离线出货量 · 选择物料检查当前产线</h3><div class="recGrid">'+cells+'</div>'+
      '<small>仅显示本次游戏中最近一次满 12 秒的离线记录。收款和采购按发生时间分别入账，包含跨班航次。</small></section>')
    document.querySelectorAll('[data-shipment]').forEach(b=>b.onclick=()=>{
      const item=b.dataset.shipment
      Supply.open(game,{item,back:show,backLabel:'交班单',requests:[{name:'离线交班',note:FT.items[item].name+' 上班次出货 '+fmt(totals[item])+' 件',need:{}}]})
    })
  }
  return {restore,suspend,resume,announce,show,clear(){report=null;$('message').hidden=true},
    get busy(){return !!pending},get hasReport(){return !!report}}
}
root.Recovery={install}
})(globalThis)
