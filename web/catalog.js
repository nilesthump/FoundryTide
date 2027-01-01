// Foundry Tide • v2 content pack. Stable item, facility and technology IDs survive save upgrades.
;(function (root) {
  'use strict'
  const items = {}
  for (const [key,name,value] of [
    ['copperOre','铜矿',2], ['sand','石英砂',2], ['oil','原油',3],
    ['copper','精铜',9], ['glass','玻璃',9], ['plastic','聚合物',12],
    ['circuit','电路板',35], ['panel','光伏板',72], ['motor','电机',42],
    ['cell','电池',44], ['chip','芯片',86], ['engine','发动机',125], ['vessel','远洋船',420],
    ['navigator','航海仪',230], ['salt','海盐晶',8]
  ]) items[key]={name,value}
  const types={
    sender:{name:'发运港',cost:100,watts:2,ticks:12,output:null,recipe:{},desc:'四面进货。指定频道后按顺序航运到同号接收港，每 3 秒发送一件。'},
    receiver:{name:'接收港',cost:90,watts:2,ticks:4,output:null,recipe:{},desc:'接收同号发运港的货物，沿箭头卸货。出口拥堵会令对岸停运。'}
  }
  for(const [id,name,cost,watts,ticks,output,recipe] of [
    ['smelter','炼铜炉',68,6,10,'copper',{copperOre:2}],
    ['kiln','玻璃窑',74,6,12,'glass',{sand:2}],
    ['refinery','炼化塔',86,7,12,'plastic',{oil:2}],
    ['etcher','蚀刻机',125,8,16,'circuit',{copper:1,plastic:1}],
    ['solar','光伏车间',165,9,20,'panel',{glass:2,circuit:1}],
    ['motor','电机厂',145,8,16,'motor',{gear:1,copper:1}],
    ['battery','电池厂',165,10,18,'cell',{wire:2,plastic:1}],
    ['lab','光刻实验室',205,11,24,'chip',{circuit:1,glass:1}],
    ['turbine','涡轮厂',250,12,24,'engine',{core:1,motor:1}],
    ['shipyard','造船坞',490,16,48,'vessel',{engine:1,chip:1,cell:2}],
    ['compass','导航装配台',380,14,32,'navigator',{chip:1,circuit:1}]
  ]) {
    const names={gear:'齿轮',wire:'线圈',core:'动力核心'}
    const needs=Object.entries(recipe).map(([id,n])=>n+' 份'+(names[id]||items[id].name)).join('、')
    types[id]={name,cost,watts,ticks,output,recipe,desc:'每 '+ticks/4+' 秒用'+needs+'生产 1 份'+items[output].name+'。'}
  }
  Object.assign(types,{
    pump:{name:'海水泵',cost:130,watts:0,ticks:0,output:null,recipe:{},desc:'独立驱动的浮式泵，四面供水。每级提供 6、10、14 流量。'},
    pipe:{name:'输水管',cost:8,watts:0,ticks:0,output:null,recipe:{},desc:'四面与相邻水路自动连接。接头随铺拆变化，多台泵并联叠加供水。'},
    steam:{name:'燃油电站',cost:230,watts:0,ticks:16,output:null,recipe:{oil:1},desc:'四面接水与原油。每级占用 3、4、5 流量，提供 48、72、96 kW，每 4、2.75、2 秒烧一份原油。'},
    crystal:{name:'结晶塔',cost:170,watts:9,ticks:16,output:'salt',recipe:{},desc:'除出货面外三面通水。每级占用 2、3、4 流量，每 4、2.75、2 秒制一份海盐晶。'}
  })
  // The introductory archipelago occupies its old coordinates exactly.
  const regions=[
    ['初潮港',11,11,'ore','主港的铁矿产业。先打通断带，再建立双线装配。'],
    ['赤铜湾',43,12,'copperOre','沿赤色断崖设置采矿机，精炼铜材供给跨岛电子厂。'],
    ['白沙洲',75,12,'sand','浅海富集石英砂。玻璃窑同时支援光伏与光刻产业。'],
    ['黑潮油田',107,12,'oil','铺设抽油线，将深海原油炼为聚合物。'],
    ['东锻重工',11,54,'ore','长岸工业带并列布置钢铁、冲压与绕线生产线。'],
    ['引线岛',43,54,'copperOre','接收精铜和聚合物，蚀刻电路板并中转外运。'],
    ['蓄能礁',75,54,'oil','两份线圈配一份聚合物，制成高密度电池。'],
    ['光刻港',107,54,'sand','将玻璃和电路板分别加工成光伏板、芯片。'],
    ['铸心坞',11,99,'ore','接入东锻重工的齿轮和线圈，组装动力核心。'],
    ['机电城',43,99,'copperOre','重载船用电机从这里装船，输送至涡轮湾。'],
    ['涡轮湾',75,99,'ore','装配动力核心与电机，向船厂供应整机。'],
    ['远洋船厂',107,99,'oil','三路航线同时到货后下水远洋船，承接远洋长约。']
  ].map(([name,x,z,resource,desc],id)=>({id,name,x,z,resource,desc}))
  // Research checks shipment history, never burns money or removes stock.
  const tech=[
    ['freight','海运调度',2,{ingot:7},[],['sender','receiver'],'为每条跨岛航线配置一对港口。'],
    ['metals','有色冶炼',7,{copperOre:24},[],['smelter'],'从铜矿提取精铜。'],
    ['silica','高温玻璃',9,{sand:36},[],['kiln'],'将石英砂熔制成玻璃。'],
    ['petro','石油裂解',11,{oil:36},[],['refinery'],'从原油制取聚合物。'],
    ['board','覆铜蚀刻',12,{copper:20,plastic:24},['freight','metals','petro'],['etcher'],'使用精铜与聚合物制作电路板。'],
    ['pv','光伏封装',14,{glass:24,circuit:20},['board','silica'],['solar'],'将电路板封装成光伏板。'],
    ['drive','机电传动',16,{gear:20,copper:30},['freight','metals'],['motor'],'为远洋主机生产电机。'],
    ['storage','电化学储能',18,{plastic:20,wire:52},['freight','petro'],['battery'],'把铜线圈和聚合物封装成电池。'],
    ['litho','精密光刻',20,{circuit:20,glass:36},['board','silica'],['lab'],'精密加工船载控制芯片。'],
    ['propulsion','船舶动力',22,{motor:18,core:28},['drive'],['turbine'],'将电机与动力核心整合为主机。'],
    ['ocean','远洋制造',24,{engine:14,chip:18,cell:24},['propulsion','litho','storage'],['shipyard'],'集成三路供应链，解锁造船坞。'],
    ['navigation','星图导航',36,{vessel:36,chip:90,circuit:96},['ocean'],['compass'],'将芯片和电路板装配成航海仪，解锁商会远洋特供。'],
    ['hydro','海水热电',12,{plastic:12},['petro'],['pump','pipe','steam','crystal'],'用原油和海水发电，再将海水结晶出货。水务面板可参加联合试车。']
  ].map(([id,name,stage,need,requires,unlocks,desc])=>({id,name,stage,need,requires,unlocks,desc}))

  // Each project owns dedicated feeders. Branches are compiled into stable, editable
  // machine placements and ship channels, not special production multipliers.
  const projects={}, deposits=[]
  const primary={copperOre:1,copper:1,sand:2,glass:2,oil:3,plastic:3,gear:4,wire:4,ingot:4}
  const process={copper:'smelter',glass:'kiln',plastic:'refinery',gear:'press',wire:'coil',ingot:'furnace'}
  const plant={circuit:[5,'etcher'],cell:[6,'battery'],panel:[7,'solar'],chip:[7,'lab'],
    core:[8,'assembler'],motor:[9,'motor'],engine:[10,'turbine'],vessel:[11,'shipyard'],navigator:[11,'compass']}
  const stockNames={gear:'齿轮',wire:'线圈',core:'动力核心',ingot:'铁锭'}
  const rows=regions.map(()=>0)
  const offset=i=>!i?0:i%2?-(i+1)/2:i/2
  let channel=0
  function plan(key) {
    const tiles=[]
    const add=(type,x,z,dir=0,channel=0)=>tiles.push({type,x,z,dir,channel})
    function line(item,link=0) {
      const ri=primary[item]??plant[item][0]
      const region=regions[ri], row=rows[ri]++
      const z=region.z+offset(row)*(primary[item]?2:6)
      const end=link?'sender':'hub'
      if(primary[item]) {
        const long=ri===4, x=region.x-(long?9:5)
        deposits.push({x,z,item:region.resource,region:ri})
        const length=long?18:8
        add('miner',x,z)
        for(let i=1;i<length;i++) {
          const machine=long?(i===4?'furnace':i===11&&item!=='ingot'?process[item]:'belt')
            :(i===4&&process[item])||'belt'
          add(machine,x+i,z)
        }
        add(end,x+length,z,0,link)
        add('power',x+length+1,z)
        if(long&&link)add('power',x+length+2,z)
      } else {
        const [_,machine]=plant[item],x=region.x
        const recipe=machine==='assembler'?{gear:1,wire:2}:types[machine].recipe
        const needs=Object.keys(recipe)
        for(let n=0;n<needs.length;n++) {
          const incoming=++channel
          line(needs[n],incoming)
          const dy=[0,-2,2][n]
          add('receiver',x-4,z+dy,0,incoming)
          for(let step=3;step;step--)add('belt',x-step,z+dy)
          if(dy){
            const dir=dy<0?1:3
            add('belt',x,z+dy,dir)
            add('belt',x,z+dy/2,dir)
          }
        }
        add(machine,x,z)
        for(let i=1;i<=3;i++)add('belt',x+i,z)
        add(end,x+4,z,0,link)
        add('power',x+3,z-2)
        add('power',x+4,z-2)
      }
      return ri
    }
    const region=line(key)
    projects[key]={name:(items[key]?.name||stockNames[key])+'示范线',region,tiles}
  }
  // Append new projects only. Existing project footprints and channels are saved in player layouts.
  for(const id of ['copperOre','copper','sand','glass','oil','plastic','circuit','panel','gear','motor','wire','cell','chip','core','engine','vessel','ingot'])plan(id)
  for(const r of regions.slice(1)) {
    for(let i=0;i<10;i++) {
      const x=r.x+(i%2===0?8:11),z=r.z-9+Math.floor(i/2)*4
      if(!deposits.some(d=>d.x===x&&d.z===z))deposits.push({x,z,item:r.resource,region:r.id})
    }
  }

  // Preserve the positions and ordering of all pre-navigation deposits, too.
  plan('navigator')

  projects.salt={name:'海水热电联产线',region:3,tiles:[
    ['power',115,12],['pump',115,14],['pipe',116,14],['pipe',117,14],['pipe',118,14],
    ['pipe',118,13],['crystal',118,12],['belt',119,12],['belt',120,12],['hub',121,12],
    ['miner',115,15],['belt',116,15],['belt',117,15],['steam',118,15]
  ].map(([type,x,z])=>({type,x,z,dir:0,channel:0}))}

  const chapters=['初潮试产','海床资源','跨海装配','精密工业','远洋交付','群岛联合']
  const orders=[
    ['铜矿勘测','copperOre',48,'在赤铜湾的铜矿上建采矿机，直接接往出货仓。'],
    ['精铜出炉','copper',36,'研究有色冶炼。将铜矿送进炼铜炉。'],
    ['石英采样','sand',72,'在白沙洲布设石英砂采集线，直接出货。'],
    ['玻璃幕墙','glass',48,'研究高温玻璃。每两份石英砂烧成一份玻璃。'],
    ['钻井试压','oil',72,'在黑潮油田建造采矿机，输送原油到出货仓。'],
    ['密封材料','plastic',56,'研究石油裂解。将两份原油炼成聚合物。'],
    ['板卡定型','circuit',32,'研究海运调度和覆铜蚀刻。精铜及聚合物从两条航线送至同一蚀刻机。'],
    ['铜排增产','copper',84,'在赤铜湾提高产量，确保贸易线与航运线同时有货。'],
    ['光伏封装','panel',32,'将两块玻璃与一块电路板送入光伏车间，生产光伏板。'],
    ['齿轮箱','gear',48,'在东锻重工拓展铁矿、熔炉与冲压机，或使用初潮港现有产线。'],
    ['电机量产','motor',36,'将精铜与齿轮装配成电机。检查进料港频道能否一一对应。'],
    ['海缆铺设','wire',84,'为蓄能礁铺设独立的线圈生产线。'],
    ['电池封装','cell',42,'把两份线圈和一份聚合物送入电池厂。'],
    ['镜片订单','glass',108,'增设玻璃窑或提高采矿速度，准备光刻试产。'],
    ['芯片试制','chip',48,'用玻璃与电路板生产控制芯片，保持进料港畅通。'],
    ['核心储备','core',60,'齿轮与线圈配比为一比二，使用组装机生产动力核心。'],
    ['首台主机','engine',36,'接收动力核心与电机，交给涡轮厂整机装配。'],
    ['港区供能','panel',60,'提高光伏板出货量，确认低潮时仍有充足电力。'],
    ['首舰下水','vessel',18,'研究远洋制造。造船坞同时需要发动机、芯片和两块电池。'],
    ['导航板卡','circuit',96,'向航标系统提供电路板，必要时另开一条不受装配分流影响的贸易线。'],
    ['绞盘驱动','motor',60,'电机厂的两路进料缺一不可，检查航线与上游库存。'],
    ['备用电源','cell',84,'扩充电池供应。增加线圈吞吐量可缓解原料瓶颈。'],
    ['控制总线','chip',72,'稳定供给船用芯片，确保光刻机持续工作。'],
    ['动力舱','engine',54,'持续交付发动机。重载产线应保留低潮电力余量。'],
    ['外海船队','vessel',42,'向外海舰队交船。可在其它区域自建平行产线。'],
    ['港机改造','core',150,'完成港机动力改造，集中采购动力核心。'],
    ['浮岛微网','panel',126,'为浮岛微网供应光伏板。双玻璃进料会限制整线产能。'],
    ['重型主机','engine',112,'加大重型发动机的出货比例，检查核心与电机两线。'],
    ['自动驾驶','chip',180,'保障控制芯片供应，为最终船队接单。'],
    ['群岛联航','vessel',200,'交付远洋船队，随后可自由扩建，承接长期滚动合约。']
  ].map(([title,item,need,desc],i)=>({title,item,need,desc,project:item,region:projects[item].region,
    chapter:chapters[Math.floor(i/6)+1],reward:500+100*Math.floor(i/2)}))

  const catalog={items,types,regions,tech,projects,deposits,chapters,orders}
  root.FTCatalog=catalog
  if(typeof module!=='undefined'&&module.exports)module.exports=catalog
})(globalThis)
