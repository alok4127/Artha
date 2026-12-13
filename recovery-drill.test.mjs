import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,rmdirSync,writeFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {service} from './server.mjs'
import {snapshotFile,restoreFile,decryptSnapshot} from './ops-backup.mjs'
import {vault} from './secure.ts'
import {demo,totals} from './ledger.ts'

test('Encrypted offline SQLite disaster-recovery drill restores a synthetic ledger, rejects stale sessions and retains deletion state at snapshot time',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'artha-recovery-drill-'))
 const source=join(dir,'source.sqlite'),snapshot=join(dir,'backup.arthadb'),recovered=join(dir,'restored.sqlite'),bad=join(dir,'tampered.arthadb'),failed=join(dir,'failed.sqlite')
 const key=randomBytes(32).toString('hex')
 const person={name:'Synthetic recovery test',email:'recovery-drill@example.test',password:'unique synthetic recovery password'}
 const removed={...person,email:'deleted-synthetic@example.test'}
 const book=demo(),phrase='different synthetic vault phrase'
 let server,origin
 async function start(file){server=service(file,{env:{}});server.listen(0,'127.0.0.1');await once(server,'listening');origin='http://127.0.0.1:'+server.address().port}
 async function stop(){if(server?.listening)await new Promise(resolve=>server.close(resolve))}
 t.after(async()=>{await stop();for(const file of [source,snapshot,recovered,bad,failed]){for(const suffix of ['','-wal','-shm','-journal'])rmSync(file+suffix,{force:true})}rmdirSync(dir)})
 const api=async(path,status,cookie='',data)=>{
  const response=await fetch(origin+'/api/'+path,{method:data?path==='book'?'PUT':'POST':'GET',headers:{origin,cookie,'Content-Type':'application/json'},body:JSON.stringify(data)})
  const result=await response.json();assert.equal(response.status,status,result.error)
  return {...result,cookie:response.headers.get('set-cookie')?.split(';')[0]}
 }
 await start(source)
 const a=await api('register',200,'',person),stale=await api('login',200,'',person)
 const initial=await api('book',200,a.cookie)
 const v=await vault(initial.id,phrase),packet=await v.seal(book)
 await api('book',200,a.cookie,{id:initial.id,version:initial.version,book:packet})
 const b=await api('register',200,'',removed),profile=await api('profile',200,b.cookie)
 await api('security',200,b.cookie,{id:profile.id,password:removed.password,action:'delete',confirm:'DELETE'})
 await api('security',200,a.cookie,{id:initial.id,password:person.password,action:'others'})
 await api('book',401,stale.cookie)
 await stop()
 snapshotFile(source,snapshot,key)
 const encrypted=readFileSync(snapshot)
 for(const value of [person.name,person.email,person.password,phrase,book.entries[0].name])assert.equal(encrypted.includes(Buffer.from(value)),false)
 assert.throws(()=>decryptSnapshot(encrypted,randomBytes(32).toString('hex')),/authentication/)
 const tampered=Buffer.from(encrypted);tampered[Math.floor(tampered.length/2)]^=1;writeFileSync(bad,tampered)
 assert.throws(()=>restoreFile(bad,failed,key),/authentication/);assert.equal(existsSync(failed),false)
 restoreFile(snapshot,recovered,key)
 assert.throws(()=>restoreFile(snapshot,recovered,key),/new destination/)
 assert.throws(()=>snapshotFile(source,snapshot,key),/new destination/)
 await start(recovered)
 await api('book',401,a.cookie);await api('book',401,stale.cookie)
 await api('login',401,'',removed)
 const fresh=await api('login',200,'',person)
 const restored=await api('book',200,fresh.cookie)
 const restoredBook=await v.open(restored.book)
 assert.deepEqual(restoredBook,book)
 assert.deepEqual(totals(restoredBook.entries),totals(book.entries))
})
