// Foundry Tide • headless single-player simulation. No timers, DOM or I/O.
;(function (root) {
  'use strict'
  const VERSION = 1, SIDE = 24, STEP = 250000, SCALE = 1e6, MAX_IDLE = 8 * 3600
  const D = [[1,0],[0,1],[-1,0],[0,-1]]
  const deposits = [[8,9],[8,11],[8,14],[16,8],[17,15],[5,6],[5,17],[11,4],[13,18],
    [20,5],[20,12],[20,20],[2,11],[2,20],[3,2],[14,2],[9,21],[16,21]]
      .map(([x,z])=>({x,z}))
  const items = {
    ore:{name:'原矿',value:1}, ingot:{name:'铁锭',value:5}, gear:{name:'齿轮',value:14},
    wire:{name:'线圈',value:8}, core:{name:'动力核心',value:48}
  }
  const types = {
    miner:{name:'采矿机',cost:30,watts:4,ticks:6,output:'ore',recipe:{},desc:'建在矿脉上，每 1.5 秒采出 1 份原矿。'},
    belt:{name:'传送带',cost:3,watts:0,ticks:4,output:null,recipe:{},desc:'从后面或两侧接货，沿箭头方向送出。'},
    furnace:{name:'熔炉',cost:40,watts:6,ticks:10,output:'ingot',recipe:{ore:2},desc:'每 2.5 秒将 2 份原矿熔成 1 块铁锭。'},
    press:{name:'冲压机',cost:50,watts:5,ticks:12,output:'gear',recipe:{ingot:2},desc:'每 3 秒将 2 块铁锭压成 1 枚齿轮。'},
    coil:{name:'绕线机',cost:45,watts:5,ticks:8,output:'wire',recipe:{ingot:1},desc:'每 2 秒将 1 块铁锭绕成 1 卷线圈。'},
    assembler:{name:'组装机',cost:100,watts:8,ticks:16,output:'core',recipe:{gear:1,wire:2},desc:'每 4 秒用 1 枚齿轮和 2 卷线圈组装 1 枚动力核心。'},
    splitter:{name:'分流器',cost:18,watts:0,ticks:4,output:null,recipe:{},desc:'背面接货，轮流送向正面及两侧，跳过堵塞出口。'},
    hub:{name:'出货仓',cost:24,watts:0,ticks:0,output:null,recipe:{},desc:'四面收货。每件到货立即计入交付并换取资金。'},
    power:{name:'海上风机',cost:60,watts:0,ticks:0,output:null,recipe:{},desc:'海风随潮位变化。全厂共享，每级提供 17–23 kW。'}
  }
  const isBelt = m=>m.type==='belt'||m.type==='splitter'
  const count = ()=>({ore:0,ingot:0,gear:0,wire:0,core:0})
  const inRange = (n,max,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max
  const valid = (x,z)=>inRange(x,SIDE-1)&&inRange(z,SIDE-1)
  const own = (obj,key)=>typeof key==='string' && Object.prototype.hasOwnProperty.call(obj,key)
  const mineAt = (x,z)=>deposits.some(p=>p.x===x&&p.z===z)
  const result = (ok,message)=>({ok,message})
  const no = message=>result(false,message)
  const yes = message=>result(true,message)
  const levelCost = (type,level)=>Math.ceil(types[type].cost*level*.75)
  function upgradeCost(m) {
    return !m || m.level>=3 || m.type==='hub' ? 0 : levelCost(m.type,m.level)
  }
  function refund(m) {
    let c=types[m.type].cost
    for(let i=1;i<m.level;i++) c+=levelCost(m.type,i)
    return c
  }
  const demand = m=>Math.ceil(types[m.type].watts*(10+3*(m.level-1))/10)
  const cycle = m=>Math.ceil(types[m.type].ticks*2/(m.level+1))

  // Derived topology is never serialized. Editing invalidates exactly one factory's cache.
  const maps = new WeakMap()
  function outputs(m) {
    if(m.type==='power'||m.type==='hub') return []
    if(m.type==='splitter') return [m.dir,(m.dir+1)%4,(m.dir+3)%4]
    return [m.dir]
  }
  function canEnter(m,d) {
    if(m.type==='power'||m.type==='miner') return false
    if(m.type==='hub') return true
    if(m.type==='splitter') return d===(m.dir+2)%4
    return d!==m.dir
  }
  function topology(s) {
    let cache=maps.get(s)
    if(cache) return cache
    const grid=new Array(SIDE*SIDE)
    const list=[]
    let used=0, stations=0
    for(const m of s.machines) {
      const spec=types[m.type]
      const cell={m,spec,keys:Object.keys(spec.recipe),cycle:cycle(m),belt:isBelt(m),
        links:[],inputs:[],outputs:[],upstream:[],candidate:null,rank:4,queued:!!spec.ticks}
      grid[m.z*SIDE+m.x]=cell
      list.push(cell)
      used+=demand(m)
      if(m.type==='power') stations+=m.level
    }
    for(const c of list) {
      for(const d of outputs(c.m)) {
        const x=c.m.x+D[d][0], z=c.m.z+D[d][1], from=(d+2)%4
        const target=valid(x,z)?grid[z*SIDE+x]:null
        if(target&&canEnter(target.m,from)) {
          c.links.push({target,from})
          c.outputs.push(d)
          target.inputs.push(from)
          target.upstream.push(c)
        }
      }
    }
    cache={grid,used,stations,waiting:[],completed:[],active:list.filter(c=>c.cycle),spare:[]}
    maps.set(s,cache)
    return cache
  }
  const cellAt=(s,x,z)=>valid(x,z)?topology(s).grid[z*SIDE+x]:null
  function get(s,x,z) {
    const c=cellAt(s,x,z)
    return c?c.m:null
  }
  function ports(s,m) {
    const c=m&&cellAt(s,m.x,m.z)
    return c?{inputs:c.inputs.slice(),outputs:c.outputs.slice()}:{inputs:[],outputs:[]}
  }

  function canPlace(s,x,z,type,dir=0) {
    if(!valid(x,z)) return no('请选择厂区内的地块')
    if(!own(types,type)) return no('未知设备')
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
    s.machines.push({type,x,z,dir,level:1,item:null,from:(dir+2)%4,
      progress:0,age:0,buffer:count(),accept:0,send:0})
    maps.delete(s)
    return yes('已建造'+types[type].name)
  }
  function remove(s,x,z) {
    const m=get(s,x,z)
    if(!m) return no('此处没有设备')
    const amount=refund(m)
    s.coins+=amount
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
  function power(s) {
    const {used,stations}=topology(s)
    const p=phase(s.tick), capacity=stations*watts[p]
    return {used,capacity,ratio:used?Math.min(1,capacity/used):1,tide:tides[p],
      seconds:Math.ceil((80-s.tick%80)/4),min:stations*17,max:stations*23}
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
    if(m.type==='power') return true
    if(!power(s).ratio) return false
    if(m.type==='hub') return !!c.inputs.length
    return c.belt?!!m.item && m.age<c.cycle:!m.item&&hasBatch(c)
  }
  function progress(s,m) {
    if(!m) return 0
    const period=cycle(m)
    if(!period||!working(s,m)) return m.progress
    const fractional=(s.work/SCALE+s.micros/STEP*power(s).ratio)
    return Math.min(1,(m.age+fractional)/period)
  }
  function status(s,m) {
    if(!m) return '空地'
    if(s.paused) return '已暂停'
    const c=cellAt(s,m.x,m.z)
    if(!c||c.m!==m) return '空地'
    if(m.type==='power') return '供电 '+(m.level*watts[phase(s.tick)])+' kW'
    if(!power(s).ratio) return '缺电停机'
    if(m.type==='hub') return c.inputs.length?'自动出货':'等待接入'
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
    if(c.cycle&&!c.queued) {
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
        if(!hasBatch(c)) continue
        m.progress=++m.age/c.cycle
        if(m.age===c.cycle) {
          completed.push(c)
          m.item=c.spec.output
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
        m.buffer.ore,m.buffer.ingot,m.buffer.gear,m.buffer.wire,m.buffer.core])])
  }
  function skipCycles(s,seen,i,steps) {
    const key=cycleKey(s)
    const old=seen.get(key)
    if(!old) {
      if(seen.size===64) seen.delete(seen.keys().next().value)
      seen.set(key,{i,coins:s.coins,totals:{...s.totals}})
      return 0
    }
    const period=i-old.i
    const loops=Math.floor((steps-i)/period)
    if(!loops) return 0
    const skipped=period*loops
    s.tick+=skipped
    s.recent=s.recent.map(t=>t+skipped)
    s.coins+=(s.coins-old.coins)*loops
    for(const id of Object.keys(items)) s.totals[id]+=(s.totals[id]-old.totals[id])*loops
    return skipped
  }
  function advance(s,seconds) {
    if(s.paused||!Number.isFinite(seconds)||seconds<=0) return
    const micros=s.micros+Math.round(Math.min(MAX_IDLE,seconds)*1e6)
    const steps=Math.floor(micros/STEP)
    s.micros=micros%STEP
    if(!steps) return
    const cache=topology(s)
    let seen=steps>=1280?new Map():null
    for(let i=0;i<steps;i++) {
      if(seen&&i%320===0&&cache.active.length) {
        const skipped=skipCycles(s,seen,i,steps)
        if(skipped) {
          i+=skipped
          seen=null
          if(i>=steps) break
        }
      }
      const capacity=cache.stations*watts[phase(s.tick)]
      s.work+=cache.used>capacity?Math.floor(SCALE*capacity/cache.used):SCALE
      s.tick++
      if(s.work>=SCALE) {
        s.work-=SCALE
        if(cache.active.length) step(s,cache)
      }
      if(s.stage===5) {
        let expired=0
        while(expired<s.recent.length&&s.recent[expired]<=s.tick-240) expired++
        if(expired) s.recent.splice(0,expired)
        s.best=Math.max(s.best,s.recent.length)
      }
    }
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
  const routes=orders.map((_,i)=>targetLayout(i))
  function planFor(s) {
    const plan=[]
    for(const target of routes[s.stage]||[]) {
      const {x,z,dir,type,level}=target, name=types[type].name
      const m=get(s,x,z)
      // A pre-existing conveyor may still hold ore after refitting its upstream
      // furnace. Re-route or clear it explicitly instead of silently deleting cargo.
      const next=routes[s.stage].find(b=>b.x===x+D[dir][0]&&b.z===z+D[dir][1])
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
    const spec=orders[s.stage]
    const number=s.stage+1,total=orders.length
    if(!spec) return {title:'自由建设',desc:'全部订单完成。继续扩建工厂，挑战更高产能。',item:'core',
      need:0,done:s.totals.core,reward:0,ready:false,number,total,hint:null,plan:[],complete:true,current:s.totals.core}
    const current=s.stage===5?s.recent.length:s.totals[spec.item]-s.base
    const done=s.stage===5?s.best:current
    const ready=done>=spec.need,plan=ready?[]:planFor(s)
    return {...spec,number,total,done,current,ready,plan,hint:plan[0]||null,complete:false}
  }
  function claim(s) {
    const o=order(s)
    if(!o.ready) return no(o.complete?'已完成所有订单':'交付数量不足')
    s.coins+=o.reward
    s.stage++
    s.base=s.stage<orders.length?s.totals[orders[s.stage].item]:0
    s.best=0
    s.recent=[]
    return yes('订单完成，获得 '+o.reward+' 资金')
  }
  function create() {
    const s={machines:[],coins:1000,stage:0,totals:count(),tick:0,micros:0,work:0,paused:false,base:0,recent:[],best:0}
    for(const {x,z,type,dir} of initial) place(s,x,z,type,dir)
    advance(s,16)
    s.tick=0
    s.totals=count()
    s.coins=250
    return s
  }

  function encode(s,nowMs=Date.now()) {
    return JSON.stringify({version:VERSION,at:nowMs,state:s})
  }
  function check(ok) {
    if(!ok) throw new Error('存档损坏或版本不兼容')
  }
  const numeric=n=>inRange(n,Number.MAX_SAFE_INTEGER-5e9)
  const modelKeys='type x z dir level item from progress age buffer accept send'.split(' ')
  const factoryKeys='machines coins stage totals tick micros work paused base recent best'.split(' ')
  const itemKeys=Object.keys(items)
  function exactKeys(obj,keys) {
    return obj!==null&&typeof obj==='object'&&!Array.isArray(obj)&&
      Object.keys(obj).length===keys.length&&keys.every(key=>own(obj,key))
  }
  function validate(s) {
    check(exactKeys(s,factoryKeys)&&Array.isArray(s.machines)&&s.machines.length<=SIDE*SIDE)
    check(numeric(s.coins)&&numeric(s.tick)&&inRange(s.micros,STEP-1)&&inRange(s.work,SCALE-1))
    check(typeof s.paused==='boolean'&&inRange(s.stage,orders.length))
    check(exactKeys(s.totals,itemKeys)&&itemKeys.every(key=>numeric(s.totals[key])))
    check(inRange(s.base,orders[s.stage]?s.totals[orders[s.stage].item]:0))
    check(Array.isArray(s.recent)&&s.recent.length<=SIDE*SIDE*240)
    check(s.recent.every((tick,i)=>inRange(tick,s.tick,Math.max(0,s.tick-239))&&(!i||tick>=s.recent[i-1])))
    check(inRange(s.best,s.stage===5?Math.min(s.totals.core-s.base,SIDE*SIDE*240):0,s.recent.length))
    for(let i=SIDE*SIDE;i<s.recent.length;i++) check(s.recent[i]!==s.recent[i-SIDE*SIDE])
    const seen=new Set()
    for(const m of s.machines) {
      check(exactKeys(m,modelKeys)&&own(types,m.type)&&valid(m.x,m.z)&&inRange(m.dir,3)&&inRange(m.from,3))
      const key=m.x+m.z*SIDE
      check(!seen.has(key))
      seen.add(key)
      check(m.type!=='miner'||mineAt(m.x,m.z))
      check(inRange(m.level,m.type==='hub'?1:3,1)&&inRange(m.send,m.type==='splitter'?2:0)&&inRange(m.accept,3))
      const spec=types[m.type], duration=cycle(m)
      check(inRange(m.age,duration)&&m.progress===(duration?m.age/duration:0))
      check(m.item===null||own(items,m.item)&&(isBelt(m)||m.item===spec.output))
      if(isBelt(m)) check(m.item!==null||!m.age)
      else if(duration) check((m.item!==null)===(m.age===duration))
      check(exactKeys(m.buffer,itemKeys)&&itemKeys.every(id=>inRange(m.buffer[id],(spec.recipe[id]||0)*2)))
      if(!isBelt(m)&&m.age&&!m.item) check(Object.keys(spec.recipe).every(id=>m.buffer[id]>=spec.recipe[id]))
    }
  }
  function decode(json,nowMs=Date.now()) {
    check(typeof json==='string'&&json.length<4*1024*1024)
    let data
    try { data=JSON.parse(json) } catch { check(false) }
    check(exactKeys(data,['version','at','state'])&&data.version===VERSION&&numeric(data.at)&&numeric(nowMs))
    const state=data.state
    validate(state)
    const seconds=state.paused?0:Math.max(0,Math.min(MAX_IDLE,(nowMs-data.at)/1000))
    const before={...state.totals},wallet=state.coins
    advance(state,seconds)
    const totals=count()
    for(const id of Object.keys(items)) totals[id]=state.totals[id]-before[id]
    return {state,seconds,coins:state.coins-wallet,totals}
  }
  const FT={VERSION,SIDE,MAX_IDLE,D,types,items,deposits,orders,create,get,ports,exitDir,canPlace,place,remove,
    rotate,upgrade,upgradeCost,refund,demand,cycle,power,working,status,progress,advance,order,claim,encode,decode}
  root.FT=FT
  if(typeof module!=='undefined'&&module.exports) module.exports=FT
})(globalThis)
