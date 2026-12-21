import test from 'node:test'
import assert from 'node:assert/strict'
import {demo,empty,parseCSV,totals,money} from './ledger.ts'
import {monthly,spendingDays} from './monthly.ts'
import {cash} from './finance.ts'
import {positions} from './positions.mjs'
import {encodeBackup,decodeBackup} from './backup.ts'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {buildSync} from 'esbuild'
import {createRequire} from 'node:module'

const month='2026-12'
const entry=(amount,category='Rent',date=month+'-01')=>({amount,category,date,name:'Example'})
test('Overview reconciles both months and subtracts the goal plan once',()=>{
 const b=demo(),s=monthly(b,month)
 assert.deepEqual(s.current,totals(s.rows))
 assert.equal(s.current.savings-s.last.savings,200000)
 assert.equal(s.need,2875000)
 assert.equal(s.afterGoals,-1525000)
 assert.equal(s.over.length,0)
 assert.equal(monthly({...b,limits:{}},month).afterGoals,s.afterGoals)
})
test('No income, deficits, one-paisa overruns and exactly exhausted budgets',()=>{
 const b=empty()
 b.entries=[entry(-10001),entry(-332,'Bills')]
 b.limits={Rent:10000,Bills:332}
 const s=monthly(b,month)
 assert.equal(s.current.income,0)
 assert.equal(s.afterGoals,-10333)
 assert.deepEqual(s.over.map(b=>b.left),[-1])
 assert.equal(s.budgets[1].left,0)
 assert.equal(cash(s.current.savings),'−₹103.33')
})
test('Zero activity is distinguishable from prior spending falling to zero',()=>{
 const b=empty()
 b.entries=[entry(-150,'Fees','2026-11-02')]
 assert.equal(monthly(b,month).rows.length,0)
 b.entries.push(entry(300))
 assert.deepEqual(monthly(b,month).comparison,[{name:'Fees',before:150,spent:0}])
})
test('Completed goals never offset shortfalls and fractional contributions round up',()=>{
 const b=empty()
 b.goals=[{name:'Funded',saved:300,target:200,due:month},{name:'Near',saved:1,target:102,due:'2027-02'},{name:'Late',saved:10,target:25,due:'2026-11'}]
 const s=monthly(b,month)
 assert.deepEqual(s.goals.map(x=>x.monthly),[0,51,15])
 assert.equal(s.afterGoals,-66)
})
test('Daily chart distinguishes a leap day, no spending and a nonexistent day',()=>{
 const rows=[entry(-15,'A','2024-02-29'),entry(-200,'A','2024-01-30'),entry(-5,'A','2024-02-29')]
 const s=spendingDays(rows,'2024-02')
 assert.deepEqual(s.days[28].now,{daily:20,total:20})
 assert.deepEqual(s.days[28].before,{daily:0,total:0})
 assert.equal(s.days[29].now,undefined)
 assert.equal(s.days[30].before.total,200)
 assert.equal(spendingDays([],'2025-02').end,28)
 assert.equal(spendingDays([],'2025-02').days[0].before,undefined)
})
test('CSV rejects ambiguous amounts and dates the vault cannot represent',()=>{
 for(const bad of ['1 2','2₹4','10.125','-0.00','1e5'])assert.throws(()=>parseCSV('Date,Name,Amount\n2025-01-01,Test,'+bad))
 assert.throws(()=>parseCSV('Date,Name,Amount\n0001-01-01,Test,1'))
 assert.equal(money('-₹ 1,23,45,678.09'),-1234567809)
 assert.equal(cash(1234567809),'₹1,23,45,678.09')
 assert.equal(money('90071992547409.91'),Number.MAX_SAFE_INTEGER)
})
test('Missing or outdated valuations never imply a zero-valued open position',()=>{
 const trades=[{kind:'gold',code:'999',name:'Gold',id:randomUUID(),date:'2026-11-01',side:'buy',qty:1000000,total:20000}]
 const mark={key:'gold/999',source:'Manual',date:'2026-10-31',price:200000000}
 assert.equal(positions(trades)[0].value,undefined)
 assert.equal(positions(trades,[mark])[0].value,undefined)
 assert.equal(positions(trades,[{...mark,date:'2026-11-01'}])[0].value,20000)
})
test('Independent backup restores a negative month with exact paise and goals',async()=>{
 const b=demo(),secret=randomUUID()
 b.entries.push(entry(-5000001))
 const file=await encodeBackup(b,secret)
 const restored=await decodeBackup(file,secret)
 assert.deepEqual(monthly(restored,month),monthly(b,month))
 await assert.rejects(decodeBackup(file.slice(0,-1),secret))
})
test('Chart retains accessible summary, day selection and complete table in the rendered application',()=>{
 const result=buildSync({entryPoints:['Chart.tsx'],jsx:'automatic',bundle:true,platform:'node',format:'cjs',write:false,packages:'external'})
 const require=createRequire(import.meta.url),mod={exports:{}}
 Function('require','module',result.outputFiles[0].text)(require,mod)
 const chart=require('react').createElement(mod.exports.Chart,{rows:demo().entries,m:month})
 const html=require('react-dom/server').renderToStaticMarkup(chart)
 assert.match(html,/aria-label="December 2026 spending totals ₹21,500. November 2026 total ₹20,500/)
 assert.match(html,/type="range" min="1" max="31"/)
 assert.match(html,/aria-valuetext="December 30, spent ₹900/)
 assert.equal(html.match(/scope="row"/g).length,31)
 assert.match(html,/Daily spending table/)
 assert.match(readFileSync('Artha.html','utf8'),/Inspect spending day/)
})
