import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demo,empty} from './ledger.ts'
import {answer,goalBands,interpret} from './coach.ts'
test('Guide uses recorded cash and monthly goals without treating investment value as spendable',()=>{
 const data=demo()
 const output=answer(data,'2026-12','budget',50000)
 assert.match(output,/35,000/)
 assert.match(output,/21,500/)
 assert.match(output,/500 purchase/)
 assert.match(answer(empty(),'2026-12','review'),/no transactions/)
 assert.match(answer(data,'2026-12','spending'),/Rent/)
 assert.match(answer(data,'2026-12','portfolio'),/Record a holding/)
})
test('Goal split separates overdue, 24 months and 25 months',()=>{
 const data=empty()
 data.goals=['2026-11','2026-12','2028-12','2029-01'].map(due=>({name:due,due,saved:0,target:2500}))
 assert.deepEqual(goalBands(data,'2026-12').map(x=>x.monthly),[5000,105,100])
})
test('Question routing accepts only a closed topic set, never raw model output',async()=>{
 const signal=new AbortController().signal
 let output='goals',calls=0,closed=0
 const model={availability:async options=>{assert.deepEqual(options.expectedOutputs,[{type:'text',languages:['en']}]);return 'available'},create:async({expectedOutputs})=>({prompt:async q=>{calls++;assert.equal(expectedOutputs[0].languages[0],'en');assert.ok(!q.includes('Monthly salary'));return output},destroy(){closed++}})}
 assert.equal(await interpret('Plan my goals',model,signal),'goals')
 output='execute order'
 await assert.rejects(interpret('Tell me about purchases',model,signal))
 await assert.rejects(interpret('my account 123456',model,signal))
 await assert.rejects(interpret('someone@example.test',model,signal))
 assert.equal(calls,2)
 assert.equal(closed,2)
 await assert.rejects(interpret('Goals',{...model,availability:async()=>'downloadable'},signal))
 assert.equal(calls,2)
})
