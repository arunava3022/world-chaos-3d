let player='guest'
export const playerStorage={getItem:k=>localStorage.getItem(player+':'+k),setItem:(k,v)=>localStorage.setItem(player+':'+k,v)}
const cloudSync=(()=>{
 let revisions={},pending={},timers={},running={},blocked={}
 const key=k=>'wc3d:'+k
 const local=k=>k==='world'?'world-chaos/planet-v1':'world-chaos/options'
 const read=k=>{try{return JSON.parse(playerStorage.getItem(k))}catch{return null}}
 const store=(k,v)=>{try{playerStorage.setItem(k,JSON.stringify(v))}catch{}}
 async function request(body){
  try{return await send(body)}catch(error){
   if(body)throw error
   return await send()
  }
 }
 async function send(body){
  const r=await fetch('/api/save',{cache:'no-store',headers:{'X-Player':player},signal:AbortSignal.timeout(8500),...(body?{method:'POST',headers:{'X-Player':player,'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
  if(r.status===409)return {conflict:true}
  if(!r.ok)throw Error()
  const result=await r.json()
  if(!Number.isSafeInteger(result.worldRev)||!Number.isSafeInteger(result.settingsRev))throw Error()
  return result
 }
 async function flush(k){
  if(running[k]||!pending[k]||blocked[k])return
  const job=pending[k]; running[k]=true
  try{
   if(revisions[k]==null){
    const state=await request()
    revisions[k]=read(key(k+'Rev'))??0
    if(revisions[k]!==state[k+'Rev'])blocked[k]=true
   }
   const out=blocked[k]?{conflict:true}:await request({action:k,rev:revisions[k],data:job.data})
   if(out.conflict){
    blocked[k]=true
    job.say('Cloud save changed. Reload to choose which copy to keep.')
   }else{
    store(key(k+'Rev'),revisions[k]=out[k+'Rev'])
    if(job===pending[k]){
     store(key(k+'Dirty'),false)
     delete pending[k]
     if(k==='world')job.say('World saved to cloud')
    }
   }
  }catch{job.say('Cloud unavailable. Local changes pending.')}
  finally{running[k]=false;if(job!==pending[k]&&pending[k])flush(k)}
 }
 function save(k,data,say){
  store(key(k+'Dirty'),true)
  if(blocked[k]){say('Cloud save changed. Reload to choose a copy.');return}
  pending[k]={data:JSON.parse(JSON.stringify(data)),say}
  clearTimeout(timers[k]);timers[k]=setTimeout(()=>flush(k),k==='world'?0:500)
 }
 window.addEventListener('online',()=>Object.keys(pending).forEach(flush))
 async function start(){
  try{
   const state=await request()
   for(const k of ['world','settings']){
    const value=read(local(k)),rev=state[k+'Rev'],previous=read(key(k+'Rev'))
    revisions[k]=rev
    const dirty=value&&(read(key(k+'Dirty'))||previous===null)
    let upload=value&&(!state[k]||dirty)
    if(upload&&state[k]&&JSON.stringify(value)!==JSON.stringify(state[k])&&previous!==rev)
     upload=confirm('Your local '+k+' differs from the cloud. Choose OK to replace the cloud copy with this device’s copy. Cancel loads the cloud copy on this device.')
    store(key(k+'Rev'),rev)
    if(upload)save(k,value,msg=>console.info(msg))
    else if(state[k]){store(local(k),state[k]);store(key(k+'Dirty'),false)}
   }
  }catch{alert('Cloud unavailable. Using local saves. Reopen the game to retry.')}
 }
 return {start,save}
})()
export async function connect(){
 if(new URLSearchParams(location.search).get('guest')==='1')return
 const r=await fetch('/api/me',{cache:'no-store'})
 if(!r.ok){location.replace('/');throw Error('Sign in again')}
 player=(await r.json()).id
 await cloudSync.start()
}
export function sync(k,data,toast){
 if(k==='world')toast(player==='guest'?'Guest world saved in this browser':'Saved locally · Syncing…')
 if(player!=='guest')cloudSync.save(k,data,toast)
}
