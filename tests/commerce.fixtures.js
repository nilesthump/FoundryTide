// Rebuild historical regression oracles with the two original released engines.
// Run from a full Git clone, outside CI. Test runs need neither the tags nor Git.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {tmpdir}=require('node:os')
const {execFileSync}=require('node:child_process')
const {gzipSync}=require('node:zlib')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const fixture=path.join(__dirname,'fixtures','guild-history.json.gz')
const source=['','c62b20eb11601ca9ef7a51f4be28d3905e2efa3e','7f5f654fd56ca37bf80f0cfe6639417b7305d1b0']
const when=[0,13610,28800000]
const oldKeys=['ore','ingot','gear','wire','core']
const oldCount=o=>Object.fromEntries(oldKeys.map(k=>[k,o[k]||0]))
// Reconstruct the historical shape from the migrated state for comparison.
function digest(v,s){
  s=JSON.parse(JSON.stringify(s))
  delete s.dispatch
  delete s.hydro
  delete s.totals.salt
  delete s.fleet
  delete s.totals.navigator
  if(v<3)delete s.commerce
  if(v===1){
    delete s.tech
    s.totals=oldCount(s.totals)
    for(const m of s.machines){
      delete m.channel
      m.buffer=oldCount(m.buffer)
    }
  }
  const canonical=JSON.stringify(s,(_,obj)=>obj&&typeof obj==='object'&&!Array.isArray(obj)
    ?Object.fromEntries(Object.keys(obj).sort().map(k=>[k,obj[k]])):obj)
  return createHash('sha256').update(canonical).digest('hex')
}
const ok=r=>assert.equal(r.ok,true,r.message)
function build(dir){
  const entries=[]
  function load(v,p){
    const file=path.join(dir,String(v),p)
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,execFileSync('git',['show',source[v]+':'+p],{cwd:root}))
    return file
  }
  function sample(name,F,s){
    const json=F.encode(s,0)
    const expected=when.map(t=>digest(F.VERSION,F.decode(json,t).state))
    entries.push({name,commit:source[F.VERSION],save:JSON.parse(json),expected})
  }
  const V1=require(load(1,'web/sim.js'))
  const s=V1.create()
  sample('v1-new',V1,s)
  for(let n=0;n<6;n++){
    while(V1.order(s).hint){
      const {action,x,z,type,dir}=V1.order(s).hint
      ok(action==='place'?V1.place(s,x,z,type,dir):V1[action](s,x,z,dir))
    }
    for(let t=0;t<1800&&!V1.order(s).ready;t++)V1.advance(s,1)
    if(n===5)sample('v1-timed',V1,s)
    ok(V1.claim(s))
  }
  sample('v1-complete',V1,s)
  load(2,'web/catalog.js')
  const V2=require(load(2,'web/sim.js'))
  const {campaign}=require(load(2,'tests/sim.demo.js'))
  const q=campaign(35)
  sample('v2-before-last',V2,q)
  const project=V2.order(q).project
  if(V2.quote(q,project).count)ok(V2.construct(q,project))
  V2.advance(q,3600);ok(V2.claim(q))
  sample('v2-complete',V2,q)
  for(let i=0;i<4;i++){V2.advance(q,1800);ok(V2.claim(q))}
  sample('v2-endless',V2,q)
  for(let z=0;z<V2.SIDE&&q.machines.length<1025;z++)for(let x=0;x<V2.SIDE&&q.machines.length<1025;x++){
    if(V2.canPlace(q,x,z,'belt',0).ok)ok(V2.place(q,x,z,'belt',0))
  }
  assert.equal(q.machines.length,1025)
  sample('v2-compact',V2,q)
  q.paused=true
  sample('v2-paused',V2,q)
  fs.mkdirSync(path.dirname(fixture),{recursive:true})
  fs.writeFileSync(fixture,gzipSync(JSON.stringify(entries),{level:9}))
  console.log('Captured',entries.length,'released saves and',entries.length*when.length,'expected results')
}
if(require.main===module){
  const dir=fs.mkdtempSync(path.join(tmpdir(),'guild-'))
  try{build(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={fixture,when,digest,source}
