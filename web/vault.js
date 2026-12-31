// LocalStorage has no compare-and-swap. Reject known stale snapshots before
// updating either copy. Concurrent writes in the same instant can still race.
;(function(root){
'use strict'
function open(storage,key){
  const backup=key+'.backup'
  let baseline,flag='',readGood=false
  return {
    load(decode){
      let a,b
      try{baseline=a=storage.getItem(key);b=storage.getItem(backup)}
      catch{flag='storage';return null}
      for(const [raw,recovered] of [[a,false],[b,true]]){
        if(raw===null)continue
        try{
          const data=decode(raw)
          readGood=!recovered
          return {data,recovered}
        }catch{}
      }
      if(a!==null||b!==null)flag='corrupt'
      return null
    },
    save(raw,override=false){
      try{
        const old=storage.getItem(key)
        if(!override&&flag==='corrupt')return false
        if(old!==baseline){flag='stale';return false}
        if(old!==null&&old===baseline&&readGood&&old!==raw)storage.setItem(backup,old)
        storage.setItem(key,raw)
        baseline=raw;readGood=true;flag=''
        return true
      }catch{flag='storage';return false}
    },
    changed(){
      try{return storage.getItem(key)!==baseline}catch{return false}
    },
    get issue(){return flag}
  }
}
root.Vault={open}
if(typeof module!=='undefined'&&module.exports)module.exports=root.Vault
})(globalThis)
