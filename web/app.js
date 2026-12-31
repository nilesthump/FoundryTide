(() => {
'use strict'
const $=id=>document.getElementById(id)
const paths={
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
const id='foundrytide.v1', backup=id+'.backup', pref=id+'.muted'
const types=['belt','miner','furnace','press','coil','assembler','splitter','hub','power']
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
ambience.loop=true;ambience.volume=.24
try{silent=localStorage.getItem(pref)==='1'}catch{}
function audioState() {
  $('audio').innerHTML=icon(silent?'mute':'sound')
  if(!silent&&primed&&!state.paused&&hiddenAt===null)ambience.play().catch(()=>{})
  else ambience.pause()
}
function cue(type) {
  if(!ctx||silent||ctx.state!=='running')return
  const [freq,duration,vol]=({place:[510,.11,.085],remove:[225,.135,.083],claim:[1040,.22,.059],bad:[140,.14,.068],click:[670,.05,.034]})[type]||[710,.07,.05]
  const now=ctx.currentTime,osc=ctx.createOscillator(),a=ctx.createGain()
  osc.type='triangle';osc.frequency.setValueAtTime(freq,now)
  osc.frequency.exponentialRampToValueAtTime(freq*(type==='claim'?1.52:.45),now+duration)
  a.gain.setValueAtTime(vol,now);a.gain.exponentialRampToValueAtTime(.00015,now+duration)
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
function save(){
  try{
    const old=localStorage.getItem(id)
    const next=FT.encode(state)
    if(old&&old!==next)localStorage.setItem(backup,old)
    localStorage.setItem(id,next)
    return true
  }catch{toast('本地保存失败，请用菜单导出存档',5000);return false}
}
function offline(r) {
  if(r.seconds<12)return
  const n=Math.floor(r.seconds)
  const elapsed=n>=3600?Math.floor(n/3600)+' 小时 '+Math.floor(n%3600/60)+' 分钟':n>=60?Math.floor(n/60)+' 分钟':n+' 秒'
  const units=Object.values(r.totals).reduce((a,b)=>a+b,0)
  toast('离线 '+elapsed+' · 出货 '+fmt(units)+' 件 · 收入 +'+fmt(r.coins),5800)
}
function load(){
  let failed=false
  for(const key of [id,backup]){
    try {
      const data=localStorage.getItem(key)
      if(!data)continue
      const r=FT.decode(data)
      state=r.state
      if(key===backup){localStorage.removeItem(id);toast('主存档异常，已恢复上一份备份',4700)}
      else offline(r)
      save();return
    } catch{failed=true}
  }
  state=FT.create()
  if(failed)toast('没有可用的存档，已载入初始港区',4200)
  save()
}
function suspend(){
  if(hiddenAt!==null)return
  hiddenAt=Date.now();hiddenSave=FT.encode(state,hiddenAt)
  save();audioState()
}
function resume(){
  if(hiddenAt===null||document.hidden)return
  const r=FT.decode(hiddenSave)
  state=r.state;hiddenAt=null;hiddenSave=null
  last=performance.now();save();world.rebuild(state);offline(r);audioState();update()
}
function text(el,t){if($(el).textContent!==String(t))$(el).textContent=t}
function title(o){return o.complete?'自由建设':o.title}
function currentHint(){return FT.order(state).hint}
function arrow(d){return ['↘','↙','↖','↗'][(d+world.rot+4)%4]}
function update(){
  const o=FT.order(state),h=o.hint,p=FT.power(state)
  text('coins',fmt(state.coins));text('supply',p.used+' / '+p.capacity);text('tide',p.tide);text('countdown',p.seconds+'s')
  $('energy').classList.toggle('low',p.ratio<1)
  text('badge',o.complete?'✓':String(o.number).padStart(2,'0')+' / 06')
  text('orderTitle',title(o));text('goal',(o.number===6?'每分钟最高':'交付')+FT.items[o.item].name)
  text('number',o.complete?fmt(o.done):minNum(o.done,o.need)+' / '+o.need)
  $('fill').style.width=(o.complete?100:Math.min(100,100*o.done/o.need))+'%'
  if($('goods').dataset.kind!==o.item){$('goods').src='icons/'+o.item+'.png';$('goods').dataset.kind=o.item}
  const btn=$('suggest')
  btn.classList.toggle('ready',o.ready)
  const caption=o.ready?'领取奖励  +'+o.reward:o.complete?'查看生产统计':h?labels[h.action]+FT.types[h.type].name+' · 定位':state.paused?'已暂停 · 继续生产':p.ratio<1?'供电不足 · 查看详情':'生产中 · 查看订单'
  if(caption!==btn.dataset.label){
    btn.innerHTML=icon(o.ready?'check':h?'pin':p.ratio<1?'bolt':'chevron')+caption
    btn.dataset.label=caption
  }
  if(sel)inspect()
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
  if(!h||sel||(tool!=='select'&&tool!==(h.action==='remove'?'remove':h.type))){aim.hidden=true;return}
  const pos=world.screen(h.x,h.z,h.action==='place'?.15:.68)
  aim.hidden=pos.x<12||pos.y<12||pos.x>innerWidth-12||pos.y>innerHeight-12
  aim.style.transform='translate('+pos.x+'px,'+pos.y+'px)'
  text('pin',({place:'+',upgrade:'↑',rotate:'↻',remove:'−'})[h.action])
  $('pin').title=h.text
}
function mode(key,keep=false){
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
  if(spec&&key!=='power'&&key!=='hub')content+='<button id="rotate">'+icon('turn')+arrow(dir)+' '+dirText[dir]+'</button>'
  info.innerHTML=content+'<button id="cancel" aria-label="取消建造">'+icon('close')+'</button>'
  if($('rotate'))$('rotate').onclick=rotate
  $('cancel').onclick=()=>mode('select')
}
function rotate(){
  if(sel){edit(FT.rotate(state,sel.x,sel.z),'place',true);return}
  if(FT.types[tool]){dir=(dir+1)%4;mode(tool)}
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
  const el=$('inspector'),spec=FT.types[m.type],cost=FT.upgradeCost(m),canTurn=!['hub','power'].includes(m.type)
  if(reset||el.hidden) {
    el.hidden=false
    el.innerHTML='<div class="row">'+img(m.type)+'<h2>'+spec.name+'</h2><small id="level"></small><button class="dismiss" aria-label="关闭">'+icon('close')+'</button></div>'+
      '<p>'+spec.desc+'</p><div class="row"><b id="status"></b><small id="detail"></small></div><div class="track"><div id="work"></div></div><div id="buffer"></div>'+
      '<div class="row">'+(canTurn?'<button class="action" id="spin">'+icon('turn')+'转向</button>':'')+'<button class="action primary" id="upgrade"></button></div>'+
      '<button class="action danger" id="scrap"></button>'
    el.querySelector('.dismiss').onclick=()=>mode('select')
    if($('spin'))$('spin').onclick=rotate
    $('upgrade').onclick=()=>edit(FT.upgrade(state,m.x,m.z),'upgrade',true)
    $('scrap').onclick=()=>edit(FT.remove(state,m.x,m.z),'remove')
  }
  text('level','Lv.'+m.level+' · '+m.x+','+m.z)
  text('status',FT.status(state,m));text('detail',(canTurn?arrow(m.dir)+' '+dirText[m.dir]+' · ':'')+FT.demand(m)+' kW')
  $('work').style.width=(100*FT.progress(state,m))+'%'
  const buf=Object.keys(spec.recipe).map(k=>FT.items[k].name+' '+m.buffer[k]+'/'+spec.recipe[k])
  const ports=FT.ports(state,m)
  text('buffer',m.item?'当前物料 · '+FT.items[m.item].name:buf.length?buf.join('　'):m.type==='power'?'全厂共享 · 随潮位变化':'已连接 '+ports.inputs.length+' 个入口 · '+ports.outputs.length+' 个出口')
  $('upgrade').hidden=!cost;text('upgrade','升级 · '+cost)
  text('scrap','拆除并回收 +'+FT.refund(m))
}
function tap(x,z){
  const m=FT.get(state,x,z)
  if(tool==='remove'){edit(FT.remove(state,x,z),'remove');return}
  if(tool==='select'){
    if(!m&&FT.deposits.some(p=>p.x===x&&p.z===z)){mode('miner');toast('发现矿脉，点击矿石放置采矿机');return}
    choose(x,z);return
  }
  if(m){choose(x,z);return}
  edit(FT.place(state,x,z,tool,dir),'place')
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
  if(res.ok){save();cue('claim');mode('select');world.center(11,11.5,true);update();if(FT.order(state).complete)dialog('竣工验收通过','<p>6 份订单已全部交付。港区进入自由建设模式，海面上的所有格子都可以继续扩建。</p>'+statsHTML())}
  toast(res.message)
}
function dialog(title,html){
  $('veil').hidden=false;text('heading',title);$('content').innerHTML=html
  $('content').parentElement.scrollTop=0
}
function close(){$('veil').hidden=true}
function statsHTML(){
  const p=FT.power(state)
  return '<h3>'+p.tide+' · '+p.seconds+' 秒后换潮</h3><p>负荷 '+p.used+' kW，当前供电 '+p.capacity+' kW。全厂以额定产能的 '+Math.floor(100*p.ratio)+'% 运行。低潮供电 '+p.min+' kW，满潮 '+p.max+' kW。</p>'+(p.ratio<1?'<p>增建或升级风机，或拆除闲置耗电设备，即可提高产能。</p>':'')+'<h3>累计出货</h3>'+
    Object.entries(FT.items).map(([k,v])=>'<div class="row">'+img(k)+'<span>'+v.name+' · 单价 '+v.value+'</span><b>'+fmt(state.totals[k])+' 件</b></div>').join('')
}
function stats(){dialog('港区统计',statsHTML())}
function orderPage(){
  const o=FT.order(state)
  if(o.complete){stats();return}
  dialog('订单 '+o.number+' / 6 · '+o.title,'<p>'+o.desc+'</p><div class="row">'+img(o.item)+'<span>'+FT.items[o.item].name+' '+o.done+' / '+o.need+'</span><b>奖励 +'+o.reward+'</b></div>'+
    (o.number===6?'<p>最近 60 秒交付 '+o.current+' 枚，最高 '+o.done+' 枚。</p>':'')+
    (o.hint?'<h3>推荐改造顺序</h3>'+o.plan.map(h=>'<div class="row"><button class="mini" data-plan="'+o.plan.indexOf(h)+'">'+icon('pin')+h.x+', '+h.z+'</button><span>'+h.text+'</span></div>').join('')+'<small>可自行设计其他布局，按实际出货验收。</small>':'')+
    '<button class="action primary" id="next">'+(o.ready?'领取奖励':o.hint?'定位下一步':'返回工厂')+'</button>')
  document.querySelectorAll('[data-plan]').forEach(b=>b.onclick=()=>{close();locate(o.plan[+b.dataset.plan])})
  $('next').onclick=()=>{close();if(o.ready)claim();else if(o.hint)locate(o.hint)}
}
function help(){
  dialog('操作与配方','<p>点金色加号补上首条传送带。点订单标题可看改造顺序。建议路线以外的交付同样有效。</p><p>选择底栏设备后点地面建造，可连续放置。只有采矿机必须落在矿脉上，海面会自动铺设平台。点设备查看缺料、转向、升级或拆除。拆除全额退款，机内物料随之清空。</p><p>拖动平移，滚轮或双指缩放。R 旋转设备，Q 转镜头，空格暂停，Esc 取消。手机底栏可横滑。点击顶部数字查看供电和出货。</p><h3>设备与输送</h3>'+
   types.map(k=>'<div class="row">'+img(k)+'<span><b>'+FT.types[k].name+'</b>　'+FT.types[k].desc+'</span></div>').join('')+
   '<p>箭头指向出口，加工设备从其余三面进料。出口相对时无法输送。配方不兼容会堵塞，拆除重铺可清空残留货物。供电不足时增建风机。离线按正常速度生产，最多 8 小时，暂停后离线也停产。</p>')
}
function menu(){
  dialog('港区管理','<p>进度自动保存在本机。换设备前可复制存档文本。离线按 1× 生产，最多结算 8 小时。</p>'+
    '<button id="save" class="action primary">立即保存</button><button id="transfer" class="action">导出或导入存档</button><button id="toggle" class="action">'+(silent?'开启声音':'关闭声音')+'</button><button id="manual" class="action">操作与配方</button><button id="new" class="action danger">重新开局</button><small>潮汐铸造 · Foundry Tide　v1.0.0　单机版</small>')
  $('save').onclick=()=>{close();if(save())toast('已保存到本机')}
  $('toggle').onclick=()=>{$('audio').click();menu()}
  $('manual').onclick=help
  $('transfer').onclick=transfer
  $('new').onclick=()=>{
    dialog('重新开局','<p>将用初始工厂覆盖当前进度。需要保留现有工厂时，请先导出存档。</p><button class="action danger" id="reset">确认重新开局</button><button class="action" id="back">取消</button>')
    $('reset').onclick=()=>replace(FT.create())
    $('back').onclick=menu
  }
}
function replace(next){
  state=next;speed=1;last=performance.now()
  close();save();mode('select');playState();world.rebuild(state);world.center(11,11.5,true);update()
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
      const source=$('data').value.trim(),r=FT.decode(source)
      dialog('确认覆盖存档','<p>将恢复含 '+r.state.machines.length+' 台设备、资金 '+fmt(r.state.coins)+' 的港区并覆盖本机进度。</p><button id="accept" class="action primary">确认导入</button><button id="back" class="action">取消</button>')
      $('accept').onclick=()=>{replace(FT.decode(source).state);toast('存档已导入')};$('back').onclick=menu
    }catch{text('err','校验失败。请检查存档版本及内容是否完整。当前进度未改变。')}
  }
}

load()
$('build').innerHTML=types.map((k,i)=>'<button data-mode="'+k+'" title="'+(i+1)+' · '+FT.types[k].desc+'">'+img(k)+FT.types[k].name+'<small>'+FT.types[k].cost+'</small></button>').join('')
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>mode(tool===b.dataset.mode?'select':b.dataset.mode))
$('pause').onclick=togglePause
$('speed').onclick=()=>{speed=speed===1?2:speed===2?4:1;playState()}
$('menu').onclick=menu
$('audio').onclick=()=>{silent=!silent;try{localStorage.setItem(pref,silent?'1':'0')}catch{}audioState()}
$('plus').onclick=()=>world.scale(1.22)
$('minus').onclick=()=>world.scale(1/1.22)
$('turn').onclick=()=>{world.turn();mode(tool,true);update()}
$('home').onclick=()=>world.center(11,11.5,true)
$('help').onclick=help;$('close').onclick=close
$('veil').onclick=e=>{if(e.target===$('veil'))close()}
$('brief').onclick=orderPage;$('stats').onclick=stats
$('pin').onclick=pin
$('suggest').onclick=()=>{
  const o=FT.order(state)
  if(o.ready)claim()
  else if(o.complete)stats()
  else if(o.hint)locate(o.hint)
  else if(state.paused)togglePause()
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
    if(tool!=='select'){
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
    const p=world.pick(e.clientX,e.clientY,!!FT.types[tool])
    tap(p.x,p.z)
  }
})
canvas.onpointercancel=e=>{pointers.delete(e.pointerId);dragging=true}
canvas.onpointerleave=()=>{hover=null}
canvas.oncontextmenu=e=>{e.preventDefault();mode('select')}
canvas.addEventListener('wheel',e=>{e.preventDefault();world.scale(Math.exp(-.0014*e.deltaY),e.clientX,e.clientY)},{passive:false})
document.addEventListener('pointerdown',()=>{if(!primed||ctx?.state==='suspended')unlock()})
document.addEventListener('click',e=>{if(e.target.closest('button')&&e.target.closest('button').id!=='audio')cue('click')})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){if(!$('veil').hidden)close();else mode('select');return}
  if(!$('veil').hidden||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
  if(!primed)unlock()
  if(e.code==='Space'){e.preventDefault();togglePause()}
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
mode('select');world.rebuild(state);playState();update()
last=performance.now()
let prevPaint=-Infinity
function frame(now){
  requestAnimationFrame(frame)
  if(hiddenAt!==null||document.hidden||now-prevPaint<1000/(world.r.software?18:46))return
  prevPaint=now
  const dt=Math.max(0,(now-last)/1000);last=now
  FT.advance(state,dt*speed)
  if(now>nextUI){update();nextUI=now+160}
  const hint=currentHint()
  world.draw(state,Math.min(.15,dt)*speed,sel||hover,hint,tool!=='select')
  highlight(hint)
  $('loading').hidden=true
}
requestAnimationFrame(frame)
})()
