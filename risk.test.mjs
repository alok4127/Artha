import test from 'node:test'
import assert from 'node:assert/strict'
import {scan,profile,checkPayment,fundContext} from './risk.ts'
import {demo,empty} from './ledger.ts'
test('Debit review distinguishes duplicates, spikes and income',()=>{
 const rows=[100,110,120,330,330,-330].map((n,i)=>({name:'Shop',category:'Other',date:'2026-12-0'+Math.min(4,i+1),amount:-n*100}))
 const result=scan(rows)
 assert.equal(result.size,2)
 assert.equal(result.get(rows[3]).length,2)
 assert.equal(result.has(rows[5]),false)
})
test('Payment flags separate pressure and cash flow',()=>{
 const b=demo()
 assert.equal(checkPayment(b,'2026-12',10,false,false,false).level,'Review first')
 assert.equal(checkPayment(empty(),'2026-12',10,false,true,false).level,'High concern')
 assert.equal(checkPayment(empty(),'2026-12',10,false,false,true).level,'High concern')
 assert.equal(checkPayment(empty(),'2026-12',10,false,false,false).level,'No listed warning signs')
})
test('Guide respects fixed deadlines, risk and existing goals',()=>{
 const b=demo()
 assert.equal(profile(b,'2026-12',120,30,false,0).first,0)
 assert.equal(profile(b,'2026-12',12,30,true,0).first,0)
 assert.equal(profile(b,'2026-12',36,10,true,0).first,1)
 assert.equal(profile(b,'2026-12',120,30,true,0).first,2)
 assert.equal(profile(b,'2026-12',120,30,true,0).available,0)
})
test('Risk context does not assign a risk score from price',()=>{
 assert.match(fundContext('Equity Scheme - Small Cap Fund'),/Concentration/)
 assert.match(fundContext(''),/cannot establish/)
 assert.match(fundContext('Debt Scheme'),/Interest-rate/)
})
test('Unavailable latest endpoint falls back to the newest historical NAV',async()=>{
 const {market}=await import('./market.mjs')
 const r=await market(new URL('https://example.test/?code=100000'),async url=>{
  if(url.endsWith('/latest'))return new Response(null,{status:503})
  return Response.json({meta:{scheme_code:100000,scheme_name:'Example',scheme_category:'Equity Scheme - Small Cap Fund'},data:[{date:'01-12-2025',nav:'51.13'}]})
 })
 assert.equal(r.nav,51.13)
 assert.match(fundContext(r.category),/Concentration/)
})
