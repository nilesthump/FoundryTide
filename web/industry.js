// Archipelago management panels use the same commands as the world editor.
(function(F){
'use strict'
const $=id=>document.getElementById(id)
const regions=F.regions, types=F.types, names=['初潮','边地','工业','远洋']
const value=n=>Number(n).toLocaleString('zh-CN')
const pic=(key,item=false)=>'<img alt="" src="icons/'+(key==='motor'&&item?'item-motor':key)+'.png">'
const label=id=>F.items[id]?.name||'物料'
const regionOf=m=>regions.reduce((a,b)=>Math.hypot(a.x-m.x,a.z-m.z)<Math.hypot(b.x-m.x,b.z-m.z)?a:b)
const cards=(a,fn)=>a.map(fn).join('')
const action=(id,text,k='')=>'<button class="action '+k+'" id="'+id+'">'+text+'</button>'
function install(game){
  const {world,dialog,close,notify,mode,save,edit,inspect,refresh}=game
  const current=()=>game.state
  let batch=null,clip=null,turn=0,first=null
  const stash='foundrytide.plans.v2'
  let saved=[]
  try{
    const raw=JSON.parse(localStorage.getItem(stash)||'[]')
    if(Array.isArray(raw))saved=raw.filter(p=>Number.isInteger(p?.w)&&p.w>0&&p.w<=32&&Number.isInteger(p.h)&&p.h>0&&p.h<=32&&Array.isArray(p.tiles)&&p.tiles.length<=1024&&p.tiles.every(m=>types[m.type]&&Number.isInteger(m.x)&&Number.isInteger(m.z)&&Number.isInteger(m.dir))).slice(0,20)
  }catch{}
  function store(){try{localStorage.setItem(stash,JSON.stringify(saved))}catch{notify('本机空间不足，当前蓝图仅在本次游戏有效')}}
  const on=(id,fn)=>{if($(id))$(id).onclick=fn}
  const bind=(type,fn)=>document.querySelectorAll('[data-'+type+']').forEach(e=>e.onclick=()=>fn(e.dataset[type]))
  const wide=(t,html)=>{dialog(t,html);$('veil').classList.add('wide')}
  function go(r,z=.85){
    close();mode('select');world.focus(r,z)
    notify((r.name||'已定位设备')+' · '+r.x+' , '+r.z,1500)
  }
  function count(s){
    const c=regions.map(()=>({all:0,ports:0,active:0}))
    for(const m of s.machines){
      const d=c[regionOf(m).id];d.all++
      if(F.working(s,m))d.active++
      if(m.type==='sender'||m.type==='receiver')d.ports++
    }
    return c
  }
  function atlas(){
    const s=current(),c=count(s),here=world.district().id,lines=F.routes(s)
    const pt=r=>[94+((r.id%4)*178),66+Math.floor(r.id/4)*119]
    const strokes=new Map()
    for(const {sender,receiver} of lines){
      if(sender&&receiver){
        const a=regionOf(sender),b=regionOf(receiver),k=a.id+'-'+b.id
        if(a!==b)strokes.set(k,[a,b,(strokes.get(k)?.[2]||0)+1])
      }
    }
    const route=cards([...strokes.values()],([a,b,n])=>{
      const [x,z]=pt(a),[u,v]=pt(b)
      return '<path class="sea-link" stroke-width="'+Math.min(4,n+1)+'" d="M'+x+' '+z+' Q '+((x+u)/2+(v-z)*.16)+' '+((v+z)/2-(u-x)*.16)+' '+u+' '+v+'"/>'
    })
    const cardsHTML=cards(regions,r=>'<button data-port="'+r.id+'" class="port '+(here===r.id?'here':'')+'">'+pic(r.resource,true)+'<span>'+r.name+'<small>'+label(r.resource)+' · '+c[r.id].all+' 台</small></span></button>')
    wide('群岛航图','<div class="summary"><b>128 × 128</b><span>'+s.machines.length+' 台设施</span><span>'+lines.filter(l=>l.sender&&l.receiver).length+' 条航线</span></div>'+
      '<div class="sea-map"><svg preserveAspectRatio="none" viewBox="0 0 720 372"><defs><pattern id="chartgrid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" stroke="#307587" stroke-width=".7" fill="none"/></pattern></defs><rect width="100%" height="100%" fill="url(#chartgrid)"/>'+route+'</svg><div class="ports">'+cardsHTML+'</div></div>'+
      '<div class="legend">点击港区前往 · 金色为当前海域 · 青色虚线为已配对航线</div><p>'+regions[here].name+'　'+regions[here].desc+'</p>'+
      '<div class="pair">'+action('atlasRoutes','管理航线')+action('atlasOrders','查看产业工程','primary')+'</div>')
    bind('port',id=>go(regions[+id],c[id].all>60?.54:.8))
    on('atlasRoutes',routes);on('atlasOrders',projects)
  }
  function technology(focus){
    const s=current(),idx=F.tech.find(t=>t.id===focus)
    const items=[...F.tech]
    if(idx)items.unshift(...items.splice(items.indexOf(idx),1))
    wide('技术研究　'+s.tech.length+' / '+F.tech.length,
      '<p>研究依据已交付的累计产量，不扣除库存和资金。前置技术与主线进度达标后，可在这里解锁设备。</p><div class="research-list">'+cards(items,t=>{
        const done=s.tech.includes(t.id),ready=F.canResearch(s,t.id).ok
        const need=Object.entries(t.need).map(([k,v])=>'<em class="'+(s.totals[k]>=v?'good':'')+'">'+label(k)+' '+Math.min(v,s.totals[k])+'/'+v+'</em>').join('')
        return '<section class="card"><div class="line">'+pic(t.unlocks[0])+'<strong>'+t.name+'</strong><small class="tag '+(done?'good':'')+'">'+(done?'已掌握':'第 '+t.stage+' 单')+'</small></div><p>'+t.desc+'</p><div class="tags">'+need+cards(t.requires,id=>'<em class="'+(s.tech.includes(id)?'good':'')+'">'+F.tech.find(a=>a.id===id).name+'</em>')+'</div>'+
         '<button class="action '+(ready&&!done?'primary':'')+'" data-tech="'+t.id+'" '+(done||!ready?'disabled':'')+'>'+(done?'已解锁 '+t.unlocks.map(k=>types[k].name).join(' / '):ready?'开始研究':s.stage<t.stage?'还需完成 '+(t.stage-s.stage)+' 单':'等待交付或前置研究')+'</button></section>'
      })+'</div>')
    bind('tech',id=>{
      const r=F.research(s,id)
      if(r.ok){save();refresh();technology(id)}else notify(r.message)
    })
  }
  function projects(){
    const s=current()
    wide('产业工程','<p>工程是可逐格改造的生产线。预算含所需的远端供料、港口和风机，已有设备会参与核算。</p><div class="research-list">'+cards(Object.entries(F.projects),([k,p])=>
      '<button class="port project" data-job="'+k+'">'+pic(k,true)+'<span>'+p.name+'<small>'+regions[p.region].name+' · '+p.tiles.length+' 台</small></span></button>')+'</div>')
    bind('job',project)
  }
  function project(k){
    const s=current(),p=F.projects[k]
    if(!p)return projects()
    const q=F.quote(s,k),counts={},areas={}
    for(const t of p.tiles){
      counts[t.type]=(counts[t.type]||0)+1
      const i=regionOf(t).id;areas[i]=(areas[i]||0)+1
    }
    const unlocked=!(q.missing||[]).length
    wide(p.name,'<div class="summary"><b>预算 '+value(q.cost||0)+'</b><span>待建 '+(q.count||0)+' 台</span><span>持有 '+value(s.coins)+'</span></div>'+
      '<h3>选址与配套</h3><div class="tags">'+cards(Object.keys(areas),i=>'<button data-port="'+i+'" class="mini">'+regions[i].name+' × '+areas[i]+' ↗</button>')+'</div>'+
      '<h3>完整工程清单</h3><div class="bill">'+cards(Object.entries(counts),([t,n])=>'<div>'+pic(t)+' '+types[t].name+' × '+n+'</div>')+'</div>'+
      (!unlocked?'<h3>待研究</h3><div class="tags">'+cards(q.missing,t=>'<button class="mini" data-learn="'+t+'">'+(F.tech.find(a=>a.id===t)?.name||t)+' ↗</button>')+'</div>':'')+
      ((q.conflicts||[]).length?'<h3>占用位置 · 点击查看</h3><div class="tags">'+cards(q.conflicts.slice(0,10),({x,z})=>'<button class="mini" data-spot="'+x+','+z+'">'+x+', '+z+'</button>')+'</div>':'')+
      '<p>'+(q.ok?'确认后将一次性支付并铺设设施，原有产线仍可自由编辑。':q.message)+'</p>'+
      '<div class="pair">'+action('seeProject','定位 '+regions[p.region].name)+'<button id="construct" class="action primary" '+(!q.ok||!q.count?'disabled':'')+'>'+(q.ok&&q.count?'建造 · '+value(q.cost):q.ok?'已布设':'条件未满足')+'</button></div>')
    bind('learn',technology);bind('port',i=>go(regions[+i],.65));bind('spot',str=>{const [x,z]=str.split(',').map(Number);go({x,z});inspect(x,z)})
    const focus=()=>go(regions[p.region],.65)
    on('seeProject',focus)
    on('construct',()=>{const r=F.construct(s,k);if(r.ok)focus();edit(r,'place')})
  }
  function channels(m){
    const s=current(),routes=F.routes(s)
    const id=m.channel||0,other=m.type==='sender'?'receiver':'sender'
    const existing=routes.find(row=>row.channel===id)?.[other]
    const pending=routes.filter(row=>row[other]&&!row[m.type])
    dialog(types[m.type].name+' · 航线设置','<p>同一频道可配对一座发运港和一座接收港。填 0 可解除绑定。出货口堵塞时，上游也会停运。</p>'+
      (existing?'<p>对岸 · '+regionOf(existing).name+'　'+existing.x+', '+existing.z+'</p>':'')+
      '<label>航线频道　<input type="number" inputmode="numeric" min="0" max="99" step="1" id="freq" value="'+id+'"></label>'+
      (pending.length?'<h3>待配对港口</h3><div class="tags">'+cards(pending,row=>'<button class="mini" data-freq="'+row.channel+'">#'+row.channel+' '+regionOf(row[other]).name+'</button>')+'</div>':'')+
      '<p id="freqError"></p>'+action('tune','保存航线','primary'))
    bind('freq',n=>{$('freq').value=n})
    on('tune',()=>{
      const n=$('freq').valueAsNumber
      const r=F.setChannel(s,m.x,m.z,n)
      if(r.ok){close();edit(r,'place',true);inspect(m.x,m.z)}else $('freqError').textContent=r.message
    })
  }
  function routes(){
    const s=current(),lines=F.routes(s),free=s.machines.filter(m=>['sender','receiver'].includes(m.type)&&!m.channel)
    const port=m=>m?'<button class="port" data-endpoint="'+m.x+','+m.z+'">'+pic(m.type)+'<span>'+regionOf(m).name+'<small>'+m.x+', '+m.z+' · '+F.status(s,m)+'</small></span></button>':'<span class="unpaired">尚未配对</span>'
    wide('航线调度　'+lines.filter(x=>x.sender&&x.receiver).length+' / 99','<p>点击港口查看设备与货物。发运港和接收港设置相同频道即可跨岛运送，船只标示已开通的航道。</p>'+
      (!lines.length&&!free.length?'<p>先完成第 2 单并研究海运调度，再在物流栏建造两端港口。</p>'+action('learnShipping','查看海运技术','primary'):'')+
      cards(lines,row=>'<div class="shipping"><b>#'+row.channel+'</b>'+port(row.sender)+'<span>→</span>'+port(row.receiver)+'</div>')+
      (free.length?'<h3>未设置频道</h3><div class="research-list">'+cards(free,port)+'</div>':''))
    bind('endpoint',str=>{const [x,z]=str.split(',').map(Number);go({x,z});inspect(x,z)})
    on('learnShipping',()=>technology('freight'))
  }
  function selectMode(k,p){
    close();mode('select');batch=k;clip=p;turn=0;first=null
    planBar()
  }
  function stop(){batch=null;clip=null;first=null;turn=0;$('placeInfo').replaceChildren();world.clearPlan?.()}
  function rotate(){
    if(batch!=='paste')return
    turn=(turn+1)%4;world.clearPlan?.();planBar()
  }
  function planBar(){
    const str=batch==='copy'?(first?'选择矩形对角点':'选择蓝图起点'):batch==='line'?(first?'选择终点或接收设备':'点起点或上游设备'):'选择放置锚点 · '+turn*90+'°'
    const bar=$('placeInfo');bar.hidden=false
    bar.innerHTML='<b>'+str+'</b>'+(batch==='paste'?'<button id="flip">旋转</button>':'')+'<button id="cancelPlan">取消</button>'
    on('cancelPlan',()=>mode('select'));on('flip',rotate)
  }
  function panel(){
    dialog('蓝图与连铺','<p>传送带自动绕开已占用的格子和矿脉。框选蓝图保存设备与朝向，粘贴时按一级造价重新建造，航线需要重新配对。</p>'+
      '<div class="pair">'+action('line','两点连铺','primary')+action('copy','框选蓝图')+'</div><h3>本机图纸　'+saved.length+' / 20</h3>'+
      (saved.length?cards(saved,(p,i)=>'<div class="row"><span>图纸 '+(i+1)+' · '+p.w+' × '+p.h+'　'+p.tiles.length+' 台</span><button class="mini" data-paste="'+i+'">放置</button><button class="mini danger" data-drop="'+i+'">删除</button></div>'):'<small>框选两个对角点，最多可复制 32 × 32 格。</small>'))
    on('copy',()=>selectMode('copy'));on('line',()=>selectMode('line'))
    bind('paste',i=>selectMode('paste',saved[i]))
    bind('drop',i=>{dialog('删除图纸 '+(+i+1),action('removePlan','确认删除')+action('backPlan','保留'));on('removePlan',()=>{saved.splice(+i,1);store();panel()});on('backPlan',panel)})
  }
  function preview(p){
    if(!batch||$('approvePlan'))return
    if(batch==='paste')world.preview(Plans.layout(clip,p,turn))
    else if(first&&batch==='line')world.preview(Plans.connect(current(),first,p,game.dir))
  }
  function tap(x,z){
    if($('approvePlan'))return
    const p={x,z},s=current()
    if(x<0||z<0||x>=F.SIDE||z>=F.SIDE){notify('请选择海域内的格子');return}
    if(!first&&batch!=='paste'){first=p;world.preview([p]);planBar();return}
    if(batch==='copy'){
      const plan=Plans.copy(s,first,p)
      if(!plan.ok){notify(plan.message);return}
      if(saved.length>=20){notify('图纸已满，请先删除一份');mode('select');panel();return}
      saved.push(plan);store();mode('select');panel();return
    }
    const tiles=batch==='line'?Plans.connect(s,first,p,game.dir):Plans.layout(clip,p,turn)
    const q=Plans.quote(s,tiles)
    world.preview(tiles)
    if(!q.ok){notify(q.message);return}
    const bar=$('placeInfo')
    bar.innerHTML='<b>'+q.count+' 台 · '+value(q.cost)+'</b><button id="approvePlan">确认建造</button><button id="cancelPlan">取消</button>'
    on('cancelPlan',()=>mode('select'))
    on('approvePlan',()=>{
      const result=Plans.apply(current(),tiles)
      if(!result.ok)return notify(result.message)
      mode('select');game.commit(result.state);notify(result.message)
    })
  }
  function catalog(){
    wide('建造目录','<p>选择任意已解锁设施开始建造。锁定项目可直接查看研发条件。</p><div class="research-list">'+cards(Object.entries(types),([id,t])=>'<button class="port project" data-facility="'+id+'">'+pic(id)+'<span>'+t.name+'<small>'+(F.unlocked(current(),id)?t.cost+' 金币 · '+t.watts+' kW':'需研究 '+F.required(id)?.name)+'</small></span></button>')+'</div>')
    bind('facility',id=>{if(F.unlocked(current(),id)){close();mode(id)}else technology(F.required(id)?.id)})
  }
  on('atlas',atlas);on('tech',()=>technology());on('projects',projects);on('blueprints',panel);on('routes',routes);on('book',catalog)
  return {atlas,technology,project,projects,routes,channels,panel,stop,tap,rotate,preview,go,get batch(){return batch}}
}
globalThis.Industry={install,regionOf}
})(FT)
