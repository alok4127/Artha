import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {service} from './server.mjs'
import {setup} from './hosted/fixture.mjs'
import {localChallenges,workerChallenges,options,verifyPasskey,registerPasskey} from './passkeys.mjs'
import {auditOperation,auditConfig} from './audit.mjs'
import {inspectAudit} from './audit-check.mjs'
import {randomBytes} from 'node:crypto'
import {actionFor,newSession} from './security.mjs'

const origin='https://artha.example.test',account='synthetic@example.test'
test('Passkey options use fresh, distinct challenges, opaque handles and required verification',async()=>{
 const {pending,publicOptions:{creation,request}}=await options(origin,account,'session')
 assert.equal(creation.rp.id,'artha.example.test')
 assert.equal(creation.authenticatorSelection.userVerification,'required')
 assert.equal(creation.authenticatorSelection.residentKey,'required')
 assert.equal(request.userVerification,'required')
 assert.equal(request.rpId,creation.rp.id)
 assert.notEqual(creation.user.id,account)
 assert.notEqual(creation.challenge,request.challenge)
 const login=await options(origin,account)
 assert.notEqual(login.pending.challenge,pending.challenge)
 assert.ok(!JSON.stringify(login.publicOptions).includes(account))
 assert.equal(login.publicOptions.request.allowCredentials?.length||0,0)
 await assert.rejects(options('http://other.example.test',account),{status:401})
 await assert.rejects(options('http://127.0.0.1:5199',account),{status:401})
})
for(const name of ['Node','Worker']){
 test(name+' consumes challenges once under concurrent submission and rejects replaced challenges',async()=>{
  const store=name==='Node'?localChallenges():workerChallenges(setup().env.BUCKET)
  const {pending}=await options(origin,account)
  const next=(await options(origin,account)).pending
  await store.put('login/synthetic',pending)
  await store.put('login/synthetic',next)
  const results=await Promise.allSettled([store.take('login/synthetic'),store.take('login/synthetic')])
  const accepted=results.filter(r=>r.status==='fulfilled'&&r.value)
  assert.equal(accepted.length,1)
  assert.equal(accepted[0].value.challenge,next.challenge)
  assert.ok(!await store.take('login/synthetic'))
 })
 test(name+' refuses signed-out enrollment and returns generic login options without account data',async t=>{
  let api
  if(name==='Node'){
   const server=service(':memory:',{env:{}})
   server.listen(0,'127.0.0.1')
   await once(server,'listening')
   t.after(()=>new Promise(resolve=>server.close(resolve)))
   const base='http://localhost:'+server.address().port
   api=async(path,status,cookie,data)=>{
    const response=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',origin:base},body:JSON.stringify(data)})
    assert.equal(response.status,status)
    assert.equal(response.headers.has('set-cookie'),false)
    return response.json()
   }
  }else api=setup().api
  await api('passkey-options',401,'',{action:'enroll'})
  const info=await api('passkey-options',200,'',{email:account})
  assert.equal(info.request.userVerification,'required')
  assert.ok(!info.creation&&!info.request.allowCredentials?.length)
  const denial=await api('passkey-login',401,'',{email:account})
  assert.match(denial.error,/Passkey verification failed/)
 })
}
test('Expired, different-origin, cross-account and wrong-session challenges fail before credential processing',async()=>{
 const {pending}=await options(origin,account,'session')
 const unreadable={get registration(){assert.fail('unexpected credential read')}}
 // Verify the boundary independently of malformed credential handling.
 let read=false
 const payload={get registration(){read=true;return unreadable}}
 for(const changed of [{until:0},{account:'other'},{origin:'https://other.example.test'},{session:'other'}]){
  await assert.rejects(registerPasskey({...pending,...changed},origin,account,'session',payload),{status:401})
 }
 assert.equal(read,false)
 const login=(await options(origin,account,undefined,'bound')).pending
 await assert.rejects(verifyPasskey(login,origin,account,{writeKey:'different',get assertion(){read=true}}, {origin}),{status:401})
 assert.equal(read,false)
})
test('Passkey management requires configured factors and invalidates other sessions',async()=>{
 const session=newSession('Test'),state={seed:'A'.repeat(32),spares:[],signInKey:'test'}
 await assert.rejects(actionFor(state,session,{action:'passkey-remove'},account,{}),{status:403})
 assert.equal(state.signInKey,'test')
 const standard={signInKey:'test'}
 await assert.rejects(actionFor(standard,session,{action:'passkey-add'},account,{}),{status:409})
 assert.equal((await actionFor(standard,session,{action:'passkey-remove'},account,{})).others,true)
 assert.equal(standard.signInKey,undefined)
 const passwordChange={signInKey:'test'}
 await actionFor(passwordChange,session,{action:'password',next:'different synthetic password'},account,{})
 assert.equal(passwordChange.signInKey,undefined)
})
test('Audit logs only fixed passkey labels and counts failed sign-ins',async()=>{
 const key=randomBytes(32).toString('hex'),rows=[]
 const audit=auditConfig({ARTHA_AUDIT_KEY:key},entry=>rows.push(entry))
 const finish=await audit.begin(auditOperation('/api/passkey-login','POST'),account)
 await finish(401)
 assert.equal(JSON.stringify(rows).includes(account),false)
 assert.equal((await inspectAudit(rows,key)).failedAuthenticationLastHour,1)
 assert.equal(auditOperation('/api/passkey-login','POST'),'passkey.login')
 assert.equal(auditOperation('/api/passkey-options','POST'),'passkey.options')
 assert.equal(auditOperation('/api/security','POST','passkey-add'),'security.passkey-add')
 assert.equal(auditOperation('/api/security','POST','passkey-remove'),'security.passkey-remove')
 assert.equal(auditOperation('/api/security','POST','passkey-add-extra'),'security.unknown')
})
