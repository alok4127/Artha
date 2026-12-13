import {useState,useEffect,useRef} from 'react'
import {answer,browserModel,goalBands,interpret,topics,type Topic} from './coach.ts'
import {money,type Book} from './ledger'
import {cash} from './finance'
export function GoalBands({b,m}:{b:Book,m:string}){
 const rows=goalBands(b,m).filter(r=>r.list.length)
 return rows.length?<section><h2>Goals by deadline</h2><p>Monthly contributions by time remaining in the selected month. The two-year split is for planning.</p>
 {rows.map(r=><div className="line" key={r.title}><span>{r.title}<small>{r.list.map(g=>g.name).join(' · ')}</small></span><b>{cash(r.monthly)}</b></div>)}</section>:null
}
export function Coach({b,m}:{b:Book,m:string}){
 const [topic,choose]=useState<Topic>('budget'),[available,enable]=useState(false),[amount,set]=useState(''),[error,fail]=useState(''),[busy,wait]=useState(false)
 const request=useRef<AbortController>()
 const names=['Can I afford a purchase?','Goal deadlines','Largest expense','Portfolio mix','Flagged payments']
 useEffect(()=>{
  let active=true
  const model=browserModel()
  if(model&&typeof model.availability==='function')model.availability().then(s=>{if(active)enable(s==='available')}).catch(()=>{})
  return ()=>{active=false;request.current?.abort()}
 },[])
 let value=-1
 try{value=money(amount||'0')}catch{}
 return <section className="advice"><h2>Ask Artha</h2>
 <p>Choose a question about your records. Calculations run on this device.</p>
 <select aria-label="Finance question" value={topic} onChange={e=>{choose(e.target.value as Topic);fail('')}} disabled={busy}>{topics.map((t,i)=><option key={t} value={t}>{names[i]}</option>)}</select>
 {topic==='budget'&&<label>Optional purchase amount (₹)<input inputMode="decimal" value={amount} onChange={e=>set(e.target.value)} placeholder="0"/></label>}
 <p className="finding" aria-live="polite">{topic==='budget'&&(value<0||value>1e11)?'Check the amount.':answer(b,m,topic,value)}</p>
 {available?<details><summary>Ask in your own words · on-device AI</summary>
 <p>Only your question is sent to the installed browser model to select a topic. Keep names, credentials and amounts out. The model receives no ledger, cannot take actions and never writes the figures.</p>
 <form onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,model=browserModel()
  if(!model||busy)return
  wait(true);fail('')
  const controller=new AbortController();request.current=controller
  const timeout=window.setTimeout(()=>controller.abort(),15000)
  try{const t=await interpret(String(new FormData(form).get('question')),model,controller.signal);choose(t);form.reset()}
  catch{fail('Could not select a topic. Choose one above or try a short question without numbers or personal information.')}
  finally{window.clearTimeout(timeout);wait(false)}
 }}>
 <input name="question" aria-label="Question for the on-device model" autoComplete="off" spellCheck={false} required maxLength={200} placeholder="Where did I spend the most?"/>
 <button className="outline" disabled={busy}>{busy?'Reading question…':'Choose topic with AI'}</button>
 {error&&<p role="alert">{error}</p>}</form></details>:<small>Local calculator · No compatible browser AI detected. No external AI service is used.</small>}</section>
}
