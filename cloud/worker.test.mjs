import {test} from 'node:test'
import assert from 'node:assert/strict'
import worker from './worker.mjs'
const origin='https://world-chaos-3d.arunava3022.workers.dev'
test('Drive requires same player and uses a separate RPC from flight',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  if(url.endsWith('get-session'))return Response.json({user:{id:'player'}})
  if(url.endsWith('token'))return Response.json({token:'fake'})
  calls.push([url.split('/').pop(), JSON.parse(init.body).op])
  return Response.json(JSON.parse(init.body).rev===3?{conflict:true}:{driveRev:0})
 })
 const call=(route,body,player='player')=>worker.fetch(new Request(origin+'/api/'+route,{
   headers:{Origin:origin,'X-Player':player,'Content-Type':'application/json'},
   ...(body&&{method:'POST',body:JSON.stringify(body)})
 }))
 assert.equal((await call('drive',null,'other')).status,403)
 assert.equal((await call('drive',{action:'flight'})).status,400)
 assert.equal((await call('save',{action:'drive'})).status,400)
 assert.equal((await call('drive')).status,200)
 assert.equal((await call('drive',{action:'drive',rev:3})).status,409)
 assert.equal((await call('flight')).status,200)
 assert.deepEqual(calls,[['drive_sync','read'],['drive_sync','drive'],['chaos_sync','flight-read']])
})
