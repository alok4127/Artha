import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {checkWriteReadiness,service} from './server.mjs'
import {recognizeBrowser,reserveBrowserAlert,sendBrowserAlert,actionFor,authenticatorCode} from './security.mjs'
import {scheduledSnapshot,decryptSnapshot} from './ops-backup.mjs'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'

test('Browser recognition is per-account, expires, detects identical browser labels and stores no raw token',async()=>{
 const state={},now=Date.now(),a=await recognizeBrowser(state,null,'a@example.test','Browser',true,now)
 assert.equal(a.unfamiliar,false);assert.equal(JSON.stringify(state).includes(a.token),false)
 assert.equal((await recognizeBrowser(state,a.token,'a@example.test','Browser',false,now+1)).unfamiliar,false)
 assert.equal((await recognizeBrowser(state,null,'a@example.test','Browser',false,now+2)).unfamiliar,true)
 assert.equal(state.events[0].action,'Unfamiliar browser or device')
 const second={};await recognizeBrowser(second,a.token,'b@example.test','Browser',true,now)
 assert.notEqual(second.recognizedBrowsers[0].hash,state.recognizedBrowsers[1].hash)
 assert.equal((await recognizeBrowser(state,a.token,'a@example.test','Browser',false,now+91*86400000)).unfamiliar,true)
})
test('New-device email is verified-account-only, opt-in, bounded and contains no financial details',async()=>{
 const env={ARTHA_SECURITY_ALERTS:'true',ARTHA_MAIL_KEY:'synthetic',ARTHA_MAIL_FROM:'ci@example.test'},state={verified:true},browser={unfamiliar:true},now=Date.now()
 assert.equal(reserveBrowserAlert({},browser,env,now),false)
 assert.equal(reserveBrowserAlert(state,browser,{...env,ARTHA_SECURITY_ALERTS:'false'},now),false)
 assert.equal(reserveBrowserAlert(state,browser,env,now),true)
 assert.equal(reserveBrowserAlert(state,browser,env,now+1),false)
 assert.equal(await sendBrowserAlert('a@example.test',env,async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails');assert.equal(options.redirect,'error')
  const body=JSON.parse(options.body);assert.deepEqual(body.to,['a@example.test']);assert.equal(body.subject,'Artha security alert');assert.ok(!body.text.includes('synthetic'))
  return Response.json({})
 }),true)
 assert.equal(await sendBrowserAlert('a@example.test',env,async()=>{throw Error('offline')}),false)
})
test('Readiness is a real rolled-back SQLite write, and fails for query-only storage',()=>{
 const db=new DatabaseSync(':memory:')
 try{
  db.exec('CREATE TABLE artha_health(singleton INTEGER PRIMARY KEY,probe INTEGER); INSERT INTO artha_health VALUES(1,0)')
  assert.equal(checkWriteReadiness(db),true)
  assert.equal(db.prepare('SELECT probe FROM artha_health').get().probe,0)
  db.exec('PRAGMA query_only=ON')
  assert.equal(checkWriteReadiness(db),false)
 }finally{db.close()}
})
test('Scheduled snapshot uses authenticated encryption and can be recovered',()=>{
 const dir=mkdtempSync(join(tmpdir(),'artha-schedule-test-')),db=new DatabaseSync(':memory:'),key=randomBytes(32).toString('hex')
 try{
  db.exec("CREATE TABLE accounts(id INTEGER PRIMARY KEY,email TEXT,salt BLOB,vault BLOB,version INTEGER); INSERT INTO accounts VALUES(1,'synthetic@example.test',x'01',x'02',0)")
  const path=scheduledSnapshot(db,dir,key),encrypted=readFileSync(path)
  assert.equal(encrypted.includes(Buffer.from('synthetic@example.test')),false)
  const raw=decryptSnapshot(encrypted,key)
  try{const restored=new DatabaseSync(':memory:');try{restored.deserialize(raw);assert.equal(restored.prepare('SELECT email FROM accounts').get().email,'synthetic@example.test')}finally{restored.close()}}finally{raw.fill(0)}
 }finally{db.close();rmSync(dir,{recursive:true,force:true})}
})
test('Financial print authorization requires a fresh MFA factor and records a security event',async()=>{
 const state={verified:true,seed:'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',spares:[]}
 const current={device:'Synthetic browser'}
 const env={ARTHA_SECURITY_MODE:'production',ARTHA_MAIL_KEY:'synthetic',ARTHA_MAIL_FROM:'ci@example.test'}
 await assert.rejects(actionFor(state,current,{action:'print'},'a@example.test',env),{status:403})
 const otp=await authenticatorCode(state.seed,Math.floor(Date.now()/30000))
 await actionFor(state,current,{action:'print',otp},'a@example.test',env)
 assert.equal(state.events[0].action,'Financial report print authorised')
 await assert.rejects(actionFor(state,current,{action:'print',otp},'a@example.test',env),{status:403})
})
test('Server health endpoint exposes no account metadata',async t=>{
 const server=service(':memory:',{env:{}});server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(r=>server.close(r)))
 const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/health')
 assert.equal(response.status,200);assert.deepEqual(await response.json(),{ready:true})
})

test('Node records a fresh browser cookie and detects new browsers independently of user agent',async t=>{
 const server=service(':memory:',{env:{}});server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(r=>server.close(r)))
 const base='http://127.0.0.1:'+server.address().port
 const person={name:'Synthetic browser',email:'device-review@example.test',password:'synthetic device test password'}
 async function api(path,data,cookie=''){
  const res=await fetch(base+'/api/'+path,{method:data?'POST':'GET',headers:{origin:base,cookie,'content-type':'application/json','user-agent':'Windows Chrome'},body:JSON.stringify(data)})
  const json=await res.json();assert.equal(res.status,200,json.error)
  return {json,cookies:res.headers.getSetCookie().map(x=>x.split(';')[0])}
 }
 const first=await api('register',person)
 assert.equal(first.cookies.length,2);assert.match(first.cookies[1],/^artha-device=[a-f0-9]{64}$/)
 const known=await api('login',person,first.cookies.join('; '))
 const knownStatus=await api('security',undefined,known.cookies[0])
 assert.equal(knownStatus.json.events.some(e=>e.action.startsWith('Unfamiliar')),false)
 const fresh=await api('login',person)
 const freshStatus=await api('security',undefined,fresh.cookies[0])
 assert.equal(freshStatus.json.events.some(e=>e.action==='Unfamiliar browser or device'),true)
})
