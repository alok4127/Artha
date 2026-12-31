import {standalone} from './offline'
import {useModal} from './useModal'
import {sampleStatement} from './sampleStatement'
import {Fraud} from './Fraud'
import {scan} from './risk'
import {useMemo,useRef,useState,useEffect} from 'react'
import {totals,money,categories,guess,parseCSV,fresh,type Book,type Entry} from './ledger'
import {cash} from './finance'
import {X,Upload} from 'lucide-react'
export type Edit={kind:'transaction'|'goal'|'budget'|'import',index?:number,key?:string}
export default function Editor({edit,book,month,close,save,testing,mode}:{mode:string,testing:boolean,edit:Edit,book:Book,month:string,close:()=>void,save:(b:Book,m?:string)=>Promise<void>}){
 const [offset,offsetTo]=useState(0)
 const [saving,busy]=useState(false)
 const dialog=useModal()
 const parser=useRef<Worker | undefined>(undefined)
 useEffect(()=>()=>parser.current?.terminate(),[])
 const [error,fail]=useState(''),[rows,preview]=useState<Entry[]>([]),[skip,skipped]=useState(0)
 const {kind,index=-1,key}=edit,tx=kind==='transaction'?book.entries[index]:undefined,g=kind==='goal'?book.goals[index]:undefined
 const amounts=useMemo(()=>totals(rows),[rows])
 const [reading,processing]=useState(false)
 const [removing,remove]=useState(false)
 const [credit,toggle]=useState((tx?.amount||0)>0)
 const [category,setCat]=useState(key||tx?.category||'')
 const [draft,check]=useState<Entry>()
 const notes=useMemo(()=>scan([...book.entries.filter(e=>e!==tx),...rows,...(draft?[draft]:tx?[tx]:[])]),[book,tx,rows,draft])
 const candidate=draft||tx
 const warnings=candidate?notes.get(candidate):undefined
 const options=Array.from(new Set([...categories,...book.entries.filter(e=>e.amount<0).map(e=>e.category)]))
 async function read(file:File){
  fail('');preview([]);skipped(0);offsetTo(0);processing(true);busy(true)
  try{
   if(!/\.csv$/i.test(file.name)||!file.size)throw Error('Choose a non-empty CSV file.')
   if(file.size>5000000)throw Error('Choose a CSV under 5 MB.')
   const buffer=await file.arrayBuffer()
   if(!dialog.current?.isConnected)return
   // The standalone file edition has no served worker asset. Online accounts fail closed if worker creation fails.
   const incoming=standalone?parseCSV(new TextDecoder('utf-8',{fatal:true}).decode(buffer)):await new Promise<Entry[]>((resolve,reject)=>{
    let worker:Worker
    try{worker=new Worker(new URL('./csv-worker.ts',import.meta.url),{type:'module'})}catch{reject(Error('Isolated CSV processing is unavailable. Reload Artha and try again.'));return}
    parser.current=worker
    const timer=setTimeout(()=>finish(()=>reject(Error('CSV validation timed out. Try a smaller file.'))),10000)
    function finish(callback:()=>void){clearTimeout(timer);worker.terminate();if(parser.current===worker)parser.current=undefined;callback()}
    worker.onmessage=e=>finish(()=>{const result=e.data;if(Array.isArray(result?.entries))resolve(result.entries);else reject(Error(typeof result?.error==='string'?result.error:'Invalid CSV worker response.'))})
    worker.onerror=()=>finish(()=>reject(Error('Isolated CSV processing failed. Retry with a smaller file.')))
    worker.onmessageerror=()=>finish(()=>reject(Error('Invalid CSV worker response.')))
    try{worker.postMessage(buffer,[buffer])}catch{finish(()=>reject(Error('CSV worker could not accept the file.')))}
   }),entries=fresh(book.entries,incoming)
   if(entries.length+book.entries.length>30000)throw Error('Maximum 30,000 transactions per account.')
   skipped(incoming.length-entries.length);preview(entries)
  }catch(e){fail((e as Error).message)}finally{processing(false);busy(false)}
 }
 return <dialog aria-labelledby="edit-title" ref={dialog} onCancel={e=>saving?e.preventDefault():close()}>
 <small className="editorMode">{mode}{mode==='Sample data'?' (temporary changes)':''}</small><div className="row"><h2 id="edit-title">{kind==='import'?'Import transactions':(index>=0||key?'Edit ':'New ')+kind}</h2><button disabled={saving} aria-label="Close" onClick={close}><X/></button></div>
 {kind==='transaction'&&tx&&<Fraud tx={tx}/>}
 <form aria-busy={saving} onChange={e=>{
  fail('')
  if(kind!=='transaction')return
  const values=new FormData(e.currentTarget)
  try{check({date:String(values.get('date')),amount:-money(String(values.get('amount'))),name:String(values.get('name')),category})}catch{check(undefined)}
 }} onSubmit={async e=>{
  e.preventDefault();if(saving)return;busy(true)
  const data=new FormData(e.currentTarget)
  const val=(k:string)=>String(data.get(k)||'').trim()
  const positive=(k:string)=>{const n=money(val(k));if(n<=0)throw Error('Amount must be positive.');return n}
  const name=val('name'),next=structuredClone(book)
  try{
   if(removing){
    if(kind==='goal')next.goals.splice(index,1)
    if(kind==='transaction')next.entries.splice(index,1)
    if(key)delete next.limits[key]
    return await save(next)
   }
   if(kind==='import'){
    if(!rows.length)return
    next.entries.push(...rows)
    return await save(next,rows.map(r=>r.date).sort().pop()!.slice(0,7))
   }
   if(kind==='budget'){
    if(!category||(!key&&Object.hasOwn(next.limits,category)))throw Error('Select a category without an existing budget.')
    next.limits={...next.limits,[category]:positive('amount')}
    return await save(next)
   }
   if(!name)throw Error('Enter a name.')
   if(kind==='goal'){
    const saved=money(val('saved')||'0')
    if(saved<0)throw Error('Saved amount cannot be negative.')
    next.goals[index<0?next.goals.length:index]={name,saved,target:positive('amount'),due:val('due')}
    return await save(next)
   }
   const date=val('date')
   next.entries[index<0?next.entries.length:index]={name,date,category:credit?'Income':category||guess(name),amount:positive('amount')*(credit?1:-1)}
   await save(next,date.slice(0,7))
  }catch(err){fail((err as Error).message)}finally{busy(false)}
 }}>
 {removing&&<p role="alert">Remove {key||g?.name||tx?.name} from these records? This cannot be undone.</p>}
 {kind==='import'?<>
 {testing?<><p>Preview the built-in statement. Confirming replaces all temporary sample transactions, goals, budgets and investments. Private records stay separate.</p>
 <button className="outline" type="button" disabled={saving} onClick={()=>read(new File([sampleStatement],"Artha-Test.csv",{type:"text/csv"}))}>Load test statement</button></>:<>
 <p>Preview a UTF-8 CSV up to 5 MB. Confirming adds new transactions to your private records. Existing entries stay unchanged.</p>
 <small>Use Date (YYYY-MM-DD or DD/MM/YYYY), Description and Amount (negative for spending), or separate Debit and Credit columns. Category is optional. Matches use date, description and amount.</small>
 <label className="drop"><Upload/> Choose CSV<input disabled={saving} type="file" accept=".csv,text/csv" onChange={e=>{const file=e.target.files?.[0];if(file)read(file);e.target.value=''}}/></label>
 </>}
 {reading&&<div role="status">Checking dates, amounts and duplicates…<progress aria-label="Checking statement"/></div>}
 {rows.length>0&&<small role="status">Income {cash(amounts.income)}, Spending {cash(amounts.expenses)}, Net {cash(amounts.savings)}</small>}
 {!!skip&&<p role="status">{skip} matching records skipped. {!rows.length&&'Nothing to add.'}</p>}
 {!!rows.length&&<><strong>{rows.length} new transactions</strong>{rows.length>100&&<div className="row"><button type="button" disabled={offset===0} onClick={()=>offsetTo(offset-100)}>Previous</button><span>{offset+1}–{Math.min(offset+100,rows.length)}</span><button disabled={offset+100>=rows.length} type="button" onClick={()=>offsetTo(offset+100)}>Next</button></div>}<div key={offset} className="preview" role="region" aria-label="Transactions to import" tabIndex={0}>{rows.slice(offset,offset+100).map((r,i)=><div className="line" key={i}><span>{r.name}<small>{r.date}, {r.category}</small>{notes.get(r)?.map(n=><small className="warning" key={n}>{n}</small>)}</span>{cash(r.amount)}</div>)}</div></>}
 </>:<fieldset hidden={removing} disabled={removing||saving}>
 {kind==='transaction'&&<><label>Type<select value={credit?'Income':'Expense'} onChange={e=>{toggle(e.target.value==='Income');setCat('')}}><option>Expense</option><option>Income</option></select></label><label>Date<input name="date" required type="date" defaultValue={tx?.date||month+'-01'}/></label></>}
 {kind!=='budget'&&<label>{kind==='goal'?'Goal name':'Description'}<input required maxLength={512} name="name" defaultValue={g?.name||tx?.name}/></label>}
 {(kind==='budget'||kind==='transaction'&&!credit)&&<label>Category<select required={kind==='budget'} disabled={!!key} value={category} onChange={e=>setCat(e.target.value)}><option value="">{kind==='budget'?'Choose category':'Detect automatically'}</option>{options.map(c=><option key={c}>{c}</option>)}</select></label>}
 <label>{kind==='goal'?'Target':kind==='budget'?'Monthly limit':'Amount'} (₹)<input name="amount" inputMode="decimal" required defaultValue={key?book.limits[key]/100:g?g.target/100:tx?Math.abs(tx.amount)/100:''}/></label>
 {kind==='goal'&&<><label>Already saved (₹)<input name="saved" inputMode="decimal" defaultValue={(g?.saved||0)/100}/></label><label>Due month<input type="month" name="due" required defaultValue={g?.due}/></label></>}
 </fieldset>}
 {!removing&&kind==="transaction"&&!credit&&warnings?.map(n=><small className="warning" role="status" key={n}>{n}</small>)}
 {error&&<div role="alert" className="loss">{error}</div>}
 <div className="row">{saving?<span role="status">{reading?'Validating…':'Saving…'}</span>:removing?<button type="button" onClick={()=>{remove(false);fail('')}}>Keep editing</button>:(index>=0||key)?<button type="button" onClick={()=>{fail('');remove(true)}}>Remove</button>:<button type="button" onClick={close}>Cancel</button>}<button className="primary" disabled={saving||kind==='import'&&!rows.length}>{removing?'Confirm removal':kind==='import'?(testing?'Replace sample only':'Add to private records'):'Save '+kind}</button></div>
 </form></dialog>
}
