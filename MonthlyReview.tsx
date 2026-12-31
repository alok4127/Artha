import {useEffect,useRef,useState} from 'react'
import {ChevronRight,Plus} from 'lucide-react'
import {cash,periodName} from './finance'
import type {Month} from './monthly'
import {label} from './Chart'

export function Bar({value}:{value:number}){
 return <div className="track" aria-hidden="true"><div style={{width:Math.min(100,value)+'%'}}/></div>
}

function change(diff:number){
 return diff===0?'Unchanged':cash(Math.abs(diff))+(diff>0?' more':' less')
}
const metrics=[['income','Income'],['expenses','Expenses'],['savings','Savings']] as const

export function MonthlySummary({data,navigate,add,children,showPlan=true}:{children?:React.ReactNode,data:Month,showPlan?:boolean,navigate:(n:number)=>void,add:()=>void}){
 const {rows,old,current,last,prev,need,afterGoals,budgets,over}=data
 const priority=over[0]??budgets[0]
 const savings=useRef<HTMLElement>(null)
 const [compare,setCompare]=useState(false)
 const previous=useRef(current.savings)
 useEffect(()=>{
  if(previous.current===current.savings)return
  previous.current=current.savings
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const animation=savings.current?.animate([{transform:'translateY(3px)',opacity:.8},{transform:'none',opacity:1}],{duration:220,easing:'ease-out'})
  return ()=>animation?.cancel()
 },[current.savings])
 return <>
 <section className="stats" aria-label="Monthly totals">{metrics.map(([key,title])=>{
  const diff=current[key]-last[key]
  const amount=cash(current[key])
  return <div key={key} className={'entry-'+key}><span>{title}</span>
   <strong ref={key==='savings'?savings:undefined} data-long={amount.length>11} className={current[key]<0?'loss':''}>{amount}</strong>
   <small className={!compare&&rows.length&&old.length&&diff&&key==='savings'?(diff>0?'gain':'loss'):''}>
    {!rows.length?'No entries yet':!old.length?'No data for '+label(prev):compare?label(prev)+' '+cash(last[key]):change(diff)+' vs '+label(prev)}
   </small></div>
 })}
 {rows.length>0&&old.length>0&&<button type="button" className="compare-month"
   onClick={()=>setCompare(value=>!value)}>{compare?'Show changes':'Show '+label(prev)+' totals'}</button>}
 </section>
 {children}
 {!rows.length?<div className="monthNotes"><button onClick={add}>No transactions this month. Add one <Plus size={16}/></button></div>:
 <div className="monthNotes">
  <button onClick={()=>navigate(2)}><span>
   {!priority?'Set a category budget':over.length?<><b className="loss">{over.length} over budget</b>, {priority.name} exceeds its limit by {cash(-priority.left)}</>:
    <><b>{budgets.length===1?'Within budget':'All '+budgets.length+' within budget'}</b>, {cash(priority.left)} left for {priority.name}</>}
  </span><ChevronRight size={16}/></button>
  {showPlan&&<button onClick={()=>navigate(3)}><span>
   {need?<><b className={afterGoals<0?'loss':'gain'}>{cash(Math.abs(afterGoals))} {afterGoals<0?'short':'left'}</b> against planned contributions of {cash(need)}</>:
   data.goals.length?'All goals funded':'Plan a savings goal'}
  </span><ChevronRight size={16}/></button>}
 </div>}
 </>
}

export function Breakdown({data,select,add}:{data:Month,select:(name:string)=>void,add:()=>void}){
 const {groups,expenses}=data.current
 return <section className="breakdown"><h2>Expense breakdown</h2>
 {groups.length?<><small>Select a category to review its share of spending.</small>
 <div className="groups">{groups.map(([name,v])=>{
  const share=100*v/expenses
  return <button key={name} onClick={()=>select(name)}><span>{name}</span><b>{cash(v)}</b>
   <Bar value={share}/><small>{share<1?'<1':Math.round(share)}%</small></button>
 })}</div></>:<button className="empty" onClick={add}>No spending recorded. Add a transaction <Plus/></button>}
 </section>
}

export function ReportReview({data}:{data:Month}){
 const {current:t,old,comparison,prev,rows}=data
 return <section><h2>Monthly review</h2>
 <p>{!rows.length?'No entries this month. ':t.savings<0?'Spending exceeded income by '+cash(-t.savings)+'. ':
 t.income?'You saved '+(100*t.savings/t.income).toFixed(1)+'% of income. ':'No income recorded. '}
 {rows.length>0&&!t.income&&'Savings rate unavailable without income. '}
 {t.groups.length>0&&t.groups[0][0]+' made up '+Math.round(100*t.groups[0][1]/t.expenses)+'% of spending.'}</p>
 {rows.length>0&&comparison.map(({name,spent,before})=><div className="line" key={name}>
  <span>{name}<small>{old.length?cash(before)+' in '+periodName(prev):'No previous records'}</small></span>
  {cash(spent)}<b>{old.length?change(spent-before):'—'}</b></div>)}
 </section>
}
