import {Coach} from './GuideQuestions'
import {useState} from 'react'
import {ArrowUpRight} from 'lucide-react'
import {money,type Book} from './ledger'
import {plan,cash} from './finance'
import {checkPayment,profile,scan} from './risk'
export function Guide({b,m,go,tab,start}:{b:Book,m:string,go:(i:number)=>void,tab:number,start:(n:number)=>void}){
 const [horizon,years]=useState(36),[goal,choose]=useState(-1),[loss,tolerate]=useState(0),[flex,change]=useState(false),[reserve,hold]=useState('')
 const [amount,set]=useState(''),[unknown,verify]=useState(true),[secret,pin]=useState(false),[rush,pressure]=useState(false)
 const selected=b.goals[goal],months=selected?plan(selected,m).months:horizon
 const parse=(v:string)=>{try{return money(v)}catch{return -1}}
 const buffer=parse(reserve||'0'),debit=parse(amount)
 const p=profile(b,m,months,loss,flex,Math.max(0,buffer))
 const payment=checkPayment(b,m,debit,unknown,secret,rush)
 const flags=[...scan(b.entries)].filter(([e])=>e.date.startsWith(m))
 const reason=!flex?'Your deadline is fixed. Compare access to the money and maturity dates first.':months<=24?'You have two years or less, so a market decline could leave little time to recover.':loss===0?'You selected no tolerance for a loss. Both debt and equity fund values can fall.':p.first===2?'Your longer, flexible timeline gives you more time to ride out market swings. Losses can exceed your chosen scenario.':'Your answers favour less exposure to equity swings. Debt funds can still lose value.'
 return <>
 <div className="guideTabs">{['Investment guide','Payment check','Review ('+flags.length+')'].map((t,i)=><button key={i} aria-pressed={tab===i} onClick={()=>start(i)}>{t}</button>)}</div>
 {tab===0&&<>
 <Coach b={b} m={m}/>
 <section className="advice"><div className="eyebrow">Your monthly finances</div>
 <h2>{!p.hasIncome?'Start with your income':buffer<0?'Check your cash reserve':p.available?cash(p.available)+' available to explore':'Protect your goals first'}</h2>
 <p>{p.hasIncome?<>Your {p.average===null?'selected month’s savings':'three-month average savings'} of {cash(p.balance+p.required)} must cover {cash(p.required)} for goals{buffer>0?' and '+cash(buffer)+' kept in cash':''}. {buffer>=0&&p.balance<buffer&&'That leaves a gap of '+cash(buffer-p.balance)+'. Review your deadlines or spending before investing more.'}</>:'Add income and expenses for this month to estimate how much you could set aside.'}</p>
 <label>Additional cash to keep each month (₹)<input value={reserve} placeholder="0" inputMode="decimal" onChange={e=>hold(e.target.value)}/></label>
 <small>Estimates use the records you entered. Account for missing bills and emergency needs before using this amount.</small>
 <button className="textLink" onClick={()=>go(p.hasIncome?3:1)}>{p.hasIncome?'Review savings goals':'Open transactions'} <ArrowUpRight size={16}/></button></section>
 <section className="advice"><h2>Where could I put my money?</h2>
 <p>Choose a goal or timeline. The comparison changes with your answers.</p>
 <div className="guideForm">
 <label>Goal<select value={selected?goal:-1} onChange={e=>choose(+e.target.value)}><option value="-1">My own timeline</option>{b.goals.map((g,i)=><option key={i} value={i}>{g.name} · {g.due}</option>)}</select></label>
 {!selected&&<label>When will you need it?<select value={horizon} onChange={e=>years(+e.target.value)}>{[6,12,24,36,60,120].map(n=><option key={n} value={n}>{n<12?n+' months':n/12+(n===12?' year':' years')}</option>)}</select></label>}
 <label>Could you postpone withdrawal?<select value={flex?'yes':'no'} onChange={e=>change(e.target.value==='yes')}><option value="no">No, the date is fixed</option><option value="yes">Yes, I can wait</option></select></label>
 <label>Temporary loss you could tolerate<select value={loss} onChange={e=>tolerate(+e.target.value)}>{[0,5,10,20,30].map(x=><option key={x} value={x}>{x}% · {cash(x*10000)} on ₹10,000</option>)}</select></label></div>
 <div className="finding" aria-live="polite"><div className="eyebrow">{selected?Math.max(0,months)+' months remaining':'First comparison'}</div>
 <h3>{months<=0?'Check immediate cash needs':p.options[p.first][0]}</h3><p>{months<=0?'This goal is due now or overdue. Check what is already available before committing money.':reason}</p>
 {selected&&<small>{cash(plan(selected,m).remaining)} still needed for {selected.name}. The monthly estimate above already reserves contributions for this goal.</small>}</div>
 {p.options.map(([name,label,why])=><div className="choice" key={name}><b>{name}</b><span>{label}</span><p>{why}</p></div>)}
 <small>This rule-based comparison uses illustrative time and loss thresholds. It does not rate individual schemes or guarantee returns. Check the scheme’s latest Riskometer before investing.</small>
 <div className="sources"><a href="https://investor.sebi.gov.in/riskometer.html" target="_blank" rel="noreferrer">SEBI Riskometer ↗</a><a href="https://www.dicgc.org.in/guide-to-deposit-insurance" target="_blank" rel="noreferrer">Deposit cover ↗</a></div>
 <button className="primary" onClick={()=>go(4)}>Explore funds and scenarios <ArrowUpRight size={16}/></button></section></>}
 {tab===1&&<section className="advice"><h2>Before you pay</h2><p>Check the request without sharing account details. Artha cannot verify identities or stop a transfer.</p>
 <label>Proposed payment (₹)<input inputMode="decimal" value={amount} onChange={e=>set(e.target.value)} placeholder="Enter an amount"/></label>
 <label className="tick"><input type="checkbox" checked={unknown} onChange={e=>verify(e.target.checked)}/>I haven’t verified this recipient independently.</label>
 <label className="tick"><input type="checkbox" checked={secret} onChange={e=>pin(e.target.checked)}/>Someone asked for my PIN or OTP, or wants me to enter a PIN to receive money.</label>
 <label className="tick"><input type="checkbox" checked={rush} onChange={e=>pressure(e.target.checked)}/>I’m being rushed or promised guaranteed profits.</label>
 <div className="finding" aria-live="polite"><h3>{!payment.notes.length&&debit<=0?'Enter a positive amount':payment.level}</h3>{payment.notes.map(n=><p key={n}>{n}</p>)}{debit<=0&&amount&&<p>Use a positive rupee amount with up to two decimal places.</p>}
 <small>No checklist can prove a payment is safe. For an unrecognised debit, contact your bank through its official app or phone number immediately.</small></div>
 <div className="sources"><a href="https://www.npci.org.in/fraud-awareness" target="_blank" rel="noreferrer">NPCI fraud awareness ↗</a></div></section>}
 {tab===2&&<section className="advice"><h2>Transactions to review</h2>
 <p>Checks cover repeated debits, unusual amounts for the same description and suspicious wording. These are review prompts, not proof of fraud.</p>
 {flags.map(([e,notes],i)=><div className="choice" key={i}><b>{e.name} · {cash(-e.amount)}</b><small>{e.date}</small>{notes.map(n=><p key={n}>{n}</p>)}</div>)}
 {!flags.length&&<p>No matching warnings in this month’s records. A new merchant may have too little history to compare.</p>}
 <button className="primary" onClick={()=>go(1)}>Open transactions</button></section>}
 </>
}
