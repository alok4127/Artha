import {totals} from './ledger.ts'
import type {Book} from './ledger.ts'
import {cash,plan,shift} from './finance.ts'

export function insights(b:Book,m:string){
 const history=[0,-1,-2].map(offset=>{
  const rows=b.entries.filter(e=>e.date.startsWith(shift(m,offset)))
  return {count:rows.length,...totals(rows)}
 })
 const [current,last]=history
 const before=new Map(last.groups)
 const increases=current.groups.map(([category,value])=>({category,diff:value-(before.get(category)||0)})).sort((a,b)=>b.diff-a.diff)
 const top=increases[0]
 const observations:string[]=[]
 if(last.count&&current.count&&top?.diff>0)observations.push(top.category+' had the largest spending increase, up '+cash(top.diff)+' from last month.')
 for(const [category,value] of current.groups){
  const limit=b.limits[category]
  if(typeof limit==='number'&&value>limit)observations.push(category+' exceeded its budget by '+cash(value-limit)+'.')
 }
 const eligible=history.every(h=>h.count>0)
 const average=eligible?Math.round(history.reduce((v,h)=>v+h.savings,0)/3):null
 const required=b.goals.reduce((n,g)=>n+plan(g,m).monthly,0)
 const balance=(average??current.savings)-required
 return {observations,average,required,balance,plans:b.goals.map(g=>({...plan(g,m),name:g.name}))}
}

// Model equal monthly payments, funding nearer deadlines first.
// A cash buffer here is an explicit user choice, not an inferred expense.
export function allocate(b:Book,m:string,capacity:number,reserve=0){
 const plans=b.goals.map(g=>({...plan(g,m),name:g.name,due:g.due,target:g.target}))
  .filter(g=>g.remaining>0).sort((a,b)=>a.due.localeCompare(b.due))
 let free=Math.max(0,capacity-reserve)
 const schedule=plans.map(g=>{
  const allocated=Math.min(g.monthly,free)
  free-=allocated
  const gap=Math.max(0,g.remaining-allocated*Math.max(1,g.months))
  const duration=allocated?Math.ceil(g.remaining/allocated):null
  return {...g,allocated,gap,duration}
 })
 return {schedule,free}
}
export function recurring(b:Book,m:string){
 const seen=new Map<string,Map<string,number>>()
 const months=new Set([m,shift(m,-1),shift(m,-2)])
 for(const e of b.entries){
  const month=e.date.slice(0,7)
  if(!months.has(month)||e.amount>=0)continue
  const key=e.name.trim().toLowerCase()
  const payments=seen.get(key)||new Map<string,number>()
  payments.set(month,(payments.get(month)||0)-e.amount)
  seen.set(key,payments)
 }
 return [...seen].filter(([,x])=>x.size===3).map(([name,x])=>({name,average:Math.round([...x.values()].reduce((a,b)=>a+b,0)/3)})).sort((a,b)=>b.average-a.average)
}
