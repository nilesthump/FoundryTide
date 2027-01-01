// Training always runs on a disposable factory. Only the six best scores persist.
;(function(root){
'use strict'
const $=id=>document.getElementById(id)
const key='foundrytide.drills.v1'
const layout=s=>new Map(s.machines.map(m=>[m.z*FT.SIDE+m.x,[m.type,m.dir,m.channel,m.level].join('/')]))
function changed(before,s){
  const after=layout(s)
  let n=0
  for(const [k,v] of before)if(after.get(k)!==v)n++
  for(const k of after.keys())if(!before.has(k))n++
  return n
}
const stars=n=>'★'.repeat(n)+'☆'.repeat(3-n)
const btn=(id,title,accent='')=>'<button class="action '+accent+'" id="'+id+'">'+title+'</button>'
function install(game){
  const levels=Drills.levels
  let i=-1,base,helped=false,score=levels.map(()=>0)
  const read=()=>{
    try{
      const data=JSON.parse(localStorage.getItem(key))
      if(Array.isArray(data))score=score.map((n,j)=>Number.isInteger(data[j])&&data[j]<=3?Math.max(n,data[j]):n)
    }catch{}
  }
  read()
  const goal=l=>l.seconds+' 秒内出货 '+FT.items[l.item].name+' × '+l.need
  function list(){
    read()
    const sum=score.reduce((a,b)=>a+b,0)
    const cards=levels.map((l,j)=>'<button data-drill="'+j+'"><img alt="" src="icons/'+(l.item==='motor'?'item-motor':l.item)+'.png"><span>0'+(j+1)+'　'+l.name+'<small>'+goal(l)+'</small></span><b>'+stars(score[j])+'</b></button>').join('')
    game.dialog('检修演练　'+sum+' / '+3*levels.length+' ★','<p>在独立工厂排查故障，用出货量验收。修好得一星，少改设备和不用提示各加一星。</p>'+
      '<div id="drillList">'+cards+'</div><small>只记录本机最高星级。换关或退出会丢弃演练布局。原工厂按离线规则生产。</small>'+
      (i>=0?btn('endDrill','退出演练 · 返回原工厂'):btn('leaveList','返回工厂')))
    document.querySelectorAll('[data-drill]').forEach(el=>el.onclick=()=>start(+el.dataset.drill))
    if(i>=0)$('endDrill').onclick=exit
    else $('leaveList').onclick=game.close
  }
  function start(j){
    if(!levels[j]||(i<0&&!game.protect()))return
    const state=Drills.create(j)
    i=j;helped=false;base=layout(state)
    game.replace(state)
    game.focus(levels[i])
    game.toast('演练 0'+(j+1)+' · '+levels[i].brief,4500)
  }
  function exit(){
    i=-1;base=null
    game.leave()
  }
  function inspect(){
    const l=levels[i]
    Supply.open(game,{item:l.item,requests:[{name:l.name,note:goal(l),need:{}}],back:desk,backLabel:'检修单'})
  }
  function desk(){
    const l=levels[i]
    if(!l){list();return}
    game.dialog('检修单 0'+(i+1)+' · '+l.name,
      '<div id="drillNote"><b>'+goal(l)+'</b><p>'+l.brief+'</p><small>改动 '+changed(base,game.state)+' / '+l.par+' 格　·　最佳 '+stars(score[i])+'</small></div>'+
      btn('drillInspect','诊断产线','primary')+'<div class="pair">'+btn('drillCheck','试车验收')+btn('drillFocus','返回现场')+'</div>'+
      (helped?'<p>'+l.hint+'</p>':btn('drillHint','查看提示 · 本局最高两星'))+
      '<small>按提交时的布局比较格数。试车在副本中进行，暂停时也能验收。</small>'+
      '<div class="pair">'+btn('drillReset','重新挑战')+btn('drillSwap','选择关卡')+'</div>'+btn('endDrill','退出演练 · 返回原工厂'))
    $('drillInspect').onclick=inspect
    $('drillCheck').onclick=verify
    $('drillFocus').onclick=()=>{game.close();game.focus(l)}
    if(!helped)$('drillHint').onclick=()=>{helped=true;desk()}
    $('drillReset').onclick=()=>start(i)
    $('drillSwap').onclick=list
    $('endDrill').onclick=exit
  }
  function verify(){
    const l=levels[i],{ok,units}=Drills.verify(i,game.state),count=changed(base,game.state)
    const n=ok?1+Number(count<=l.par)+Number(!helped):0
    let saved=true
    if(n){
      read();score[i]=Math.max(score[i],n)
      try{localStorage.setItem(key,JSON.stringify(score))}catch{saved=false}
    }
    game.cue(ok?'claim':'bad')
    const next=i+1<levels.length
    game.dialog(ok?'验收通过　'+stars(n):'产量未达标',
      '<div id="drillNote"><b>'+l.name+' · '+l.seconds+' 秒试车</b><p>'+FT.items[l.item].name+'出货 '+units+' / '+l.need+' 件</p><small>改动 '+count+' / '+l.par+' 格　·　'+(helped?'用过提示':'独立排查')+'</small></div>'+
      (saved?'':'<p>本机未能保存星级。</p>')+
      (ok?btn('drillNext',next?'下一关 · '+levels[i+1].name:'查看全部成绩','primary'):btn('drillInspect','检查供货路线','primary'))+
      '<div class="pair">'+btn('drillReturn','继续检修')+btn('drillDesk','查看检修单')+'</div>'+btn('endDrill','退出演练 · 返回原工厂'))
    if(ok)$('drillNext').onclick=()=>next?start(i+1):list()
    else $('drillInspect').onclick=inspect
    $('drillReturn').onclick=game.close
    $('drillDesk').onclick=desk
    $('endDrill').onclick=exit
  }
  return {list,start,desk,verify,get current(){return levels[i]},get number(){return i+1}}
}
root.DrillUI={install}
})(globalThis)
