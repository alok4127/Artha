import {useState} from 'react'
import type {Book} from './ledger'
import {allocate,insights,recurring} from './insights'
import {cash,periodName} from './finance'

export function Planner({b,m}:{b:Book,m:string}){
 const result=insights(b,m)
 const base=Math.max(0,result.balance+result.required)
 const [budget,set]=useState(base/100),[buffer,hold]=useState(0),[loss,shock]=useState(10)
 const capacity=Math.round(budget*100),reserve=Math.round(buffer*100)
 const {schedule,free}=allocate(b,m,capacity,reserve)
 const amount=(v:string)=>Math.max(0,Math.min(1e9,Number(v)))
 return <section>
 <h2>Plan by deadline</h2>
 <p>Based on {result.average===null?periodName(m):'three months of records'}, you have {cash(base)} per month before goals. Adjust the figures to try a different plan.</p>
 <div className="fields">
 <label>Available each month (₹)<input type="number" step=".01" min="0" value={budget} onChange={e=>set(amount(e.target.value))}/></label>
 <label>Keep in cash each month (₹)<input type="number" step=".01" min="0" value={buffer} onChange={e=>hold(amount(e.target.value))}/></label>
 <label>Test a loss of {loss}%<input type="range" min="1" max="50" value={loss} onChange={e=>shock(+e.target.value)}/></label>
 </div>
 {capacity>base&&<p className="loss">This scenario requires {cash(capacity-base)} more per month than recorded savings.</p>}
 {reserve>capacity&&<p className="loss">The cash reserve exceeds the amount available.</p>}
 {schedule.map((g,i)=><div className="line" key={i}><span>{g.name} due {periodName(g.due)}
 <small>{g.months<=0?'Due now or overdue. ':''}{g.gap?cash(g.gap)+' short at this pace. '+(g.duration&&g.duration<=1200?'Estimated finish in '+periodName(m,g.duration)+'.':''):'Covered at this pace.'}</small>
 <small>{g.gap?'To close the gap, find another '+cash(g.monthly-g.allocated)+(g.months>0?' monthly.':' now.'):g.months>0?'A '+loss+'% drop just before the deadline would leave a gap of '+cash(Math.round(g.target*loss/100))+ ' if the whole goal were invested.':'Set aside the balance now.'}</small></span>
 <b>{cash(g.allocated)}{g.months>0?' / month':' now'}</b></div>)}
 <div className="line">Unallocated per month<b>{cash(free)}</b></div>
 <p>{free?'A '+loss+'% loss on one year of unallocated contributions would reduce '+cash(free*12)+' to '+cash(Math.round(free*12*(100-loss)/100))+'. Compare this with your deadline flexibility before taking risk.':'No money remains in this scenario for another investment. Compare a later deadline or a smaller goal before adding a commitment.'}</p>
 <small>Illustration only. Nearest deadlines are funded first. Contributions stay fixed, with no returns or redistribution after a goal ends. Changes here do not move money or change saved records.</small>
 </section>
}
export function Recurring({b,m}:{b:Book,m:string}){
 const items=recurring(b,m)
 if(!items.length)return <section><h2>Recurring spending</h2><p>No matching debits across all three months through {periodName(m)}. Artha compares monthly totals for the same description.</p></section>
 return <section><h2>Recurring spending</h2>
 <p>These descriptions appeared in all three months through {periodName(m)}. These are monthly averages, not confirmed subscriptions. They are already included in expenses.</p>
 {items.map(item=><div key={item.name} className="line"><span>{item.name}</span><b>{cash(item.average)}</b></div>)}</section>
}
