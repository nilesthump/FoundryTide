// Foundry Tide • headless single-player simulation. No timers, DOM or I/O.
;(function (root) {
  'use strict'
  const VERSION = 6, SIDE = 128, STEP = 250000, SCALE = 1e6, MAX_IDLE = 8 * 3600
  const H=root.FTHydro||(typeof require==='function'&&require('./hydro.js'))
  if(!H)throw new Error('请在 sim.js 之前加载 hydro.js')
  const catalog = root.FTCatalog || (typeof require==='function' && require('./catalog.js'))
  if(!catalog)throw new Error('请在 sim.js 之前加载 catalog.js')
  const {regions,tech,projects,chapters}=catalog
  const D = [[1,0],[0,1],[-1,0],[0,-1]]
  const deposits = [[8,9],[8,11],[8,14],[16,8],[17,15],[5,6],[5,17],[11,4],[13,18],
    [20,5],[20,12],[20,20],[2,11],[2,20],[3,2],[14,2],[9,21],[16,21]]
      .map(([x,z],i)=>({x,z,item:'ore',region:0,legacy:i>=5})).concat(catalog.deposits)
  const veins = new Map(deposits.map(p=>[p.x+SIDE*p.z,p.item]))
  const items = {
    ore:{name:'铁矿',value:1}, ingot:{name:'铁锭',value:5}, gear:{name:'齿轮',value:14},
    wire:{name:'线圈',value:8}, core:{name:'动力核心',value:48}
  }
  const types = {
    miner:{name:'采矿机',cost:30,watts:4,ticks:6,output:'ore',recipe:{},desc:'建在矿脉上，每 1.5 秒采出铁矿、铜矿、石英砂或原油。'},
    belt:{name:'传送带',cost:3,watts:0,ticks:4,output:null,recipe:{},desc:'从后面或两侧接货，沿箭头方向送出。'},
    furnace:{name:'熔炉',cost:40,watts:6,ticks:10,output:'ingot',recipe:{ore:2},desc:'每 2.5 秒将 2 份原矿熔成 1 块铁锭。'},
    press:{name:'冲压机',cost:50,watts:5,ticks:12,output:'gear',recipe:{ingot:2},desc:'每 3 秒将 2 块铁锭压成 1 枚齿轮。'},
    coil:{name:'绕线机',cost:45,watts:5,ticks:8,output:'wire',recipe:{ingot:1},desc:'每 2 秒将 1 块铁锭绕成 1 卷线圈。'},
    assembler:{name:'组装机',cost:100,watts:8,ticks:16,output:'core',recipe:{gear:1,wire:2},desc:'每 4 秒用 1 枚齿轮和 2 卷线圈组装 1 枚动力核心。'},
    splitter:{name:'分流器',cost:18,watts:0,ticks:4,output:null,recipe:{},desc:'背面接货，轮流送向正面及两侧，跳过堵塞出口。'},
    hub:{name:'出货仓',cost:24,watts:0,ticks:0,output:null,recipe:{},desc:'四面收货。每件到货立即计入交付并换取资金。'},
    power:{name:'海上风机',cost:60,watts:0,ticks:0,output:null,recipe:{},desc:'海风随潮位变化。全厂共享，每级提供 17–23 kW。'}
  }
  const oldTypes=Object.keys(types),oldItems=Object.keys(items)
  Object.assign(types,catalog.types)
  Object.assign(items,catalog.items)
  const isPort=m=>m.type==='sender'||m.type==='receiver'
  const isBelt=m=>m.type==='belt'||m.type==='splitter'||isPort(m)
  const count=()=>Object.fromEntries(Object.keys(items).map(k=>[k,0]))
  const newBuffer=type=>Object.fromEntries(Object.keys(types[type].recipe).map(k=>[k,0]))
  const inRange = (n,max,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max
  const valid = (x,z)=>inRange(x,SIDE-1)&&inRange(z,SIDE-1)
  const own = (obj,key)=>typeof key==='string' && Object.prototype.hasOwnProperty.call(obj,key)
  const resource=(x,z)=>valid(x,z)?veins.get(x+z*SIDE)||null:null
  const mineAt=resource
  const output=m=>m.type==='miner'?resource(m.x,m.z):types[m.type].output
  const result = (ok,message)=>({ok,message})
  const no = message=>result(false,message)
  const yes = message=>result(true,message)
  const levelCost = (type,level)=>Math.ceil(types[type].cost*level*.75)
  function upgradeCost(m) {
    return !m || m.level>=3 || m.type==='hub'||m.type==='pipe' ? 0 : levelCost(m.type,m.level)
  }
  function refund(m) {
    let c=types[m.type].cost
    for(let i=1;i<m.level;i++) c+=levelCost(m.type,i)
    return c
  }
  const demand = m=>Math.ceil(types[m.type].watts*(10+3*(m.level-1))/10)
  const cycle = m=>Math.ceil(types[m.type].ticks*2/(m.level+1))

  const techById=new Map(tech.map(t=>[t.id,t]))
  const required=type=>tech.find(t=>t.unlocks.includes(type))||null
  function unlocked(s,type) {
    const need=required(type)
    return own(types,type)&&(!need||s.tech.includes(need.id))
  }
  function canResearch(s,id) {
    const t=techById.get(id)
    if(!t)return no('未知科技')
    if(s.tech.includes(id))return no('已完成研究')
    if(s.stage<t.stage)return no('请先完成第 '+t.stage+' 单')
    for(const parent of t.requires)if(!s.tech.includes(parent))return no('请先研究'+techById.get(parent).name)
    for(const [key,n] of Object.entries(t.need))if(s.totals[key]<n)return no('还需交付 '+(n-s.totals[key])+' 份'+items[key].name)
    return yes('可以研究')
  }
  function research(s,id) {
    const r=canResearch(s,id)
    if(!r.ok)return r
    s.tech.push(id)
    return yes('已研究'+techById.get(id).name)
  }
  function routes(s) {
    const pairs=new Map()
    for(const m of s.machines)if(isPort(m)&&m.channel){
      const r=pairs.get(m.channel)||{channel:m.channel,sender:null,receiver:null}
      r[m.type]=m
      pairs.set(m.channel,r)
    }
    return [...pairs.values()].sort((a,b)=>a.channel-b.channel)
  }
  function setChannel(s,x,z,channel) {
    const m=get(s,x,z)
    if(!m||!isPort(m))return no('请选择发运港或接收港')
    if(!inRange(channel,99))return no('频道范围 1 至 99，0 表示断开')
    if(channel&&s.machines.some(n=>n!==m&&n.type===m.type&&n.channel===channel))return no('同一频道只允许一发一收')
    m.channel=channel
    maps.delete(s)
    return yes(channel?'已切换至频道 '+channel:'已断开航线')
  }

  // Derived topology is never serialized. Editing invalidates exactly one factory's cache.
  const maps = new WeakMap()
  function outputs(m) {
    if(H.fixed(m.type)||m.type==='power'||m.type==='hub'||m.type==='sender') return []
    if(m.type==='splitter') return [m.dir,(m.dir+1)%4,(m.dir+3)%4]
    return [m.dir]
  }
  function canEnter(m,d) {
    if(H.utility(m.type))return m.type==='steam'
    if(m.type==='power'||m.type==='miner'||m.type==='receiver') return false
    if(m.type==='hub'||m.type==='sender') return true
    if(m.type==='splitter') return d===(m.dir+2)%4
    return d!==m.dir
  }
  function topology(s) {
    let cache=maps.get(s)
    if(cache) return cache
    const grid=new Map()
    const list=[]
    let used=0, stations=0
    for(const m of s.machines) {
      const spec=types[m.type]
      const cell={m,spec,product:output(m),keys:Object.keys(spec.recipe),cycle:cycle(m),belt:isBelt(m),
        links:[],inputs:[],outputs:[],upstream:[],candidate:null,rank:4,queued:!!spec.ticks}
      grid.set(m.z*SIDE+m.x,cell)
      list.push(cell)
      used+=demand(m)
      if(m.type==='power') stations+=m.level
    }
    for(const c of list) {
      for(const d of outputs(c.m)) {
        const x=c.m.x+D[d][0], z=c.m.z+D[d][1], from=(d+2)%4
        const target=valid(x,z)?grid.get(z*SIDE+x):null
        if(target&&canEnter(target.m,from)) {
          c.links.push({target,from})
          c.outputs.push(d)
          target.inputs.push(from)
          target.upstream.push(c)
        }
      }
    }
    // A freight edge reuses exactly the same occupied-slot transfer and wake-up
    // rules as belts. Endpoints cannot inject directly into another port's queue.
    for(const r of routes(s))if(r.sender&&r.receiver){
      const source=grid.get(r.sender.z*SIDE+r.sender.x),target=grid.get(r.receiver.z*SIDE+r.receiver.x)
      source.links.push({target,from:(r.receiver.dir+2)%4})
      target.upstream.push(source)
      source.partner=r.receiver
      target.partner=r.sender
    }
    cache={grid,used,stations,waiting:[],completed:[],active:list.filter(c=>c.cycle&&c.m.type!=='steam'),spare:[],...H.compile(list,grid,D,SIDE)}
    maps.set(s,cache)
    return cache
  }
  const cellAt=(s,x,z)=>valid(x,z)?topology(s).grid.get(z*SIDE+x):null
  // Editing many cells must not rebuild every production edge for each tap.
  const indices=new WeakMap()
  function index(s) {
    let entry=indices.get(s)
    if(!entry||entry.list!==s.machines||entry.grid.size!==s.machines.length) {
      const grid=new Map(s.machines.map(m=>[m.z*SIDE+m.x,m]))
      entry={grid,list:s.machines}
      indices.set(s,entry)
    }
    return entry.grid
  }
  function get(s,x,z) {
    return valid(x,z)?index(s).get(z*SIDE+x)||null:null
  }
  function ports(s,m) {
    const c=m&&cellAt(s,m.x,m.z)
    return c?{inputs:c.inputs.slice(),outputs:c.outputs.slice()}:{inputs:[],outputs:[]}
  }

  function canPlace(s,x,z,type,dir=0) {
    if(!valid(x,z)) return no('请选择厂区内的地块')
    if(!own(types,type)) return no('未知设备')
    if(!unlocked(s,type))return no('请先研究'+required(type).name)
    if(!inRange(dir,3)) return no('方向无效')
    if(get(s,x,z)) return no('地块已有设备，请先拆除')
    if(type==='miner'&&!mineAt(x,z)) return no('采矿机需要建在矿脉上')
    if(s.coins<types[type].cost) return no('资金不足，可先拆除闲置设备')
    return yes('可建造')
  }
  function place(s,x,z,type,dir=0) {
    const r=canPlace(s,x,z,type,dir)
    if(!r.ok) return r
    s.coins-=types[type].cost
    const m={type,x,z,dir,level:1,item:null,from:(dir+2)%4,
      progress:0,age:0,buffer:newBuffer(type),accept:0,send:0,channel:0}
    index(s).set(z*SIDE+x,m)
    s.machines.push(m)
    maps.delete(s)
    return yes('已建造'+types[type].name)
  }
  function remove(s,x,z) {
    const m=get(s,x,z)
    if(!m) return no('此处没有设备')
    const amount=refund(m)
    s.coins+=amount
    index(s).delete(z*SIDE+x)
    s.machines.splice(s.machines.indexOf(m),1)
    maps.delete(s)
    return yes('已回收 '+amount+' 资金')
  }
  function rotate(s,x,z,dir) {
    const m=get(s,x,z)
    if(!m) return no('此处没有设备')
    if(dir===undefined) dir=(m.dir+1)%4
    if(!inRange(dir,3)) return no('方向无效')
    m.dir=dir
    maps.delete(s)
    return yes('已旋转'+types[m.type].name)
  }
  function upgrade(s,x,z) {
    const m=get(s,x,z)
    if(!m) return no('此处没有设备')
    const cost=upgradeCost(m)
    if(!cost) return no('已达最高等级')
    if(s.coins<cost) return no('升级资金不足')
    s.coins-=cost
    m.level++
    const period=cycle(m)
    m.age=Math.floor(m.progress*period)
    m.progress=period?m.age/period:0
    maps.delete(s)
    return yes(types[m.type].name+'已升至 '+m.level+' 级')
  }

  const tides=['涨潮','满潮','退潮','低潮'], watts=[20,23,20,17]
  const phase=tick=>Math.floor(tick/80)%4
  const water=(s,m)=>m&&get(s,m.x,m.z)===m?H.info(cellAt(s,m.x,m.z).water):null
  const hydro=s=>H.view(s,topology(s))
  function power(s) {
    const cache=topology(s),{used,stations}=cache
    const p=phase(s.tick),thermal=cache.thermal,capacity=stations*watts[p]+thermal
    return {used,capacity,ratio:used?Math.min(1,capacity/used):1,tide:tides[p],
      seconds:Math.ceil((80-s.tick%80)/4),min:stations*17+thermal,max:stations*23+thermal,thermal}
  }
  function hasBatch(c) {
    for(let k=0;k<c.keys.length;k++){
      const key=c.keys[k]
      if(c.m.buffer[key]<c.spec.recipe[key]) return false
    }
    return true
  }
  function canAccept(c,item) {
    if(c.belt) return !c.m.item
    if(c.m.type==='hub') return true
    return c.m.buffer[item]<c.spec.recipe[item]*2
  }
  function exitDir(s,m) {
    if(!m) return 0
    if(m.type!=='splitter'||!m.item) return m.dir
    const c=cellAt(s,m.x,m.z)
    if(!c||c.m!==m) return m.dir
    for(let j=0;j<c.links.length;j++) {
      const idx=(m.send+j)%c.links.length
      if(canAccept(c.links[idx].target,m.item)) return c.outputs[idx]
    }
    return c.outputs[m.send%c.outputs.length]??m.dir
  }
  function working(s,m) {
    if(!m||s.paused) return false
    const c=cellAt(s,m.x,m.z)
    if(!c||c.m!==m) return false
    if(c.water&&!c.water.online)return false
    if(m.type==='steam')return m.buffer.oil>0
    if(H.fixed(m.type))return true
    if(m.type==='power') return true
    if(!power(s).ratio) return false
    if(m.type==='hub') return !!c.inputs.length
    return c.belt?!!m.item && m.age<c.cycle:!m.item&&hasBatch(c)
  }
  function progress(s,m) {
    if(!m) return 0
    const period=cycle(m)
    if(!period||!working(s,m)) return m.progress
    if(m.type==='steam')return (m.age+s.micros/STEP)/period
    const fractional=(s.work/SCALE+s.micros/STEP*power(s).ratio)
    return Math.min(1,(m.age+fractional)/period)
  }
  function status(s,m) {
    if(!m) return '空地'
    if(s.paused) return '已暂停'
    const c=cellAt(s,m.x,m.z)
    if(!c||c.m!==m) return '空地'
    if(c.water){
      if(!c.water.online)return c.water.network.supply?'流量不足':'未接水泵'
      if(m.type==='steam')return m.buffer.oil?'供电 '+H.kw(m)+' kW':'缺少原油'
      if(m.type==='pump')return '供水 '+(2+4*m.level)
      if(m.type==='pipe')return '管网畅通'
    }
    if(m.type==='power') return '供电 '+(m.level*watts[phase(s.tick)])+' kW'
    if(!power(s).ratio) return '缺电停机'
    if(m.type==='hub') return c.inputs.length?'自动出货':'等待接入'
    if(isPort(m)) {
      if(!m.channel)return '尚未设置频道'
      if(!c.partner)return '等待对岸配对'
      if(!m.item)return m.type==='sender'?'等待装船':'等待靠岸'
      if(m.age<c.cycle)return m.type==='sender'?'航运中':'卸货中'
      if(m.type==='sender')return c.links[0].target.m.item?'对岸满载':'等待靠岸'
    }
    if(m.item&&m.age>=c.cycle) {
      if(!c.links.length) return '出口未连接'
      if(c.links.every(({target})=>target.spec.output&&!target.spec.recipe[m.item])) return '下游配方不匹配'
      return c.links.some(link=>canAccept(link.target,m.item))?'等待转运':'下游堵塞'
    }
    if(c.belt) return m.item?'运输中':'等待来料'
    const missing=c.keys.find(key=>m.buffer[key]<c.spec.recipe[key])
    if(missing) return '缺少'+items[missing].name
    return m.type==='miner'?'采矿中':'加工中'
  }

  // Sleeping cells cannot gain ingredients or free output space on their own.
  // A transfer or recipe consumption wakes them. A topology edit or restore
  // rebuilds the whole queue, so this derived data never enters the save file.
  function wake(cache,c) {
    if(c.cycle&&!c.queued&&c.m.type!=='steam') {
      c.queued=true
      cache.active.push(c)
    }
  }
  function wakeUpstream(cache,c) {
    for(let i=0;i<c.upstream.length;i++) wake(cache,c.upstream[i])
  }
  // All offers use the same snapshot of input space. A receiver grants one
  // candidate using its own cursor. Grants never depend on queue iteration order.
  function step(s,cache) {
    const {active,waiting,completed}=cache
    cache.active=cache.spare
    cache.spare=active
    for(let i=0;i<active.length;i++) {
      const c=active[i], m=c.m
      c.queued=false
      if(c.belt) {
        if(!m.item) continue
        if(m.age<c.cycle) m.progress=++m.age/c.cycle
      } else if(!m.item) {
        if(c.water&&!c.water.online||!hasBatch(c)) continue
        m.progress=++m.age/c.cycle
        if(m.age===c.cycle) {
          completed.push(c)
          m.item=c.product
        }
      }
      if(!m.item||m.age<c.cycle) {
        wake(cache,c)
        continue
      }
      for(let j=0;j<c.links.length;j++) {
        const idx=(m.send+j)%c.links.length
        const {target,from}=c.links[idx]
        if(!canAccept(target,m.item)) continue
        wake(cache,c) // also covers rejected contenders
        const rank=(from+4-target.m.accept)%4
        if(rank<target.rank) {
          if(!target.candidate) waiting.push(target)
          target.candidate=c
          target.rank=rank
          target.incoming=from
          target.cursor=(idx+1)%c.links.length
        }
        break
      }
    }
    active.length=0
    for(let i=0;i<completed.length;i++) {
      const c=completed[i]
      for(let j=0;j<c.keys.length;j++) {
        const key=c.keys[j]
        c.m.buffer[key]-=c.spec.recipe[key]
      }
      wakeUpstream(cache,c)
    }
    completed.length=0
    for(let i=0;i<waiting.length;i++) {
      const target=waiting[i], m=target.m, src=target.candidate.m
      const item=src.item
      m.from=target.incoming
      m.accept=(m.from+1)%4
      if(target.belt) {
        m.item=item
        m.age=m.progress=0
      } else if(m.type==='hub') {
        s.totals[item]++
        s.coins+=items[item].value
        if(item==='core'&&s.stage===5) s.recent.push(s.tick)
      } else {
        m.buffer[item]++
        if(m.type==='steam'&&m.buffer.oil===1)H.ignite(cache,target)
      }
      wake(cache,target)
      if(target.candidate.belt) wakeUpstream(cache,target.candidate)
      src.item=null
      src.age=src.progress=0
      src.send=target.cursor
      target.candidate=null
      target.rank=4
    }
    waiting.length=0
  }

  // Only compare at equal tide phase (320 ticks apart). Constants such as
  // position, direction, level and order stage cannot change inside advance().
  // Match the actual state, never an approximate throughput or a short hash.
  function cycleKey(s) {
    return JSON.stringify([s.work,s.best,s.recent.map(t=>t-s.tick),
      s.machines.map(m=>[m.age,m.item,m.from,m.accept,m.send,
        ...Object.values(m.buffer)])])
  }
  function service(s){
    const sub=s.micros
    s.micros=0
    Dispatch.run(s,items)
    s.micros=sub
  }
  function* skipCycles(s,seen,i,steps,history) {
    const key=cycleKey(s)
    const old=seen.get(key)
    if(!old) {
      if(seen.size>=Math.max(2,Math.min(64,Math.floor(100000/s.machines.length)))) seen.delete(seen.keys().next().value)
      seen.set(key,{i,burned:s.hydro.burned,coins:s.coins,totals:{...s.totals}})
      return 0
    }
    const period=i-old.i
    const loops=Math.floor((steps-i)/period)
    if(!loops) return 0
    const skipped=period*loops
    s.hydro.burned+=(s.hydro.burned-old.burned)*loops
    // The repeating production cycle is independent of the fleet. Reuse
    // only sales deltas, not the wallet or a previous market's decisions.
    if(history){
      const start=s.tick, interval=Dispatch.INTERVAL
      const first=interval-start%interval
      let prior=old.totals
      const deltas=[]
      const add=(at,totals)=>{
        const change=[]
        for(const k of itemKeys)if(totals[k]!==prior[k])change.push([k,totals[k]-prior[k]])
        deltas.push({at,change})
        prior=totals
      }
      for(let j=first;j<=period;j+=interval)add(j,history.get(old.i+j))
      if((start%interval)!==0)add(period,s.totals)
      let events=0
      for(let l=0;l<loops;l++){
        for(const {at,change} of deltas){
          s.tick=start+l*period+at
          for(const [k,n] of change){s.totals[k]+=n;s.coins+=n*items[k].value}
          if(s.tick%interval===0)service(s)
          if(++events%16===0)yield
        }
      }
      s.recent=s.recent.map(t=>t+skipped)
      return skipped
    }
    s.tick+=skipped
    s.recent=s.recent.map(t=>t+skipped)
    s.coins+=(s.coins-old.coins)*loops
    for(const id of Object.keys(items)) s.totals[id]+=(s.totals[id]-old.totals[id])*loops
    return skipped
  }
  // A suspended iterator owns the cycle cache, sales history and contract watch.
  // Only the restore job may see the state between two checkpoints.
  function* simulate(s,seconds) {
    if(s.paused||!Number.isFinite(seconds)||seconds<=0) return
    const micros=s.micros+Math.round(Math.min(MAX_IDLE,seconds)*1e6)
    const steps=Math.floor(micros/STEP)
    s.micros=micros%STEP
    // Active contracts need their exact settlement tick. Start the cycle cache
    // only after settlement to avoid multiplying a once-only deposit or bonus.
    let watch=s.commerce.active?guild.watch(s):null
    if(watch&&watch(steps?STEP-1:s.micros))watch=null
    if(!steps) return
    const cache=topology(s)
    let seen=steps>=1280?new Map():null
    const automatic=s.dispatch.active!==null||s.dispatch.rules.some(Boolean)
    const history=automatic&&seen?new Map():null
    for(let i=0;i<steps;i++) {
      if(seen&&!watch&&i%320===0&&cache.active.length&&(!s.hydro.active||s.hydro.active.finish)) {
        const skipped=yield* skipCycles(s,seen,i,steps,history)
        if(skipped) {
          i+=skipped
          seen=null
          if(i>=steps) break
        }
      }
      const capacity=cache.stations*watts[phase(s.tick)]+(cache.thermal?H.fire(s,cache,wakeUpstream):0)
      s.work+=cache.used>capacity?Math.floor(SCALE*capacity/cache.used):SCALE
      s.tick++
      if(s.work>=SCALE) {
        s.work-=SCALE
        if(cache.active.length) step(s,cache)
      }
      if(s.hydro.active&&!s.hydro.active.finish)H.watch(s)
      if(s.stage===5) {
        let expired=0
        while(expired<s.recent.length&&s.recent[expired]<=s.tick-240) expired++
        if(expired) s.recent.splice(0,expired)
        s.best=Math.max(s.best,s.recent.length)
      }
      if(automatic&&s.tick%Dispatch.INTERVAL===0){
        if(watch&&watch(0))watch=null
        if(history&&seen)history.set(i+1,{...s.totals})
        service(s)
      }
      if(watch&&watch(i+1<steps?STEP-1:s.micros))watch=null
      if((i&7)===7&&i+1<steps)yield
    }
  }
  function advance(s,seconds) {
    const iterator=simulate(s,seconds)
    while(!iterator.next().done){}
  }
  // Guide routes are suggestions: orders read actual shipments, never blueprints.
  const orders=[
    {title:'接通铸造线',desc:'补上熔炉与出货仓之间的传送带，交付 7 块铁锭。',item:'ingot',need:7,reward:100},
    {title:'精密冲压',desc:'改造中间的原矿线，加装熔炉和冲压机，交付 5 枚齿轮。',item:'gear',need:5,reward:145},
    {title:'电磁绕组',desc:'为下方的铁锭线接上绕线机和出货仓，交付 6 卷线圈。',item:'wire',need:6,reward:185},
    {title:'双线合流',desc:'将齿轮和线圈汇入组装机，交付 4 枚动力核心。',item:'core',need:4,reward:240},
    {title:'分流供货',desc:'用分流器从上方铁锭线另接一条冲压支线，交付 8 枚齿轮。',item:'gear',need:8,reward:300},
    {title:'满潮试车',desc:'提升两条原料线和组装机的产能，在任意连续 60 秒内交付 12 枚动力核心。可反复尝试。',item:'core',need:12,reward:500}
  ]
  const tile=(x,z,type,dir=0,level=1)=>({x,z,type,dir,level})
  const east=(x,z,names)=>names.split(' ').map((name,i)=>tile(x+i,z,name))
  const initial=[
    ...east(8,9,'miner belt furnace belt belt belt hub').filter(m=>m.x!==12),
    ...east(8,11,'miner belt belt belt belt belt hub'),
    ...east(8,14,'miner belt furnace belt'),
    tile(10,12,'power'),tile(11,13,'power')
  ]
  function targetLayout(stage) {
    const top=east(8,9,'miner belt furnace belt belt belt hub')
    const middle=east(8,11,'miner belt furnace belt press belt hub')
    const lower=east(8,14,'miner belt furnace belt coil belt hub')
    const turbines=[tile(10,12,'power'),tile(11,13,'power')]
    const finish=[tile(14,13,'belt',3),...east(14,12,'assembler belt hub')]
    if(stage===0) return [...top,turbines[0]]
    if(stage===1) return [...middle,...turbines]
    if(stage===2) return [...lower,...turbines]
    if(stage===4) {
      top[3]=tile(11,9,'splitter')
      return [...top,tile(11,8,'belt',3),...east(11,7,'press belt hub'),...turbines]
    }
    middle[6]=tile(14,11,'belt',1)
    lower[6]=tile(14,14,'belt',3)
    const combined=[...middle,...lower,...finish,...turbines]
    if(stage===3) return combined
    if(stage===5) {
      for(const m of combined) {
        if(m.type==='power') m.level=3
        else if(m.type==='miner') m.level=3
        else if(m.type!=='hub'&&m.type!=='belt') m.level=2
      }
      return combined
    }
    return []
  }
  const guides=orders.map((_,i)=>targetLayout(i))
  for(const o of orders)Object.assign(o,{chapter:chapters[0],region:0,project:null})
  orders.push(...catalog.orders)
  function contract(stage) {
    if(stage<orders.length)return orders[stage]
    const index=stage-orders.length
    const bins=['vessel','engine','chip','cell','panel','motor','core','circuit']
    const item=bins[(index*5+Math.floor(index/bins.length))%bins.length]
    const base={vessel:36,engine:72,chip:98,cell:90,panel:84,motor:78,core:120,circuit:144}
    // Rotate destination and quantity indefinitely. Every full round raises the target
    // without growing it past a reasonable offline production horizon.
    const need=Math.ceil(base[item]*(1+Math.min(12,Math.floor(index/8))*.2+(index%3)*.08))
    return {title:'远洋合约 '+(index+1),desc:'本期采购 '+need+' 份'+items[item].name+'。交付后继续开放下期合约。',item,
      need,project:item,region:projects[item].region,chapter:'远洋长约',reward:Math.ceil(items[item].value*need*.4)}
  }
  function planFor(s) {
    const plan=[]
    for(const target of guides[s.stage]||[]) {
      const {x,z,dir,type,level}=target, name=types[type].name
      const m=get(s,x,z)
      // A pre-existing conveyor may still hold ore after refitting its upstream
      // furnace. Re-route or clear it explicitly instead of silently deleting cargo.
      const next=guides[s.stage].find(b=>b.x===x+D[dir][0]&&b.z===z+D[dir][1])
      const stale=m&&m.item&&type==='belt'&&next&&types[next.type].output&&!types[next.type].recipe[m.item]
      const matches=m&&m.type===type&&!stale
      if(m&&!matches) plan.push({x,z,type:m.type,dir:m.dir,action:'remove',text:stale?'回收传送带，清理不兼容的'+items[m.item].name:'拆除'+types[m.type].name+'，为'+name+'腾出位置'})
      if(!matches) plan.push({x,z,type,dir,action:'place',text:'建造'+name+(type==='hub'||type==='power'?'':'，出口朝'+['+X','+Z','−X','−Z'][dir])})
      else if(m.dir!==dir&&type!=='power'&&type!=='hub') plan.push({x,z,type,dir,action:'rotate',text:'将'+name+'出口转向'+['+X','+Z','−X','−Z'][dir]})
      for(let n=matches?m.level:1;n<level;n++) plan.push({x,z,type,dir,action:'upgrade',text:'将'+name+'升至 '+(n+1)+' 级'})
    }
    return plan
  }
  function order(s) {
    const spec=contract(s.stage)
    const number=s.stage+1,total=orders.length
    const current=s.stage===5?s.recent.length:s.totals[spec.item]-s.base
    const done=s.stage===5?s.best:current
    const ready=done>=spec.need,plan=ready?[]:planFor(s)
    return {...spec,number,total,done,current,ready,plan,hint:plan[0]||null,complete:s.stage>=total,endless:s.stage>=total}
  }
  function claim(s) {
    const o=order(s)
    if(!o.ready) return no('交付数量不足')
    s.coins+=o.reward
    s.stage++
    s.base=s.totals[contract(s.stage).item]
    s.best=0
    s.recent=[]
    return yes('订单完成，获得 '+o.reward+' 资金')
  }
  function create() {
    const s={machines:[],coins:1000,stage:0,totals:count(),tick:0,micros:0,work:0,paused:false,
      base:0,recent:[],best:0,tech:[],commerce:guild.init(),fleet:Voyages.init(),dispatch:Dispatch.init(),hydro:H.init()}
    for(const {x,z,type,dir} of initial) place(s,x,z,type,dir)
    advance(s,16)
    s.tick=0
    s.totals=count()
    s.coins=250
    return s
  }

  function quote(s,key) {
    const missing=[],conflicts=[],details={cost:0,count:0,missing,conflicts}
    if(!own(projects,key))return {...details,...no('未知工程')}
    const slots=new Map()
    for(const m of s.machines)if(isPort(m)&&m.channel)slots.set(m.type+m.channel,m)
    function requireTech(id) {
      if(s.tech.includes(id)||missing.includes(id))return
      for(const pre of techById.get(id).requires)requireTech(pre)
      missing.push(id)
    }
    for(const tile of projects[key].tiles) {
      const {x,z,type,channel,dir}=tile
      const m=get(s,x,z),t=required(type)
      if(t)requireTech(t.id)
      const other=channel&&slots.get(type+channel)
      if(other&&other!==m)conflicts.push({x:other.x,z:other.z})
      if(m) {
        if(m.type!==type||(!H.fixed(type)&&m.dir!==dir)||m.channel!==channel)conflicts.push({x,z})
      } else {
        details.cost+=types[type].cost
        details.count++
      }
    }
    let result
    if(conflicts.length)result=no('有 '+conflicts.length+' 处设备或频道冲突')
    else if(missing.length)result=no('请先研究'+techById.get(missing[0]).name)
    else if(!details.count)result=no('工程已建成')
    else if(s.coins<details.cost)result=no('资金不足，还差 '+(details.cost-s.coins))
    else result=yes('可建造')
    return {...details,...result}
  }
  function construct(s,key) {
    const q=quote(s,key)
    if(!q.ok)return q
    // All-or-nothing even if a locally edited catalog contains malformed placements.
    const length=s.machines.length,coins=s.coins
    for(const t of projects[key].tiles) {
      if(get(s,t.x,t.z))continue
      let r=place(s,t.x,t.z,t.type,t.dir)
      if(r.ok&&t.channel)r=setChannel(s,t.x,t.z,t.channel)
      if(!r.ok) {
        s.machines.length=length;s.coins=coins
        indices.delete(s);maps.delete(s)
        return r
      }
    }
    return yes('建成'+projects[key].name+'，新增 '+q.count+' 台设备')
  }

  function encode(s,nowMs=Date.now()) {
    // Save large factories compactly so two local snapshots fit even on a full map.
    // Object-keyed recipes preserve order independent of future catalog reorderings.
    if(s.machines.length<=1024)return JSON.stringify({version:VERSION,at:nowMs,state:s})
    const machines=s.machines.map(m=>[m.type,m.x,m.z,m.dir,m.level,m.item,m.from,m.age,m.buffer,m.accept,m.send,m.channel])
    return JSON.stringify({version:VERSION,at:nowMs,state:{...s,machines}})
  }
  function check(ok) {
    if(!ok) throw new Error('存档损坏或版本不兼容')
  }
  const numeric=n=>inRange(n,Number.MAX_SAFE_INTEGER-1e12)
  const modelKeys='type x z dir level item from progress age buffer accept send channel'.split(' ')
  const factoryKeys='machines coins stage totals tick micros work paused base recent best tech'.split(' ')
  const guildKeys=[...factoryKeys,'commerce']
  const fleetKeys=[...guildKeys,'fleet']
  const dispatchKeys=[...fleetKeys,'dispatch']
  const currentKeys=[...dispatchKeys,'hydro']
  const Dispatch=root.Dispatch||(typeof require==='function'&&require('./dispatch.js'))
  if(!Dispatch)throw new Error('请在 sim.js 之前加载 dispatch.js')
  const Voyages=root.Voyages||(typeof require==='function'&&require('./voyages.js'))
  if(!Voyages)throw new Error('请在 sim.js 之前加载 voyages.js')
  const itemKeys=Object.keys(items)
  const preHydroItems=itemKeys.filter(id=>id!=='salt')
  const preNavigationItems=preHydroItems.filter(id=>id!=='navigator')
  const navigationVeins=new Set(projects.navigator.tiles.filter(t=>t.type==='miner').map(t=>t.x+t.z*SIDE))
  const createGuild=root.FTCommerce||(typeof require==='function'&&require('./commerce.js'))
  if(!createGuild)throw new Error('请在 sim.js 之前加载 commerce.js')
  const guild=createGuild({items,regions,STEP,check,numeric,exactKeys})
  const {trade,sign,abandon,policy}=guild
  function exactKeys(obj,keys) {
    return obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.keys(obj).length===keys.length&&keys.every(key=>own(obj,key))
  }
  function migrate(s) {
    check(exactKeys(s,factoryKeys.slice(0,-1))&&exactKeys(s.totals,oldItems)&&inRange(s.stage,6))
    check(Array.isArray(s.machines)&&s.machines.length<=576)
    if(s.stage===6)check(s.base===0)
    for(const m of s.machines) {
      check(exactKeys(m,modelKeys.slice(0,-1))&&oldTypes.includes(m.type))
      check(inRange(m.x,23)&&inRange(m.z,23)&&(m.item===null||oldItems.includes(m.item)))
      check(exactKeys(m.buffer,oldItems))
      check(oldItems.every(id=>inRange(m.buffer[id],(types[m.type].recipe[id]||0)*2)))
      m.channel=0
      m.buffer=Object.fromEntries(Object.keys(types[m.type].recipe).map(k=>[k,m.buffer[k]]))
    }
    s.totals={...count(),...s.totals}
    s.tech=[]
    return s
  }
  function unpack(s,v) {
    const expected=v===2?factoryKeys:v===3?guildKeys:v===4?fleetKeys:v===5?dispatchKeys:currentKeys
    check(exactKeys(s,expected)&&Array.isArray(s.machines)&&s.machines.length<=SIDE*SIDE)
    if(v<4) {
      check(exactKeys(s.totals,preNavigationItems)&&Array.isArray(s.tech)&&!s.tech.includes('navigation'))
      s.totals.navigator=0
    }
    if(v<6){
      check(exactKeys(s.totals,preHydroItems)&&Array.isArray(s.tech)&&!s.tech.includes('hydro'))
      s.totals.salt=0
    }
    if(!Array.isArray(s.machines[0]))return s
    s.machines=s.machines.map(record=>{
      check(Array.isArray(record)&&record.length===12)
      const [type,x,z,dir,level,item,from,age,buffer,accept,send,channel]=record
      check(own(types,type)&&inRange(level,3,1)&&numeric(age))
      const m={type,x,z,dir,level,item,from,age,buffer,accept,send,channel}
      m.progress=cycle(m)?age/cycle(m):0
      return m
    })
    return s
  }
  function validate(s,v) {
    check(exactKeys(s,currentKeys)&&Array.isArray(s.machines)&&s.machines.length<=SIDE*SIDE)
    check(numeric(s.coins)&&numeric(s.tick)&&inRange(s.micros,STEP-1)&&inRange(s.work,SCALE-1))
    check(typeof s.paused==='boolean'&&numeric(s.stage))
    check(exactKeys(s.totals,itemKeys)&&itemKeys.every(key=>numeric(s.totals[key])))
    check(inRange(s.base,s.totals[contract(s.stage).item]))
    check(Array.isArray(s.tech)&&s.tech.length<=tech.length&&new Set(s.tech).size===s.tech.length)
    for(const id of s.tech) {
      const t=techById.get(id)
      check(t&&s.stage>=t.stage&&t.requires.every(key=>s.tech.includes(key)))
      check(Object.entries(t.need).every(([item,n])=>s.totals[item]>=n))
    }
    const navigation=s.tech.includes('navigation')
    check(navigation||!s.totals.navigator)
    H.validate(s,check,exactKeys,numeric)
    guild.validate(s)
    Voyages.validate(s,items)
    Dispatch.validate(s,items,check)
    check(Array.isArray(s.recent)&&s.recent.length<=SIDE*SIDE*240)
    check(s.recent.every((tick,i)=>inRange(tick,s.tick,Math.max(0,s.tick-239))&&(!i||tick>=s.recent[i-1])))
    check(inRange(s.best,s.stage===5?Math.min(s.totals.core-s.base,SIDE*SIDE*240):0,s.recent.length))
    for(let i=SIDE*SIDE;i<s.recent.length;i++) check(s.recent[i]!==s.recent[i-SIDE*SIDE])
    const seen=new Set(),slots=new Set()
    for(const m of s.machines) {
      check(exactKeys(m,modelKeys)&&unlocked(s,m.type)&&valid(m.x,m.z)&&inRange(m.dir,3)&&inRange(m.from,3))
      const key=m.x+m.z*SIDE
      check(!seen.has(key))
      seen.add(key)
      check(inRange(m.channel,isPort(m)?99:0))
      if(m.channel) {
        check(!slots.has(m.type+m.channel))
        slots.add(m.type+m.channel)
      }
      if(m.type==='miner')check(mineAt(m.x,m.z)&&(v>=4||!navigationVeins.has(key)))
      check(navigation||m.item!=='navigator')
      check(s.tech.includes('hydro')||m.item!=='salt')
      check(inRange(m.level,m.type==='hub'||m.type==='pipe'?1:3,1)&&inRange(m.send,m.type==='splitter'?2:0)&&inRange(m.accept,3))
      const spec=types[m.type], duration=cycle(m)
      check(inRange(m.age,duration)&&m.progress===(duration?m.age/duration:0))
      check(m.item===null||own(items,m.item)&&(isBelt(m)||m.item===output(m)))
      if(isBelt(m)) check(m.item!==null||!m.age)
      else if(duration) check((m.item!==null)===(m.age===duration))
      const inputs=Object.keys(spec.recipe)
      check(exactKeys(m.buffer,inputs)&&inputs.every(id=>inRange(m.buffer[id],spec.recipe[id]*2)))
      if(!isBelt(m)&&m.age&&!m.item) check(inputs.every(id=>m.buffer[id]>=spec.recipe[id]))
    }
  }
  // Cost is paid at launch. A receipt can be for a ship already at sea
  // when the player left. Reconcile both ends of the voyage before reporting.
  function atSea(s){
    return s.fleet.orders.reduce((sum,o)=>sum+Voyages.manifest(s,items,o).cost,0)
  }
  function prepareRestore(json,nowMs=Date.now()) {
    check(typeof json==='string'&&json.length<16*1024*1024)
    let data
    try { data=JSON.parse(json) } catch { check(false) }
    check(exactKeys(data,['version','at','state'])&&[1,2,3,4,5,VERSION].includes(data.version)&&numeric(data.at)&&numeric(nowMs))
    const state=data.version===1?migrate(data.state):unpack(data.state,data.version)
    if(data.version<3)state.commerce=guild.init()
    if(data.version<4)state.fleet=Voyages.init()
    if(data.version<5)state.dispatch=Dispatch.init()
    if(data.version<6)state.hydro=H.init()
    validate(state,data.version)
    const seconds=state.paused?0:Math.max(0,Math.min(MAX_IDLE,(nowMs-data.at)/1000))
    const start=state.tick,steps=Math.floor((state.micros+Math.round(seconds*1e6))/STEP)
    const before={...state.totals},wallet=state.coins,burned=state.hydro.burned
    const {trips,cost,gross,last:race}=state.dispatch,afloat=atSea(state)
    const contract=state.commerce.last,trial=state.hydro.active&&!state.hydro.active.finish
    const iterator=simulate(state,seconds)
    let result=null
    function finish(){
      const totals=count()
      let sold=0
      for(const id of itemKeys){
        totals[id]=state.totals[id]-before[id]
        sold+=totals[id]*items[id].value
      }
      const coins=state.coins-wallet, receipts=state.dispatch.gross-gross
      const departures=state.dispatch.cost-cost+atSea(state)-afloat
      const award=state.dispatch.last!==race?state.dispatch.last.reward:0
      const ledger={sold,receipts,departures,award,guild:coins-sold-receipts+departures-award,
        burned:state.hydro.burned-burned,capped:(nowMs-data.at)>MAX_IDLE*1000&&!state.paused,
        trial:trial?(state.hydro.active?.finish?'ready':state.hydro.active?'running':'expired'):null,
        race:race!==state.dispatch.last?state.dispatch.last:null,
        contract:contract!==state.commerce.last?trade(state).last.message:null}
      return {state,seconds,coins,totals,sails:state.dispatch.trips-trips,ledger}
    }
    return {
      seconds,machines:state.machines.length,wallet,
      get progress(){return result?1:steps?Math.min(.9999,(state.tick-start)/steps):0},
      run(shouldYield){
        if(result)return result
        while(!iterator.next().done)if(shouldYield?.())return null
        return result=finish()
      }
    }
  }
  function decode(json,nowMs=Date.now()){
    return prepareRestore(json,nowMs).run()
  }
  const FT={water,hydro,startHydro:H.start,claimHydro:H.claim,VERSION,SIDE,MAX_IDLE,D,types,items,deposits,orders,create,get,ports,exitDir,canPlace,place,remove,
    rotate,upgrade,upgradeCost,refund,demand,cycle,power,working,status,progress,advance,order,claim,encode,decode,prepareRestore,
    regions,resource,output,tech,research,canResearch,required,unlocked,projects,quote,construct,routes,setChannel,chapters,trade,sign,abandon,policy}
  root.FT=FT
  if(typeof module!=='undefined'&&module.exports) module.exports=FT
})(globalThis)
