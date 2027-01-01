// One immutable view per request. No timers, simulation steps or save fields.
;(function(root,F,D,V){
'use strict'
const label=k=>F.items[k].name
const type=m=>F.types[m.type]
const xy=m=>m.x+', '+m.z
const point=m=>({type:m.type,x:m.x,z:m.z})
const fault=(kind,why,m)=>({kind,why,at:point(m)})
const demo=new Map()
for(const [id,p] of Object.entries(F.projects)){
  for(const t of p.tiles)demo.set(t.z*F.SIDE+t.x,{id,t})
}
function projectAt(v){
  const d=demo.get(v.key)
  return d&&d.t.type===v.m.type?d.id:null
}
function stock(s,need){
  return Object.entries(need).map(([item,qty])=>{
    const have=V.stock(s,item)
    return {item,qty,have,short:Math.max(0,qty-have)}
  })
}
function water(s,m){
  const w=F.water(s,m)
  if(w?.need&&!w.online)return fault('water',w.supply?'水网流量不足，升级或增设海水泵':'水网断开，需接海水泵',m)
  return null
}
function channel(v){
  return v.m.channel?'频道 #'+v.m.channel+' 缺少'+(v.m.type==='sender'?'接收港':'发运港'):'港口未设置频道'
}
function snapshot(s,item){
  const graph=D.network(s),power=F.power(s),sources=new Map(),dead=new Map(),utilities=[]
  const pressure=new Map()
  for(const v of graph.values()){
    const m=v.m,k=F.output(m)
    if(k){
      if(!sources.has(k))sources.set(k,[])
      sources.get(k).push(v)
    }
    if(m.type==='steam'){
      const issue=water(s,m)||(!m.buffer.oil?fault('oil','燃油电站缺少原油',m):null)
      if(issue)utilities.push(issue)
    }
    if(m.type==='receiver'&&!v.channelMate)dead.set(v,fault('broken',channel(v),m))
    if(m.item){
      const status=F.status(s,m)
      if(status==='对岸满载'||status==='下游堵塞')pressure.set(v,fault('queue',status+'，可能为暂时积压',m))
      if(v.down.length&&v.down.every(n=>!D.isRelay(n.m)&&n.m.type!=='hub'&&!type(n.m).recipe[m.item])){
        pressure.set(v,fault('wrong',label(m.item)+'滞留，出口配方不匹配',m))
      }
    }
  }
  // Keep the actual dead port as the jump target when an input goes missing.
  for(const [v,issue] of dead)for(const n of v.down){
    if(!dead.has(n)&&!n.goods.size&&D.isRelay(n.m))dead.set(n,issue)
  }

  // Recipes form a DAG. For each ingredient, propagate good sources first,
  // then weaker alternatives. Cyclic belts never re-enqueue a visited node.
  const feeds=new Map(),producers=new Map()
  function ingredient(k){
    if(feeds.has(k))return feeds.get(k)
    const reach=new Map(),issues=new Map(),clear=[],blocked=[]
    // Input queues normally mean spare capacity. Only a stranded item or
    // a real route failure prevents a future batch. The output leg below
    // reports pressure separately, just like the full trace view.
    const stranded=v=>pressure.get(v)?.kind==='wrong'?pressure.get(v):null
    feeds.set(k,reach)
    for(const v of sources.get(k)||[]){
      const m=v.m
      let cause=water(s,m)
      for(const input of Object.keys(type(m).recipe)){
        const upstream=ingredient(input)
        if(upstream.has(v)){
          cause=cause||upstream.get(v)
        }else{
          const port=v.up.find(n=>dead.has(n))
          const wrong=v.up.find(n=>n.m.type!=='splitter'&&[...n.goods].some(g=>!type(m).recipe[g]))
          cause=port?dead.get(port):wrong?fault('wrong',type(m).name+'进料配方不匹配，缺'+label(input),m):
            fault('missing',type(m).name+'缺'+label(input)+'供料路线',m)
          break
        }
      }
      producers.set(v,cause)
      const jam=cause||stranded(v)
      if(jam){issues.set(v,jam);blocked.push(v)}
      else clear.push(v)
    }
    for(const queue of [clear,blocked])for(const v of queue)for(const n of v.down){
      const relay=D.isRelay(n.m)
      if(!relay&&!type(n.m).recipe[k]||reach.has(n))continue
      const issue=issues.get(v)||(relay?stranded(n):null)
      reach.set(n,issue)
      if(relay){
        if(issue){issues.set(n,issue);blocked.push(n)}
        else clear.push(n)
      }
    }
    return reach
  }
  ingredient(item)

  // Reverse searches share work across all producers. A live warehouse
  // outranks a congested one, which outranks an industrial use or dead end.
  const paths=new Map(),hubs=[],busy=[],use=[],ends=[]
  for(const v of graph.values()){
    const m=v.m
    if(m.type==='hub')hubs.push({v,hub:point(m),hops:0,issue:null})
    else if(type(m).recipe[item])use.push({v,issue:fault('used','供给'+type(m).name+'，未送出货仓',m)})
    else if(!D.isRelay(m))ends.push({v,issue:fault('wrong',type(m).name+'不收'+label(item)+'，请改接出货仓',m)})
    else if(!v.down.length&&v.goods.has(item))paths.set(v,{issue:fault('broken',m.type==='sender'?channel(v):'出口断线，检查下一格方向',m)})
  }
  for(const [v,p] of paths)ends.push({v,...p})
  for(const queue of [hubs,busy,use,ends])for(const route of queue)for(const v of route.v.up){
    if(paths.has(v)||!v.goods.has(item))continue
    const issue=route.issue||pressure.get(v)||null
    const path={issue,hub:route.hub,hops:route.hub?route.hops+1:null}
    paths.set(v,path)
    if(D.isRelay(v.m))(queue===hubs&&issue?busy:queue).push({v,...path})
  }
  const lines=(sources.get(item)||[]).map(v=>{
    const m=v.m,p=paths.get(v)
    const issue=!p?fault('broken',v.down.length?'输送环路未接出货仓':'出口断线，检查下一格方向',m):
      !p.hub?p.issue:producers.get(v)||p.issue||(!power.ratio?fault('power','缺电停机，增建风机或恢复燃油发电',m):null)
    return {source:point(m),demo:projectAt(v),status:F.status(s,m),hub:p?.hub,hops:p?.hops,
      issue,kind:issue?.kind||'clear'}
  })
  const rank=l=>l.kind==='clear'?0:l.hub?1:l.kind==='used'?3:2
  lines.sort((a,b)=>rank(a)-rank(b)||a.source.z-b.source.z||a.source.x-b.source.x)
  const total=s.totals[item],spent=s.fleet.spent[item]||0,have=V.stock(s,item)
  return {item,total,spent,have,lines,utilities,power,tick:s.tick,paused:s.paused,
    ready:lines.filter(l=>!l.issue).length,linked:lines.filter(l=>l.hub).length}
}

const $=id=>document.getElementById(id)
const num=n=>n.toLocaleString('zh-CN')
const icon=k=>'<img src="icons/'+k+'.png" alt="">'
const tag={clear:'畅通',missing:'缺料',wrong:'错配',broken:'断线',used:'生产占用',queue:'积压',power:'缺电',water:'缺水'}
const button=(id,t,attrs='')=>'<button id="'+id+'" '+attrs+'>'+t+'</button>'
const bind=(id,fn)=>{if($(id))$(id).onclick=fn}
const group=(attr,fn)=>document.querySelectorAll('[data-'+attr+']').forEach(el=>el.onclick=()=>fn(el.getAttribute('data-'+attr)))
function open(game,{requests,item,back,backLabel}){
  let selected,report,manifests,q,index=0
  function pick(k){
    manifests=requests.map(r=>stock(game.state,r.need))
    if(selected===undefined)selected=Math.max(0,manifests.findIndex(list=>list.some(c=>c.short)))
    const list=manifests[selected]
    item=k||(list.find(c=>c.short)||list[0]).item
    report=snapshot(game.state,item)
    q=F.projects[item]&&F.quote(game.state,item)
    index=0
    render()
  }
  function render(){
    const {total,spent,have,lines,ready,linked,utilities,power,paused,tick}=report
    const r=requests[selected],line=lines[index],project=F.projects[item]
    const choices=requests.length>1?'<div class="supPorts">'+requests.map((a,i)=>
      '<button data-sup-port="'+i+'" aria-pressed="'+(selected===i)+'">'+a.name+(manifests[i].some(c=>c.short)?'<em>缺货</em>':'')+'</button>').join('')+'</div>':''
    const manifest=manifests[selected]
    const demands=manifest.map(({item:k,qty,have,short})=>
      '<button data-sup-item="'+k+'" aria-pressed="'+(item===k)+'">'+icon(k==='motor'?'item-motor':k)+
      '<span>'+label(k)+' × '+qty+'<small>可购 '+num(have)+'</small></span>'+(short?'<em>缺 '+short+'</em>':'<strong>已齐</strong>')+'</button>').join('')
    const other='<details id="supMore"><summary>全厂物料</summary><div>'+Object.keys(F.items).map(k=>'<button data-sup-item="'+k+'" aria-pressed="'+(k===item)+'">'+label(k)+'</button>').join('')+'</div></details>'
    const nav='<div class="supNav">'+button('supBack','← '+backLabel)+'<span>'+(paused?'暂停中':'快照')+' · '+Math.floor(tick/4)+' 秒</span>'+button('supRefresh','刷新诊断')+'</div>'
    const cargo='<div class="supContext">'+r.name+' · '+r.note+'</div>'+choices+(demands?'<div class="supDemand">'+demands+'</div>':'')
    const title='<div class="supTitle"><b>'+label(item)+'</b><span>交付 '+num(total)+'　回购 '+num(spent)+'　可购 <strong>'+num(have)+'</strong></span></div>'
    const counts='<div class="supCounts"><span>生产点 '+lines.length+'</span><span>通仓 '+linked+'</span><span>畅通 '+ready+'</span><span>供电 '+Math.floor(power.ratio*100)+'%</span></div>'
    const plant=line?.source,issue=line?.issue
    let info='<div class="supEmpty">暂无'+label(item)+'产线。'+(project?'可查看示范线预算，也可以自建。':'在铁矿脉上放置采矿机，出口直连出货仓。')+'</div>'
    if(line){
      const place=root.Industry.regionOf(plant)
      const note=line.demo?label(line.demo)+'示范线位置':'自建或初始位置'
      const where=issue?issue.why+' · '+xy(issue.at)+(line.kind==='used'?'。可用分流器另接出货仓。':''):'通往出货仓 '+xy(line.hub)+' · '+line.hops+' 跳'
      const target=issue?.at
      const extra=target&&xy(target)!==xy(plant)?button('supFault',line.kind==='used'?'定位用料设备':'定位问题点'):line.hub?button('supHub','定位出货仓'):''
      info='<div class="supSource">'+icon(plant.type)+'<span><b>'+type(plant).name+'　'+xy(plant)+'</b><small>'+place.name+' · '+note+' · '+line.status+'</small></span><em class="'+(issue?'':'clear')+'">'+tag[line.kind]+'</em></div>'+
        '<div class="supWhy">'+where+'</div><div class="supActions'+(extra?' supFour':'')+'">'+button('supLocate','定位设备 ↗','class="primary"')+extra+
        button('supTrace','追踪上游')+button('supDown','追踪下游')+'</div>'
    }
    const first=Math.floor(index/6)*6
    const page=lines.length>6?'<div class="supPager">'+button('supPrev','上一页',first?'':'disabled')+
      '<span>'+(first+1)+'–'+Math.min(first+6,lines.length)+' / '+lines.length+'</span>'+button('supNext','下一页',first+6<lines.length?'':'disabled')+'</div>':''
    const alternate=lines.length>1?'<div class="supSites">'+lines.slice(first,first+6).map((l,i)=>
      '<button data-sup-site="'+(i+first)+'" aria-pressed="'+(i+first===index)+'">'+xy(l.source)+'<small>'+tag[l.kind]+'</small></button>').join('')+'</div>'+page:''
    const grid=utilities.length?button('supWater','燃油电站异常 '+utilities.length+' 台 · '+utilities[0].why+' ↗'):
      power.ratio<1?'<small>当前可用 '+power.capacity+' / '+power.used+' kW。增建风机可提高产量。</small>':''
    const build=project?button('supBuild',project.name+' ↗')+'<span>'+q.message+'</span>'+
      (q.conflicts.length?button('supConflict','定位占用'):q.missing.length?button('supTech','查看研究'):''):button('supOre','前往初潮港 ↗')
    game.dialog('供货诊断','<section id="supDesk">'+nav+cargo+'<div class="supPanel">'+title+counts+info+alternate+grid+'</div>'+
      '<div class="supBuild">'+build+'</div>'+other+'<small>只统计送达出货仓的可购货物。畅通表示配方与通仓路线可用，积压可能只是暂时等待。点击刷新重新检查。</small></section>')
    $('veil').classList.add('controlRoom')
    const machine=m=>F.get(game.state,m.x,m.z)
    bind('supBack',back)
    bind('supRefresh',()=>pick(item))
    group('sup-port',i=>{selected=+i;pick()})
    group('sup-item',pick)
    const select=i=>{const y=$('content').parentElement.scrollTop;index=+i;render();$('content').parentElement.scrollTop=y}
    group('sup-site',select)
    bind('supPrev',()=>select(first-6));bind('supNext',()=>select(first+6))
    bind('supLocate',()=>game.ops.locate(plant))
    bind('supFault',()=>game.ops.locate(issue.at))
    bind('supHub',()=>game.ops.locate(line.hub))
    bind('supTrace',()=>game.ops.trace(machine(plant),'up'))
    bind('supDown',()=>game.ops.trace(machine(plant),'down'))
    bind('supWater',()=>game.ops.openWater(machine(utilities[0].at)))
    bind('supOre',()=>game.ops.go(F.regions[0],.86))
    bind('supBuild',()=>game.ops.project(item))
    bind('supConflict',()=>game.ops.locate(q.conflicts[0]))
    bind('supTech',()=>game.ops.technology(q.missing[0]))
  }
  pick(item)
}
root.Supply={snapshot,stock,open}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Supply
})(globalThis,globalThis.FT||require('./sim.js'),globalThis.Diagnose||require('./diagnose.js'),globalThis.Voyages||require('./voyages.js'))
