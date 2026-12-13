import {vault} from './secure.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import http from 'node:http'
import {service} from './server.mjs'
import {demo,empty} from './ledger.ts'
import {allocate,recurring} from './insights.ts'
import {encodeBackup,decodeBackup} from './backup.ts'
import {market} from './market.mjs'

async function fixture(t,config){
 const server=service(':memory:',config)
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(r=>server.close(r)))
 const port=server.address().port,origin=config?.origin||'http://127.0.0.1:'+port
 return (path,expected,body,cookie='')=>new Promise((resolve,reject)=>{
  const req=http.request({hostname:'127.0.0.1',port,path:'/api/'+path,method:body?path==='book'?'PUT':'POST':'GET',headers:{host:new URL(origin).host,origin,cookie,'content-type':'application/json'}},res=>{
   let data=''
   res.on('data',chunk=>data+=chunk)
   res.on('end',()=>{
    try{
     assert.equal(res.statusCode,expected)
     const header=res.headers['set-cookie']?.[0]
     resolve({header,cookie:header?.split(';')[0],...JSON.parse(data)})
    }catch(e){reject(e)}
   })
  })
  req.on('error',reject)
  req.end(body&&JSON.stringify(body))
 })
}
const credentials={email:'new@example.test',name:'Test',password:'a temporary test passphrase'}
test('Reset preserves data, rotates the secret and invalidates all previous sessions',async t=>{
 const call=await fixture(t)
 const a=await call('register',200,credentials)
 const b=await call('login',200,credentials)
 const original=await call('book',200,null,a.cookie)
 const packet=await (await vault(original.id,'synthetic test passphrase')).seal(demo())
 await call('book',200,{...original,book:packet},a.cookie)
 assert.deepEqual((await call('book',200,null,b.cookie)).book,packet)
 await call('rotate',401,credentials)
 const fresh=await call('rotate',200,credentials,b.cookie)
 const reset={...credentials,password:'replacement password',code:fresh.code}
 await call('reset',401,{...reset,code:a.code})
 const updated=await call('reset',200,reset)
 assert.notEqual(updated.code,fresh.code)
 await call('book',401,null,a.cookie)
 await call('book',401,null,b.cookie)
 await call('reset',401,reset)
 await call('login',401,credentials)
 const signed=await call('login',200,reset)
 assert.deepEqual((await call('book',200,null,signed.cookie)).book,packet)
})
test('Hosted configuration requires HTTPS, invite and secure cookies',async t=>{
 assert.throws(()=>service(':memory:',{origin:'http://example.test'}))
 assert.throws(()=>service(':memory:',{origin:'https://example.test'}))
 const invite='single deployment test invitation'
 const call=await fixture(t,{origin:'https://example.test',invite})
 assert.equal((await call('config',200)).hosted,true)
 await call('register',403,credentials)
 const res=await call('register',200,{...credentials,invite})
 assert.match(res.header,/HttpOnly; SameSite=Strict;.*Secure/)
 await call('book',200,null,res.cookie)
})
test('Validation and request frequency limits',async t=>{
 const call=await fixture(t)
 await call('market?q=a',400)
 await call('market?code=invalid',400)
 for(let i=0;i<12;i++)await call('register',400,{})
 for(let i=0;i<12;i++)await call('login',401,credentials)
 await call('login',429,credentials)
})
test('NAV provider contract and unavailable service',async()=>{
 const path=new URL('http://local/api/market?code=123456')
 const data={meta:{scheme_name:'Example',scheme_code:123456},data:[{date:'01-12-2025',nav:'15.6070'}]}
 const result=await market(path,async url=>{
  assert.equal(url,'https://api.mfapi.in/mf/123456/latest')
  return Response.json(data)
 })
 assert.equal(result.date,'2025-12-01')
 assert.equal(result.nav,15.607)
 path.search='?code=123457'
 await assert.rejects(market(path,async()=>Response.json(data)),{status:503})
 await assert.rejects(market(path,async()=>{throw Error()}),{status:503})
 path.search='?q=Test'
 assert.equal((await market(path,async()=>Response.json([{schemeName:'A',schemeCode:123456},null]))).schemes.length,1)
})
test('Deadline allocation never spends reserve or counts a completed goal twice',()=>{
 const b=demo()
 b.goals.reverse()
 b.goals.push({...b.goals[0],saved:200000000})
 const {free,schedule}=allocate(b,'2026-12',1300000,500000)
 assert.equal(free,0)
 assert.equal(schedule.length,2)
 assert.equal(schedule[0].name,'Emergency fund')
 assert.equal(schedule[0].gap,800000)
 assert.equal(schedule[1].allocated,0)
 assert.equal(allocate(empty(),'2026-12',100,200).free,0)
})
test('Recurring items exclude missing months and income',()=>{
 const b=empty()
 for(const month of ['10','11','12']){
  b.entries.push({name:'Metro',category:'Transport',amount:-15000,date:'2026-'+month+'-02'})
  b.entries.push({name:'Salary',category:'Income',amount:200000,date:'2026-'+month+'-01'})
 }
 assert.deepEqual(recurring(b,'2026-12'),[{name:'metro',average:15000}])
 assert.deepEqual(recurring(b,'2027-01'),[])
})
test('Backup round trip, password failure and corrupted file',async()=>{
 const book=demo(),pass='separate backup test password'
 const file=await encodeBackup(book,pass)
 assert.deepEqual(await decodeBackup(file,pass),book)
 await assert.rejects(decodeBackup(file,pass+'x'))
 await assert.rejects(decodeBackup(file.slice(0,-1),pass))
 assert.ok(!(await file.text()).includes('Apartment rent'))
})
test('Provider format observed in a published scheme response',async()=>{
 const url=new URL('https://example.test/api/market?code=125497')
 const quote=await market(url,async()=>Response.json({
  meta:{scheme_code:125497,scheme_name:'SBI SMALL CAP FUND - Direct Plan - Growth'},
  data:[{date:'10-12-2026',nav:'212.79980'}],status:'SUCCESS'
 }))
 assert.equal(quote.date,'2026-12-10')
 assert.equal(quote.nav,212.7998)
})

