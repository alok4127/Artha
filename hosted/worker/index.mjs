import {actionFor,describeSecurity,deviceLabel,liveSession,newSession,note,recognizeBrowser,reserveBrowserAlert,sendBrowserAlert,requireFactor,strictProtection,protectionRequired,requireProtection} from './security.mjs'
import {validateWriteKey,requireWriteProof,rekeyGrant,requireRekey} from './write-auth.mjs'
import {auditConfig,auditOperation} from './audit.mjs'
import {stock} from './stocks.mjs'
import {bytes,hex,digest,binary,derive,seal,unseal} from './crypto.mjs'
import {market} from './market.mjs'
import {valid} from './validation.mjs'
import {assets} from './assets.mjs'
import {options,registerPasskey,verifyPasskey,wrappingKey,workerChallenges} from '../../passkeys.mjs'

const ttl=8*60*60*1000
function reject(status,message){throw Object.assign(Error(message),{status})}
const conflict=()=>reject(409,'Records changed. Reload and try again.')
const expired=()=>reject(401,'Please sign in again.')
async function input(req){
 if(req.headers.get('content-type')!=='application/json'||!req.body)reject(415,'Expected JSON.')
 const reader=req.body.getReader(),decoder=new TextDecoder()
 let size=0,raw=''
 for(;;){
  const {value,done}=await reader.read()
  if(done)break
  size+=value.length
  if(size>(req.method==='PUT'?8000000:16384))reject(413,'Import a smaller statement.')
  raw+=decoder.decode(value,{stream:true})
 }
 try{return JSON.parse(raw+decoder.decode())||{}}catch{reject(400,'Invalid request.')}
}
const limits=new Map()
function limit(id,max){
 const now=Date.now()
 const list=(limits.get(id)||[]).filter(t=>now-t<60000)
 if(list.length>=max)reject(429,'Wait a minute and try again.')
 if(limits.size>1000)limits.delete(limits.keys().next().value)
 limits.set(id,[...list,now])
}
export default {async fetch(req,env){
 const url=new URL(req.url),path=url.pathname,method=req.method
 const headers=new Headers({'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'self'; worker-src 'self'; connect-src 'self' https://api.mfapi.in https://api.gold-api.com https://api.frankfurter.dev; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://kite.zerodha.com; object-src 'none'"})
 let finishAudit
 const send=async(v,status=200)=>{
  if(finishAudit){const finish=finishAudit;finishAudit=undefined;try{await finish(status)}catch{status=503;v={error:'Security audit result unavailable. The operation may have completed; verify its status before retrying.'};headers.delete('Set-Cookie')}}
  return Response.json(v,{status,headers})
 }
 const setCookie=v=>headers.set('Set-Cookie','__Host-artha='+v+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+(v?ttl/1000:0))
 try{
  headers.set('Strict-Transport-Security','max-age=31536000')
  if(method==='GET'&&Object.hasOwn(assets,path)){
   headers.set('Content-Type',(path==='/'?'text/html':path.endsWith('.svg')?'image/svg+xml':path.endsWith('.webmanifest')?'application/manifest+json':path.endsWith('.css')?'text/css':'text/javascript')+'; charset=utf-8')
   return new Response(assets[path],{headers})
  }
  if(method!=='GET'&&req.headers.get('Origin')!==url.origin)reject(403,'Open this site directly.')
  const strict=strictProtection(env)
  if(strict&&url.protocol!=='https:')reject(403,'HTTPS is required.')
  const audit=auditConfig(env,env.AUDIT&&env.AUDIT!==env.BUCKET?async entry=>{
   const {event}=entry
   if(!await env.AUDIT.put('events/'+event.at.slice(0,10)+'/'+event.id+'/'+event.phase,JSON.stringify(entry),{onlyIf:{etagDoesNotMatch:'*'}}))throw Error('Audit event already exists')
  }:undefined)
  if(method==='GET'&&path==='/api/config')return send({publisher:env.KITE_PUBLISHER_ID||'',hosted:true,invite:false,strictProtection:strict})
  if(method==='GET'&&path==='/api/market'){
   limit('market',50)
   return send(await market(url))
  }
  const store=env.BUCKET
  if(!store)reject(503,'Account storage unavailable.')
  if(method==='GET'&&path==='/api/health'){
   limit('health',12)
   try{
    const probe='health/readiness-v1',prior=await store.get(probe),value=hex(bytes(16))
    const wrote=await store.put(probe,JSON.stringify({value}),{onlyIf:prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'}})
    const check=wrote&&await store.get(probe)
    if(!check||(await check.json()).value!==value)throw Error('Storage probe failed')
    return send({ready:true})
   }catch{return send({ready:false},503)}
  }
  const payload=method==='GET'?{}:await input(req)
  const token=req.headers.get('Cookie')?.match(/(?:^|; *)__Host-artha=([a-f0-9]{64})\.([a-f0-9]{64})(?:;|$)/)
  const passLogin=path==='/api/passkey-login'
  const begin=method==='POST'&&path==='/api/passkey-options'
  const enrolling=begin&&payload.action==='enroll'
  const challenges=workerChallenges(store)
  const auth=method==='POST'&&['/api/passkey-login','/api/register','/api/login','/api/reset','/api/rotate'].includes(path)
  if(auth||begin)limit('auth-global',60)
  if(strict&&(begin&&!enrolling||auth&&passLogin)&&!payload.writeKey)reject(400,'Start a new sign-in request.')
  const email=String(payload.email||'').trim().toLowerCase()
  if(begin&&!enrolling&&(!email||email.length>254))reject(400,'Enter your account email.')
  const id=auth||begin&&!enrolling?await digest(email):token?.[1]
  if(audit)finishAudit=await audit.begin(auditOperation(path,method,payload.action),id)
  const checkingSession=method==='GET'&&path==='/api/session'
  if(!id){
   if(checkingSession)return send({authenticated:false})
   if(method==='POST'&&path==='/api/logout'){setCookie('');return send({})}
   expired()
  }
  const device=deviceLabel(req.headers.get('user-agent')||'')
  const object='vaults/'+id
  const original=await store.get(object)
  let record=original?await original.json():null
  if(record?.deleted)record=null
  const commit=async()=>{
   const onlyIf=original?{etagMatches:original.etag}:{etagDoesNotMatch:'*'}
   if(!await store.put(object,JSON.stringify(record),{onlyIf}))conflict()
  }
  const sessions=(record?.sessions||[]).filter(liveSession)
  const sid=token&&token[1]===id?await digest(token[2]):null
  const active=sessions.find(s=>s.id===sid)
  if(checkingSession)return send({authenticated:Boolean(active)})
  if(begin){
   limit('passkey/'+id,12)
   if(enrolling&&!active)expired()
   let label
   if(enrolling){
    const sessionKey=binary(await unseal(binary(token[2]),active.wrapped))
    const data=await unseal(sessionKey,record.vault)
    requireProtection(data.security||{},env)
    label=data.email
   }
   const {pending,publicOptions}=await options(url.origin,id,enrolling?active.handle:undefined,enrolling?undefined:await validateWriteKey(payload.writeKey),label)
   if(record)await challenges.put((enrolling?'enroll/':'login/')+id,pending)
   return send(publicOptions)
  }
  if(method==='POST'&&path==='/api/logout'){
   if(active){
    record.sessions=sessions.filter(s=>s.id!==sid)
    await commit()
   }
   setCookie('')
   return send({})
  }
  async function failed(){
   if(!record)return
   const now=Date.now()
   record.attempts=[...(record.attempts||[]).filter(t=>t>now-60000),now].slice(-8)
   record.failures=Math.min(100,(record.failures||0)+1)
   await commit()
  }
  if(auth||path==='/api/security'&&method==='POST'){
   if(record?.attempts?.filter(t=>t>Date.now()-60000).length>=6)reject(429,'Too many failed attempts. Wait a minute.')
  }
  if(auth){
   limit('login/'+id,12)
   const create=path==='/api/register',reset=path==='/api/reset',rotate=path==='/api/rotate'
   const {password}=payload,name=String(payload.name||'').trim()
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!passLogin&&(typeof password!=='string'||password.length<(create||reset?15:12)||password.length>256)||create&&(!name||name.length>70))reject(400,create||reset?'Choose a password of 15 to 256 characters.':'Check account details.')
   if(create&&record)reject(409,'This account exists. Sign in instead.')
   if(rotate&&!active)expired()
   const writeKey=rotate?undefined:await validateWriteKey(payload.writeKey)
   const salt=reset||create||!record?hex(bytes(16)):record.salt
   let key
   if(passLogin){
    const pending=await challenges.take('login/'+id)
    try{
     const credential=record.loginKey
     const counter=await verifyPasskey(pending,url.origin,id,payload,credential)
     key=binary(await unseal(wrappingKey(payload),credential.wrapped))
     credential.counter=counter
    }catch{await failed();reject(401,'Passkey verification failed. Start again or use your account password.')}
   }else key=await derive(password,salt)
   let data
   if(create)data={name,email,book:{entries:[],goals:[],limits:{}}}
   else try{
    const previous=reset?binary(await unseal(binary(String(payload.code).replace(/[-\s]/g,'')),record.recovery)):key
    data=await unseal(previous,record.vault)
   }catch{await failed();reject(401,reset?'Incorrect email or recovery code.':'Incorrect email or password.')}
   const state=data.security??={}
   if(!create){
    try{if(await requireFactor(state,payload.otp)==='recovery')note(state,'MFA recovery code used',device)}
    catch(e){await failed();throw e}
   }
   if(reset){delete state.deviceLink;delete state.signInKey}
   if(passLogin&&state.signInKey!==record.loginKey.id)expired()
   if(record?.failures)note(state,'Failed verification attempts since last sign-in: '+record.failures,'Account')
   const browser=rotate?null:await recognizeBrowser(state,req.headers.get('Cookie')?.match(/(?:^|; *)__Host-artha-device=([a-f0-9]{64})(?:;|$)/)?.[1],email,device,create)
   const alert=reserveBrowserAlert(state,browser,env)
   note(state,create?'Account created':rotate?'Recovery code replaced':reset?'Password reset':passLogin?'Signed in with passkey':'Signed in',device)
   if(record){record.failures=0;record.attempts=[]}
   if(!create&&!reset)record.vault=await seal(key,data)
   if(create||reset)record={salt,version:(record?.version??-1)+1,vault:await seal(key,data),sessions:[]}
   let code
   if(create||rotate||reset){
    const secret=bytes(32)
    record.recovery=await seal(secret,hex(key))
    code=hex(secret).match(/.{8}/g).join('-')
   }
   if(!rotate){
    const secret=bytes(32),next=hex(secret)
    record.sessions=(reset?[]:sessions.filter(s=>s.id!==sid)).slice(-7)
    record.sessions.push({...newSession(device),id:await digest(next),expires:Date.now()+ttl,wrapped:await seal(secret,hex(key)),writeKey})
    await commit()
    setCookie(id+'.'+next)
    if(browser)headers.append('Set-Cookie','__Host-artha-device='+browser.token+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=7776000')
   }else await commit()
   if(alert)await sendBrowserAlert(email,env)
   return send({code})
  }
  if(!active)expired()
  if(path==='/api/touch'&&method==='POST'){
   if(active.idle-Date.now()<260000){active.idle=Date.now()+300000;await commit()}
   return send({})
  }
  const key=binary(await unseal(binary(token[2]),active.wrapped))
  const data=await unseal(key,record.vault)
  const state=data.security??={}
  if(method==='GET'&&path==='/api/profile')return send({id,name:data.name,email:data.email,version:record.version,strictProtection:strict,protectionRequired:protectionRequired(state,env)})
  if(method==='GET'&&path==='/api/stock'){
   requireProtection(state,env)
   limit('stock/'+id,30)
   return send(await stock(url.searchParams.get('symbol'),env.UPSTOX_ANALYTICS_TOKEN))
  }
  if(path==='/api/security'&&method==='GET')return send(describeSecurity(state,sessions,active,env))
  if(path==='/api/security'&&method==='POST'){
   limit('step/'+id,12)
   if(payload.id!==id)conflict()
   if(typeof payload.password!=='string'||payload.password.length<12||payload.password.length>256)reject(400,'Enter your current password.')
   const proof=await derive(payload.password,record.salt)
   let difference=0
   for(let i=0;i<32;i++)difference|=proof[i]^key[i]
   if(difference){await failed();reject(403,'Check your password.')}
   let result
   try{result=await actionFor(state,active,payload,data.email,env)}
   catch(e){if(e.status===403)await failed();throw e}
   if(payload.action==='passkey-add'){
    const pending=await challenges.take('enroll/'+id)
    const credential=await registerPasskey(pending,url.origin,id,active.handle,payload)
    credential.wrapped=await seal(wrappingKey(payload),hex(key))
    state.signInKey=credential.id
    record.loginKey=credential
   }
   if(payload.action==='passkey-remove')delete record.loginKey
   if(!liveSession(active))expired()
   if(payload.action==='device'&&data.book.salt!==state.deviceLink.salt)conflict()
   if(payload.action==='password'){
    const salt=hex(bytes(16)),fresh=await derive(payload.next,salt),secret=bytes(32)
    if(!liveSession(active))expired()
    record={salt,vault:await seal(fresh,data),recovery:await seal(secret,hex(fresh)),sessions:[],version:record.version+1}
    await commit();setCookie('')
    return send({code:hex(secret).match(/.{8}/g).join('-')})
   }
   if(payload.action==='rekey')active.rekey=rekeyGrant(payload,record.version,strict)
   if(result.remove){
    record={deleted:true}
    await commit();setCookie('');return send({removed:true})
   }
   if(result.target&&!sessions.some(x=>x.handle===result.target))conflict()
   record.sessions=result.others?[active]:sessions.filter(x=>x.handle!==result.target)
   record.vault=await seal(key,data)
   await commit()
   return send(result)
  }
  if(path==='/api/book'&&method==='GET'){
   requireProtection(state,env)
   return send({book:data.book,link:state.deviceLink,name:data.name,email:data.email,id,version:record.version,hosted:true})
  }
  if(path==='/api/book'&&method==='PUT'){
   requireProtection(state,env)
   if(payload.id!==id||payload.version!==record.version)conflict()
   if(!valid(payload.book)||new TextEncoder().encode(JSON.stringify(payload.book)).length>7950000)reject(400,'Reload Artha to save encrypted records or reduce record size.')
   if(strict){limit('vault-write/'+id,30);await requireWriteProof(active.writeKey,payload);if(!liveSession(active))expired()}
    const previousBook=data.book
    if(previousBook?.format==='artha-v2'&&payload.book.format!=='artha-v2')reject(409,'Reload the latest Artha before saving.')
    if(previousBook?.format&&previousBook.salt!==payload.book.salt){
     await requireRekey(active,payload,strict)
     if(!liveSession(active))expired()
    }
   delete active.rekey
   record.vault=await seal(key,{...data,book:payload.book})
   record.version++
   await commit()
   return send({version:record.version})
  }
  reject(404,'Unknown request.')
 }catch(e){
  const status=Number.isInteger(e.status)&&e.status>=400&&e.status<600?e.status:500
  return send({error:status===500?'Request failed. Please retry.':e.message},status)
 }
}}
