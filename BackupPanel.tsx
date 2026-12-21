import {VerifyFields,verifyAction} from './SecurityCentre'
import {useState} from 'react'
import type {Book} from './ledger'
import {encodeBackup,decodeBackup} from './backup'
export function BackupPanel({id,book,save}:{id?:number|string,book:Book,save:(b:Book,m?:string)=>Promise<void>}){
 const [action,choose]=useState(''),[waiting,busy]=useState(false),[notice,message]=useState(''),[pending,preview]=useState<Book>()
 const empty=!book.trades?.length&&!book.entries.length&&!book.goals.length&&!Object.keys(book.limits).length
 function reset(){choose('');preview(undefined);message('')}
 return <section className="backups">
 <h2>Encrypted backup</h2>
 <p>Save all months, budgets, investments and goals in one file. Keep the backup password separately. Your account recovery code cannot unlock this file.</p>
 {!action?<div className="row"><button className="primary" onClick={()=>{reset();choose('export')}}>Export backup</button>
 <button onClick={()=>{reset();choose('import')}}>Restore backup</button></div>:
 <form onSubmit={async e=>{
  e.preventDefault()
  const form=e.currentTarget,data=new FormData(form),password=String(data.get('password')||'')
  busy(true);message('')
  try{
   if(pending){
    const month=pending.entries.map(r=>r.date).sort().pop()?.slice(0,7)
    if(id&&id!=='offline')await verifyAction(id,'restore',data)
    if(!form.isConnected)return
    await save(pending,month);reset();message('Records restored.')
   }else if(action==='export'){
    if(password!==data.get('confirm'))throw Error('Passwords do not match.')
    if(id&&id!=='offline')await verifyAction(id,'export',data)
    if(!form.isConnected)return
    const file=await encodeBackup(book,password)
    if(!form.isConnected)return
    const url=URL.createObjectURL(file)
    const a=document.createElement('a');a.href=url;a.download='Artha-'+new Date().toISOString().slice(0,10)+'.artha';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    reset();message('Download requested. Check your downloads for the .artha file.')
   }else preview(await decodeBackup(data.get('file') as File,password))
  }catch(e){message((e as Error).message)}finally{busy(false)}
 }}>
 {pending?<><p>{pending.entries.length} transactions, {pending.trades?.length||0} investments, {pending.goals.length} goals and {Object.keys(pending.limits).length} limits.</p>
 {!empty&&<label><span><input style={{width:'auto'}} required type="checkbox"/> I understand this replaces all my current records. I have kept a separate backup.</span></label>}</>:<>
 {action==='import'&&<label>Backup file<input required name="file" type="file" accept=".artha"/></label>}
 <label>Backup password<input name="password" type="password" autoComplete="new-password" required minLength={12} placeholder="At least 12 characters"/></label>
 {action==='export'&&<label>Confirm backup password<input name="confirm" type="password" required autoComplete="new-password"/></label>}</>}
 {id&&id!=='offline'&&(action==='export'||pending)&&<VerifyFields/>}
 <div className="row"><button type="button" disabled={waiting} onClick={reset}>Cancel</button><button className="primary" disabled={waiting}>{waiting?'Please wait…':pending?'Restore all records':action==='export'?'Download':'Preview backup'}</button></div></form>}
 {notice&&<p role="status">{notice}</p>}
 </section>
}
