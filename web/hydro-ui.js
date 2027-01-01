// The water console works on the active factory. Forecasts run on a disposable
// snapshot through the same command and clock as a real, offline trial.
;(function(F){
'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('zh-CN')
const img=k=>'<img alt="" src="icons/'+k+'.png">'
const coord=m=>m.x+','+m.z
const set=(id,t)=>{if($(id)&&$(id).textContent!==String(t))$(id).textContent=t}
const on=(id,fn)=>{if($(id))$(id).onclick=fn}
const btn=(id,text,style='')=>'<button id="'+id+'" class="'+style+'">'+text+'</button>'
const face=['→','↓','←','↑']
function install(game){
  const {ops,dialog,toast,inspect,save,cue,edit,dock}=game
  const demo=F.projects.salt
  const main=demo.tiles.find(t=>t.type==='pipe'&&t.x===117&&t.z===14)||demo.tiles.find(t=>t.type==='pipe')
  const center={...main,name:demo.name}
  let panelState=null,previous=null,anchor=null,forecast=null
  const focus=(t=center,select=false)=>{
    dock()
    ops.go(t,select?1.5:innerWidth<560?1.19:1.52)
    if(select)inspect(t.x,t.z)
  }
  const ref=point=>point&&F.get(game.state,point.x,point.z)
  const pick=key=>{const [x,z]=key.split(',').map(Number);focus({x,z},true)}
  function network(h,m){
    const id=m&&F.water(game.state,m)?.id
    return id&&h.networks.find(n=>n.id===id)
  }
  const focusAt=(n,m)=>m&&n.members.includes(m)?m:
    n.members.find(t=>t.type==='steam'||t.type==='crystal')||n.members[0]
  // A small spatial viewport stays usable even on a 128×128 connected plant.
  // Show other islands of pipe in this window too, so a break is visible.
  function schematic(n,m){
    const s=game.state,point=focusAt(n,m)
    let x0=F.SIDE,z0=F.SIDE,x1=0,z1=0
    for(const t of n.members){
      x0=Math.min(x0,t.x);x1=Math.max(x1,t.x)
      z0=Math.min(z0,t.z);z1=Math.max(z1,t.z)
    }
    const width=innerWidth<=560?6:8,height=4
    const clamp=(v,l,r)=>Math.min(r,Math.max(v,l))
    const left=clamp(Math.round(x1-x0<width?(x0+x1+1-width)/2:point.x-width/2),0,F.SIDE-width)
    const top=clamp(Math.round(z1-z0<height?(z0+z1+1-height)/2:point.z-height/2),0,F.SIDE-height)
    const links=[],nodes=[]
    for(let row=0;row<height;row++)for(let col=0;col<width;col++){
      const x=left+col,z=top+row,t=F.get(s,x,z)
      if(!t)continue
      const w=F.water(s,t)
      if(!w)continue
      const a=col*50+25,b=row*50+25
      for(const d of w.ports){
        const [dx,dz]=F.D[d]
        links.push('<path class="'+(w.online?'wet':'dry')+'" d="M'+a+' '+b+'l'+dx*25+' '+dz*25+'"/>')
      }
      const label=F.types[t.type].name+' '+coord(t)+' · '+F.status(s,t)
      nodes.push('<button data-wet="'+coord(t)+'" title="'+label+'" aria-label="'+label+
        '" class="waterUnit '+(w.online?'wet':'dry')+(t===point?' focal':'')+'" style="grid-column:'+(col+1)+';grid-row:'+(row+1)+'">'+
        img(t.type)+(t.type==='crystal'?'<i class="out'+t.dir+'">'+face[t.dir]+'</i>':'')+
        (t.type!=='pipe'?'<b>'+t.level+'</b>':'')+'</button>')
    }
    return '<div class="waterGrid" style="--cols:'+width+'"><svg viewBox="0 0 '+(50*width)+' 200" preserveAspectRatio="none" aria-hidden="true">'+links.join('')+'</svg>'+
      nodes.join('')+'</div>'
  }
  function pipeMap(h,n,m){
    const current=focusAt(n,m)
    const lines=h.networks.map(a=>'<option value="'+a.id+'" '+(a===n?'selected':'')+'>#'+a.id+' '+Industry.regionOf(a.members[0]).name+' · '+a.members.length+' 台'+(a.starved?' · 缺水':'')+'</option>').join('')
    const sidebar='<div class="waterFlow"><span>供水 <b>'+n.supply+'</b></span><span>需求 <b>'+n.demand+'</b></span><span>已分配 <b>'+n.used+'</b></span></div>'
    const tip=n.starved?(n.supply?'供水不足，升级泵或并联新泵':'缺少水源，检查干管或接入海水泵'):
      !n.supply?'孤立管段，接入水泵后才会供水':!n.demand?'接入电站或结晶塔消耗水量':'可再分配 '+(n.supply-n.used)+' 流量'
    const warn=n.members.find(t=>F.water(game.state,t).need&&!F.water(game.state,t).online)
    return '<div class="waterNav"><select id="waterNet" aria-label="切换水网">'+lines+'</select>'+sidebar+'</div>'+
      schematic(n,current)+
      '<div class="waterNav"><button id="waterInspect">'+img(current.type)+'<span>'+F.types[current.type].name+' '+coord(current)+' ↗<small id="waterNodeStatus"></small></span></button>'+
      '<div class="waterBrowse">'+btn('waterPrev','‹')+btn('waterNext','›')+'</div></div>'+
      '<div id="waterNote" class="'+(warn?'dry':'')+'">'+(warn?'<button data-wet="'+coord(warn)+'">'+n.starved+' 台停机 ↗</button> ':'')+tip+'</div>'
  }
  function trial(h,s){
    if(h.done)return '<div class="waterVictory">'+img('salt')+'<strong>全部试车通过</strong><span>已完成 '+h.stage+' 项联合试车。可继续扩建盐田，平衡水量与发电。</span></div>'
    const mission=h.mission,active=h.active
    const text=h.ready?'已达标':s.paused?'已暂停':active?'试车中':'待试车'
    const bar=(id,k,name,need)=>'<div class="waterGoal">'+img(k)+'<div><div class="waterNav"><span>'+name+'</span><b><strong id="'+id+'"></strong> / '+need+'</b></div><div class="track"><div id="'+id+'Bar"></div></div></div></div>'
    return '<div class="waterTrialHeader"><strong>'+mission.title+'</strong><span id="waterClock"></span></div>'+
      '<div class="waterNav"><b id="waterPhase">'+text+' · 项目 '+(h.stage+1)+' / '+h.total+'</b><b>奖励 +'+fmt(mission.reward)+'</b></div>'+
      '<p>'+mission.desc+(h.stage===0?' 首次领奖解锁商会盐业联采。':'')+'</p>'+
      bar('trialSalt','salt','海盐晶交付',mission.salt)+bar('trialBurn','oil','原油燃烧',mission.burn)+
      '<div class="waterActions">'+(h.ready?btn('waterClaim','领取奖励 +'+fmt(mission.reward),'primary'):
        (s.paused?btn('waterResume','继续生产','primary'):active?btn('waterRun','查看产线'):btn('waterStart','开始试车','primary'))+
        btn('waterPredict','试算'))+'</div>'+
      '<small id="waterPrediction" role="status">'+(h.ready?'成绩已锁定，可随时领取。':forecast||'只计本轮新增。合计所有水网，超时可免费重试。')+'</small>'
  }
  function project(s,q){
    const known=s.tech.includes('hydro'),possible=F.canResearch(s,'hydro')
    const canSeeMain=ref(main)?.type==='pipe'
    const price=known?(q.conflicts.length?'检查占地冲突':q.count?(q.ok?(q.count===demo.tiles.length?'建示范线':'补齐 '+q.count+' 台')+' · '+fmt(q.cost):q.message):'示范线已建成'):possible.ok?'研究海水热电':'查看研究条件'
    return '<div class="waterProject">'+btn('waterLocate',img('pump')+'<span>'+demo.name+' ↗<small>'+F.regions[demo.region].name+' · '+coord(main)+'</small></span>')+
      '<div class="waterProjectBtns">'+(known?btn('waterLine','两点铺管')+(canSeeMain?btn('waterPipe','检查干管'):''):'')+
      btn(known?'waterBuild':'waterResearch',price,q.ok||!known?'primary':'')+'</div></div>'
  }
  function intro(s){
    const known=s.tech.includes('hydro')
    return '<div class="waterIntro"><div>'+img('pump')+' → '+img('pipe')+' → '+img('steam')+' + '+img('crystal')+'</div>'+
      '<strong>'+(known?'接入第一条水网':'海水热电')+'</strong>'+
      '<p>'+(known?'可先建造示范线，或在水务栏选取设施自行布置。':'完成主线第 12 单，研究石油裂解，交付 12 份聚合物后即可研究。工业沙盒可直接试车。')+'</p>'+
      '<p>让水泵和输水管相邻。电站另收原油，结晶塔的出口朝向出货仓。</p></div>'
  }
  function forecastTrial(){
    const copy=F.decode(F.encode(game.state,0),0).state
    copy.paused=false
    let h=F.hydro(copy)
    if(h.ready||h.done)return
    if(!h.active){
      const r=F.startHydro(copy)
      if(!r.ok){toast(r.message);return}
      h=F.hydro(copy)
    }
    const mission=h.mission,button=$('waterPredict')
    // In large factories keep the camera and the real clock responsive, and
    // discard work if the panel or trial has since changed.
    button.disabled=true
    set('waterPrediction','正在试算本轮产能…')
    let seconds=(copy.hydro.active.end-copy.tick-copy.micros/250000)/4
    function run(){
      if($('veil').hidden||button!==$('waterPredict'))return
      const delta=copy.machines.length>2048?Math.min(seconds,3):seconds
      F.advance(copy,delta)
      seconds-=delta
      if(seconds>0){setTimeout(run,0);return}
      const finish=F.hydro(copy)
      const salt=finish.salt-h.salt+h.active.salt,burn=finish.burned-h.burned+h.active.burn
      forecast='预计'+(finish.ready?'达标':'未达标')+' · 盐晶 '+salt+'/'+mission.salt+'，烧油 '+burn+'/'+mission.burn+'。按当前设备连续生产。'
      set('waterPrediction',forecast)
      button.disabled=false
    }
    run()
  }
  function action(result){
    if(!result.ok){toast(result.message);return}
    save();cue('claim');forecast=null
    show(anchor)
    game.refresh()
    toast(result.message)
  }
  function show(at){
    const s=game.state,h=F.hydro(s),q=F.quote(s,'salt'),known=s.tech.includes('hydro')
    const n=(ref(at)&&network(h,ref(at)))||h.networks.find(a=>a.starved)||network(h,ref(main))||h.networks[0]
    const m=n?focusAt(n,ref(at)||ref(main)):null
    anchor=m
    const metric=(id,k,label)=>'<div>'+img(k)+'<span><small>'+label+'</small><strong id="'+id+'"></strong></span></div>'
    dialog('水务中心　·　'+h.networks.length+' 个水网',
      '<div id="waterDesk"><div class="waterStats">'+metric('waterKw','steam','燃油发电 · kW')+metric('waterBurn','oil','累计烧油')+metric('waterSalt','salt','海盐晶交付')+'</div>'+
      '<div class="waterPanes"><section class="waterMap">'+(n?pipeMap(h,n,m):intro(s))+'</section>'+
      '<section class="waterTrial">'+(known?trial(h,s):'<strong>从水泵到盐田</strong><p>海水泵一级供应 6 点流量。燃油电站用 3 点水和原油发电，结晶塔用 2 点水制盐。把盐晶送进仓库即可换取资金。</p><p>水网连通后，再挑战限时联合试车。原油消耗和盐晶交付都要达标。</p>')+'</section></div>'+
      project(s,q)+
      (h.stage?btn('waterGuild',img('salt')+'商会盐业联采已解锁　前往商会 ↗'):'')+
      '<details><summary>配水规则与升级建议</summary><p>水从四邻接口接通。青色表示有水，红色表示断水，金色箭头是结晶塔出货口。点图标可定位，左右切换同网设备。</p>'+
      '<p>各水网独立分配，先电站后结晶塔，同类按 Z 再按 X 从小到大供水。水量不够整台就停机。即使燃油短缺，已分给电站的水也不会转供。</p>'+
      '<p>一至三级泵分别供水 6、10、14，电站需水 3、4、5，塔需水 2、3、4。建议先升泵再扩产。缺油时检查原油传送带，缺电时用风机辅助启动。</p>'+
      '<p>示范线可在 117,13 追加出货朝 −Z 的塔，仓放在 117,12。升级和扩建前先核对水量，再用试算检查两项目标。</p></details></div>')
    $('veil').classList.add('wide','waterRoom')
    panelState=s
    previous=signature(h,s)
    if(n){
      const cycle=d=>show(n.members[(n.members.indexOf(m)+d+n.members.length)%n.members.length])
      $('waterNet').onchange=()=>show(h.networks.find(a=>a.id===+$('waterNet').value).members[0])
      on('waterInspect',()=>focus(m,true))
      for(const [id,d,title] of [['waterPrev',-1,'上一台'],['waterNext',1,'下一台']]){
        $(id).setAttribute('aria-label',title)
        $(id).disabled=n.members.length===1
        on(id,()=>cycle(d))
      }
      document.querySelectorAll('[data-wet]').forEach(b=>b.onclick=()=>pick(b.dataset.wet))
    }
    on('waterGuild',()=>{
      game.trade()
      $('quotes')?.lastElementChild?.scrollIntoView({block:'center'})
    })
    on('waterStart',()=>action(F.startHydro(game.state)))
    on('waterClaim',()=>action(F.claimHydro(game.state)))
    on('waterPredict',forecastTrial)
    on('waterRun',()=>focus(anchor||center))
    on('waterResume',game.togglePause)
    on('waterLocate',()=>focus())
    on('waterPipe',()=>focus(main,true))
    on('waterLine',()=>{dock();ops.pipe()})
    on('waterResearch',()=>F.canResearch(game.state,'hydro').ok?action(F.research(game.state,'hydro')):ops.technology('hydro'))
    if(known){
      $('waterBuild').disabled=!q.conflicts.length&&!q.ok
      if(!q.conflicts.length&&q.count)$('waterBuild').dataset.cost=q.cost
      on('waterBuild',()=>{
        if(q.conflicts.length)return ops.project('salt')
        const r=F.construct(game.state,'salt')
        if(r.ok)focus()
        edit(r,'place')
      })
    }
    update(h,s)
  }
  function signature(h,s){
    return [h.stage,h.ready,!!h.active,s.paused,innerWidth<=560].join('/')
  }
  function update(h,s){
    set('waterKw',fmt(h.kw));set('waterBurn',fmt(h.burned));set('waterSalt',fmt(h.salt))
    if(anchor)set('waterNodeStatus',F.status(s,anchor))
    if($('waterResearch')&&F.canResearch(s,'hydro').ok)set('waterResearch','研究海水热电')
    const build=$('waterBuild')
    if(build?.dataset.cost){
      const cost=+build.dataset.cost
      if((s.coins>=cost)===build.disabled){show(anchor);return}
      if(build.disabled)set('waterBuild','资金不足，还差 '+fmt(cost-s.coins))
    }
    if(!h.mission||!$('trialSalt'))return
    const {mission,active}=h
    const seconds=active?active.seconds:mission.seconds
    set('waterClock',(h.ready?'剩余 ':'')+seconds+' 秒')
    for(const [id,key] of [['trialSalt','salt'],['trialBurn','burn']]){
      const value=active?active[key]:0
      set(id,value)
      $(id+'Bar').style.width=Math.min(100,value/mission[key]*100)+'%'
    }
  }
  function refresh(){
    const s=game.state
    const active=s.hydro.active,ready=!!active?.finish
    $('hydro').classList.toggle('due',ready)
    $('hydro').classList.toggle('running',!!active&&!ready)
    if($('veil').hidden||!$('waterDesk'))return
    const h=F.hydro(s)
    if(panelState!==s||previous!==signature(h,s)){
      forecast=null;show(anchor)
    }else update(h,s)
  }
  function open(at){
    forecast=null;show(at)
  }
  on('hydro',()=>open())
  return {open,refresh}
}
globalThis.HydroUI={install}
})(FT)
