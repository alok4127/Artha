import test from 'node:test'
import assert from 'node:assert/strict'
import {money,parseCSV,fresh,totals,demo} from './ledger.ts'
import {projection,shift,cumulative,plan,cash} from './finance.ts'
const b=demo(),dec=b.entries.filter(e=>e.date.startsWith('2026-12'))
test('Design G monthly ledger',()=>{
 assert.deepEqual(totals(dec),{income:3500000,expenses:2150000,savings:1350000,groups:[['Rent',900000],['Groceries',500000],['Dining',300000],['Transport',250000],['Other',200000]]})
 assert.equal(totals(b.entries).savings-1350000,1150000)
})
test('Indian currency and paise',()=>{
 assert.equal(money('₹1,23,456.72'),12345672)
 assert.equal(cash(12345672),'₹1,23,456.72')
 assert.throws(()=>money('2.123'))
})
test('Parse debit and credit',()=>{
 const e=parseCSV('Date,Narration,Debit,Credit\r\n02/12/2026,"Swiggy, Chennai",150.55,\r\n03/12/2026,Salary,,"35,000"')
 assert.equal(e[0].category,'Dining')
 assert.equal(totals(e).savings,3484945)
})
test('Reject ambiguous and invalid records',()=>{
 for(const s of ['2026-02-30,A,1,','2026-12-01,A,1,1','2026-12-01,A,,'])assert.throws(()=>parseCSV('Date,Name,Debit,Credit\n'+s))
})
test('Matching records respect counts',()=>{
 assert.equal(fresh(dec,dec).length,0)
 assert.equal(fresh(dec,[...dec,dec[0]]).length,1)
})
test('Cumulative chart reconciles',()=>{
 assert.equal(cumulative(b.entries,'2026-12').at(-1),2150000)
 assert.equal(cumulative([],'2024-02').length,30)
 assert.equal(shift('2026-01',-1),'2025-12')
})
test('Deadlines and finished goals',()=>{
 assert.equal(plan(b.goals[0],'2026-12').monthly,1000000)
 assert.equal(plan(b.goals[0],'2027-05').monthly,4000000)
 assert.equal(plan({...b.goals[0],saved:10000000},'2027-05').monthly,0)
})
test('End of month projections',()=>{
 assert.equal(projection(10000,0,12),120000)
 assert.equal(projection(10000,12,2),20100)
 assert.equal(projection(10000,-12,2),19900)
})
