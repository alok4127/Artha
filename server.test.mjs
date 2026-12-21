import {vault} from './secure.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {service} from './server.mjs'
import {demo,empty} from './ledger.ts'
import {insights} from './insights.ts'

test('Approved Juniper and Linen offline build',()=>{
 const offline=readFileSync('Artha.html','utf8')
 assert.ok(/className:(["'`])masthead\1/.test(offline)&&offline.includes('Give your money a purpose.')&&offline.includes('Financial guide'))
 assert.match(offline,/Dark mode/)
 assert.match(offline,/#203f34/i)
 for(const [file,expected] of Object.entries({
  'style.css':'5006A11E7E12A1FC2366698D9364ECD836914F07644B5FF1FB660567C1804F8D'
 }))assert.equal(createHash('sha256').update(readFileSync(file,'utf8').replace(/\r\n/g,'\n')).digest('hex').toUpperCase(),expected)
})
test('Historical design reference remains unchanged',()=>{
 const reference=readFileSync('design/original.css','utf8')
 assert.equal(createHash('sha256').update(reference).digest('hex'),'a47cf395a6324653d6bdb439c910193530ae95ec6bb4058c9e99bb0128acf9cb')
 assert.match(reference,/--navy:#0B1C30;--blue:#607F9E;--ivory:#FAF7F0/)
 // Compare the entire legacy application on machines that retain the original.
 if(!existsSync('design/original.html'))return
 const original=readFileSync('design/original.html','utf8')
 assert.equal(original.split('<style>')[1].split('</style>')[0].trim(),reference.trim())
 assert.equal(createHash('sha256').update(readFileSync('design/original.html')).digest('hex').toUpperCase(),'BD0151751A8C8E4223340C777EA0D3CDD60DB892F0C44CF6ECF0D863D4DB2E67')
})
test('Forecast requires consecutive data, includes deficits and budget overruns',()=>{
 const b=demo()
 assert.equal(insights(b,'2026-12').average,null)
 b.entries.push({date:'2026-10-01',name:'rent',category:'Rent',amount:-100000})
 b.limits.Rent=800000
 const s=insights(b,'2026-12')
 assert.equal(s.average,800000)
 assert.equal(s.balance,-2075000)
 assert.ok(s.observations.some(s=>s.includes('Rent exceeded')))
 assert.ok(s.observations.some(s=>s.includes('Groceries')))
})
test('Local site and authenticated account lifecycle',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'artha-'))
 let server,origin
 const file=join(dir,'test.sqlite')
 async function start(){
  server=service(file)
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  origin='http://127.0.0.1:'+server.address().port
 }
 async function close(){await new Promise(resolve=>server.close(resolve))}
 t.after(async()=>{if(server?.listening)await close();rmSync(dir,{recursive:true})})
 await start()
 const page=await (await fetch(origin)).text()
 assert.match(page,/Artha/)
 for(const [,url] of page.matchAll(/(?:src|href)="([^"]+)"/g))assert.equal((await fetch(origin+url)).status,200)
 async function request(path,status,cookie='',data,source=origin){
  const res=await fetch(origin+'/api/'+path,{method:data===undefined?'GET':path==='book'?'PUT':'POST',headers:{cookie,origin:source,'content-type':'application/json'},body:JSON.stringify(data)})
  const json=await res.json()
  assert.equal(res.status,status,json.error)
  return {cookie:res.headers.get('set-cookie')?.split(';')[0],json}
 }
 const person={name:'Test A',email:'user-a@example.test',password:'testing a sample account'}
 await request('book',401)
 await request('register',403,'',person,'http://example.test')
 const a=(await request('register',200,'',person)).cookie
 await request('register',409,'',person)
 const first=(await request('book',200,a)).json
 assert.deepEqual(first.book,empty())
 await request('book',400,a,{...first,book:{...demo(),goals:[{}]}})
 const packet=await (await vault(first.id,'synthetic test passphrase')).seal(demo())
 const save={...first,book:packet}
 await request('book',200,a,save)
 await request('book',409,a,save)
 const b=(await request('register',200,'',{...person,email:'b@example.test'})).cookie
 assert.deepEqual((await request('book',200,b)).json.book,empty())
 await request('book',409,b,save)
 await request('logout',200,b,{})
 await request('book',401,b)
 await close()
 const bytes=readFileSync(file)
 assert.equal(bytes.includes('Apartment rent'),false)
 assert.equal(bytes.includes(person.password),false)
 await start()
 await request('book',401,a)
 await request('login',401,'',{...person,password:'a different password'})
 const again=(await request('login',200,'',person)).cookie
 assert.deepEqual((await request('book',200,again)).json.book,packet)
})