import {factorContract,accessContract,rotationContract,passwordContract,deviceContract} from './hosted/security-contract.mjs'
for(const contract of [factorContract,accessContract,rotationContract,passwordContract,deviceContract])test('release.test.mjs '+contract.name,async t=>{const run=await fixture(t);await contract(run)})

import {setup} from './hosted/fixture.mjs'
import {parseCSV} from './ledger.ts'
import {sampleStatement} from './sampleStatement.ts'
for(const target of ['local','packaged worker'])test(target+' encrypted statement survives password rotation and stale sessions expire',async t=>{
 const {api,db}=setup()
 const call=target==='local'?await fixture(t):(path,status,data,cookie)=>api(path,status,cookie,data??undefined)
 const credentials={name:'Sample',email:'sample-rotation@example.test',password:'synthetic temporary credential'}
 const {cookie}=await call('register',200,credentials)
 const {id}=await call('book',200,null,cookie)
 const records={...empty(),entries:parseCSV(sampleStatement)}
 assert.equal(records.entries.length,29)
 const phrase='separate synthetic vault secret'
 const book=await (await vault(id,phrase)).seal(records)
 assert.equal(book.format,'artha-v2')
 await call('book',200,{id,version:0,book},cookie)
 const next='another temporary test credential'
 await call('security',200,{action:'password',id,password:credentials.password,next},cookie)
 await call('book',401,null,cookie)
 const session=await call('login',200,{...credentials,password:next})
 const saved=await call('book',200,null,session.cookie)
 assert.deepEqual(await (await vault(saved.id,phrase,saved.book.salt)).open(saved.book),records)
 if(target!=='local'){
  const stored=JSON.stringify([...db.values()])
  // Worker seals the entire account, including the client ciphertext.
  const outer=[...db.values()].map(row=>JSON.parse(row.body).vault).filter(Boolean)
  assert.equal(outer.length,1)
  assert.match(outer[0].iv,/^[0-9a-f]{24}$/)
  assert.ok(outer[0].data.length>book.data.length)
  assert.ok(!stored.includes(book.data))
  assert.deepEqual(saved.book,book)
  for(const secret of [records.entries[0].name,credentials.password,next,phrase])assert.ok(!stored.includes(secret))
 }
})

import {writeFileSync,unlinkSync} from 'node:fs'
test('local server picks up rebuilt bundles without a restart',async t=>{
 const server=service(':memory:')
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const file='/assets/index-'+crypto.randomUUID()+'.js'
 writeFileSync('dist'+file,'/* synthetic bundle */',{flag:'wx'})
 t.after(()=>unlinkSync('dist'+file))
 const res=await fetch('http://127.0.0.1:'+server.address().port+file)
 assert.equal(res.status,200)
 assert.equal(await res.text(),'/* synthetic bundle */')
})
