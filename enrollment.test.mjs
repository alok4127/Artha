import assert from 'node:assert/strict'
import test from 'node:test'
import http from 'node:http'
import {once} from 'node:events'
import {service} from './server.mjs'
import {setup} from './hosted/fixture.mjs'
import {authenticatorCode,strictProtection} from './security.mjs'
import {vault} from './secure.ts'
import {demo} from './ledger.ts'
import {createWriteKey,writeSignature,rekeyDigest} from './write-auth.mjs'

const env={ARTHA_SECURITY_MODE:'staging',ARTHA_MAIL_KEY:'synthetic-key',ARTHA_MAIL_FROM:'test@example.test'}
test('Strict settings fail closed if mistyped or email is not configured',()=>{
 assert.throws(()=>strictProtection({ARTHA_SECURITY_MODE:'production'}),{status:503})
 assert.throws(()=>strictProtection({ARTHA_SECURITY_MODE:'prod'}),{status:503})
 assert.equal(strictProtection({}),false)
 assert.equal(strictProtection(env),true)
 assert.throws(()=>service(':memory:',{env:{...env,ARTHA_SECURITY_MODE:'production'}}),/HTTPS origin/)
})
for(const backend of ['Node','Worker'])test(backend+' blocks repeated failed account authentication without blocking an unrelated account',async t=>{
 const call=backend==='Node'?await local(t,async()=>{throw Error('mail must not be called')}):setup(env).api
 const person={name:'Synthetic test',email:'throttle@example.test',password:'a strong synthetic password'}
 const other={...person,email:'unrelated-throttle@example.test'}
 await call('register',200,'',person)
 await call('register',200,'',other)
 for(let i=0;i<6;i++)await call('login',401,'',{...person,password:'wrong synthetic password'})
 await call('login',429,'',person)
 await call('login',200,'',other)
})

async function local(t,deliver){
 const server=service(':memory:',{env,deliver})
 server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const port=server.address().port,origin='http://127.0.0.1:'+port
 return (path,status,cookie='',data)=>new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:'/api/'+path,method:data===undefined?'GET':path==='book'?'PUT':'POST',headers:{origin,cookie,'Content-Type':'application/json'}},res=>{
   let raw='';res.on('data',c=>raw+=c);res.on('end',()=>{
    try{const result=JSON.parse(raw);assert.equal(res.statusCode,status,result.error);resolve({...result,cookie:res.headers['set-cookie']?.[0]?.split(';')[0]})}catch(e){reject(e)}
   })
  });req.on('error',reject);req.end(data===undefined?undefined:JSON.stringify(data))
 })
}
for(const backend of ['Node','Worker'])test(backend+' strict enrollment blocks records until verified email and MFA, and prohibits factor downgrade',async t=>{
 let code
 const delivery=async (url,options)=>{
  assert.equal(url,'https://api.resend.com/emails')
  const sent=JSON.parse(options.body)
  assert.deepEqual(sent.to,['enrollment@example.test'])
  code=sent.text.match(/[0-9a-f]{16}/)[0]
  return Response.json({id:'synthetic'})
 }
 let call
 if(backend==='Node')call=await local(t,delivery)
 else{const original=globalThis.fetch;globalThis.fetch=delivery;t.after(()=>{globalThis.fetch=original});call=setup(env).api}
 const writer=await createWriteKey()
 assert.equal(writer.privateKey.extractable,false)
 const person={name:'Synthetic user',email:'enrollment@example.test',password:'synthetic long password',writeKey:writer.publicKey}
 await call('register',400,'',{...person,password:'1234'})
 const {cookie}=await call('register',200,'',person)
 assert.equal((await call('session',200)).authenticated,false)
 assert.equal((await call('session',200,cookie)).authenticated,true)
 await call('profile',401)
 const profile=await call('profile',200,cookie)
 assert.equal(profile.protectionRequired,true);assert.equal('book' in profile,false)
 const {id,version}=profile
 const packet=await (await vault(id,'strong independent test phrase')).seal(demo())
 const action=(name,status,extras={})=>call('security',status,cookie,{id,password:person.password,action:name,...extras})
 await call('book',403,cookie)
 await call('book',403,cookie,{id,version,book:packet})
 await action('setup',403)
 await action('export',403)
 await action('email',200)
 assert.ok(code)
 await action('verify',200,{verification:code})
 assert.equal((await call('profile',200,cookie)).protectionRequired,true)
 await call('book',403,cookie)
 const {seed}=await action('setup',200)
 const otp=await authenticatorCode(seed,Math.floor(Date.now()/30000))
 const {codes}=await action('enable',200,{otp})
 assert.equal(codes.length,6)
 assert.equal((await call('profile',200,cookie)).protectionRequired,false)
 await call('book',403,cookie,{id,version,book:packet})
 const proof={id,version,book:packet,signature:await writeSignature(writer.privateKey,id,version,packet)}
 await call('book',200,cookie,proof)
 assert.deepEqual((await call('book',200,cookie)).book,packet)
 await call('book',409,cookie,proof)
 // Reusing the same proof with a fresh API version or changing the ciphertext must fail.
 await call('book',403,cookie,{...proof,version:version+1})
 const freshProof={...proof,version:version+1,signature:await writeSignature(writer.privateKey,id,version+1,packet)}
 await call('book',403,cookie,{...freshProof,book:{...packet,data:(packet.data[0]==='A'?'B':'A')+packet.data.slice(1)}})
 const wrongWriter=await createWriteKey()
 await call('book',403,cookie,{...freshProof,signature:await writeSignature(wrongWriter.privateKey,id,version+1,packet)})
 assert.deepEqual((await call('book',200,cookie)).book,packet)
 await action('disable',403,{otp:codes[0]})
 await call('login',403,'',person)
 const other=await call('login',200,'',{...person,writeKey:wrongWriter.publicKey,otp:codes[0]})
 await call('book',403,other.cookie,freshProof)
 const replacement=await action('setup',200,{otp:codes[1]})
 const fresh=await authenticatorCode(replacement.seed,Math.floor(Date.now()/30000))
 const next=await action('enable',200,{otp:fresh})
 assert.equal(next.codes.length,6)
 await call('book',401,other.cookie)
 assert.equal((await call('security',200,cookie)).mfa,true)
 // Advance the fixture beyond the sign-in throttle window, within the same idle session.
 const now=Date.now
 t.mock.method(Date,'now',()=>now()+61000)
 const nextVault=await vault(id,'another synthetic vault phrase')
 const approved=await nextVault.seal(demo()),substitute=await nextVault.seal(demo())
 const revision=version+1
 const signed=async book=>({id,version:revision,book,signature:await writeSignature(writer.privateKey,id,revision,book)})
 await action('rekey',400,{otp:next.codes[0]})
 await action('rekey',200,{otp:next.codes[0],rekeyDigest:await rekeyDigest(id,revision,approved)})
 await call('book',403,cookie,await signed(substitute))
 await call('book',200,cookie,await signed(approved))
 assert.deepEqual((await call('book',200,cookie)).book,approved)
})
