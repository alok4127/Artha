import {options as passkeyOptions,registerPasskey,verifyPasskey,wrappingKey,localChallenges} from './dist/passkeys.mjs'
import {actionFor,describeSecurity,deviceLabel,liveSession,newSession,note,recognizeBrowser,reserveBrowserAlert,sendBrowserAlert,requireFactor,strictProtection,protectionRequired,requireProtection} from './security.mjs'
import {validateWriteKey,requireWriteProof,rekeyGrant,requireRekey} from './write-auth.mjs'
import {auditConfig,auditOperation} from './audit.mjs'
import {scheduleBackups} from './ops-backup.mjs'
import {stock} from './stocks.mjs'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto'
import {market} from './market.mjs'
import {makeKey,seal,unseal,recovery,unlock} from './vault.mjs'
import {mkdirSync,readFileSync,readdirSync,appendFileSync} from 'node:fs'
import {join,isAbsolute,resolve} from 'node:path'
import {homedir} from 'node:os'
import {pathToFileURL,fileURLToPath} from 'node:url'


const empty={entries:[],goals:[],limits:{}}
const ttl=8*3600000
function reject(status,message){throw Object.assign(new Error(message),{status})}
function valid(book){
 const encoded=(x,n)=>typeof x==='string'&&x.length===n&&/^[A-Za-z0-9+/]+={0,2}$/.test(x)
 const v1=book?.format==='artha-v1'&&Object.keys(book).length===4
 const v2=book?.format==='artha-v2'&&Object.keys(book).length===6&&encoded(book.wrapIV,16)&&encoded(book.wrapped,64)&&!book.wrapIV.includes('=')&&!book.wrapped.includes('=')
 return (v1||v2)&&encoded(book.salt,24)&&book.salt.endsWith('==')&&encoded(book.iv,16)&&!book.iv.includes('=')&&typeof book.data==='string'&&book.data.length>=64&&book.data.length<=7900000&&book.data.length%4===0&&encoded(book.data,book.data.length)
}
async function body(req){
 if(req.headers['content-type']!=='application/json')reject(415,'Expected JSON.')
 let size=0,parts=[]
 for await(const part of req){
  size+=part.length
  if(size>(req.method==='PUT'?8000000:16384))reject(413,'File too large. Import a smaller statement.')
  parts.push(part)
 }
 try{return JSON.parse(Buffer.concat(parts).toString())||{}}catch{reject(400,'Invalid request.')}
}
// Check the same SQLite connection used for financial writes without altering account data.
export function checkWriteReadiness(db){
 let begun=false
 try{
  db.exec('BEGIN IMMEDIATE');begun=true
  if(db.prepare('UPDATE artha_health SET probe=1-probe WHERE singleton=1').run().changes!==1)return false
  db.exec('ROLLBACK');begun=false
  return true
 }catch{return false}
 finally{if(begun)try{db.exec('ROLLBACK')}catch{}}
}
export function service(file,{origin='',invite='',env=process.env,deliver=fetch,auditSink}={}){
 const strict=strictProtection(env)
 if(env.ARTHA_SECURITY_MODE==='production'&&!origin)throw Error('Production mode requires an HTTPS origin.')
 if(origin&&(!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)||invite.length<24))throw Error('Hosting requires an HTTPS origin and a private invitation of at least 24 characters.')
 if(env.ARTHA_AUDIT_FILE){
  if(!isAbsolute(env.ARTHA_AUDIT_FILE)||resolve(env.ARTHA_AUDIT_FILE)===resolve(file))throw Error('Audit file must be a separate absolute path.')
  if(!auditSink)auditSink=entry=>appendFileSync(env.ARTHA_AUDIT_FILE,JSON.stringify(entry)+'\n',{encoding:'utf8',mode:0o600,flush:true})
 }
 const audit=auditConfig(env,auditSink)
 const db=new DatabaseSync(file)
 db.exec('CREATE TABLE IF NOT EXISTS accounts (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt BLOB NOT NULL, vault BLOB NOT NULL, version INTEGER NOT NULL DEFAULT 0)')
 if(!db.prepare('PRAGMA table_info(accounts)').all().some(c=>c.name==='recovery'))db.exec('ALTER TABLE accounts ADD COLUMN recovery BLOB')
 for(const [field,type] of [['loginKey','BLOB'],['security','BLOB'],['revision','INTEGER NOT NULL DEFAULT 0'],['failures','INTEGER NOT NULL DEFAULT 0'],['failureWindow','INTEGER NOT NULL DEFAULT 0'],['failureCount','INTEGER NOT NULL DEFAULT 0']]){
  if(!db.prepare('PRAGMA table_info(accounts)').all().some(c=>c.name===field))db.exec('ALTER TABLE accounts ADD COLUMN '+field+' '+type)
 }
 db.exec('PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS artha_health(singleton INTEGER PRIMARY KEY CHECK(singleton=1),probe INTEGER NOT NULL); INSERT OR IGNORE INTO artha_health VALUES(1,0)')
 const sessions=new Map(),attempts=[],challenges=localChallenges()
 const devices=id=>Array.from(sessions.values()).filter(s=>s.id===id&&liveSession(s))
 const fail=row=>{if(row){const now=Date.now(),cutoff=now-60000;db.prepare('UPDATE accounts SET failures=min(failures+1,100), failureCount=CASE WHEN failureWindow>? THEN min(failureCount+1,100) ELSE 1 END, failureWindow=CASE WHEN failureWindow>? THEN failureWindow ELSE ? END WHERE id=? AND salt=?').run(cutoff,cutoff,now,row.id,row.salt)}}
 function throttleAccount(row){if(row?.failureCount>=6&&row.failureWindow>Date.now()-60000)reject(429,'Too many failed attempts. Wait a minute.')}
 function commitState(row,state,key,loginKey=row.loginKey){
  if(!db.prepare('UPDATE accounts SET security=?,loginKey=?, revision=revision+1 WHERE id=? AND salt=? AND revision=?').run(seal(state,key),loginKey,row.id,row.salt,row.revision).changes)reject(409,'Account changed. Retry.')
 }
 function throttle(){
  while(attempts.length&&attempts[0]<Date.now()-60000)attempts.shift()
  if(attempts.length>=12)reject(429,'Please wait a minute before trying again.')
  attempts.push(Date.now())
 }
 let inFlight=0
 const quotes=[]
 const dist=fileURLToPath(new URL('./dist/',import.meta.url))
 const assets=new Map([['/',join(dist,'index.html')],['/manifest.webmanifest',join(dist,'manifest.webmanifest')],['/artha.svg',join(dist,'artha.svg')]])
 function assetPath(url){
  if(assets.has(url))return assets.get(url)
  if(!url.startsWith('/assets/'))return
  for(const name of readdirSync(join(dist,'assets'))){
   if(url==='/assets/'+name&&/^(?:index-[\w-]+\.(?:js|css)|csv-worker-[\w-]+\.js)$/.test(name))return join(dist,'assets',name)
  }
 }
 const server=createServer(async(req,res)=>{
  const url=req.url,method=req.method,host='127.0.0.1:'+req.socket.localPort
  const localName='localhost:'+req.socket.localPort
  const base=origin||'http://'+(req.headers.host===localName?localName:host)
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  if(origin)res.setHeader('Strict-Transport-Security','max-age=31536000')
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; worker-src 'self'; connect-src 'self' https://api.mfapi.in https://api.gold-api.com https://api.frankfurter.dev; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://kite.zerodha.com; object-src 'none'")
  let finishAudit
  const send=async(data,status=200)=>{
   if(finishAudit){const finish=finishAudit;finishAudit=undefined;try{await finish(status)}catch{status=503;data={error:'Security audit result unavailable. The operation may have completed; verify its status before retrying.'};res.removeHeader('Set-Cookie')}}
   res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))
  }
  try{
   if(req.headers.host!==new URL(base).host||method!=='GET'&&req.headers.origin!==base)reject(403,'Open Artha from its local launcher.')
   const file=method==='GET'&&assetPath(url)
   if(file){
    res.setHeader('Content-Type',(url==='/'?'text/html':url.endsWith('.svg')?'image/svg+xml':url.endsWith('.webmanifest')?'application/manifest+json':url.endsWith('.js')?'text/javascript':'text/css')+'; charset=utf-8')
    return res.end(readFileSync(file))
   }
   if(method==='GET'&&url==='/api/health'){const ok=checkWriteReadiness(db);return send({ready:ok},ok?200:503)}
   if(method==='GET'&&url==='/api/config')return send({publisher:env.KITE_PUBLISHER_ID||'',hosted:!!origin,strictProtection:strict})
   if(method==='GET'&&url.startsWith('/api/market?')){
    while(quotes.length&&quotes[0]<Date.now()-60000)quotes.shift()
    if(quotes.length>=50)reject(429,'Too many searches. Retry in a minute.')
    quotes.push(Date.now())
    return send(await market(new URL(url,base)))
   }
   const device=deviceLabel(req.headers['user-agent'])
   const token=req.headers.cookie?.match(/(?:^|; *)artha=([a-f0-9]{64})(?:;|$)/)?.[1]
   const browserName=origin?'__Host-artha-device':'artha-device'
   const browserToken=req.headers.cookie?.match(new RegExp('(?:^|; *)'+browserName+'=([a-f0-9]{64})(?:;|$)'))?.[1]
   const cookie=(v,seconds)=>res.setHeader('Set-Cookie','artha='+v+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+seconds+(origin?'; Secure':''))
   const payload=method==='GET'?{}:await body(req)
   const operation=auditOperation(url,method,payload.action)
   if(audit&&operation){
    const active=sessions.get(token)
    const subject=['register','login','reset','rotate','passkey.login'].includes(operation)||operation==='passkey.options'&&payload.action!=='enroll'?String(payload.email||'').trim().toLowerCase():liveSession(active)?db.prepare('SELECT email FROM accounts WHERE id=?').get(active.id)?.email:undefined
    finishAudit=await audit.begin(operation,subject?createHash('sha256').update(subject).digest('hex'):undefined)
   }
   if(method==='POST'&&url==='/api/logout'){
    sessions.delete(token);cookie('',0);return send({})
   }
   const passLogin=url==='/api/passkey-login'
   if(method==='POST'&&url==='/api/passkey-options'){
    throttle()
    if(payload.action==='enroll'){
     const active=sessions.get(token)
     if(!liveSession(active))reject(401,'Sign in again.')
     const row=db.prepare('SELECT * FROM accounts WHERE id=?').get(active.id)
     requireProtection(unseal(row.security,active.key),env)
     const {pending,publicOptions}=await passkeyOptions(base,row.email,active.handle)
     await challenges.put('enroll/'+active.handle,pending)
     return send(publicOptions)
    }
    const email=String(payload.email||'').trim().toLowerCase()
    if(!email||email.length>254)reject(400,'Enter your account email.')
    if(strict&&!payload.writeKey)reject(400,'Start a new sign-in request.')
    const {pending,publicOptions}=await passkeyOptions(base,email,undefined,await validateWriteKey(payload.writeKey))
    await challenges.put('login/'+email,pending)
    return send(publicOptions)
   }
   if(method==='POST'&&(passLogin||url==='/api/register'||url==='/api/login'||url==='/api/reset'||url==='/api/rotate')){
    const reset=url.endsWith("reset"),rotate=url.endsWith("rotate"),register=url.endsWith('register'),{password}=payload
    const email=String(payload.email||'').trim().toLowerCase(),name=String(payload.name||'').trim()
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!passLogin&&(typeof password!=='string'||password.length<(register||reset?15:12)||password.length>256)||register&&(!name||name.length>70))reject(400,register||reset?'Choose a password of 15 to 256 characters.':'Check your account details.')
    throttle()
    if(register&&origin&&payload.invite!==invite)reject(403,'A valid invitation is required.')
    if(inFlight>=3)reject(429,'Server busy. Please try again shortly.')
    inFlight++
    try{
    if(strict&&passLogin&&!payload.writeKey)reject(400,'Start a new sign-in request.')
    const writeKey=rotate?undefined:await validateWriteKey(payload.writeKey)
    const row=db.prepare('SELECT * FROM accounts WHERE email=?').get(email)
    throttleAccount(row)
    const salt=reset?randomBytes(16):row?.salt||randomBytes(16)
    async function verifyLoginKey(){
     const pending=await challenges.take('login/'+email)
     try{
      const stored=JSON.parse(row.loginKey)
      stored.counter=await verifyPasskey(pending,base,email,payload,stored)
      const key=Buffer.from(unseal(Buffer.from(stored.wrapped,'base64'),wrappingKey(payload)),'hex')
      if(key.length!==32)throw Error()
      return {key,signIn:stored}
     }catch{fail(row);reject(401,'Passkey verification failed. Start again or use your account password.')}
    }
    // Both credential types must unlock the account vault before a session is issued.
    const passwordKey=async()=>({key:await makeKey(password,salt)})
    const credentials=new Map([
     ['/api/login',passwordKey],['/api/register',passwordKey],
     ['/api/reset',passwordKey],['/api/rotate',passwordKey],
     ['/api/passkey-login',verifyLoginKey],
    ])
    const authenticate=credentials.get(url)
    if(typeof authenticate!=='function')reject(403,'Unknown credential method.')
    const {key,signIn}=await authenticate()
    if(passLogin&&!signIn)reject(401,'A verified passkey is required.')
    const bundle=recovery(key)
    let state={},browser,alert=false
    async function logAccess(current,oldKey){
     state=current.security?unseal(current.security,oldKey):{}
     try{if(await requireFactor(state,payload.otp)==='recovery')note(state,'MFA recovery code used',device)}
     catch(e){fail(current);throw e}
     if(reset){delete state.deviceLink;delete state.signInKey}
     if(passLogin&&state.signInKey!==signIn.id)reject(401,'Passkey no longer active.')
     if(current.failures)note(state,'Failed verification attempts since last sign-in: '+current.failures,'Account')
     if(!rotate){browser=await recognizeBrowser(state,browserToken,email,device);alert=reserveBrowserAlert(state,browser,env)}
     note(state,rotate?'Recovery code replaced':reset?'Password reset':passLogin?'Signed in with passkey':'Signed in',device)
    }
    if(register){
     browser=await recognizeBrowser(state,browserToken,email,device,true)
     note(state,'Account created',device)
     const insert=db.prepare('INSERT OR IGNORE INTO accounts(email,name,salt,vault,recovery,security) VALUES(?,?,?,?,?,?)').run(email,name,salt,seal(empty,key),bundle.wrapped,seal(state,key))
     if(!insert.changes)reject(409,'This account already exists. Sign in instead.')
    }else if(reset){
     let book,oldKey
     try{oldKey=unlock(payload.code,row.recovery);book=unseal(row.vault,oldKey)}catch{fail(row);reject(401,'Invalid email or recovery code.')}
     await logAccess(row,oldKey)
     const result=db.prepare('UPDATE accounts SET loginKey=NULL,salt=?,vault=?,recovery=?,security=?,failures=0,failureWindow=0,failureCount=0,revision=revision+1,version=version+1 WHERE id=? AND version=? AND recovery=? AND revision=?').run(salt,seal(book,key),bundle.wrapped,seal(state,key),row.id,row.version,row.recovery,row.revision)
     if(!result.changes)reject(409,'The account changed. Try again.')
     for(const [k,s] of sessions)if(s.id===row.id)sessions.delete(k)
    }else{
     const current=db.prepare('SELECT * FROM accounts WHERE email=?').get(email)
     try{if(!timingSafeEqual(current.salt,salt))throw Error();unseal(current.vault,key)}catch{fail(current);reject(401,'Incorrect email or password.')}
     if(passLogin&&current.revision!==row.revision)reject(409,'Account changed. Try again.')
     await logAccess(current,key)
     if(rotate){
      const session=sessions.get(token)
      if(!liveSession(session)||session.id!==current.id)reject(401,'Sign in again.')
      commitState(current,state,key)
      db.prepare('UPDATE accounts SET recovery=? WHERE id=?').run(bundle.wrapped,current.id)
      return send({code:bundle.code})
     }
     commitState(current,state,key,passLogin?JSON.stringify(signIn):current.loginKey)
     db.prepare('UPDATE accounts SET failures=0,failureWindow=0,failureCount=0 WHERE id=?').run(current.id)
    }
    const user=db.prepare('SELECT id FROM accounts WHERE email=?').get(email)
    const next=randomBytes(32).toString('hex')
    sessions.delete(token)
    if(devices(user.id).length>=8){
     for(const [k,s] of sessions)if(s.id===user.id&&liveSession(s)){sessions.delete(k);break}
    }
    sessions.set(next,{...newSession(device),id:user.id,key,writeKey})
    cookie(next,ttl/1000)
    if(browser)res.setHeader('Set-Cookie',[res.getHeader('Set-Cookie'),browserName+'='+browser.token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000'+(origin?'; Secure':'')])
    if(alert)await sendBrowserAlert(email,env,deliver)
    return send(register||reset?{code:bundle.code}:{})
    }finally{inFlight--}
   }
   const session=sessions.get(token)
   if(url==='/api/session'&&method==='GET')return send({authenticated:Boolean(liveSession(session))})
   if(!liveSession(session))reject(401,'Please sign in again.')
   const {id,key}=session
   if(url==='/api/touch'&&method==='POST'){session.idle=Date.now()+300000;return send({})}
   if(url==='/api/profile'&&method==='GET'){
    const row=db.prepare('SELECT id,name,email,version,security FROM accounts WHERE id=?').get(id)
    const state=row.security?unseal(row.security,key):{}
    return send({id,name:row.name,email:row.email,version:row.version,strictProtection:strict,protectionRequired:protectionRequired(state,env)})
   }
   if(url==='/api/security'){
    const row=db.prepare('SELECT * FROM accounts WHERE id=?').get(id)
    const state=row.security?unseal(row.security,key):{}
    if(method==='GET')return send(describeSecurity(state,devices(id),session,env))
    if(method!=='POST'||payload.id!==id)reject(403,'Account mismatch.')
    throttle()
    throttleAccount(row)
    if(typeof payload.password!=='string'||payload.password.length<12||payload.password.length>256)reject(400,'Enter your current password.')
    if(inFlight>=3)reject(429,'Retry shortly.')
    inFlight++
    try{
     if(!timingSafeEqual(await makeKey(payload.password,row.salt),key)){fail(row);reject(403,'Check your password.')}
     if(!liveSession(sessions.get(token)))reject(401,'Sign in again.')
     let result
     try{result=await actionFor(state,session,payload,row.email,env,deliver)}
     catch(e){if(e.status===403)fail(row);throw e}
     if(!liveSession(sessions.get(token)))reject(401,'Sign in again.')
     if(payload.action==='passkey-add'){
      const pending=await challenges.take('enroll/'+session.handle)
      const credential=await registerPasskey(pending,base,row.email,session.handle,payload)
      if(!liveSession(sessions.get(token)))reject(401,'Sign in again.')
      credential.wrapped=seal(key.toString('hex'),wrappingKey(payload)).toString('base64')
      state.signInKey=credential.id
      row.loginKey=JSON.stringify(credential)
     }
     if(payload.action==='passkey-remove')row.loginKey=null
     if(payload.action==='device'&&unseal(row.vault,key).salt!==state.deviceLink.salt)reject(409,'Vault changed. Reload and try again.')
     if(payload.action==='password'){
      const salt=randomBytes(16),fresh=await makeKey(payload.next,salt),bundle=recovery(fresh)
      if(!liveSession(sessions.get(token)))reject(401,'Sign in again.')
      const changed=db.prepare('UPDATE accounts SET loginKey=NULL,salt=?,vault=?,security=?,recovery=?,version=version+1,revision=revision+1,failures=0,failureWindow=0,failureCount=0 WHERE id=? AND salt=? AND version=? AND revision=?').run(salt,seal(unseal(row.vault,key),fresh),seal(state,fresh),bundle.wrapped,id,row.salt,row.version,row.revision)
      if(!changed.changes)reject(409,'Records changed. Refresh and try again.')
      for(const [k,s] of sessions)if(s.id===id)sessions.delete(k)
      cookie('',0)
      return send({code:bundle.code})
     }
     if(result.target&&!devices(id).some(s=>s.handle===result.target))reject(409,'Session no longer active.')
     const grant=payload.action==='rekey'?rekeyGrant(payload,row.version,strict):undefined
     if(result.remove){
      if(!db.prepare('DELETE FROM accounts WHERE id=? AND salt=? AND revision=? AND version=?').run(id,row.salt,row.revision,row.version).changes)reject(409,'Account changed. Retry.')
      cookie('',0)
     }else commitState(row,state,key)
     if(grant)session.rekey=grant
     for(const [k,s] of sessions)if(s.id===id&&(result.remove||result.others&&k!==token||s.handle===result.target))sessions.delete(k)
     return send(result)
    }finally{inFlight--}
   }
   if(method==='GET'&&url.startsWith('/api/stock?')){
    const row=db.prepare('SELECT security FROM accounts WHERE id=?').get(id)
    requireProtection(row.security?unseal(row.security,key):{},env)
    while(quotes.length&&quotes[0]<Date.now()-60000)quotes.shift();if(quotes.length>=50)reject(429,'Retry in a minute.');quotes.push(Date.now())
    return send(await stock(new URL(url,base).searchParams.get('symbol'),env.UPSTOX_ANALYTICS_TOKEN))
   }
   if(url==='/api/book'&&method==='GET'){
    const {name,email,version,vault,security}=db.prepare('SELECT * FROM accounts WHERE id=?').get(id)
    const state=security?unseal(security,key):{}
    requireProtection(state,env)
    return send({id,name,email,version,link:state.deviceLink,hosted:!!origin,book:unseal(vault,key)})
   }
   if(url==='/api/book'&&method==='PUT'){
    const row=db.prepare('SELECT security,vault,version FROM accounts WHERE id=?').get(id)
    requireProtection(row.security?unseal(row.security,key):{},env)
    if(payload.id!==id)reject(409,'Account changed. Reload before editing.')
    if(!Number.isSafeInteger(payload.version)||!valid(payload.book)||Buffer.byteLength(JSON.stringify(payload.book))>7950000)reject(400,'Reload Artha to save encrypted records or reduce record size.')
    if(payload.version!==row.version)reject(409,'Newer records exist. Reload and reapply your change.')
    if(strict){
     session.writes=(session.writes||[]).filter(t=>t>Date.now()-60000)
     if(session.writes.length>=30)reject(429,'Too many vault changes. Wait a minute.')
     session.writes.push(Date.now())
     await requireWriteProof(session.writeKey,payload);if(!liveSession(sessions.get(token)))reject(401,'Sign in again.')
    }
    const previousBook=unseal(row.vault,key)
    if(previousBook?.format==='artha-v2'&&payload.book.format!=='artha-v2')reject(409,'Reload the latest Artha before saving.')
    if(previousBook?.format&&previousBook.salt!==payload.book.salt){
     await requireRekey(session,payload,strict)
     if(!liveSession(sessions.get(token)))reject(401,'Sign in again.')
    }
    const update=db.prepare('UPDATE accounts SET vault=?, version=version+1 WHERE id=? AND version=?').run(seal(payload.book,key),id,payload.version)
    if(!update.changes)reject(409,'Newer records exist. Reload and reapply your change.')
    delete session.rekey
    return send({version:payload.version+1})
   }
   reject(404,'Unknown request.')
  }catch(e){return send({error:e.status?e.message:'Could not complete the request.'},e.status||500)}
 })
 const stopBackups=scheduleBackups(db,file,env)
 const sweep=setInterval(()=>{for(const [token,s] of sessions)if(!liveSession(s))sessions.delete(token)},60000)
 sweep.unref()
 server.on('close',()=>{clearInterval(sweep);stopBackups();sessions.clear();db.close()})
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const origin=process.env.ARTHA_ORIGIN||''
 const port=Number(process.env.PORT||5199)
 if(origin&&!process.env.ARTHA_DATA)throw Error('Mount persistent storage at ARTHA_DATA.')
 const dir=process.env.ARTHA_DATA||join(process.env.LOCALAPPDATA||homedir(),'Artha')
 mkdirSync(dir,{recursive:true,mode:0o700})
 const server=service(join(dir,'accounts.sqlite'),{origin,invite:process.env.ARTHA_INVITE})
 const localUrl='http://localhost:'+port+'/'
 const openChrome=!origin&&process.argv.includes('--open')&&process.platform==='win32'
 async function launch(){
  const {spawn}=await import('node:child_process')
  const {existsSync}=await import('node:fs')
  const chrome=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA]
   .filter(Boolean).map(root=>join(root,'Google','Chrome','Application','chrome.exe')).find(p=>existsSync(p))
  if(!chrome){console.log('Chrome was not found. Open '+localUrl+' manually.');return}
  const child=spawn(chrome,[localUrl],{detached:true,stdio:'ignore',windowsHide:false})
  child.on('error',()=>console.log('Open '+localUrl+' in Chrome.'))
  child.unref()
 }
 server.on('error',async error=>{
  if(error.code==='EADDRINUSE'&&openChrome){
   try{
    const options={redirect:'error',signal:AbortSignal.timeout(3000)}
    const page=await fetch(localUrl,options)
    const config=await fetch(localUrl+'api/config',options)
    if(page.ok&&config.ok&&(await config.json()).hosted===false&&(await page.text()).includes('<title>Artha')){
     await launch()
     return
    }
   }catch{}
  }
  console.error(error.code==='EADDRINUSE'?'Port '+port+' is already in use. Close the previous Artha window before restarting.':error.message)
  process.exitCode=1
 })
 server.listen(port,origin?'0.0.0.0':'127.0.0.1',async()=>{
  console.log('Artha is ready at '+(origin||'http://localhost:'+port)+'/')
  if(openChrome)await launch()
 })
}
