import {useEffect,useRef,useState} from 'react'
import Brand from './Brand'
import {loadPersonal} from './Account'
import {SecurityCentre} from './SecurityCentre'
import {empty} from './ledger'
import type {Pending} from './Unlock'

export function Enrollment({data,done,cancel}:{data:Pending,done:(p:Pending)=>void,cancel:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const [error,fail]=useState('')
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} aria-label="Protect your account" onCancel={e=>{e.preventDefault();cancel()}}>
  <Brand/><h2>Protect your account</h2>
  <p>Before you can access your financial vault, verify your email and set up an authenticator. Your financial records are not loaded during this step.</p>
  <SecurityCentre user={{...data,book:empty()}} enrollment online={false} allowOnline={()=>{}} clear={()=>cancel()} rotate={()=>{}} backup={()=>{}} rekey={()=>{}} onContinue={async()=>{
   try{const next=await loadPersonal();if(next.protectionRequired)throw Error('Account protection is not complete. Refresh and try again.');if(ref.current?.isConnected)done(next)}catch(e){fail((e as Error).message)}
  }}/>
  {error&&<p role="alert">{error}</p>}
  <button onClick={cancel}>Sign out</button>
 </dialog>
}
