import test from 'node:test'
import assert from 'node:assert/strict'
import {fixed,positions,valuation} from './positions.mjs'
import {goldReference} from './gold.ts'
import {encodeBackup,decodeBackup} from './backup.ts'
import {vault} from './secure.ts'
import {empty} from './ledger.ts'
const entry=(fields={})=>({id:crypto.randomUUID(),kind:'stock',code:'TCS',name:'Sample',date:'2026-01-01',qty:3000000,total:10000,side:'buy',...fields})
test('Average cost partial sales retain every paise through a full exit',()=>{
 const trades=[entry(),entry({side:'sell',qty:1000000,total:4000})]
 const [p]=positions(trades)
 assert.equal(p.cost,6667)
 assert.equal(p.realised,667)
 assert.equal(p.qty,2000000)
 const [exit]=positions([...trades,entry({side:'sell',qty:2000000,total:6000})])
 assert.equal(exit.realised,0)
 assert.equal(exit.cost,0)
 assert.equal(exit.qty,0)
})
test('Backdated oversales, duplicate identifiers and fractional shares fail',()=>{
 const t=entry()
 for(const entries of [[t,t],[entry({qty:100})],[entry({side:'sell'})],[t,entry({side:'sell',date:'2025-12-31'})],[entry({date:'2025-02-29'})],[entry({total:0})],[entry({code:'unknown'})]])assert.throws(()=>positions(entries))
})
test('Gold, gold ETF and fund holdings use different units and require a dated valuation',()=>{
 const lots=[entry({kind:'gold',code:'916',qty:fixed('1.25',6)}),entry({kind:'fund',code:'125497',qty:fixed('2.125',6)}),entry({code:'GOLDBEES'})]
 const [g,m,s]=positions(lots,[{key:'fund/125497',date:'2026-01-02',source:'MFapi',price:fixed('212.7998',6)},{key:'gold/916',date:'2025-12-31',source:'Manual',price:fixed('6000',6)}])
 assert.equal(g.value,undefined)
 assert.equal(m.value,45220)
 assert.equal(s.value,undefined)
 assert.equal(valuation(g.qty,fixed('6000',6)),750000)
 for(const v of ['2e3','1,20','-10','3.456','0'])assert.throws(()=>fixed(v,2))
})
test('Investment records survive vault encryption and independent backup restore',async()=>{
 const pass='synthetic local passphrase',b={...empty(),trades:[entry({name:'Private test asset'})],marks:[{key:'stock/TCS',price:1000000,date:'2026-01-02',source:'Manual'}]}
 const v=await vault(42,pass),packet=await v.seal(b)
 assert.ok(!JSON.stringify(packet).includes('Private test asset'))
 assert.deepEqual(await v.open(packet),b)
 const backup=await encodeBackup(b,pass)
 assert.deepEqual(await decodeBackup(backup,pass),b)
 await assert.rejects(v.seal({...b,trades:[entry({side:'sell'})]}))
})
test('Reference pricing verifies units, dates and isolated requests',async()=>{
 const now=Date.parse('2026-03-01T10:00Z')
 const mock=(data={},rates={})=>async(url,opts)=>{
  assert.equal(opts.credentials,'omit')
  assert.equal(opts.redirect,'error')
  assert.equal(opts.referrerPolicy,'no-referrer')
  return Response.json(url.endsWith('XAU')?{price:3110.34768,currency:'USD',symbol:'XAU',updatedAt:new Date(now).toISOString(),...data}:[{base:'USD',quote:'INR',rate:85,date:'2026-02-28',...rates}])
 }
 const result=await goldReference(mock(),now)
 assert.equal(Math.round(result.perGram*100),850000)
 const midnight=Date.parse('2026-03-01T18:30:00Z')
 await assert.rejects(goldReference(mock({},{date:'2026-03-02'}),midnight-1),/future/)
 assert.equal((await goldReference(mock({},{date:'2026-03-02'}),midnight)).fxDate,'2026-03-02')
 await assert.rejects(goldReference(mock({},{date:'2026-02-30'}),now),/invalid/)
 await assert.rejects(goldReference(mock({updatedAt:'2026-03-01T10:00:00'}),now),/invalid/)
 await assert.rejects(goldReference(mock({updatedAt:new Date(now+60001).toISOString()}),now),/future/)
 await assert.rejects(goldReference(mock({updatedAt:new Date(now-4*86400000-1).toISOString()}),now),/four days/)
 await assert.rejects(goldReference(mock({},{date:'2026-02-21'}),now),/seven days/)
 await assert.rejects(goldReference(mock({symbol:'XAG'}),now))
 await assert.rejects(goldReference(mock({updatedAt:'2025-12-12'}),now))
 await assert.rejects(goldReference(mock({},{base:'EUR'}),now))
 await assert.rejects(goldReference(mock({},{date:'2026-02-12'}),now))
})
