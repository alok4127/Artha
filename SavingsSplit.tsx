import {useState} from 'react'
import type {Goal} from './ledger'
import type {Month} from './monthly'
import {cash,periodName} from './finance'

export function SavingsSplit({data,goals,month,openGoals}:{
 data:Month,goals:Goal[],month:string,openGoals:()=>void
}){
 const [split,setSplit]=useState<number>()
 const active=data.goals.map((g,i)=>({...g,name:goals[i].name})).filter(g=>g.remaining>0)
 const available=data.current.savings
 if(!data.rows.length || !active.length || data.afterGoals>=0)return null
 const amount=Math.max(0,Math.min(available,split??active[0].monthly))
 return <details className="savings-split">
  <summary><b>{cash(-data.afterGoals)} short</b> against planned contributions of {cash(data.need)}
   <span>{active.length===2 && available>0?'Try a different split':'Review savings plan'}</span>
  </summary>
  {active.length===2 && available>0 && <>
   <p>Divide {cash(available)} between both goals. This preview repeats the same monthly split starting next month. Your records stay unchanged.</p>
   <label>Share for {active[0].name} · {cash(amount)}
    <input type="range" min="0" max={Math.ceil(available/100)} value={Math.ceil(amount/100)} aria-valuetext={cash(amount)} onChange={e=>setSplit(Math.min(available,e.currentTarget.valueAsNumber*100))}/>
   </label>
   <div aria-live="polite">{active.map((goal,i)=>{
    const monthly=i===0?amount:available-amount
    const months=Math.ceil(goal.remaining/monthly)
    const projection=!monthly?'Paused':months>1200?'Over 100 years':periodName(month,months)
    return <p key={i}><b>{goal.name} · {cash(monthly)}/month</b><br/>Projected finish · {projection} · Target {periodName(month,goal.months)}</p>
   })}</div>
   <button type="button" onClick={()=>setSplit(undefined)}>Reset split</button>
  </>}
  <button type="button" onClick={openGoals}>Review goals →</button>
 </details>
}
