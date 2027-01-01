(() => {
'use strict'
const $=id=>document.getElementById(id)
const paths={
 drop:'M12 2Q4 11 4 14a8 8 0 0 0 16 0Q20 11 12 2ZM8 14q0 4 4 4',
 fleet:'M2 20q2 2 5 0t5 0q3 2 5 0t5 0M3 11l9-3 9 3-3 6H6ZM7 9V5h10v4M12 2v3m0 3v9',
 trade:'M3 9h18L12 3 3 9ZM4 21h16M6 18v-6m4 6v-6m4 6v-6m4 6v-6',day:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0',
 night:'M20.5 13A9 9 0 1 1 11 3.5a7.5 7.5 0 0 0 9.5 9.5Z',auto:'M12 3a9 9 0 1 0 .01 0M12 7v5l3 2',
 map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',lab:'M9 3h6M10 3v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',project:'M4 9l8-5 8 5-8 5zM4 13l8 5 8-5M4 17l8 5 8-5',
 anchor:'M12 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6v13M8 11h8M3 14q0 6 9 7 9-1 9-7l-3 2M3 14l3 2',copy:'M9 9h12v12H9zM5 15H3V3h12v2',book:'M12 6Q8 3 3 4v15q5-1 9 2 4-3 9-2V4q-5-1-9 2v15',
 bolt:'M13 2 4 14h7l-1 8 10-13h-8z',wave:'M2 7q2.5 3 5 0t5 0t5 0t5 0 M2 12q2.5 3 5 0t5 0t5 0t5 0 M2 17q2.5 3 5 0t5 0t5 0t5 0',
 play:'M6 4v16l14-8z',pause:'M8 5v14m8-14v14',sound:'M3 9v6h4l5 4V5L7 9zM16 8q4 4 0 8M19 5q7 7 0 14',mute:'M3 9v6h4l5 4V5L7 9zM16 10l5 5m0-5-5 5',
 menu:'M4 6h16M4 12h16M4 18h16',chevron:'M9 6l6 6-6 6',plus:'M5 12h14M12 5v14',minus:'M5 12h14',turn:'M21 11a9 9 0 1 0-3 7M21 4v7h-7',
 home:'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',help:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01',
 pointer:'M4 3l16 9-7 1-4 7z',remove:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 close:'M6 6l12 12M6 18 18 6',pin:'M5 10a7 7 0 0 1 14 0c0 5-7 12-7 12S5 15 5 10M10 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 upgrade:'M5 13l7-7 7 7 M5 19l7-7 7 7',check:'M4 13l5 5L20 6'
}
const icon=key=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[key]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const img=key=>'<img src="icons/'+key+'.png" alt="">'
const fmt=n=>n.toLocaleString('zh-CN')
const mainKey='foundrytide.v1',pref=mainKey+'.muted',activeKey='foundrytide.active'
let id,vault,training,ops,exchange,fleet,mentor,waterDesk,sandbox=false,group=0
const prefs={light:'auto',eco:false,guide:true,ambience:24,sfx:75}
const settings='foundrytide.display.2'
try{
  const old=JSON.parse(localStorage.getItem(settings))
  if(old)for(const k of Object.keys(prefs)){
    if(k==='light'){if(['auto','day','night'].includes(old.light))prefs.light=old.light}
    else if(typeof prefs[k]==='boolean'){if(typeof old[k]==='boolean')prefs[k]=old[k]}
    else if(Number.isInteger(old[k])&&old[k]>=0&&old[k]<=100)prefs[k]=old[k]
  }
}catch{}
function persistPrefs(){
  try{localStorage.setItem(settings,JSON.stringify(prefs))}catch{}
}
const families=[
 ['基础',['belt','miner','furnace','press','coil','assembler','splitter','hub','power']],
 ['材料',['miner','smelter','kiln','refinery','etcher','solar']],
 ['精工',['motor','battery','lab','turbine','shipyard','compass']],
 ['物流',['belt','splitter','hub','sender','receiver','power']],
 ['水务',['pump','pipe','steam','crystal','miner','belt','hub','power']]
]
const canRotate=type=>!['hub','power','sender','pump','pipe','steam'].includes(type)
let types=families[0][1]
const itemKey=k=>k==='motor'?'item-motor':k
function selectSlot(isSandbox){
  sandbox=isSandbox
  id=sandbox?'foundrytide.empire.v2':mainKey
  vault=Vault.open({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)},id)
  try{localStorage.setItem(activeKey,sandbox?'sandbox':'campaign')}catch{}
}
function fresh(){
  return sandbox?FT.decode(JSON.stringify(globalThis.FTSeed),0).state:FT.create()
}
function home(){
  world.center(11,11.5,true)
  if(sandbox)world.focus(FT.regions[4],innerWidth<560?.63:.52)
  else if(state.stage>=6)world.focus(FT.regions[FT.order(state).region],.72)
}
function renderBuild(){
  types=families[group][1]
  $('families').innerHTML=families.map(([name],i)=>'<button data-group="'+i+'" class="'+(i===group?'chosen':'')+'">'+name+'</button>').join('')
  document.querySelectorAll('[data-group]').forEach(b=>b.onclick=()=>{group=+b.dataset.group;renderBuild();mode('select')})
  $('build').innerHTML=types.map((k,i)=>{
    const unlocked=FT.unlocked(state,k)
    return '<button data-mode="'+k+'" title="'+(i+1)+' · '+FT.types[k].desc+'" class="'+(unlocked?'':'locked')+'">'+img(k)+FT.types[k].name+'<small>'+(unlocked?FT.types[k].cost:'待研究')+'</small></button>'
  }).join('')
  $('build').scrollLeft=0
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>mode(tool===b.dataset.mode?'select':b.dataset.mode))
}
const dirText=['+X','+Z','−X','−Z']
const labels={place:'建造',rotate:'转向',upgrade:'升级',remove:'拆除'}
const canvas=$('view')
let world
try {world=new World(canvas)}catch(e){
  $('loading').textContent='三维场景初始化失败。请打开硬件加速，并使用支持 WebGL 的新版浏览器或系统 WebView。'
  console.error(e);return
}
let state,tool='select',dir=0,sel=null,hover=null,speed=1,last=performance.now(),nextUI=0,hiddenAt=null,hiddenSave=null,toastTimer=0,silent=false
let ctx=null,primed=false
const ambience=new Audio('harbor.mp3')
ambience.loop=true;ambience.volume=prefs.ambience/100
function applyView(){
  world.lightMode=prefs.light
  world.eco=prefs.eco;world.resize()
  $('light').innerHTML=icon(prefs.light)
  $('light').title='照明 · '+({auto:'自动昼夜',day:'白天',night:'夜晚'})[prefs.light]
}
function changeLight(){
  prefs.light={auto:'day',day:'night',night:'auto'}[prefs.light]
  persistPrefs();applyView();toast($('light').title)
}
applyView()
$('light').onclick=changeLight
try{silent=localStorage.getItem(pref)==='1'}catch{}
function audioState() {
  $('audio').innerHTML=icon(silent?'mute':'sound')
  if(!silent&&primed&&state&&!state.paused&&hiddenAt===null&&!recovery.busy)ambience.play().catch(()=>{})
  else ambience.pause()
}
function cue(type) {
  if(!ctx||!prefs.sfx||silent||ctx.state!=='running')return
  const [freq,duration,vol]=({place:[510,.11,.085],remove:[225,.135,.083],claim:[1040,.22,.059],bad:[140,.14,.068],click:[670,.05,.034]})[type]||[710,.07,.05]
  const now=ctx.currentTime,osc=ctx.createOscillator(),a=ctx.createGain()
  osc.type='triangle';osc.frequency.setValueAtTime(freq,now)
  osc.frequency.exponentialRampToValueAtTime(freq*(type==='claim'?1.52:.45),now+duration)
  a.gain.setValueAtTime(vol*prefs.sfx/75,now);a.gain.exponentialRampToValueAtTime(.00015,now+duration)
  osc.connect(a).connect(ctx.destination);osc.start();osc.stop(now+duration+.01)
}
function unlock() {
  primed=true
  try{ctx=ctx||new AudioContext();if(ctx.state==='suspended')ctx.resume().catch(()=>{})}catch{}
  audioState()
}
function toast(msg,delay=2300){
  clearTimeout(toastTimer);$('message').textContent=msg;$('message').hidden=false
  toastTimer=setTimeout(()=>$('message').hidden=true,delay)
}
function save(force=false){
  if(recovery.busy||!state)return false
  if(training?.current)return true
  let ok=false
  try{ok=vault.save(FT.encode(state),force===true)}catch{}
  $('saveAlert').hidden=ok
  return ok
}
function recover(){
  const corrupt=vault.issue==='corrupt'
  const msg=corrupt?'主档和备份均无法读取，已打开临时工厂。原始存档保留，自动写入已停止。':
    vault.issue==='stale'?'当前存档已被另一个窗口更新，已停止自动写入。可以导出本窗口的进度，或放弃这里的改动，读取本机最新快照。':
    '本机存储不可用或空间不足，自动写入失败。请先导出工厂，再检查空间或浏览器权限。'
  dialog('进度未保存','<p>'+msg+'</p><button id="keepText" class="action primary">导出当前工厂或导入备份</button>'+
    (corrupt?'<button id="original" class="action">查看原始存档</button>':'')+
    '<button id="reload" class="action">放弃本窗口更改，重新读取</button>'+
    (corrupt?'<button id="discard" class="action danger">用当前工厂替换损坏存档</button>':''))
  $('keepText').onclick=transfer
  $('reload').onclick=()=>{selectSlot(sandbox);load()}
  if($('original'))$('original').onclick=()=>{
    dialog('原始存档','<p>分别保留这两份文本，便于后续恢复。</p><textarea id="broken" readonly></textarea><textarea id="brokenBackup" readonly></textarea>')
    $('broken').value=localStorage.getItem(id)||'';$('brokenBackup').value=localStorage.getItem(id+'.backup')||''
  }
  if($('discard'))$('discard').onclick=()=>{
    dialog('覆盖不可读存档','<p>确认已另存原始文本。覆盖后将从当前工厂继续保存。</p><button id="force" class="action danger">确认覆盖</button>')
    $('force').onclick=()=>{if(save(true))close();else recover()}
  }
}
$('saveAlert').onclick=recover
const recovery=Recovery.install({
  get state(){return state},get ops(){return ops},dialog,toast,quiet:()=>ambience.pause(),
  slot:()=>sandbox?'工业沙盒':'主线'
})
const checkpoint=raw=>({raw,job:FT.prepareRestore(raw)})
function load(notice){
  function launchTraining(){
    if(!notice&&Number.isInteger(enterDrill)&&enterDrill>=1&&enterDrill<=Drills.levels.length){const j=enterDrill-1;enterDrill=0;training.start(j)}
  }
  const result=vault.load(checkpoint)
  if(!result){
    replace(fresh())
    if(notice)toast(notice)
    launchTraining()
    return
  }
  recovery.restore(result.data,r=>{
    replace(r.state)
    if(result.recovered)toast('主存档异常，已恢复上一份备份',4700)
    else if(r.seconds>=12||r.ledger.contract)recovery.announce(r)
    else if(notice)toast(notice)
    launchTraining()
  })
}
function suspend(){
  if(recovery.suspend()||hiddenAt!==null||!state)return
  hiddenAt=Date.now();hiddenSave=training.current?null:FT.encode(state,hiddenAt)
  save();audioState()
}
function resume(){
  if(document.hidden||recovery.resume()||hiddenAt===null)return
  if(training.current){
    hiddenAt=hiddenSave=null;last=performance.now();audioState();return
  }
  const raw=hiddenSave
  hiddenAt=null;hiddenSave=null
  if(vault.changed()&&!vault.issue){
    selectSlot(sandbox);load('已同步其他窗口保存的工厂');return
  }
  recovery.restore(checkpoint(raw),r=>{
    state=r.state
    save();world.rebuild(state);audioState();update();last=performance.now()
    recovery.announce(r)
  })
}
function text(el,t){if($(el).textContent!==String(t))$(el).textContent=t}
function title(o){return o.title}
function currentHint(){return training.current?null:FT.order(state).hint}
function arrow(d){return ['↘','↙','↖','↗'][(d+world.rot+4)%4]}
const lessons=[
 ['接通产线','点金色加号，补上断带','矿机采出铁矿，熔炉把两份铁矿加工为一块铁锭。传送带上的箭头应指向出货仓，进入仓库后才算交付。'],
 ['改造设备','点金色标记，改造中间产线','回收旧带、安装熔炉与冲压机。拆除退回造价，机内货物也会清空。用追踪供料检查缺失的入口。'],
 ['建立绕组线','沿下方传送带接出线圈','绕线机接收铁锭。点设备检查出口朝向，设备面对面会导致无法交接。'],
 ['双线汇流','让齿轮和线圈进入同一台组装机','组装机每次消耗一枚齿轮与两卷线圈。两条输入线需要分别接到不同端口。'],
 ['分路','从铁锭线引出分流支路','分流器从背面接收物料，在前方和两侧轮流出货。下游堵塞时，仍能出货的支路继续运行。'],
 ['稳定供电','升级矿机、组装机和海上风机','目标是在任意连续 60 秒交付 12 枚核心。低潮发电减少，检查报告的最低供电，给生产线留足电力。']
]
function guide(){
  const o=FT.order(state),l=lessons[state.stage]
  if(!l){help();return}
  dialog('值班手册 · '+l[0],'<h3>第 '+o.number+' 步，共 6 步</h3><p>'+l[2]+'</p><div class="row">'+img(itemKey(o.item))+'<span>'+o.desc+'</span></div>'+
    '<button id="jumpAdvice" class="action primary">'+(o.ready?'领取奖励':o.hint?'定位下一处改造':'查看当前产线')+'</button><button id="tips" class="action">查看配方与操作</button>')
  $('jumpAdvice').onclick=()=>{close();if(o.ready)claim();else if(o.hint)locate(o.hint);else home()}
  $('tips').onclick=help
}
$('learn').onclick=guide
$('dismissCoach').onclick=()=>{prefs.guide=false;persistPrefs();update()}
function update(){
  const o=FT.order(state),h=o.hint,p=FT.power(state)
  text('coins',fmt(state.coins));text('supply',p.used+' / '+p.capacity);text('tide',p.tide);text('countdown',p.seconds+'s')
  $('energy').classList.toggle('low',p.ratio<1)
  if(!training.current)text('badge',o.endless?'∞':String(o.number).padStart(2,'0')+' / '+o.total)
  const drill=training.current
  $('task').classList.toggle('training',!!drill)
  const goods=drill?drill.item:o.item,btn=$('suggest')
  if($('goods').dataset.kind!==goods){$('goods').src='icons/'+itemKey(goods)+'.png';$('goods').dataset.kind=goods}
  if(drill){
    text('area','检修演练 · '+world.district().name);text('slot','检修单')
    text('badge','演练 0'+training.number);text('orderTitle',drill.name)
    text('goal',FT.items[goods].name);text('number',drill.need+' 件 / '+drill.seconds+'s')
    if(btn.dataset.label!=='drill'){
      btn.classList.remove('ready');btn.dataset.label='drill'
      btn.innerHTML=icon('check')+'试车验收'
    }
  }else{
    text('area',(sandbox?'沙盒':'主线')+' · '+world.district().name)
    text('slot',sandbox?'切换主线':'工业沙盒')
    text('orderTitle',title(o));text('goal',(o.number===6?'每分钟最高':'交付')+FT.items[o.item].name)
    text('number',minNum(o.done,o.need)+' / '+o.need)
    $('fill').style.width=(Math.min(100,100*o.done/o.need))+'%'
    btn.classList.toggle('ready',o.ready)
    const caption=o.ready?'领取奖励  +'+o.reward:o.project&&!state.paused?'查看工程 · '+FT.regions[o.region].name:h?labels[h.action]+FT.types[h.type].name+' · 定位':state.paused?'已暂停 · 继续生产':p.ratio<1?'供电不足 · 查看详情':'生产中 · 查看订单'
    if(caption!==btn.dataset.label){
      btn.innerHTML=icon(o.ready?'check':h?'pin':p.ratio<1?'bolt':'chevron')+caption
      btn.dataset.label=caption
    }
  }
  if(sel)inspect()
  exchange?.refresh()
  fleet?.refresh()
  waterDesk?.refresh()
  const l=lessons[state.stage]
  $('coach').hidden=!l||!prefs.guide||!!sel||tool!=='select'||!!ops?.batch
  if(!$('coach').hidden){
    const caption=o.ready?'交付已达标，领取奖励':state.paused?'生产已暂停':o.hint?l[1]:state.stage===0?'铁锭入仓后计数，可用倍速加快交付':'产线已接通，等待交付达标'
    text('learn',caption+'  ›')
  }
  mentor?.refresh()
}
const minNum=(a,b)=>Math.min(a,b)
function playState(){
  $('pause').innerHTML=icon(state.paused?'play':'pause')
  $('pause').title=state.paused?'继续生产':'暂停生产'
  text('speed',speed+'×');audioState()
}
function togglePause(){state.paused=!state.paused;playState();save();update();toast(state.paused?'已暂停 · 离线期间也将停产':'已继续生产')}
function highlight(h) {
  const aim=$('aim')
  if(!h||ops?.batch||sel||(tool!=='select'&&tool!==(h.action==='remove'?'remove':h.type))){aim.hidden=true;return}
  const pos=world.screen(h.x,h.z,h.action==='place'?.15:.68)
  aim.hidden=pos.x<12||pos.y<12||pos.x>innerWidth-12||pos.y>innerHeight-12
  aim.style.transform='translate('+pos.x+'px,'+pos.y+'px)'
  text('pin',({place:'+',upgrade:'↑',rotate:'↻',remove:'−'})[h.action])
  $('pin').title=h.text
}
function mode(key,keep=false){
  if(!key)return
  if(FT.types[key]&&!FT.unlocked(state,key)){ops.technology(FT.required(key)?.id);return}
  if(!keep)ops?.stop()
  else if(ops?.batch)return
  tool=key;hover=null
  if(!keep){sel=null;$('inspector').hidden=true}
  canvas.classList.toggle('building',tool!=='select')
  document.querySelectorAll('[data-mode]').forEach(b=>{
    b.classList.toggle('active',b.dataset.mode===tool)
    b.setAttribute('aria-pressed',String(b.dataset.mode===tool))
  })
  const info=$('placeInfo')
  info.hidden=tool==='select'
  if(info.hidden)return
  const spec=FT.types[key]
  let content=key==='remove'?'<b>选择要拆除的设备</b><span>全额退款，清空机内物料</span>':'<b>'+spec.name+' · '+spec.cost+'</b><span>'+spec.desc+'</span>'
  if(spec&&canRotate(key))content+='<button id="rotate">'+icon('turn')+arrow(dir)+' '+dirText[dir]+'</button>'
  info.innerHTML=content+'<button id="cancel" aria-label="取消建造">'+icon('close')+'</button>'
  if($('rotate'))$('rotate').onclick=rotate
  $('cancel').onclick=()=>mode('select')
}
function rotate(){
  if(ops.batch){ops.rotate();return}
  if(sel){if(canRotate(FT.get(state,sel.x,sel.z)?.type))edit(FT.rotate(state,sel.x,sel.z),'place',true);return}
  if(FT.types[tool]&&canRotate(tool)){dir=(dir+1)%4;mode(tool)}
}
function edit(result,action,keep=false){
  if(!result.ok){cue('bad');toast(result.message);return}
  cue(action);world.rebuild(state);save()
  if(!keep){sel=null;$('inspector').hidden=true}
  if(action!=='place'||!keep)toast(result.message,1500)
  hover=null;update()
}
function choose(x,z){
  const m=FT.get(state,x,z)
  mode('select')
  if(!m)return
  sel={x,z};inspect(true)
}
function inspect(reset=false){
  const m=FT.get(state,sel.x,sel.z)
  if(!m){mode('select');return}
  const el=$('inspector'),spec=FT.types[m.type],cost=FT.upgradeCost(m),canTurn=canRotate(m.type),water=FT.water(state,m)
  if(reset||el.hidden) {
    el.hidden=false
    el.innerHTML='<div class="row">'+img(m.type)+'<h2>'+spec.name+'</h2><small id="level"></small><button class="dismiss" aria-label="关闭">'+icon('close')+'</button></div>'+
      '<p>'+spec.desc+'</p><div class="row"><b id="status"></b><small id="detail"></small></div><div class="track"><div id="work"></div></div><div id="buffer"></div>'+
      '<div class="row">'+(canTurn?'<button class="action" id="spin">'+icon('turn')+'转向</button>':'')+'<button class="action primary" id="upgrade"></button></div>'+
      (['sender','receiver'].includes(m.type)?'<button class="action" id="channel"></button>':'')+
      (water?'<button class="action" id="viewWater"></button>':'')+
      '<div class="row">'+(['pipe','pump'].includes(m.type)?'':'<button class="action" id="trace">'+(m.type==='steam'?'追踪供油':m.type==='crystal'?'追踪出货':'追踪供料')+'</button>')+'<button class="action danger" id="scrap"></button></div>'
    el.querySelector('.dismiss').onclick=()=>mode('select')
    if($('trace'))$('trace').onclick=()=>ops.trace(FT.get(state,sel.x,sel.z),m.type==='crystal'?'down':'up')
    if($('viewWater'))$('viewWater').onclick=()=>waterDesk.open(sel)
    if($('channel'))$('channel').onclick=()=>ops.channels(FT.get(state,sel.x,sel.z))
    if($('spin'))$('spin').onclick=rotate
    $('upgrade').onclick=()=>edit(FT.upgrade(state,m.x,m.z),'upgrade',true)
    $('scrap').onclick=()=>edit(FT.remove(state,m.x,m.z),'remove')
  }
  if($('channel'))text('channel',m.channel?'设置航线 · #'+m.channel:'设置航线 · 未配对')
  text('level','Lv.'+m.level+' · '+m.x+','+m.z)
  text('status',FT.status(state,m));text('detail',(canTurn?arrow(m.dir)+' '+dirText[m.dir]+' · ':'')+FT.demand(m)+' kW')
  $('work').style.width=(100*FT.progress(state,m))+'%'
  const buf=Object.keys(spec.recipe).map(k=>FT.items[k].name+' '+m.buffer[k]+'/'+spec.recipe[k])
  const ports=FT.ports(state,m)
  if(water){
    text('viewWater','水网诊断 · 供 '+water.supply+' / 需 '+water.demand+'　›')
    $('viewWater').classList.toggle('dry',!water.online)
  }
  text('buffer',m.type==='miner'?'开采 · '+FT.items[FT.output(m)].name:m.item?'当前物料 · '+FT.items[m.item].name:buf.length?buf.join('　'):water?(water.need?'本机需水 '+water.need+' · ':'')+'连接 '+water.ports.length+' 个水口':m.type==='power'?'全厂共享 · 随潮位变化':'已连接 '+ports.inputs.length+' 个入口 · '+ports.outputs.length+' 个出口')
  $('upgrade').hidden=!cost;text('upgrade','升级 · '+cost)
  text('scrap','拆除 +'+FT.refund(m))
}
function tap(x,z){
  if(ops.batch){ops.tap(x,z);return}
  const m=FT.get(state,x,z)
  if(tool==='remove'){edit(FT.remove(state,x,z),'remove');return}
  if(tool==='select'){
    if(!m&&FT.resource(x,z)){mode('miner');toast('发现'+FT.items[FT.resource(x,z)].name+'，再次点击放置采矿机');return}
    choose(x,z);return
  }
  if(m){choose(x,z);return}
  edit(FT.place(state,x,z,tool,canRotate(tool)?dir:0),'place')
}
function locate(h){
  mode('select')
  if(!h)return
  world.center(h.x,h.z)
  if(h.action==='place'){dir=h.dir;mode(h.type)}
  else choose(h.x,h.z)
  toast(h.text)
}
function pin(){
  const h=currentHint()
  if(!h)return
  if(h.action==='place'){
    dir=h.dir
    edit(FT.place(state,h.x,h.z,h.type,dir),'place')
    mode('select')
  }else if(tool==='remove'&&h.action==='remove')edit(FT.remove(state,h.x,h.z),'remove')
  else{choose(h.x,h.z);toast(h.text)}
}
function claim(){
  const res=FT.claim(state)
  if(res.ok){
    save();cue('claim');mode('select')
    const o=FT.order(state)
    if(o.project)world.focus(FT.regions[o.region],.75)
    else home()
    update()
    if(state.stage===o.total)dialog('群岛工程竣工','<p>全部 '+o.total+' 单已交付。远洋长约已开放，继续扩建以满足递增的采购需求。</p>'+statsHTML())
  }
  toast(res.message)
}
function dialog(title,html){
  if(training?.current)$('message').hidden=true
  $('veil').classList.remove('wide','trading','admiralty','controlRoom','waterRoom');$('veil').hidden=false;text('heading',title);$('content').innerHTML=html
  $('content').parentElement.scrollTop=0
}
function close(){$('veil').hidden=true}
function statsHTML(){
  const p=FT.power(state)
  return '<h3>'+p.tide+' · '+p.seconds+' 秒后换潮</h3><p>负荷 '+p.used+' kW，当前供电 '+p.capacity+' kW，其中燃油发电 '+p.thermal+' kW。全厂以额定产能的 '+Math.floor(100*p.ratio)+'% 运行。按当前燃油供给，低潮与满潮供电范围 '+p.min+'–'+p.max+' kW。</p>'+(p.ratio<1?'<p>增建风机、接通燃油电站的水和原油，或拆除闲置耗电设备，即可提高产能。</p>':'')+'<h3>累计出货</h3>'+
    Object.entries(FT.items).map(([k,v])=>'<div class="row">'+img(itemKey(k))+'<span>'+v.name+' · 单价 '+v.value+'</span><b>'+fmt(state.totals[k])+' 件</b></div>').join('')
}
// Session counters are derived from shipments, so an import cannot fabricate a rate.
let samples=[],observed=null
function sample(){
  if(observed!==state){observed=state;samples=[]}
  if(samples.length&&state.tick-samples[samples.length-1].tick<4)return
  samples.push({tick:state.tick,totals:{...state.totals}})
  while(samples.length>1&&samples[0].tick<state.tick-240)samples.shift()
}
function stats(){
  sample()
  const base=samples[0],seconds=Math.floor((state.tick-base.tick)/4)
  const signals=new Map()
  for(const m of state.machines){
    const label=FT.status(state,m)
    if((m.type==='steam'||m.type==='crystal')&&!FT.water(state,m).online){
      if(!signals.has('水量不足'))signals.set('水量不足',[])
      signals.get('水量不足').push(m);continue
    }
    if(!['等待接入','尚未设置频道','等待对岸配对','对岸满载','出口未连接','下游配方不匹配','下游堵塞','缺电停机'].includes(label))continue
    if(!signals.has(label))signals.set(label,[])
    signals.get(label).push(m)
  }
  const issues=[...signals].map(([label,list])=>'<h3>'+label+' · '+list.length+' 台</h3><div class="tags">'+list.slice(0,20).map(m=>'<button class="mini" data-fault="'+m.x+','+m.z+'">'+FT.types[m.type].name+' '+m.x+', '+m.z+' ↗</button>').join('')+'</div>').join('')
  const goods=Object.entries(FT.items).map(([k,v])=>'<div>'+img(itemKey(k))+' '+v.name+' × '+fmt(state.totals[k]-base.totals[k])+'</div>').join('')
  dialog('全厂生产报告','<div class="pair"><button class="action" id="reportRefresh">刷新报告</button><button class="action primary" id="reportMap">打开航图</button></div>'+
     '<h3>当前异常 · 点击坐标检修</h3>'+(state.paused?'暂停期间不检测':issues||'未发现堵塞、未连接、缺水或缺电')+
     '<h3>本次运行最近 '+seconds+' 秒的出货量</h3><div class="bill">'+goods+'</div><small>按模拟时间采样，最多显示最近 60 秒。每类异常最多列出 20 台设备。</small>'+statsHTML())
  $('veil').classList.add('wide')
  $('reportRefresh').onclick=stats;$('reportMap').onclick=ops.atlas
  document.querySelectorAll('[data-fault]').forEach(b=>b.onclick=()=>{
    const [x,z]=b.dataset.fault.split(',').map(Number)
    ops.go({x,z},1.35);choose(x,z)
  })
}
function orderPage(){
  if(training.current)return training.desk()
  const o=FT.order(state)
  dialog((o.endless?'远洋长约':'订单 '+o.number+' / '+o.total)+' · '+o.title,'<h3>'+o.chapter+' · '+FT.regions[o.region].name+'</h3><p>'+o.desc+'</p><div class="row">'+img(itemKey(o.item))+'<span>'+FT.items[o.item].name+' '+o.done+' / '+o.need+'</span><b>奖励 +'+o.reward+'</b></div>'+
    (o.number===6?'<p>最近 60 秒交付 '+o.current+' 枚，最高 '+o.done+' 枚。</p>':'')+
    (o.hint?'<h3>推荐改造顺序</h3>'+o.plan.map(h=>'<div class="row"><button class="mini" data-plan="'+o.plan.indexOf(h)+'">'+icon('pin')+h.x+', '+h.z+'</button><span>'+h.text+'</span></div>').join('')+'<small>可自行设计其他布局，按实际出货验收。</small>':'')+
    '<button class="action primary" id="next">'+(o.ready?'领取奖励':o.hint?'定位下一步':o.project?'查看工程与研究条件':'返回工厂')+'</button>')
  document.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{close();locate(o.plan[+b.dataset.plan])})
  $('next').onclick=()=>{close();if(o.ready)claim();else if(o.hint)locate(o.hint);else if(o.project)ops.project(o.project)}
}
function help(){
  dialog('操作与配方','<p>主线从第一单开始，工业沙盒载入已通关的群岛工厂。两者独立保存，图纸共用。船队从港口购回已交付的货物，按启航时的行情锁定回款。初航可用 8 份铁矿。港务商会可签押金委托，成功交货后赚取奖金和声望。点航图可到达各港区，工程提供生产线用料清单和批量施工。按研究条件完成交付以解锁新设备。用同一频道连接发运港与接收港。</p><p>点金色加号补上首条传送带。点订单标题可看改造顺序。建议路线以外的交付同样有效。</p><p>选择底栏设备后点地面建造，可连续放置。只有采矿机必须落在矿脉上，海面会自动铺设平台。点设备查看缺料、追踪供料、转向、升级或拆除。拆除全额退款，机内物料随之清空。</p><p>拖动平移，滚轮或双指缩放。W 打开水务中心，F 调度船队，B 打开港务商会，L 切换照明，R 旋转设备，Q 转镜头，空格暂停，Esc 取消。手机底栏可横滑。点击顶部数字查看供电和出货。</p><h3>设备与输送</h3>'+
   Object.keys(FT.types).map(k=>'<div class="row">'+img(k)+'<span><b>'+FT.types[k].name+'</b>　'+FT.types[k].desc+'</span></div>').join('')+
   '<p>箭头指向出口，加工设备从其余三面进料。出口相对时无法输送。配方不兼容会堵塞，拆除重铺可清空残留货物。供电不足时增建风机。离线按正常速度生产，最多 8 小时，暂停后离线也停产。</p>')
}
function preferences(){
  const row=(k,name)=>'<label class="settingLine">'+name+'<input type="range" min="0" max="100" id="'+k+'" value="'+prefs[k]+'"><output id="'+k+'Vol">'+prefs[k]+'</output></label>'
  dialog('视听与引导',row('ambience','环境音量')+row('sfx','操作音量')+
    '<button id="switchLight" class="action">'+$('light').title+'</button>'+
    '<button id="eco" class="action">节能画面 · '+(prefs.eco?'已开启':'已关闭')+'</button><p class="fine">节能会降低渲染分辨率和最高帧率，不改变生产速度。</p>'+
    '<button id="tutorial" class="action">前六单新手提示 · '+(prefs.guide?'已开启':'已关闭')+'</button>'+
    '<button id="guidePage" class="action">值班手册</button><button id="prefsBack" class="action primary">完成</button>')
  for(const k of ['ambience','sfx'])$(''+k).oninput=e=>{
    prefs[k]=+e.target.value;ambience.volume=prefs.ambience/100
    text(k+'Vol',prefs[k]);persistPrefs()
  }
  $('switchLight').onclick=()=>{changeLight();text('switchLight',$('light').title)}
  $('eco').onclick=()=>{prefs.eco=!prefs.eco;persistPrefs();applyView();preferences()}
  $('tutorial').onclick=()=>{prefs.guide=!prefs.guide;persistPrefs();update();preferences()}
  $('guidePage').onclick=guide;$('prefsBack').onclick=close
}
function menu(){
  if(training.current)return training.desk()
  dialog('港区管理 · '+(sandbox?'工业沙盒':'主线'),' <p>进度自动保存在本机。换设备前可复制存档文本。离线按 1× 生产，最多结算 8 小时。</p>'+
    (recovery.hasReport?'<button class="action" id="lastShift">查看离线交班单</button>':'')+
    '<button id="save" class="action primary">立即保存</button><button class="action" id="training">检修演练 · 6 关</button><button class="action" id="mentorMenu">首航向导</button><button id="transfer" class="action">导出或导入存档</button><button id="toggle" class="action">'+(silent?'开启声音':'关闭声音')+'</button><button id="prefs" class="action">视听与引导</button><button id="manual" class="action">操作与配方</button><button id="new" class="action danger">重新开局</button><small>潮汐铸造 · Foundry Tide　v2.5.0　单机版</small>')
  if($('lastShift'))$('lastShift').onclick=recovery.show
  $('training').onclick=training.list
  $('mentorMenu').onclick=mentor.open
  $('save').onclick=()=>{close();if(save())toast('已保存到本机');else recover()}
  $('toggle').onclick=()=>{$('audio').click();menu()}
  $('manual').onclick=help;$('prefs').onclick=preferences
  $('transfer').onclick=transfer
  $('new').onclick=()=>{
    dialog('重新开局','<p>将用初始工厂覆盖当前进度。需要保留现有工厂时，请先导出存档。</p><button class="action danger" id="reset">确认重新开局</button><button class="action" id="back">取消</button>')
    $('reset').onclick=()=>replace(fresh())
    $('back').onclick=menu
  }
}
function replace(next){
  recovery.clear();state=next;speed=1;dir=0
  close();save();group=0;renderBuild();mode('select');playState();home();world.rebuild(state);update();last=performance.now()
}
function transfer(){
  dialog('存档迁移','<p>复制下方全文即可备份。恢复时用备份覆盖文本框内容，校验通过后再确认导入。</p><textarea id="data" spellcheck="false" aria-label="存档文本"></textarea><div id="err"></div><button class="action" id="copy">全选并复制</button><button class="action primary" id="validate">校验存档</button>')
  $('data').value=FT.encode(state)
  $('copy').onclick=async()=>{
    $('data').focus();$('data').select()
    try{await navigator.clipboard.writeText($('data').value);text('copy','已复制')}
    catch{let ok=false;try{ok=document.execCommand('copy')}catch{}text('copy',ok?'已复制':'已全选，请手动复制')}
  }
  $('validate').onclick=()=>{
    try{
      const source=$('data').value.trim(),r=FT.prepareRestore(source)
      dialog('确认覆盖存档','<p>将恢复含 '+r.machines+' 台设备、存档资金 '+fmt(r.wallet)+' 的港区并覆盖本机进度。确认后结算离线生产。</p><button id="accept" class="action primary">确认导入</button><button id="back" class="action">取消</button>')
      $('accept').onclick=()=>recovery.restore(checkpoint(source),result=>{
        replace(result.state)
        if(vault.issue)recover()
        else if(result.seconds>=12)recovery.announce(result)
        else toast('存档已导入')
      })
      $('back').onclick=menu
    }catch{text('err','校验失败。请检查存档版本及内容是否完整。当前进度未改变。')}
  }
}

