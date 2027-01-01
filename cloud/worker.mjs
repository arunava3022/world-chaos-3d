const auth='https://ep-autumn-wave-brpo8cc2.neonauth.c-6.ap-southeast-1.aws.neon.tech/world_chaos/auth'
const api='https://ep-autumn-wave-brpo8cc2.apirest.c-6.ap-southeast-1.aws.neon.tech/world_chaos/rest/v1/rpc/chaos_sync'
const origin='https://world-chaos-3d.arunava3022.workers.dev'
const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'private,no-store'}})
export default {async fetch(req,env){
 const url=new URL(req.url)
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req)
 const route=url.pathname.slice(5), post=req.method==='POST'
 if(url.origin!==origin||post&&(req.headers.get('Origin')!==origin||req.headers.get('content-type')!=='application/json'))return reply({},403)
 if(!post&&req.method!=='GET')return reply({},405)
 const drive=route==='drive'
 const flight=route==='flight'||(route==='save'&&url.searchParams.has('flight'))
 if(+req.headers.get('content-length')>(flight?2097152:drive?300000:12000))return reply({},413)
 const headers={Origin:origin,Cookie:req.headers.get('Cookie')||'',Accept:'application/json'}
 const call=(path,body)=>fetch(auth+'/'+path,{headers:body?{...headers,'Content-Type':'application/json'}:headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,redirect:'manual'})
 try{
  if(post&&['register','login','logout'].includes(route)){
   const {email,password}=await req.json()
   const register=route==='register',exit=route==='logout'
   const upstream=await call(exit?'sign-out':register?'sign-up/email':'sign-in/email',exit?{}:{email,password,...register?{name:'Explorer'}:{}})
   const data=await upstream.json()
   const res=reply(upstream.ok?{ok:true}:{error:data.message||'Sign-in failed.'},upstream.ok?200:400)
   for(const cookie of upstream.headers.getSetCookie())res.headers.append('Set-Cookie',cookie.replace(/;\s*Domain=[^;]*/ig,'').replace(/;\s*Path=[^;]*/ig,'; Path=/'))
   return res
  }
  if(!['me','save','flight','drive'].includes(route))return reply({},404)
  const session=await (await call('get-session')).json()
  if(!session?.user?.id)return reply({},401)
  const {id,email}=session.user
  if(route==='me')return reply({id,email})
  if(req.headers.get('X-Player')!==id)return reply({},403)
  const token=(await (await call('token')).json())?.token
  if(!token)return reply({},401)
  const {action,rev,data}=post?await req.json():{action:'read'}
  if(post && (drive?action!=='drive':flight?action!=='flight':!['world','settings'].includes(action)))return reply({},400)
  const query=()=>fetch(drive?api.replace('/chaos_sync','/drive_sync'):api,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({op:flight&&!post?'flight-read':action,rev:rev??null,payload:data??null})})
  let r=await query()
  if(!post&&[403,502,503,504].includes(r.status)){
   await r.body?.cancel()
   await new Promise(resolve=>setTimeout(resolve,480))
   r=await query()
  }
  if(!r.ok){
    const issue=await r.json().catch(()=>({}))
    const code=String(issue.code||'').replace(/[^A-Za-z0-9]/g,'').slice(0,12)
    return reply({error:'Cloud '+r.status+' '+code},502)
  }
  const raw=await r.json();const result=Array.isArray(raw)?raw[0]:raw
  return reply(result,result.conflict?409:200)
 }catch{return reply({},503)}
}}
