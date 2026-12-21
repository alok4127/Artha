import type {Book} from './ledger'
import {cash,periodName} from './finance'
import {insights} from './insights'
export function Analysis({b,m,page}:{b:Book,m:string,page:number}){
 const {observations,average,required,balance,plans}=insights(b,m)
 const basis=average===null?'selected month’s savings':'three-month average savings'
 return <section>
 <h2>{page===5?'Cash flow forecast':page===4?'Before you invest':'Goal funding'}</h2>
 {page===5&&observations.map((s,i)=><p key={i}>{s}</p>)}
 {page===5&&(average===null?<p>Record transactions in {periodName(m)} and the two preceding months to see a forecast.</p>:<>
 <p>If your average monthly cash flow continues, the next three months would {average<0?'reduce':'increase'} your cash balance by {cash(Math.abs(average*3))} before earmarking money for goals.</p>
 {[1,2,3].map(i=><div key={i} className="line">{periodName(m,i)}<b>{cash(average)}</b></div>)}</>)}
 {page!==5&&plans.length===0&&<p>Set a goal and deadline to compare the contributions you need with your savings.</p>}
 {page!==5&&plans.map((a,i)=><div className="line" key={i}><span>{a.name}<small>{!a.remaining?'Fully funded':a.months<=0?'Due now or overdue':a.months+' monthly payments remaining'}</small></span><b>{cash(a.monthly)}{a.remaining>0&&a.months>0?' / month':''}</b></div>)}
 <p>Using the {basis}, {balance>=0?cash(balance)+' remains':'there is a gap of '+cash(-balance)} after setting aside {cash(required)} for goals.</p>
 {page===4&&<p>{balance<=0?'The plan leaves no surplus for a new investment. Try adjusting goal amounts or deadlines.':'Use the calculator to compare a flat return with a loss scenario before relying on projected gains.'}</p>}
 <small>Estimates use recorded income minus expenses. Partial months can skew results. Goal calculations assume zero growth and include overdue amounts in full.</small>
 </section>
}
