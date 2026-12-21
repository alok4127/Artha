import test from 'node:test'
import assert from 'node:assert/strict'
import {parseOffline,checkRevision,commitOffline} from './offline.ts'
import {requestAccount,saveAccount} from './account-request.ts'
import {rekeyDigest,rekeyGrant,requireRekey} from './write-auth.mjs'
import {encodeBackup} from './backup.ts'
import {demo,empty} from './ledger.ts'
import {vault} from './secure.ts'

const v=await vault('offline','independent synthetic passphrase')
const packet=await v.seal(demo())
const change={id:42,version:7,book:packet}
const encoded=JSON.stringify(packet)
const fakeStore=(value=null)=>({getItem:()=>value,setItem:(_,next)=>{value=next}})
const unlocked=()=>true

test('Offline storage distinguishes a new vault, a legacy ledger and damaged records',()=>{
 assert.deepEqual(parseOffline(null),empty())
 assert.deepEqual(parseOffline(JSON.stringify(demo())),demo())
 assert.deepEqual(parseOffline(encoded),packet)
 for(const raw of ['','null','{}','[]','wrong','{"format":"artha-v2"}','false','42'])assert.throws(()=>parseOffline(raw),/cannot be read/)
})

test('Two queued offline edits cannot overwrite each other',async()=>{
 const store=fakeStore(encoded),next=await v.seal(empty())
 let queue=Promise.resolve()
 const locks={request:(_,callback)=>queue=queue.then(callback)}
 const wins=commitOffline(encoded,next,unlocked,store,locks)
 const stale=commitOffline(encoded,packet,unlocked,store,locks)
 assert.equal(await wins,JSON.stringify(next))
 await assert.rejects(stale,/changed elsewhere/)
 assert.deepEqual(await v.open(JSON.parse(store.getItem())),empty())
 assert.throws(()=>checkRevision(store,null),/changed elsewhere/)
})
test('Offline saves stop on session loss, removal or quota failure',async()=>{
 const store=fakeStore(encoded)
 await assert.rejects(commitOffline(encoded,packet,()=>false,store,null),/locked/)
 await assert.rejects(commitOffline(encoded,packet,unlocked,fakeStore(),null),/changed elsewhere/)
 store.setItem=()=>{throw Error('quota')}
 await assert.rejects(commitOffline(encoded,packet,unlocked,store,null),/storage and permissions/)
 assert.equal(store.getItem(),encoded)
})

test('A lost acknowledgement is reconciled with one read and no repeated write',async t=>{
 const calls=[]
 t.mock.method(globalThis,'fetch',async(_,opts)=>{
  calls.push(opts.method||'GET')
  if(opts.method)throw Error('Interrupted')
  return Response.json({...change,version:8})
 })
 assert.deepEqual(await saveAccount(change,new AbortController().signal),{version:8})
 assert.deepEqual(calls,['PUT','GET'])
})
test('An unrelated account, version or ciphertext cannot confirm an interrupted save',async t=>{
 let actual
 t.mock.method(globalThis,'fetch',async(_,opts)=>opts.method?Response.json({}):Response.json(actual))
 for(const override of [{id:25},{version:7},{version:9},{book:await v.seal(demo())}]){
  actual={...change,version:8,...override}
  await assert.rejects(saveAccount(change,new AbortController().signal),/confirm the save/)
 }
})
test('A timed-out mutation reports an uncertain outcome and explicit rejection is preserved',async t=>{
 const time=new AbortController()
 t.mock.method(AbortSignal,'timeout',ms=>{assert.equal(ms,30000);return time.signal})
 t.mock.method(globalThis,'fetch',async(_,opts)=>{
  if(opts.method==='POST')return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error())))
  return Response.json({error:'Session expired'},{status:401})
 })
 await assert.rejects(requestAccount('profile'),{status:401})
 const pending=requestAccount('security',{action:'export'})
 time.abort()
 await assert.rejects(pending,/timed out.*may have completed/)
})
test('Ending a session cancels an in-flight change without a readback',async t=>{
 const controller=new AbortController()
 const calls=t.mock.method(globalThis,'fetch',(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error()))))
 const pending=saveAccount(change,controller.signal)
 controller.abort()
 await assert.rejects(pending,/Session ended/)
 assert.equal(calls.mock.callCount(),1)
})
test('Strict vault changes require a current session grant for the exact account, version and packet',async()=>{
 const rekeyDigestValue=await rekeyDigest(change.id,change.version,packet)
 const session={rekey:rekeyGrant({rekeyDigest:rekeyDigestValue},7,true)}
 await requireRekey(session,change,true)
 for(const override of [{id:43},{version:8},{book:await v.seal(demo())}]){
  await assert.rejects(requireRekey(session,{...change,...override},true),{status:403})
 }
 session.rekey.until=Date.now()-1
 await assert.rejects(requireRekey(session,change,true),{status:403})
 assert.throws(()=>rekeyGrant({},7,true),{status:400})
})
test('Backups reject invalid and oversize ledgers before offering a download',async()=>{
 await assert.rejects(encodeBackup({...empty(),limits:{Other:-1}},'synthetic password'),/Check the ledger/)
 const entries=Array(11500).fill({...demo().entries[0],name:'a'.repeat(512)})
 await assert.rejects(encodeBackup({...empty(),entries},'synthetic password'),/restore limit/)
})
