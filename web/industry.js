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
    saved=Plans.restore(localStorage.getItem(stash)||'[]')
  }catch{}
  function store(){try{localStorage.setItem(stash,JSON.stringify(saved))}catch{notify('本机空间不足，当前蓝图仅在本次游戏有效')}}
  const on=(id,fn)=>{if($(id))$(id).onclick=fn}
  const bind=(type,fn)=>document.querySelectorAll('[data-'+type+']').forEach(e=>e.onclick=()=>fn(e.getAttribute('data-'+type)))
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
    const focus=()=>k==='salt'?go({...p.tiles.find(t=>t.type==='pipe'),name:p.name},1.04):go(regions[p.region],.65)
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
    const str=batch==='pipe'?(first?'选水管终点或水务设施':'选水管起点或水务设施'):batch==='copy'?(first?'选择矩形对角点':'选择蓝图起点'):batch==='line'?(first?'选择终点或接收设备':'点起点或上游设备'):'选择放置锚点 · '+turn*90+'°'
    const bar=$('placeInfo');bar.hidden=false
    bar.innerHTML='<b>'+str+'</b>'+(batch==='paste'?'<button id="flip">旋转</button>':'')+'<button id="cancelPlan">取消</button>'
    on('cancelPlan',()=>mode('select'));on('flip',rotate)
  }
  function trace(m,direction='up',branch=null,filter='',page=0,pathKey=null,previous=null){
    const report=previous||Diagnose.scan(current(),m,direction,branch)
    if(!report){close();notify('此处已没有可追踪的设备');return}
    const {root,nodes,power}=report,up=report.direction==='up'
    const faults=report.issues.filter(n=>n.warnings.length>Number(n.pressure))
    const relevant=nodes.filter(n=>n.type!=='belt'||n===root)
    const filters={key:['生产与港口',relevant],fault:['断点',faults],queue:['积压',nodes.filter(n=>n.pressure)],all:['全部',nodes]}
    if(!filters[filter])filter=faults.length?'fault':'key'
    const inPath=pathKey!==null
    const view=inPath?Diagnose.path(report,pathKey):filters[filter][1]
    const maxPage=Math.max(0,Math.ceil(view.length/12)-1)
    page=Math.min(maxPage,Math.max(0,page))
    const routes=report.branches.length>1?'<div class="diag-buttons"><span>'+(up?'进料口':'出料口')+'</span>'+
      '<button class="mini" data-branch="" aria-pressed="'+(report.branch===null)+'">全线</button>'+
      cards(report.branches,b=>'<button class="mini" data-branch="'+b.key+'" aria-pressed="'+(b.key===report.branch)+'">'+
        (up&&b.goods.length?b.goods.slice(0,2).map(label).join(' / '):types[b.type].name)+' '+b.x+','+b.z+'</button>')+'</div>':''
    const info=(n)=>{
      const qty=n.inputs.map(i=>'<span class="'+(!i.routed?'diag-fault':i.stock<i.need?'diag-wait':'good')+'">'+label(i.item)+' '+i.stock+'/'+i.need+'</span>')
      return '<div class="diag-stock">'+qty.join('')+(n.item?'<span>当前 · '+label(n.item)+'</span>':'')+
        (n.channel?'<span>频道 #'+n.channel+'</span>':'')+'</div>'
    }
    const card=n=>{
      const fault=n.warnings.length>Number(n.pressure)
      const txt=n.warnings.length?n.warnings.join(' · '):n.status
      return '<div class="diag-card '+(fault?'fault':n.pressure?'queue':'')+'"><div class="diag-title">'+pic(n.type)+
        '<div><b>'+types[n.type].name+'</b>　'+regionOf(n).name+'<small>'+n.depth+' 跳 · '+n.x+', '+n.z+'</small></div>'+
        '<button class="mini" data-locate="'+n.key+'">定位 ↗</button></div>'+
        '<div class="diag-state">'+txt+'</div>'+info(n)+
        (n!==root?'<div class="diag-buttons">'+(!inPath?'<button class="mini" data-fullpath="'+n.key+'">看路径</button>':'')+
        '<button class="mini" data-refocus="'+n.key+'">从此处追踪</button></div>':'')+'</div>'
    }
    const tabs='<div class="diag-buttons">'+cards(Object.entries(filters),([id,[name,list]])=>
      '<button class="mini" data-filter-node="'+id+'" aria-pressed="'+(!inPath&&filter===id)+'">'+name+' '+list.length+'</button>')+'</div>'
    const pager=()=>maxPage?'<div class="diag-page"><button class="mini" data-diag-page="-1" '+(page?'':'disabled')+'>上一页</button><b>'+(page+1)+' / '+(maxPage+1)+'</b><button class="mini" data-diag-page="1" '+(page<maxPage?'':'disabled')+'>下一页</button></div>':''
    wide('产线追踪 · '+types[root.type].name,'<div class="diag"><div class="diag-buttons">'+
      '<button class="mini" data-trace-dir="up" aria-pressed="'+up+'">上游供料</button><button class="mini" data-trace-dir="down" aria-pressed="'+(!up)+'">下游去向</button>'+
      '<button class="mini" id="refreshTrace">刷新快照</button>'+
      (F.water(current(),F.get(current(),root.x,root.z))?'<button class="mini" id="traceWater">水网诊断</button>':'')+'</div>'+
      '<div class="diag-head">'+pic(root.type)+'<div><b>'+regionOf(root).name+'　'+root.x+', '+root.z+' · '+root.status+'</b>'+info(root)+'</div></div>'+
      '<div class="diag-totals"><span>'+nodes.length+' 台设备</span><span>'+report.lanes+' 条航线</span><span>'+report.cycles+' 处环路回接</span><span class="'+(power.ratio<1?'diag-fault':'')+'">'+(power.ratio?'供电 '+Math.floor(power.ratio*100)+'%':'缺电停机')+'</span></div>'+
      (power.ratio<1?'<p>全厂负荷 '+power.used+' kW，当前供电 '+power.capacity+' kW。增建或升级海上风机可恢复产能。</p>':'')+
      routes+tabs+
      '<small class="diag-note">'+(inPath?'仅显示通往所选设备的最短路径。选择上方分类返回列表。':
      filter==='queue'?'短暂积压可能是正常等待。沿下游查看接收港、满仓或配方。':
      filter==='fault'?'断点包含缺少供料路线、配方冲突、未连接和环路。暂停时也能检查拓扑。':
      '按连接距离排序，数字为库存 / 单批需求。航运算一跳。')+'</small>'+
      (!view.length?'<p>当前线路暂无这一类记录。</p>':'')+pager()+
      '<div class="diag-list">'+cards(view.slice(page*12,page*12+12),card)+'</div>'+pager()+'</div>')
    const showNode=(key,follow)=>{
      const n=nodes.find(n=>n.key===+key)
      if(!n)return
      if(follow)trace(n,direction)
      else {go(n,1.3);inspect(n.x,n.z)}
    }
    bind('locate',id=>showNode(id,false));bind('refocus',id=>showNode(id,true))
    bind('trace-dir',dir=>trace(root,dir))
    bind('branch',id=>trace(root,direction,id===''?null:+id))
    bind('filter-node',id=>trace(root,direction,report.branch,id,0,null,report))
    bind('fullpath',id=>trace(root,direction,report.branch,filter,0,+id,report))
    bind('diag-page',n=>trace(root,direction,report.branch,filter,page+(+n),pathKey,report))
    on('traceWater',()=>game.openWater(root))
    on('refreshTrace',()=>trace(root,direction,report.branch,filter,page,pathKey))
  }

  function panel(){
    const full=saved.length>=Plans.LIMIT
    wide('蓝图与连铺','<div class="drawings"><div class="sheet-tools">'+action('line','两点连铺','primary')+
      action('copy','框选蓝图')+action('importPlan','导入图纸')+'</div>'+
      '<p>两点连铺会绕开设备与矿脉。框选两个对角点，最多复制 32 × 32 格。图纸由两个存档共用。</p>'+
      '<h3>本机图纸　'+saved.length+' / '+Plans.LIMIT+'</h3>'+
      (full?'<p>图纸簿已满。请先导出并删除不再使用的图纸。</p>':'')+
      '<div class="sheet-grid">'+cards(saved,(p,i)=>'<section class="sheet"><button class="sheet-view" data-view-plan="'+i+'">'+
        '<canvas class="sheet-thumb" aria-hidden="true"></canvas><span><b></b><small>'+p.w+' × '+p.h+' · '+p.tiles.length+' 台</small>'+
        '<small>预览与命名 ↗</small></span></button><div class="sheet-tools">'+
        '<button class="mini" data-paste="'+i+'">放置</button><button class="mini" data-export-plan="'+i+'">导出</button>'+
        '<button class="mini danger" data-drop="'+i+'">删除</button></div></section>')+'</div></div>')
    document.querySelectorAll('[data-view-plan]').forEach((button,i)=>{
      button.querySelector('b').textContent=saved[i].name
      sketch(button.querySelector('canvas'),saved[i],0,true)
    })
    $('copy').disabled=$('importPlan').disabled=full
    on('copy',()=>selectMode('copy'));on('line',()=>selectMode('line'));on('importPlan',importPlan)
    bind('paste',i=>selectMode('paste',saved[i]))
    bind('view-plan',i=>sheet(saved[i],+i))
    bind('export-plan',i=>share(saved[i]))
    bind('drop',i=>{
      dialog('删除这份图纸？','<p id="sheetDelete"></p>'+action('removePlan','确认删除','danger')+action('backPlan','保留'))
      $('sheetDelete').textContent=saved[i].name+' · '+saved[i].tiles.length+' 台。已建成的设备会保留。'
      on('removePlan',()=>{saved.splice(+i,1);store();panel()});on('backPlan',panel)
    })
  }
  // Draw a local, top-down plan from the sanitized layout. A yellow marker
  // identifies the primary output. Splitters also show both side ports.
  function sketch(canvas,p,rotation=0,mini=false){
    const w=rotation%2?p.h:p.w,h=rotation%2?p.w:p.h
    const size=Math.min(mini?42:106,Math.floor((mini?180:840)/Math.max(w,h)))
    canvas.width=w*size;canvas.height=h*size
    const ctx=canvas.getContext('2d')
    if(!ctx)return
    ctx.fillStyle='#0b2b3d';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.fillStyle='#234958'
    for(let x=0;x<w;x++)for(let z=0;z<h;z++)ctx.fillRect(x*size+1,z*size+1,size-2,size-2)
    const sprites=new Map(),tiles=Plans.layout(p,{x:0,z:0},rotation)
    for(const m of tiles){
      const x=m.x*size,z=m.z*size,type=m.type
      ctx.fillStyle=type==='belt'?'#5d9da6':type==='miner'?'#e7a044':type==='power'?'#3886b7':type==='sender'||type==='receiver'?'#d47e52':'#3ec2a8'
      ctx.fillRect(x+1,z+1,size-2,size-2)
      if(!mini){
        ctx.fillStyle='#123543';ctx.fillRect(x+3,z+3,size-6,size-6)
        if(!sprites.has(type))sprites.set(type,[])
        sprites.get(type).push([x,z])
        if(!['hub','power','sender','pump','pipe','steam'].includes(type)){
          const exits=type==='splitter'?[m.dir,(m.dir+1)%4,(m.dir+3)%4]:[m.dir]
          for(const d of exits){
            ctx.save();ctx.translate(x+size/2,z+size/2);ctx.rotate(Math.PI*d/2);ctx.scale(size,size)
            ctx.fillStyle='#ffe287';ctx.beginPath();ctx.moveTo(.49,0);ctx.lineTo(.34,-.11);ctx.lineTo(.34,.11);ctx.fill();ctx.restore()
          }
        }
      }
    }
    for(const [type,cells] of sprites){
      const image=new Image()
      image.onload=()=>{if(canvas.isConnected)for(const [x,z] of cells)ctx.drawImage(image,x+size*.16,z+size*.16,size*.68,size*.68)}
      image.src='icons/'+type+'.png'
    }
  }
  function sheet(p,index,rotation=0){
    const adding=index===null
    const bill=Plans.materials(current(),p),w=rotation%2?p.h:p.w,h=rotation%2?p.w:p.h
    wide(adding?'导入前预览':'图纸详情','<div class="drawings"><div class="sheet-editor">'+
      '<div><div class="sheet-paper"><canvas id="sheetCanvas" aria-label="图纸俯视预览"></canvas></div>'+
      '<div class="sheet-foot"><span>'+w+' × '+h+' 格 · '+rotation*90+'°</span><button class="mini" id="sheetTurn">旋转预览</button></div>'+
      '<small>朝右为 +X，朝下为 +Z，黄色箭头指向出口。</small></div>'+
      '<div><label for="planName">图纸名称</label><input id="planName" type="text" maxlength="48" autocomplete="off">'+
      '<div class="sheet-meta"><b>'+p.tiles.length+' 台</b><b>造价 '+value(bill.cost)+'</b><b>用电 '+bill.watts+' kW</b></div>'+
      '<div class="sheet-parts">'+cards(Object.entries(bill.counts),([k,n])=>'<span>'+pic(k)+types[k].name+' × '+n+'</span>')+'</div>'+
      (bill.missing.length?'<p>放置前需研究　'+bill.missing.map(id=>F.tech.find(t=>t.id===id).name).join('、')+'</p>':'')+
      (bill.cost>current().coins?'<p>施工前还需 '+value(bill.cost-current().coins)+' 资金。</p>':'')+
      '<small>图纸保留布局和朝向。建造时按一级造价扣款，港口需要重新配对。旋转预览不会修改原图。</small>'+
      '<div id="planError" role="status"></div>'+
      action('savePlan',adding?'确认导入':'保存名称','primary')+
      (!adding?action('placePreview','按预览放置'):'')+
      action('sheetBack','返回蓝图簿')+'</div></div></div>')
    $('planName').value=p.name
    sketch($('sheetCanvas'),p,rotation)
    on('sheetTurn',()=>{
      const name=$('planName').value
      sheet(p,index,(rotation+1)%4);$('planName').value=name
    })
    on('savePlan',()=>{
      const result=Plans.named(p,$('planName').value)
      if(!result.ok){$('planError').textContent=result.message;return}
      if(adding){
        if(saved.length>=Plans.LIMIT){$('planError').textContent='图纸簿已满';return}
        saved.push(result.plan)
      }else saved[index]=result.plan
      store();panel()
    })
    on('placePreview',()=>{selectMode('paste',p);turn=rotation;planBar()})
    on('sheetBack',panel)
  }
  function share(p){
    dialog('导出图纸','<p>把下方文本复制到另一台设备，在蓝图簿选择「导入图纸」。</p>'+
      '<textarea readonly id="planText" spellcheck="false" aria-label="导出的图纸"></textarea>'+
      action('copyPlan','复制图纸','primary')+action('sheetBack','返回蓝图簿'))
    const field=$('planText');field.value=Plans.encode(p)
    const button=$('copyPlan')
    button.onclick=async()=>{
      field.focus();field.select()
      try{await navigator.clipboard.writeText(field.value);button.textContent='已复制'}
      catch{
        let copied=false
        try{copied=document.execCommand('copy')}catch{}
        button.textContent=copied?'已复制':'已全选，请手动复制'
      }
    }
    on('sheetBack',panel)
  }
  function importPlan(){
    dialog('导入图纸','<p>粘贴图纸文本后检查布局。确认导入只会新增一份图纸，现有工厂不会改变。</p>'+
      '<textarea id="planText" spellcheck="false" aria-label="待导入的图纸" placeholder="粘贴图纸文本"></textarea>'+
      '<div id="planError" role="status"></div>'+action('readPlan','校验并预览','primary')+action('sheetBack','返回蓝图簿'))
    on('readPlan',()=>{
      const result=Plans.decode($('planText').value)
      if(!result.ok){$('planError').textContent=result.message;return}
      sheet(result.plan,null)
    })
    on('sheetBack',panel)
  }

  function preview(p){
    if(!batch||$('approvePlan'))return
    if(batch==='paste')world.preview(Plans.layout(clip,p,turn))
    else if(first&&(batch==='line'||batch==='pipe'))world.preview(pathTo(p))
  }
  function pathTo(p){return Plans.connect(current(),first,p,game.dir,batch==='pipe'?'pipe':'belt')}
  function tap(x,z){
    if($('approvePlan'))return
    const p={x,z},s=current()
    if(x<0||z<0||x>=F.SIDE||z>=F.SIDE){notify('请选择海域内的格子');return}
    if(batch==='pipe'){
      const m=F.get(s,x,z)
      if(m?!F.water(s,m):F.resource(x,z)){notify('请选择水务设施或无矿的空地');return}
    }
    if(!first&&batch!=='paste'){first=p;world.preview([p]);planBar();return}
    if(batch==='copy'){
      const plan=Plans.copy(s,first,p)
      if(!plan.ok){notify(plan.message);return}
      if(saved.length>=Plans.LIMIT){notify('图纸已满，请先删除一份');mode('select');panel();return}
      const created=Plans.named(plan,'图纸 '+(saved.length+1))
      if(!created.ok){notify(created.message);return}
      saved.push(created.plan);store();mode('select');panel();return
    }
    const tiles=batch==='line'||batch==='pipe'?pathTo(p):Plans.layout(clip,p,turn)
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
  return {locate(m){go(m,1.35);inspect(m.x,m.z)},openWater:game.openWater,pipe:()=>selectMode('pipe'),trace,atlas,technology,project,projects,routes,channels,panel,stop,tap,rotate,preview,go,get batch(){return batch}}
}
globalThis.Industry={install,regionOf}
})(FT)
