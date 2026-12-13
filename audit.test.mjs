import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {service} from './server.mjs'
import {setup} from './hosted/fixture.mjs'
import {verifyAuditEvent} from './audit.mjs'
import {inspectAudit} from './audit-check.mjs'

const mail={ARTHA_MAIL_KEY:'synthetic-only',ARTHA_MAIL_FROM:'test@example.test'}
const key=randomBytes(32).toString('hex')
const person={name:'Synthetic audit actor',email:'audit-actor@example.test',password:'synthetic audit password'}
async function local(t,options){
 const server=service(':memory:',options)
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const origin='http://127.0.0.1:'+server.address().port
 return async(path,expected,cookie='',data)=>{
  const res=await fetch(origin+'/api/'+path,{method:data?path==='book'?'PUT':'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
  const json=await res.json();assert.equal(res.status,expected,json.error)
  return {...json,cookie:res.headers.get('set-cookie')?.split(';')[0]}
 }
}
test('Production backends fail closed without a dedicated audit configuration',async()=>{
 const env={...mail,ARTHA_SECURITY_MODE:'production'}
 assert.throws(()=>service(':memory:',{env,origin:'https://example.test',invite:'synthetic invite longer than twenty-four characters'}),/audit configuration/)
 await setup(env).api('config',503)
})
for(const backend of ['Node','Worker'])test(backend+' writes redacted, authenticated audit attempts and outcomes to separate storage',async t=>{
 let api,readEvents
 const env={...mail,ARTHA_AUDIT_KEY:key}
 if(backend==='Node'){
  const dir=mkdtempSync(join(tmpdir(),'artha-audit-')),file=join(dir,'events.jsonl')
  t.after(()=>{rmSync(file,{force:true});rmdirSync(dir)})
  api=await local(t,{env:{...env,ARTHA_AUDIT_FILE:file}})
  readEvents=()=>readFileSync(file,'utf8').trim().split('\n').map(JSON.parse)
 }else{
  const objects=new Map()
  api=setup({...env,AUDIT:{async put(path,data,options){assert.equal(options.onlyIf.etagDoesNotMatch,'*');if(objects.has(path))return null;objects.set(path,data);return {etag:'test'}}}}).api
  readEvents=()=>[...objects.values()].map(JSON.parse)
 }
 const registered=await api('register',200,'',person)
 await api('login',401,'',{...person,password:'incorrect synthetic password'})
 await api('book',200,registered.cookie)
 await api('logout',200,registered.cookie,{})
 await api('book',401,registered.cookie)
 const entries=readEvents()
 assert.equal(entries.length,10)
 for(const entry of entries)assert.equal(await verifyAuditEvent(key,entry),true)
 const serialized=JSON.stringify(entries)
 for(const secret of [person.name,person.email,person.password,registered.cookie,registered.code,key])assert.ok(!serialized.includes(secret))
 const pairs=new Map()
 for(const {event} of entries){const list=pairs.get(event.id)||[];list.push(event);pairs.set(event.id,list)}
 assert.equal(pairs.size,5)
 for(const pair of pairs.values()){assert.deepEqual(pair.map(e=>e.phase),['attempt','result']);assert.equal(pair[0].actor,pair[1].actor)}
 assert.ok(entries.some(e=>e.event.operation==='login'&&e.event.status===401))
 const edited=structuredClone(entries[1]);edited.event.status=403
 assert.equal(await verifyAuditEvent(key,edited),false)
 assert.equal(await verifyAuditEvent(randomBytes(32).toString('hex'),entries[0]),false)
 const review=await inspectAudit(entries,key)
 assert.equal(review.healthy,true);assert.equal(review.failedAuthenticationLastHour,1)
 assert.equal((await inspectAudit(entries.slice(1),key)).incomplete,1)
 assert.equal((await inspectAudit([...entries,entries[0]],key)).duplicates,1)
 assert.equal((await inspectAudit([...entries,edited],key)).invalid,1)
})
for(const backend of ['Node','Worker'])test(backend+' cannot create an account when the audit attempt fails',async t=>{
 const env={ARTHA_AUDIT_KEY:key}
 let fail=true,api
 if(backend==='Node')api=await local(t,{env,auditSink:async()=>{if(fail)throw Error('unavailable')}})
 else api=setup({...env,AUDIT:{async put(){if(fail)throw Error('unavailable');return {etag:'test'}}}}).api
 await api('register',503,'',person)
 fail=false
 await api('register',200,'',person)
})
for(const backend of ['Node','Worker'])test(backend+' reports uncertain outcome without issuing credentials if the audit result fails after a mutation',async t=>{
 const env={ARTHA_AUDIT_KEY:key}
 let fail=true,api
 const sink=async entry=>{if(fail&&entry.event.phase==='result')throw Error('unavailable')}
 if(backend==='Node')api=await local(t,{env,auditSink:sink})
 else api=setup({...env,AUDIT:{async put(_path,body){await sink(JSON.parse(body));return {etag:'test'}}}}).api
 const uncertain=await api('register',503,'',person)
 assert.equal(uncertain.cookie,undefined);assert.equal(uncertain.code,undefined)
 assert.match(uncertain.error,/may have completed/)
 fail=false
 await api('login',200,'',person)
})
