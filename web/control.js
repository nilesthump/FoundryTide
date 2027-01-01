// Scheduling console. Forecasting advances an isolated, paused-state independent copy.
;(function(root,F,D,V){
'use strict'
const $=id=>document.getElementById(id)
const cash=n=>n.toLocaleString('zh-CN')
const delta=n=>(n<0?'−':'+')+cash(Math.abs(n))
const btn=(id,label,attr='')=>'<button id="'+id+'" '+attr+'>'+label+'</button>'
const set=(id,t)=>{const e=$(id);if(e&&e.textContent!==t)e.textContent=t}
const bind=(id,fn)=>{if($(id))$(id).onclick=fn}
const multi=(key,fn)=>document.querySelectorAll('[data-'+key+']').forEach(b=>b.onclick=()=>fn(+b.getAttribute('data-'+key)))
const shipIcon='<img alt="" src="icons/vessel.png">'
const port=i=>V.ports[i].name
const modes={rate:'利润优先',cycle:'均衡轮航',target:'赛程优先'}
const tips={rate:'比较每分钟的预计净利，优先发往收益更高的港口。',cycle:'优先拜访累计回款次数少的港口，相同时选净利较高的一程。',target:'优先补齐赛程中未完成的港口，其他时间按利润选港。'}
const grid=(label,value)=>'<div><small>'+label+'</small><b>'+value+'</b></div>'
const clock=seconds=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
const tooLate=(s,t)=>s.tick>=t.start
const needText=t=>Object.entries(t.need).map(([i,n])=>port(i)+' × '+n).join('　')
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n)
function install(game,back){
  const state=()=>game.state
  let tab=0,i=0,draft=null,editable=false,signature=''
  const result=r=>{
    if(r.ok){game.save();game.cue('claim');game.update()}
    else game.cue('bad')
    game.toast(r.message)
  }
  function pick(ship){
    const s=state(),d=s.dispatch
    i=ship
    const old=d.rules[i]
    draft=old?{...old,ports:old.ports.slice()}:{ports:V.ports.map((_,j)=>j).filter(j=>D.available(s,j)),min:0,reserve:0,batch:1,strategy:'rate'}
    editable=!old&&V.seals(s.fleet)>0&&!s.fleet.orders.some(o=>o.ship===i)
  }
  function show(t,keep=false){
    tab=t
    const s=state(),d=s.dispatch
    const y=keep?$('content').parentElement.scrollTop:0
    const nav='<nav class="ctrlNav">'+['排班','赛程','账本'].map((a,j)=>'<button data-view="'+j+'" aria-pressed="'+(j===tab)+'">'+a+'</button>').join('')+btn('controlBack','返回船队')+'</nav>'
    const bar='<div id="ctrlStatus"></div>'
    game.dialog('自动调度', '<section id="ctrlDesk">'+nav+bar+'<div id="ctrlMain"></div></section>')
    $('veil').classList.add('controlRoom')
    multi('view',j=>{if(j===0)pick(i);show(j)})
    bind('controlBack',()=>back(i))
    signature=''
    if(!tab)planner(s)
    refresh()
    $('content').parentElement.scrollTop=y
  }
  const hint=(s,j)=>{
    const o=s.fleet.orders.find(a=>a.ship===j)
    const r=s.dispatch.rules[j]
    if(o)return port(o.id)+' · '+(V.ready(s,o)?(r?'待结算':'已到港'):clock(V.left(s,o)))
    if(!r)return '手动 · 停泊'
    const q=D.choose(s,F.items,j)
    return q.ok?'候航 · '+port(q.q.id):'待命 · '+q.message
  }
  function inspectSupply(){
    const requests=draft.ports.map(id=>({name:port(id),note:V.names[i]+' · 每航次 '+draft.batch+' 批',
      need:V.quote(state(),F.items,i,id,draft.batch,true).need}))
    if(requests.length)root.Supply.open(game,{requests,back:()=>show(0),backLabel:'排班'})
  }
  function planner(s){
    const locked=!V.seals(s.fleet),active=s.dispatch.rules[i]
    const boats=s.fleet.berths.map((l,j)=>'<button data-berth="'+j+'" aria-pressed="'+(i===j)+'">'+shipIcon+'<span>'+V.names[j]+' · '+l+' 级<small id="berthState'+j+'"></small></span></button>').join('')
    const header='<div class="ctrlBoats">'+boats+'</div>'
    if(!editable&&!active){
      $('ctrlMain').innerHTML=header+'<div class="ctrlPanel"><h3>'+(locked?'首次回款后开放排班':'请先结算手动货单')+'</h3><p>'+(locked?'任选一处外港完成首次回款，即可授权船只按设置自动发船。新厂可用 8 份铁矿试航灯塔湾。':'这笔货单由你手动签发。返港后到船队领取回款，再来设置自动调度。')+'</p>'+btn('manualVoyage','前往航图 →','class="primary"')+btn('ctrlSupply','供货诊断 →')+'</div>'
      bind('manualVoyage',()=>back(i))
      bind('ctrlSupply',inspectSupply)
      multi('berth',j=>{pick(j);show(0,true)})
      return
    }
    const stop=active?'disabled':''
    const ports=V.ports.map((p,j)=>'<button data-route="'+j+'" aria-pressed="'+draft.ports.includes(j)+'" '+(!D.available(s,j)||active?'disabled':'')+'><span>'+p.name+'</span><b id="forecast'+j+'"></b></button>').join('')
    const mode=Object.entries(modes).map(([k,v],j)=>'<button data-mode23="'+j+'" aria-pressed="'+(draft.strategy===k)+'" '+stop+'>'+v+'</button>').join('')
    const amount=Array.from({length:V.capacity(s.fleet.berths[i])},(_,j)=>'<button data-batch="'+(j+1)+'" aria-pressed="'+(draft.batch===j+1)+'" '+stop+'>'+(j+1)+' 批</button>').join('')
    const input=(label,id,name,max)=>'<label>'+label+'<input id="'+id+'" inputmode="numeric" type="number" value="'+draft[name]+'" min="0" max="'+max+'" '+stop+'></label>'
    const recap=active?'<p>调度已生效，返港后自动回款。停排保留在途货物，改由你手动结算。</p>'+btn('ctrlStop','停止排班','class="stopSchedule"'):
      '<div id="trialPreview" aria-live="polite">试算未来 3 分钟，包含所有船只与实际产线，不改变存档。</div><div class="simActions">'+btn('ctrlPreview','试算 3 分钟')+btn('ctrlApply','启用排班','class="primary"')+'</div>'
    $('ctrlMain').innerHTML=header+'<div class="ctrlColumns"><section class="ctrlPanel"><h3>候选外港 <span>多选 · 预计净利</span></h3><div class="ctrlPorts">'+ports+'</div><h3>选港顺序</h3><div class="segments">'+mode+'</div><small id="modeTip">'+tips[draft.strategy]+'</small></section>'+
      '<section class="ctrlPanel"><h3>每航次装载量</h3><div class="segments">'+amount+'</div><div class="ctrlAmounts">'+input('最低净利 · 金','ctrlMin','min',99999)+input('付款后留存 · 金','ctrlReserve','reserve',99999999)+'</div><div id="ctrlPlan"></div>'+btn('ctrlSupply','供货诊断 →')+recap+'</section></div>'+
      '<small class="finePrint">每 5 模拟秒先回款再按泊位顺序购货。按当前报价锁价，不发亏损单。离线继续，暂停停航。不会自动购船或升级。</small>'
    multi('berth',j=>{pick(j);show(0,true)})
    const clear=()=>{set('trialPreview','方案已调整，可重新试算。');refresh()}
    multi('route',j=>{
      if(draft.ports.includes(j))draft.ports=draft.ports.filter(id=>id!==j)
      else draft.ports.push(j)
      document.querySelector('[data-route="'+j+'"]').setAttribute('aria-pressed',draft.ports.includes(j));clear()
    })
    const updateGroup=(key,j)=>document.querySelectorAll('[data-'+key+']').forEach(el=>el.setAttribute('aria-pressed',+el.getAttribute('data-'+key)===j))
    multi('mode23',j=>{draft.strategy=Object.keys(modes)[j];updateGroup('mode23',j);set('modeTip',tips[draft.strategy]);clear()})
    multi('batch',j=>{draft.batch=j;updateGroup('batch',j);clear()})
    for(const [id,k] of [['ctrlMin','min'],['ctrlReserve','reserve']])$(id).oninput=()=>{draft[k]=$(id).valueAsNumber;clear()}
    bind('ctrlSupply',inspectSupply)
    bind('ctrlPreview',()=>{
      const copy=F.decode(F.encode(state(),0),0).state
      const res=D.configure(copy,i,draft)
      if(!res.ok)return result(res)
      const before=copy.dispatch.trips,net=copy.dispatch.gross-copy.dispatch.cost
      copy.paused=false
      F.advance(copy,180)
      const a=copy.dispatch
      const wait=copy.fleet.orders.filter(o=>a.rules[o.ship]).length
      set('trialPreview','试算全队 · 自动回款 '+(a.trips-before)+' 次，净利 '+delta(a.gross-a.cost-net)+' 金，另有 '+wait+' 艘在途。')
    })
    bind('ctrlApply',()=>{
      const r=D.configure(state(),i,draft)
      if(r.ok){pick(i);show(0,true)}
      result(r)
    })
    bind('ctrlStop',()=>{
      const r=D.stop(state(),i)
      pick(i);show(0,true);result(r)
    })
  }
  function race(s){
    const d=s.dispatch,a=d.active,b=d.last
    let note='只计算计时开始后自动发出并在期限内回款的航次。60% / 80% / 100% 时限内完成，分别得三星、二星、一星。仅补发新增星级的奖金。'
    if(b&&!a)note=trialsName(b.id)+' · '+(b.won?'完成，用时 '+b.elapsed+' 秒，新增奖金 '+b.reward+' 金':'超时，可重新挑战')+'。'+note
    if(a){
      const t=D.trials[a.id]
      const meters=Object.entries(t.need).map(([k,n])=>port(k)+' '+a.visits[k]+'/'+n)
      note='<div class="raceLive"><b>'+t.name+'　<span id="raceTime"></span></b><span>'+meters.join('　')+'　净利 '+cash(a.net)+' / '+cash(t.profit)+'</span>'+btn('ctrlDrop','退出本次')+'</div>'
    }
    const cards=D.trials.map(t=>{
      const best=d.best[t.id],why=D.requirement(s,t)
      return '<section class="raceCard '+(a?.id===t.id?'inRace':'')+'"><h3>'+t.name+' <span>'+stars(D.points(t,best))+'</span></h3><small>'+needText(t)+'</small><div>'+t.seconds+' 秒 · 净利 '+cash(t.profit)+' 金</div><small>每星 +'+cash(t.reward)+' 金'+(best?'　纪录 '+best+' 秒':'')+'</small>'+
        (a?'':btn('race'+t.id,why||(best?'再挑战':'开始挑战'),why?'disabled':'data-race="'+t.id+'"'))+'</section>'
    }).join('')
    $('ctrlMain').innerHTML='<div class="raceInfo">'+note+'</div><div class="raceGrid">'+cards+'</div>'
    multi('race',j=>result(D.begin(state(),j)))
    bind('ctrlDrop',()=>result(D.abandon(state())))
  }
  const trialsName=id=>D.trials[id].name
  function ledger(s){
    const d=s.dispatch
    const bar=Math.max(1,...d.visits)
    const values=V.ports.map((p,id)=>'<div><b>'+d.visits[id]+'</b><div><i style="height:'+100*d.visits[id]/bar+'%"></i></div><small>'+p.name+'</small></div>').join('')
    const rows=d.log.map(e=>'<div class="logRow"><span>'+V.names[e.ship]+'<small>'+port(e.id)+' × '+e.n+'</small></span><span>−'+cash(e.cost)+'</span><span>'+cash(e.gross)+'</span><b>'+delta(e.gross-e.cost)+'</b></div>').join('')
    $('ctrlMain').innerHTML='<div class="ctrlColumns"><section class="ctrlPanel"><h3>自动回款分布 <span>累计 '+cash(d.trips)+' 次</span></h3><div class="routeBars">'+values+'</div><div class="ctrlStats">'+grid('购货及燃料',cash(d.cost))+grid('货款',cash(d.gross))+grid('净利',delta(d.gross-d.cost))+'</div><small>仅统计已结算的自动航次。手动贸易、船坞支出与赛程奖金独立计算。</small></section>'+
      '<section class="ctrlPanel"><h3>最近 12 次回款</h3><div class="logRow"><span>船只 / 外港</span><span>支出</span><span>货款</span><span>净利</span></div>'+(rows||'<p>尚无自动回款。前往排班设置航线。</p>')+'</section></div>'
  }
  function refresh(){
    if($('veil').hidden||!$('ctrlDesk'))return
    const s=state(),d=s.dispatch,a=d.active
    const tag=s.paused?'工厂已暂停':a?trialsName(a.id)+' · '+clock(Math.max(0,Math.ceil((a.start+D.trials[a.id].seconds*4-s.tick)/4))):'下轮调度 '+Math.ceil((D.next(s)-s.tick)/4)+' 秒'
    set('ctrlStatus',tag+'　|　'+d.rules.filter(Boolean).length+' 艘排班　|　★ '+D.stars(s)+'/27　|　'+cash(s.coins)+' 金')
    if(tab){
      const key=[d.trips,a?.id,d.last?.tick].join('/')
      if(key!==signature){signature=key;tab===1?race(s):ledger(s)}
      if(a)set('raceTime',!tooLate(s,a)?'准备中':s.paused?'已暂停':'计时中')
      return
    }
    s.fleet.berths.forEach((_,j)=>set('berthState'+j,hint(s,j)))
    if(!$('ctrlPlan'))return
    const invalid=!draft.ports.length||!$('ctrlMin').checkValidity()||!$('ctrlReserve').checkValidity()||!Number.isSafeInteger(draft.reserve)||!Number.isSafeInteger(draft.min)
    $('ctrlSupply').disabled=!draft.ports.length
    if(editable)$('ctrlPreview').disabled=$('ctrlApply').disabled=invalid
    const order=s.fleet.orders.find(o=>o.ship===i)
    const q=D.choose(s,F.items,i,draft)
    for(let j=0;j<6;j++){
      const offer=V.quote(s,F.items,i,j,draft.batch,true)
      const allowed=D.available(s,j)
      const low=Object.entries(offer.need).filter(([k,v])=>V.stock(s,k)<v)
      set('forecast'+j,allowed?(low.length?'缺'+F.items[low[0][0]].name+(low.length>1?'等':''):s.coins<offer.cost?'资金不足':delta(offer.net)):s.stage<V.ports[j].stage?'第 '+V.ports[j].stage+' 单':'星图导航')
    }
    set('ctrlPlan',invalid?'请选择外港并输入有效的整数。':order?'在航 · '+port(order.id)+'　锁定净利 '+delta(V.manifest(s,F.items,order).net):q.ok?'当前首选 · '+port(q.q.id)+'　支付 '+cash(q.q.cost)+'　净利 '+delta(q.q.net):'待命 · '+q.message)
  }
  function open(j=0){pick(j);show(0)}
  return {open,refresh}
}
root.Control={install}
})(globalThis,globalThis.FT,globalThis.Dispatch,globalThis.Voyages)
