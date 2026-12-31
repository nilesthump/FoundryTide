// Snapshot both released v3 offer engines. Rebuild only from a full clone.
// Verification in CI and offline uses the checked-in compressed results.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const {tmpdir}=require('node:os')
const {execFileSync}=require('node:child_process')
const {gzipSync}=require('node:zlib')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const {digest}=require('./commerce.fixtures.js')
const root=path.resolve(__dirname,'..')
const fixture=path.join(__dirname,'fixtures','navigation-history.json.gz')
const source={
  g1:'83e4ae80fd62b2142b8d71a9e7ee7be45872d28f',
  g2:'ccdbd52a37d0d7d4dc7b1729e160a638d5dbf0e1'
}
const when=[0,60000,28800000]
const ok=r=>assert.equal(r.ok,true,r.message)
function fingerprint(F,counts){
  const names=['regions','tech','orders','types','items','projects','deposits']
  const content=names.map((k,i)=>Object.entries(F[k]).slice(0,counts?.[i]))
  return {counts:content.map(x=>x.length),sha256:createHash('sha256').update(JSON.stringify(content)).digest('hex')}
}
function build(dir){
  const samples=[]
  let chart,sheet
  for(const [rule,commit] of Object.entries(source)){
    function load(file){
      const dest=path.join(dir,rule,file)
      fs.mkdirSync(path.dirname(dest),{recursive:true})
      fs.writeFileSync(dest,execFileSync('git',['show',commit+':'+file],{cwd:root}))
      return require(dest)
    }
    // Each historical script installs its dependencies in globalThis, just
    // as it would when that specific version was loaded in the game.
    load('web/catalog.js')
    load('web/commerce.js')
    const F=load('web/sim.js')
    const P=load('web/plans.js')
    const {empire}=load('tests/sim.demo.js')
    const s=empire()
    const record=name=>{
      const json=F.encode(s,0)
      const expected=when.map(ms=>digest(F.VERSION,F.decode(json,ms).state))
      samples.push({name,commit,rule,save:JSON.parse(json),expected})
    }
    assert.equal(F.VERSION,3)
    assert.equal(s.machines.length,854)
    chart=fingerprint(F)
    const oldPlan=P.named(P.copy(s,{x:103,z:97},{x:111,z:101}),'旧版总装段')
    ok(oldPlan)
    sheet=P.encode(oldPlan.plan)
    const q=F.trade(s).offers[2]
    assert.ok(q.id.startsWith(rule+'-'))
    ok(F.sign(s,q.id))
    F.advance(s,9.125)
    record(rule+'-joint')
    if(rule==='g2'){
      F.advance(s,600)
      ok(F.claim(s))
      ok(F.policy(s,'insurance'))
      const rush=F.trade(s).offers[1]
      ok(F.sign(s,rush.id))
      ok(F.policy(s,'none'))
      for(let z=120;z<F.SIDE&&s.machines.length<1025;z++)
        for(let x=0;x<F.SIDE&&s.machines.length<1025;x++)ok(F.place(s,x,z,'belt'))
      assert.equal(s.machines.length,1025)
      record('g2-compact')
      s.paused=true
      record('g2-paused')
    }
  }
  fs.mkdirSync(path.dirname(fixture),{recursive:true})
  fs.writeFileSync(fixture,gzipSync(JSON.stringify({chart,sheet,samples}),{level:9}))
  console.log('Captured',samples.length,'v3 snapshots and',samples.length*when.length,'expected results')
}
if(require.main===module){
  const dir=fs.mkdtempSync(path.join(tmpdir(),'navigation-'))
  try{build(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}
}
module.exports={source,when,fixture,fingerprint}
