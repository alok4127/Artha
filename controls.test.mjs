import assert from 'node:assert/strict'
import test from 'node:test'
import {authenticatorCode,newSession,liveSession,actionFor} from './security.mjs'
import {parseCSV} from './ledger.ts'
test('RFC 6238 counter one, truncated to six digits',async()=>{
 assert.equal(await authenticatorCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',1),'287082')
})
test('Both idle and absolute deadlines are enforced and old sessions are rejected',()=>{
 const s=newSession('Testing')
 assert.ok(liveSession(s))
 assert.ok(!liveSession({...s,idle:Date.now()-1}))
 assert.ok(!liveSession({...s,expires:Date.now()-1}))
 assert.ok(!liveSession({expires:Date.now()+60000}))
})
test('Verification mail uses a fixed provider, expires and cannot be reused',async()=>{
 const session=newSession('Testing'),address='test@example.test',env={ARTHA_MAIL_FROM:'test@example.test',ARTHA_MAIL_KEY:'dummy'}
 let verification
 const state={}
 const deliver=async(url,options)=>{
  assert.equal(url,'https://api.resend.com/emails')
  assert.equal(options.redirect,'error')
  const mail=JSON.parse(options.body)
  assert.deepEqual(mail.to,[address])
  verification=mail.text.match(/[0-9a-f]{16}/)[0]
  return Response.json({id:'dummy'})
 }
 await assert.rejects(actionFor(state,session,{action:'email'},address,{},deliver),{status:503})
 await actionFor(state,session,{action:'email'},address,env,deliver)
 assert.ok(!JSON.stringify(state).includes(verification))
 const verify={action:'verify',verification}
 await assert.rejects(actionFor({...state,mail:{...state.mail,sent:0}},session,verify,address,env),{status:403})
 await actionFor(state,session,verify,address,env)
 assert.equal(state.verified,true)
 await assert.rejects(actionFor(state,session,verify,address,env),{status:403})
})
test('Import rejects invalid structure and formula-like labels without blocking signed amounts',()=>{
 const header='Date,Name,Amount\n2026-12-01,'
 for(const label of ['=1+2','@label','＋test','-label','a"b','a\0b','a'.repeat(513),'"x"y','a\u202eb'])assert.throws(()=>parseCSV(header+label+',-1'))
 for(const h of ['Date,Description,Name,Amount','Date,Name,Amount,Debit,Credit','Date,Name,Amount,Amount'])assert.throws(()=>parseCSV(h+'\n2026-12-01,test,1,2'))
 assert.equal(parseCSV(header+'Cafe,-10.05')[0].amount,-1005)
})
test('Import rejects concealed spreadsheet formulas in descriptions and categories',()=>{
 const header='Date,Name,Amount,Category\n2026-12-01,'
 for(const label of ['\u200b=1+2','\ufeff@label','\u2060+label','\uff1dformula','\u00a0\u200b-test']){
  assert.throws(()=>parseCSV(header+label+',-10,Dining'))
  assert.throws(()=>parseCSV(header+'Cafe,-10,'+label))
 }
 assert.equal(parseCSV(header+'Cafe,-10.05,Dining')[0].amount,-1005)
})

test('Repeated backup exports without a second factor are throttled',async()=>{
 const state={},session=newSession('Test')
 for(let i=0;i<3;i++)await actionFor(state,session,{action:'export'},'test@example.test',{})
 await assert.rejects(actionFor(state,session,{action:'export'},'test@example.test',{}),{status:429})
})
