// Each repair starts from the same running plant. Inspection only measures
// deliveries on a private copy, so alternate layouts and channels are valid.
;(function(root,F){
'use strict'
const scenarios=[
  {
    level:{name:'装配台回流',brief:'芯片和电路板已到货，航海仪却没有入仓。',item:'navigator',
      x:107,z:93,seconds:32,need:3,par:1,
      hint:'点选导航装配台，检查出口是否朝向右侧通往出货仓的传送带。'},
    drain:16,damage:s=>apply(F.rotate(s,107,93,3))
  },
  {
    level:{name:'玻璃断带',brief:'玻璃窑有成品，出货仓前的传送带却一直空转。',item:'glass',
      x:76,z:10,seconds:30,need:8,par:1,
      hint:'沿玻璃窑到出货仓的直线找空格。新带的箭头要与两侧一致。'},
    drain:16,damage:s=>apply(F.remove(s,76,10))
  },
  {
    level:{name:'盐田断水',brief:'结晶塔停产，旁边的燃油电站也没发电。',item:'salt',
      x:117,z:14,seconds:48,need:9,par:1,
      hint:'两台设备共用一台海水泵。顺着水泵到三通的管线检查，输水管会自动连接。'},
    drain:16,damage:s=>apply(F.remove(s,117,14))
  },
  {
    level:{name:'越海缺料',brief:'光刻实验室收不到电路板。去上游检查蚀刻机的两路来料。',item:'chip',
      x:41,z:59,seconds:90,need:8,par:1,
      hint:'蚀刻机缺聚合物。点选上方的接收港，在待配对港口里寻找炼化塔的发运港。'},
    // Several full belts and the downstream lab can still ship for almost two minutes.
    drain:150,damage:s=>apply(F.setChannel(s,39,58,93))
  },
  {
    level:{name:'电机双线',brief:'精铜和齿轮都运不到电机厂。两条支线各有一处故障。',item:'motor',
      x:42,z:98,seconds:60,need:8,par:2,
      hint:'上方的精铜需要转弯送入厂房。下方齿轮线的接收港要与冲压机一侧配对。'},
    drain:32,damage:s=>{
      apply(F.remove(s,43,98))
      apply(F.setChannel(s,39,99,78))
    }
  },
  {
    level:{name:'封航船坞',brief:'三路来料的造船坞停摆了。清掉积压的几艘船还不足以恢复交付。',item:'vessel',
      x:106,z:99.65,zoom:1.12,seconds:120,need:9,par:3,
      hint:'检查船坞的出货方向，再查上方芯片港的频道和下方电池线的缺口。发动机线可以照旧。'},
    // Even after reopening the shipyard, its stranded chips can supply only seven ships.
    drain:32,damage:s=>{
      apply(F.rotate(s,107,99,3))
      apply(F.remove(s,106,101))
      apply(F.setChannel(s,103,97,90))
    }
  }
]
const levels=Object.freeze(scenarios.map(s=>Object.freeze(s.level)))
function scenario(i){
  if(!Number.isInteger(i)||!scenarios[i])throw new RangeError('检修题号无效')
  return scenarios[i]
}
function apply(result){
  if(!result.ok)throw new Error(result.message)
}
function create(i){
  const {damage,drain}=scenario(i)
  const s=F.decode(JSON.stringify(root.FTSeed),0).state
  s.paused=false
  damage(s)
  F.advance(s,drain)
  return s
}
function verify(i,s){
  const {item,seconds,need}=scenario(i).level
  const copy=F.decode(F.encode(s,0),0).state
  copy.paused=false
  const start=copy.totals[item]
  F.advance(copy,seconds)
  const units=copy.totals[item]-start
  return {ok:units>=need,units}
}
root.Drills={levels,create,verify}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Drills
})(globalThis,globalThis.FT||(typeof require==='function'&&require('./sim.js')))
