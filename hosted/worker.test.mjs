import test from 'node:test'
import assert from 'node:assert/strict'
import app from './dist/server/index.js'
const base='https://artha.example.test'
import {setup} from './fixture.mjs'
test('Hosted interface serves both assets and branded title',async()=>{
 const page=await app.fetch(new Request(base),{})
 const html=await page.text()
 assert.ok(html.includes('Give your money a purpose.'))
 const links=[...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
 assert.equal(links.length,2)
 for(const [,path] of links){
  const asset=await app.fetch(new Request(base+path),{})
  const text=await asset.text()
  assert.ok(text.includes(path.endsWith('js')?'Give your money a purpose.':'.masthead'))
 }
})
test('Worker handles two sessions, stale edits, recovery and logout',async()=>{
 const {db,api}=setup()
 const account={name:'Test User',email:'person@example.test',password:'test placeholder password'}
 await api('stock?symbol=TCS',401)
 await api('book',401)
 await api('register',403,'',account,'https://other.example.test')
 const a=await api('register',200,'',account)
 const b=await api('login',200,'',account)
 await api('stock?symbol=TCS',503,a.cookie)
 const start=await api('book',200,a.cookie)
 const entry={name:'Example store',amount:-11000,date:'2026-12-01',category:'Groceries'}
 await api('book',400,a.cookie,{id:start.id,version:0,book:{...start.book,entries:[entry]}})
 const change={id:start.id,version:0,book:{format:'artha-v1',salt:'A'.repeat(22)+'==',iv:'B'.repeat(16),data:'C'.repeat(128)}}
 const parallel=await Promise.allSettled([api('book',200,a.cookie,change),api('book',200,b.cookie,change)])
 assert.equal(parallel.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(parallel.find(x=>x.status==='rejected').reason.actual,409)
 const next=await api('book',200,b.cookie)
 assert.deepEqual(next.book,change.book)
 await api('book',409,b.cookie,change)
 const stored=[...db.values()][0].body
 for(const term of [account.name,account.email,account.password,a.code,entry.name])assert.ok(!stored.includes(term))
 const replacement=await api('rotate',200,a.cookie,account)
 const details={...account,password:'another long test password',code:replacement.code}
 await api('reset',401,'',{...details,code:a.code})
 const c=await api('reset',200,'',details)
 await api('book',401,a.cookie)
 await api('book',401,b.cookie)
 await api('reset',401,'',details)
 assert.deepEqual((await api('book',200,c.cookie)).book,change.book)
 await api('logout',200,c.cookie,{})
 await api('book',401,c.cookie)
})

import {factorContract,accessContract,rotationContract,passwordContract,deviceContract} from './security-contract.mjs'
for(const contract of [factorContract,accessContract,rotationContract,passwordContract,deviceContract])test('hosted/worker.test.mjs '+contract.name,async t=>{const {api}=setup();const run=(path,status,data,cookie)=>api(path,status,cookie,data??undefined);await contract(run)})

test('Sessions expire at the server even with background reads',async()=>{
 const {db,api}=setup()
 const user=await api('register',200,'',{name:'Session',email:'expiry@example.test',password:'temporary credential'})
 const obj=[...db.values()][0],record=JSON.parse(obj.body)
 const until=record.sessions[0].idle
 await api('book',200,user.cookie)
 assert.equal(JSON.parse(obj.body).sessions[0].idle,until)
 record.sessions[0].idle=Date.now()-1
 obj.body=JSON.stringify(record)
 await api('book',401,user.cookie)
 await api('touch',401,user.cookie,{})
})
test('Conditional updates allow only one concurrent use of an MFA recovery code',async()=>{
 const {api}=setup()
 const person={email:'race@example.test',password:'temporary credential',name:'Concurrent'}
 const a=await api('register',200,'',person)
 const {id}=await api('book',200,a.cookie)
 const request={id,password:person.password}
 const {seed}=await api('security',200,a.cookie,{...request,action:'setup'})
 const {authenticatorCode}=await import('./worker/security.mjs')
 const otp=await authenticatorCode(seed,Math.floor(Date.now()/30000))
 const {codes}=await api('security',200,a.cookie,{...request,action:'enable',otp})
 const results=await Promise.allSettled([1,2].map(()=>api('login',200,'',{...person,otp:codes[0]})))
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1)
 assert.ok([403,409].includes(results.find(x=>x.status==='rejected').reason.actual))
})

test('Worker storage health uses a verified conditional write and exposes only readiness',async()=>{
 const {db,api}=setup()
 assert.deepEqual(await api('health',200),{ready:true,cookie:undefined,cookies:[]})
 assert.ok(db.has('health/readiness-v1'))
 const response=await app.fetch(new Request(base+'/api/health'),{BUCKET:{get:async()=>null,put:async()=>{throw Error('storage unavailable')}}})
 assert.equal(response.status,503);assert.deepEqual(await response.json(),{ready:false})
})

test('Worker returns separate secure browser cookie and detects a new browser',async()=>{
 const {api}=setup()
 const person={name:'Synthetic device',email:'worker-browser-review@example.test',password:'synthetic device test password'}
 const first=await api('register',200,'',person)
 const known=await api('login',200,first.cookies.join('; '),person)
 assert.equal((await api('security',200,known.cookie)).events.some(e=>e.action.startsWith('Unfamiliar')),false)
 const fresh=await api('login',200,'',person)
 assert.equal((await api('security',200,fresh.cookie)).events.some(e=>e.action==='Unfamiliar browser or device'),true)
 assert.match(first.cookies[1],/^__Host-artha-device=[a-f0-9]{64}$/)
})
