// Fleet desk. The maritime chart uses schematic routes, not construction cells.
;(function(root,F,V){
'use strict'
const $=id=>document.getElementById(id)
const money=n=>n.toLocaleString('zh-CN')
const signed=n=>(n>=0?'+':'')+money(n)
const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
const icon=k=>'<img alt="" src="icons/'+(k==='motor'?'item-motor':k)+'.png">'
const buttons=(attr,fn)=>document.querySelectorAll('[data-'+attr+']').forEach(el=>el.onclick=()=>fn(+el.getAttribute('data-'+attr)))
const set=(id,value)=>{const el=$(id);if(el&&el.textContent!==String(value))el.textContent=value}
const on=(id,fn)=>{if($(id))$(id).onclick=fn}
const price=(s,id)=>V.price(s,id)+'%'
const cargo=(s,need,settling=false,desk=null)=>Object.entries(need).map(([k,q])=>{
  const have=V.stock(s,k)
  const row=icon(k)+'<b>'+F.items[k].name+'</b> × '+q
  if(settling)return '<div class="crate">'+row+'</div>'
  const stock='<span '+(desk==='fleet'?'id="supply-'+k+'" ':'')+'class="'+(have<q?'low':'')+'">可购 '+money(have)+'</span>'
  if(desk===null)return '<div class="crate">'+row+stock+'</div>'
  return '<button class="crate" data-supply="'+k+'" data-desk="'+desk+'">'+row+stock+'<i>诊断 ›</i></button>'
}).join('')
const paths=V.ports.map(p=>{
  const mx=(p.x+267)/2+(p.y-162)*.19,my=(p.y+162)/2-(p.x-267)*.19
  return {d:'M267 162 Q'+mx+' '+my+' '+p.x+' '+p.y,
    point:t=>[(1-t)**2*267+2*t*(1-t)*mx+t*t*p.x,(1-t)**2*162+2*t*(1-t)*my+t*t*p.y]}
})
// Small stacked silhouettes give each coast a shelf and a sunlit ridge.
function isle(x,y,scale,rot,roughness){
  const loop=Array.from({length:19},(_,n)=>{
    const r=19+4*Math.cos(n*3.8+roughness)+4*Math.sin(n*1.7+rot),a=n*2*Math.PI/19
    return (Math.cos(a)*r*1.45).toFixed(1)+','+(Math.sin(a)*r).toFixed(1)
  }).join(' ')
  return '<g transform="translate('+x+' '+y+') rotate('+rot+') scale('+scale+')">'+
    ['#146483','#1c8291','#76b4aa','#eac990','#537c69','#315e54'].map((c,i)=>'<polygon points="'+loop+'" transform="translate(0 '+[3,2,1,0,-1,-3][i]+') scale('+[2.05,1.51,1.16,1,.88,.67][i]+')" fill="'+c+'"/>').join('')+
    '<path d="M-17 6L-6 -11 1 -4 10 -12 19 7Z" fill="#8a9875"/><path d="M-6 -11L-3 5-17 6ZM10 -12L18 6 10 2Z" fill="#d5cb9a"/></g>'
}
const coasts=[[8,136,.8,20],[156,6,.7,44],[442,5,.72,-34],[366,24,.3,15],[497,166,.5,12],[515,278,1,42],[366,305,.54,-48],[92,293,.75,72],[152,248,.22,34],[201,122,.26,-34],[340,186,.34,4],[39,241,.35,21],[227,209,.21,32],[20,13,.59,90],[263,150,.78,55],[247,168,.27,12],[280,163,.34,-80]]
const rose='<g transform="translate(38 43)"><circle r="21"/><circle r="16"/><path d="M-27 0H27M0 -25V25M-14 -14L14 14M14 -14L-14 14"/><path fill="#ffc464" d="M0 -21L5 4 0 0-5 4Z"/><path fill="#bde5df" d="M0 21L5 -4 0 0-5 -4Z"/><text y="-26" text-anchor="middle" fill="#c3f1eb" stroke="none">N</text></g>'
function chart(s,selected){
  const f=s.fleet
  const edges=paths.map(({d},i)=>'<path d="'+d+'" class="journey '+(i===selected?'chosen':'')+'"/>').join('')
  const ships=f.orders.map(o=>'<g id="hull'+o.ship+'" class="hull"><path d="M-9 10L-2 3M0 12V6M9 10L2 3" stroke="#def9ff" stroke-width="2"/><path d="M0 -14L7 -2 6 8H-6L-7 -2Z" stroke="#082b39" stroke-width="2" fill="'+['#fff6ca','#7affdd','#ffab71'][o.ship]+'"/><rect x="-4" y="-4" width="8" height="7" rx="2" fill="#b95532"/></g>').join('')
  const pins=V.ports.map((p,i)=>'<button style="left:'+p.x/5.34+'%;top:'+p.y/3.1+'%" data-destination="'+i+'" aria-pressed="'+(i===selected)+'" class="pier '+(p.stage>s.stage?'sealed':'')+'">'+p.name+'<b id="rate'+i+'">'+(p.stage>s.stage?'第 '+p.stage+' 单':price(s,i))+'</b></button>').join('')
  return '<div class="ocean"><svg viewBox="0 0 534 310" role="img" aria-label="六条外海航线，中心为母港"><defs><pattern id="net" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" stroke="#aff7ff" opacity=".13" fill="none"/></pattern></defs><rect width="534" height="310" fill="url(#net)"/><g stroke="#8eb9b7" stroke-width=".7" opacity=".85" fill="none">'+rose+'</g>'+coasts.map((a,i)=>isle(...a,i)).join('')+edges+'<circle cx="267" cy="162" r="7" fill="#ffcc65" stroke="#08354b" stroke-width="3"/>'+ships+'</svg><span class="homeHarbour">母港</span>'+pins+'</div>'
}
function install(game){
  const current=()=>game.state
  const room=root.Control.install(game,j=>{ship=j;n=1;last=current();show()})
  let ship=0,id=0,n=1,last=null,displayed=''
  const finish=r=>{
    if(r.ok){game.save();game.cue('claim');game.update()}
    else game.cue('bad')
    game.toast(r.message,3000)
  }
  function pane(name,content,keep=false){
    const scroll=$('content').parentElement.scrollTop
    game.dialog(name,content)
    $('veil').classList.add('admiralty')
    if(keep)$('content').parentElement.scrollTop=scroll
  }
  function status(s){
    const v=V.stats(s)
    return '<div class="seaHead"><b>航印 '+v.seals+' / 18</b><span>完成 '+v.trips+' 航次</span><span>净利 '+signed(v.profit)+'</span><strong id="fleetCash">'+money(s.coins)+' 金</strong></div>'
  }
  function selectBoat(s){
    const f=s.fleet
    return '<div class="vessels">'+f.berths.map((l,i)=>'<button data-boat="'+i+'" aria-pressed="'+(i===ship)+'">'+icon('vessel')+'<span>'+V.names[i]+' · '+l+' 级<small id="boat'+i+'">停泊</small></span></button>').join('')+
      '<button id="yard">造船与升级 ↗</button></div>'
  }
  function show(keep=false){
    const s=current(),f=s.fleet
    n=Math.min(n,V.capacity(f.berths[ship]))
    const o=f.orders.find(t=>t.ship===ship)
    if(o)id=o.id
    const p=V.ports[id],q=o?V.manifest(s,F.items,o):V.quote(s,F.items,ship,id,n)
    const marks=f.visits[id]
    const next=[1,3,8].find(t=>marks<t)
    const nav='<div class="cargoName"><span>'+p.name+'<small>'+p.tag+' · '+(next?'距新航印 '+(next-marks)+' 次':'航印齐全')+'</small></span><b>'+q.pct+'%</b></div>'
    const moneyLine='<div class="return"><span>装船与燃料 <b>−'+money(q.cost)+'</b></span><span>回款 <b>'+money(q.gross)+'</b></span><span>净利 <b class="'+(q.net>=0?'high':'low')+'">'+signed(q.net)+'</b></span></div>'
    const locked=!o&&q.ok===false
    const picking='<div class="loadAmount"><span>装载批数</span>'+Array.from({length:V.capacity(f.berths[ship])},(_,i)=>'<button data-load="'+(i+1)+'" aria-pressed="'+(n===i+1)+'">'+(i+1)+'</button>').join('')+'<span>'+q.seconds+' 秒</span></div>'
    const managed=s.dispatch.rules[ship]
    const target=managed?'<button class="action primary" id="ctrlCurrent">已排班 · 查看调度 →</button>':o?'<div class="sailing"><b id="eta"></b><div class="strip"><i id="seaProgress"></i></div></div><button id="unload" class="action primary" '+(q.ready?'':'disabled')+'>结算回款</button>':
      '<button id="embark" class="action primary" '+(locked?'disabled':'')+'>'+(locked?q.message:'核对并启航 →')+'</button>'
    const detail='<aside class="manifest">'+nav+(o?'':picking)+cargo(s,q.need,!!o,'fleet')+moneyLine+target+'</aside>'
    const outlook=Array.from({length:5},(_,i)=>'<span>'+(i?'第 '+i+' 轮':'当前')+'<b>'+V.price(s,id,i)+'%</b></span>').join('')
    const right='<div class="marketSeries">'+outlook+'</div><div class="marketMeta"><b id="seaClock"></b><span>不再发船时的报价</span></div>'
    const below='<div class="captain"><button id="seaBook">航海日志</button><button id="control" title="自动调度 J">自动调度</button><button id="findCargo">'+(id===5?'定位航海仪产线':'供货诊断')+' ↗</button></div>'
    pane('远洋船队',status(s)+selectBoat(s)+'<div id="dispatch"><section>'+chart(s,id)+right+'</section>'+detail+'</div>'+below,keep)
    buttons('boat',i=>{ship=i;n=1;show(true)})
    buttons('destination',i=>{
      if(o&&o.id!==i){game.toast('当前船只在航，请切换空闲船只');return}
      id=i;show(true)
    })
    buttons('load',k=>{n=k;show(true)})
    on('control',()=>room.open(ship));on('ctrlCurrent',()=>room.open(ship))
    on('yard',yard);on('seaBook',guide)
    const inspect=item=>root.Supply.open(game,{item,requests:[{name:p.name,note:(o?'同航次补货 ':'')+(o?.n||n)+' 批',need:q.need}],back:()=>show(),backLabel:'船队'})
    document.querySelectorAll('[data-supply]').forEach(b=>b.onclick=()=>inspect(b.dataset.supply))
    on('findCargo',()=>{
      if(id!==5)return inspect()
      const line=root.Supply.snapshot(s,'navigator').lines[0]
      if(line)return game.ops.go({...line.source,name:'导航装配台'},1.25)
      if(!s.tech.includes('navigation'))return game.ops.technology('navigation')
      game.ops.project('navigator')
    })
    on('embark',()=>confirm(q))
    on('unload',()=>{
      const r=V.collect(s,F.items,ship)
      finish(r);show()
    })
    displayed=signature(s)
    tick(s)
  }
  function confirm(q){
    const s=current()
    game.dialog('启航确认 · '+V.ports[id].name,'<p>'+V.names[ship]+' 将按原价回购 '+money(q.purchase)+' 金的已交付货物，并支付 '+q.fuel+' 金燃料费。航行 '+q.seconds+' 模拟秒，返港后可结算。</p>'+cargo(s,q.need)+
      '<p>本轮报价 '+q.pct+'%，回款 '+money(q.gross)+' 金。<b class="'+(q.net<0?'low':'high')+'">'+(q.net<0?'预计亏损 ':'预计净利 +')+money(Math.abs(q.net))+' 金</b>。成交时锁定，无法中途撤回。</p><div class="pair"><button class="action" id="seaCancel">暂不启航</button><button class="action '+(q.net<0?'danger':'primary')+'" id="sail">支付 '+money(q.cost)+' 并启航</button></div>')
    on('seaCancel',()=>show())
    on('sail',()=>{finish(V.launch(s,F.items,q));show()})
  }
  function yard(){
    const s=current(),f=s.fleet
    const cards=V.names.slice(0,f.berths.length+1).map((name,i)=>{
      const l=f.berths[i]||0,b=V.shipQuote(s,F.items,i)
      return '<div class="refit"><div class="cargoName">'+icon('vessel')+'<span>'+name+'<small>'+(l?l+' 级 · 载 '+V.capacity(l)+' 批':'新船')+'</small></span></div>'+
        (b.need?'<p>需要 '+b.required+' 枚航印 · '+money(b.cost)+' 金</p>'+cargo(s,b.need,false,i)+'<button class="action '+(b.ok?'primary':'')+'" data-refit="'+i+'" '+(b.ok?'':'disabled')+'>'+(b.ok?(l?'升级至 '+b.level+' 级':'购入新船'):b.message)+'</button>':'<p>已升至最高级</p>')+'</div>'
    }).join('')
    pane('船坞 · 建造与改装',status(s)+'<p>每个港口完成第 1、3、8 航次各得一枚航印。二级船可装两批，航时缩短约 15%。三级船可装四批，航时缩短约 30%。航印永久保留。</p><div class="refits">'+cards+'</div><div class="captain"><button id="checkYard">刷新库存</button><button id="returnFleet">返回航图</button></div>')
    on('returnFleet',()=>show());on('checkYard',yard)
    document.querySelectorAll('[data-supply]').forEach(b=>b.onclick=()=>{
      const berth=+b.dataset.desk,plan=V.shipQuote(s,F.items,berth)
      root.Supply.open(game,{item:b.dataset.supply,requests:[{name:V.names[berth],note:plan.level===1?'购船用料':'升级用料',need:plan.need}],back:yard,backLabel:'船坞'})
    })
    buttons('refit',i=>{
      const b=V.shipQuote(s,F.items,i)
      if(!b.ok)return yard()
      game.dialog('确认船坞订单','<p>支付 '+money(b.cost)+' 金（含物料回购），'+V.names[i]+(b.level===1?'将加入船队':'将升级至 '+b.level+' 级')+'。</p>'+cargo(s,b.need)+'<div class="pair"><button id="cancelBuild" class="action">取消</button><button id="commission" class="action primary">确认支付</button></div>')
      on('cancelBuild',yard)
      on('commission',()=>{finish(V.upgrade(s,F.items,i,b.level));yard()})
    })
  }
  function guide(){
    const s=current(),v=V.stats(s)
    pane('航海日志 · '+(v.seals===18?'群岛领航员':v.seals>=7?'远洋船长':'见习船长'),status(s)+
      '<div class="passport">'+V.ports.map((p,i)=>'<button data-log="'+i+'">'+p.name+'<small>'+s.fleet.visits[i]+' 航次</small><span>'+[1,3,8].map(n=>'<i class="'+(s.fleet.visits[i]>=n?'stamped':'')+'">'+n+'</i>').join('')+'</span></button>').join('')+'</div>'+
      '<p>先在出货仓交付产品。点选港口，以原价回购货物装船。每件只可回购一次，主线、研究和商会记录保留。初次去灯塔湾需交付 8 份铁矿。原矿缺货时，把采矿机出口直连出货仓。</p><p>行情每 90 模拟秒更新。每向同一港发出一批货，其后报价减少 8 个百分点，最多减少 48 点。每轮恢复 8 点。先比较航程、成本和下轮报价，亏损航次也可积累航印。</p><p>签发时锁定回款，暂停冻结船期。离线会推进航程，最多 8 小时。船到港后在船队面板结算，收到货款才可再次发船。每港第 1、3、8 次结算各授一印，集齐 18 印即为群岛领航员。</p><button id="logBack" class="action primary">返回船队</button>')
    on('logBack',()=>show())
    buttons('log',i=>{const idle=s.fleet.berths.findIndex((_,j)=>!s.fleet.orders.some(o=>o.ship===j));if(idle!==-1){ship=idle;id=i;n=1}show()})
  }
  function tick(s){
    const f=s.fleet
    set('seaClock',s.paused?'已暂停':'换价 '+clock(V.stats(s).refresh))
    set('fleetCash',money(s.coins)+' 金')
    for(const [k,qty] of Object.entries(V.ports[id].cargo)){
      const have=V.stock(s,k)
      set('supply-'+k,'可购 '+money(have))
      $('supply-'+k)?.classList.toggle('low',have<qty*n)
    }
    f.berths.forEach((_,i)=>{
      const o=f.orders.find(t=>t.ship===i)
      if(!o){if(s.dispatch.rules[i])set('boat'+i,'自动 · 待命');return}
      const m=V.manifest(s,F.items,o),p=paths[o.id]
      set('boat'+i,(s.dispatch.rules[i]?'自动 · ':'')+(m.ready?'已到港':clock(m.left)+' · '+V.ports[o.id].name))
      if(i===ship){
        set('eta',m.ready?'货款可结算':(s.paused?'已暂停 · ':'返港还需 ')+clock(m.left))
        if($('unload'))$('unload').disabled=!m.ready
        if($('seaProgress'))$('seaProgress').style.width=(m.progress*100)+'%'
      }
      const t=1-Math.abs(1-m.progress*2)
      const [x,y]=p.point(t),[a,b]=p.point(t+.005)
      if($('hull'+i))$('hull'+i).setAttribute('transform','translate('+x+' '+y+') rotate('+(Math.atan2(b-y,a-x)*180/Math.PI+(m.progress>=.5?270:90))+')')
    })
  }
  function signature(s){
    const f=s.fleet
    if(f.orders.some(o=>o.ship===ship))return 'ship-'+Math.floor(s.tick/360)+'/'+f.orders.map(o=>o.ship+'-'+o.start).join(',')
    const q=V.quote(s,F.items,ship,id,n)
    return q.key+' '+q.message+' '+f.orders.map(o=>o.ship+'-'+o.start).join(',')+' '+s.dispatch.trips
  }
  function refresh(){
    const s=current(),f=s.fleet
    room.refresh()
    const arrived=f.orders.filter(o=>!s.dispatch.rules[o.ship]&&V.ready(s,o)).length
    set('fleetLabel',arrived?'到港':s.dispatch.rules.some(Boolean)?'调度':f.orders.length?'在航':'船队')
    $('fleet').classList.toggle('due',!!arrived)
    if(!$('veil').hidden&&$('dispatch')){
      if(signature(s)!==displayed)show(true)
      else tick(s)
    }
  }
  function open(destination){
    const s=current(),f=s.fleet
    if(last!==s){ship=0;id=s.stage>=25?4:0;last=s;n=1}
    const ready=f.orders.find(o=>!s.dispatch.rules[o.ship]&&V.ready(s,o))
    if(Number.isInteger(destination)){id=destination;ship=0;n=1}
    else if(ready)ship=ready.ship
    if(ship>=f.berths.length)ship=0
    show()
  }
  on('fleet',open)
  return {open,refresh,control:()=>room.open(0)}
}
root.Fleet={install}
})(globalThis,globalThis.FT,globalThis.Voyages)