const launch=new URL(location.href)
let choice=launch.searchParams.get('mode')
let enterDrill=Number(launch.searchParams.get('drill'))
if(!choice){try{choice=localStorage.getItem(activeKey)}catch{}}
selectSlot(choice==='sandbox')
try{launch.searchParams.delete('mode');launch.searchParams.delete('drill');history.replaceState(null,'',launch.href)}catch{}
ops=Industry.install({world,dialog,close,notify:toast,mode,save,edit,inspect:choose,openWater:m=>waterDesk.open(m),
  get state(){return state},get dir(){return dir},
  refresh(){renderBuild();update()},
  commit(next){state=next;world.rebuild(state);save();cue('place');update()}
})
waterDesk=HydroUI.install({ops,dialog,close,toast,save,cue,edit,mode,togglePause,inspect:choose,get state(){return state},
  refresh(){renderBuild();update()},
  trade(){exchange.desk()},
  dock(){group=families.findIndex(([_,keys])=>keys.includes('pipe'));renderBuild();mode('select')}
})
fleet=Fleet.install({dialog,close,save,update,toast,cue,ops,get state(){return state}})
mentor=Mentor.install({dialog,close,locate,claim,togglePause,mode,ops,toast,fleet,orderPage,get state(){return state},commit(next){state=next;world.rebuild(state);save();cue('place');update()}})
exchange=Exchange.install({dialog,close,save,update,toast,cue,get state(){return state}})
training=DrillUI.install({
  get state(){return state},get ops(){return ops},dialog,close,toast,cue,replace,
  protect(){if(save())return true;recover();return false},
  focus(l){mode('select');world.focus(l,l.zoom||1.42);update()},
  leave(){selectSlot(sandbox);load('已退出检修演练')}
})
$('slot').onclick=()=>{
  if(training.current)return training.desk()
  if(!save()){recover();return}
  selectSlot(!sandbox);load(sandbox?'工业沙盒 · 主线已单独保存':'主线 · 工业沙盒已单独保存')
}
$('pause').onclick=togglePause
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;playState()}
$('menu').onclick=menu
$('audio').onclick=()=>{silent=!silent;try{localStorage.setItem(pref,silent?'1':'0')}catch{}audioState()}
$('plus').onclick=()=>world.scale(1.22)
$('minus').onclick=()=>world.scale(1/1.22)
$('turn').onclick=()=>{world.turn();mode(tool,true);update()}
$('home').onclick=()=>{mode('select');home()}
$('help').onclick=help;$('close').onclick=close
$('veil').onclick=e=>{if(e.target===$('veil'))close()}
$('brief').onclick=orderPage;$('stats').onclick=stats
$('pin').onclick=pin
$('suggest').onclick=()=>{
  if(training.current)return training.verify()
  const o=FT.order(state)
  if(o.ready)claim()
  else if(o.hint)locate(o.hint)
  else if(state.paused)togglePause()
  else if(o.project)ops.project(o.project)
  else if(FT.power(state).ratio<1)stats()
  else orderPage()
}
const pointers=new Map()
let dragging=false
const pairDist=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)||1}
canvas.addEventListener('pointerdown',e=>{
  if(e.button>0)return
  canvas.setPointerCapture(e.pointerId)
  const x=e.clientX,y=e.clientY
  pointers.set(e.pointerId,{x,y,x0:x,y0:y})
  dragging=pointers.size>1
})
canvas.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId),x=e.clientX,y=e.clientY
  if(!p){
    if(ops.batch)ops.preview(world.pick(x,y,true))
    else if(tool!=='select'){
      const q=world.pick(x,y,tool!=='remove')
      q.bad=tool==='remove'||!FT.canPlace(state,q.x,q.z,tool,dir).ok
      hover=q
    }
    return
  }
  if(Math.hypot(x-p.x0,y-p.y0)>6)dragging=true
  if(pointers.size===2){
    const prev=pairDist();p.x=x;p.y=y
    const [a,b]=pointers.values()
    world.scale(pairDist()/prev,(a.x+b.x)/2,(a.y+b.y)/2)
  }else if(dragging){
    world.shift(world.ground(p.x,p.y).sub(world.ground(x,y)))
  }
  p.x=x;p.y=y
  if(dragging)hover=null
})
canvas.addEventListener('pointerup',e=>{
  if(!pointers.has(e.pointerId))return
  pointers.delete(e.pointerId)
  if(!dragging){
    const p=world.pick(e.clientX,e.clientY,!!ops.batch||!!FT.types[tool])
    tap(p.x,p.z)
  }
})
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);dragging=true}
canvas.onpointerleave=()=>{hover=null}
canvas.oncontextmenu=e=>{e.preventDefault();mode('select')}
canvas.addEventListener('wheel',e=>{e.preventDefault();world.scale(Math.exp(-.0014*e.deltaY),e.clientX,e.clientY)},{passive:false})
document.addEventListener('pointerdown',()=>{if(!primed||ctx?.state==='suspended')unlock()})
document.addEventListener('click',e=>{if(e.target.closest('button')&&e.target.closest('button').id!=='audio')cue('click')})
globalThis.ftBack=()=>{
  if(recovery.busy)return true
  if(!$('veil').hidden){close();return true}
  if(sel||tool!=='select'||ops.batch){mode('select');return true}
  if(training.current){training.desk();return true}
  return false
}
document.addEventListener('keydown',e=>{
  if(recovery.busy||hiddenAt!==null)return
  if(e.key==='Escape'){globalThis.ftBack();return}
  if(!$('veil').hidden||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
  if(!primed)unlock()
  if(e.code==='Space'){e.preventDefault();togglePause()}
  if(e.code==='KeyT')training.desk()
  if(e.code==='KeyH')mentor.open()
  if(e.code==='KeyW')waterDesk.open()
  if(e.code==='KeyF')fleet.open()
  if(e.code==='KeyJ')fleet.control()
  if(e.code==='KeyB')exchange.desk()
  if(e.code==='KeyL')changeLight()
  if(e.code==='KeyQ')$('turn').click()
  if(e.code==='KeyR')rotate()
  if(e.key>='1'&&e.key<='9')mode(types[Number(e.key)-1])
})
addEventListener('resize',()=>world.resize())
addEventListener('ft-pause',suspend);addEventListener('pagehide',suspend)
addEventListener('ft-resume',resume);addEventListener('pageshow',resume)
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume())
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();save();toast('图形上下文已中断，正在恢复…',10000)})
canvas.addEventListener('webglcontextrestored',()=>location.reload())
setInterval(()=>{if(hiddenAt===null)save()},15000)
load()
let prevPaint=-Infinity
function frame(now){
  requestAnimationFrame(frame)
  if(recovery.busy||hiddenAt!==null||document.hidden||now-prevPaint<1000/(prefs.eco?(world.r.software?12:28):world.r.software?18:46))return
  prevPaint=now
  const dt=Math.max(0,(now-last)/1000);last=now
  const previousRace=state.dispatch.last
  const trialPending=state.hydro.active&&!state.hydro.active.finish
  const contract=state.commerce.last?.id
  FT.advance(state,dt*speed)
  if(contract!==state.commerce.last?.id){
    const receipt=FT.trade(state).last
    cue(receipt.status==='won'?'claim':'bad')
    save();toast(receipt.message,4500);update()
  }
  if(trialPending&&(!state.hydro.active||state.hydro.active.finish)){
    const won=!!state.hydro.active
    save();cue(won?'claim':'bad')
    if(!won||$('veil').hidden||!$('waterDesk'))toast(won?'联合试车已达标 · 前往水务领奖':'试车超时 · 可在水务中心重试',3600)
  }
  if(previousRace!==state.dispatch.last){
    const b=state.dispatch.last
    save();cue(b.won?'claim':'bad')
    toast(Dispatch.trials[b.id].name+(b.won?' · 赛程完成 · 奖金 +'+fmt(b.reward):' · 赛程结束，可重新挑战'),4600)
  }
  if(now>nextUI){sample();update();nextUI=now+160}
  const hint=ops.batch?null:currentHint()
  world.draw(state,Math.min(.15,dt)*speed,sel||hover,hint,!!ops.batch||tool!=='select')
  highlight(hint)
  $('loading').hidden=true
}
requestAnimationFrame(frame)
})()
