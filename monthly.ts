import {totals,type Book,type Entry} from './ledger.ts'
import {cumulative,plan,shift} from './finance.ts'

export function monthly(book:Book,m:string){
 const prev=shift(m,-1)
 const rows=book.entries.filter(e=>e.date.startsWith(m))
 const old=book.entries.filter(e=>e.date.startsWith(prev))
 const current=totals(rows),last=totals(old)
 const costs=new Map(current.groups)
 const budgets=Object.entries(book.limits).map(([name,limit])=>{
  const spent=costs.get(name)??0
  return {name,limit,spent,left:limit-spent}
 }).sort((a,b)=>b.spent/b.limit-a.spent/a.limit)
 const over=budgets.filter(x=>x.left<0)
 const goals=book.goals.map(g=>plan(g,m))
 const need=goals.reduce((total,g)=>total+g.monthly,0)
 // Limits and recurring debits are not additional liabilities. Debits are already in expenses.
 const afterGoals=current.savings-need
 const history=new Map(last.groups)
 const comparison=[...new Set([...costs.keys(),...history.keys()])].map(name=>({
  name,spent:costs.get(name)??0,before:history.get(name)??0
 }))
 return {rows,old,prev,current,last,budgets,over,goals,need,afterGoals,comparison}
}
export type Month=ReturnType<typeof monthly>

export function spendingDays(rows:Entry[],m:string){
 const prev=shift(m,-1)
 const current=cumulative(rows,m),prior=cumulative(rows,prev)
 const hasPrior=rows.some(e=>e.date.startsWith(prev))
 const end=Math.max(current.length,hasPrior?prior.length:0)-1
 const values=(a:number[],day:number)=>day<a.length?{daily:a[day]-a[day-1],total:a[day]}:undefined
 const days=Array.from({length:end},(_,i)=>({
  day:i+1,now:values(current,i+1),before:hasPrior?values(prior,i+1):undefined
 }))
 return {prev,current,prior,hasPrior,end,days}
}
