import Brand from './Brand'
import {useEffect,useRef,useState} from 'react'
import type {Book} from './ledger'
import type {Pending} from './Unlock'
import {createWriteKey,writeSignature} from './write-auth.mjs'
import type {Packet} from './secure'
import {X} from 'lucide-react'
export type Account={name:string,email:string,id:number|string,version:number,book:Book}
let writeKey:CryptoKey|undefined
export function clearWriteKey(){writeKey=undefined}
export async function api(path:string,data?:unknown){
 if(path==='book'&&data&&writeKey){const p=data as {id:string|number,version:number,book:Packet};data={...p,signature:await writeSignature(writeKey,p.id,p.version,p.book)}}
 const response=await fetch('/api/'+path,{redirect:'error',credentials:'same-origin',...data===undefined?{cache:'no-store'}:{
  method:path==='book'?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
 }})
 if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Start Artha with Start-Artha.cmd to use accounts.')
 const result=await response.json()
 if(!response.ok)throw Object.assign(Error(result.error),{status:response.status})
 return result
}
export async function loadPersonal():Promise<Pending>{
 const profile=await api('profile')
 // A reload loses the non-extractable write key. Require a fresh authenticated session rather than persisting it.
 if(profile.strictProtection&&!writeKey){await api('logout',{}).catch(()=>{});throw Object.assign(Error('Sign in again to access your vault securely.'),{status:401})}
 if(profile.protectionRequired)return {...profile,book:{entries:[],goals:[],limits:{}}}
 return api('book')
}
export function AccountForm({done,close,user}:{done:(user:Pending)=>void,close:()=>void,user?:Account}){
 const ref=useRef<HTMLDialogElement>(null)
 const [action,mode]=useState(user?'rotate':'login'),[busy,waiting]=useState(false),[error,fail]=useState('')
 const [invite,requireInvite]=useState(false)
 const [strict,policy]=useState(false)
 const [code,show]=useState(''),[hosted,host]=useState<boolean>()
 const create=action==='register',reset=action==='reset',rotate=action==='rotate'
 useEffect(()=>{
  ref.current?.showModal()
  api('config').then(r=>{host(r.hosted);requireInvite(r.hosted&&r.invite!==false);policy(!!r.strictProtection)}).catch(e=>fail(e.message))
 },[])
 const title=code?'Save your recovery code':create?'Create your account':reset?'Reset password':rotate?'Replace recovery code':'Sign in'
 function change(value:string){fail('');mode(value)}
 async function finish(){
  waiting(true)
  try{if(rotate)close();else done(await loadPersonal())}
  catch(e){fail((e as Error).message);waiting(false)}
 }
 return <dialog ref={ref} aria-label={title} onCancel={e=>busy||code?e.preventDefault():close()}>
 <Brand/>
 <div className="row"><h2>{title}</h2>{!code&&<button disabled={busy} aria-label="Close" onClick={close}><X/></button>}</div>
 {code?<><p>Store this code separately from your password. Password reset requires this code and your email, plus MFA if enabled. This code is shown once and replaces any previous one.</p>
 <code style={{overflowWrap:'anywhere',userSelect:'all',lineHeight:2}}>{code}</code>
 <p>If you lose both your password and this code, your records cannot be recovered.</p>
 <button disabled={busy} className="primary" onClick={finish}>I’ve saved my code</button></>:<>
 <p>{rotate?'Enter your current password. Your old recovery code will stop working immediately.':reset?'Use the code saved when you registered or last replaced it. All sessions will end.':hosted?'Your records sync with this private server.':'Your records stay on this computer.'}</p>
 {!strict&&hosted!==undefined&&!rotate&&<p className="notice">Development mode: use synthetic records only until production protections are verified.</p>}
 <form key={action} onSubmit={async e=>{
  e.preventDefault()
  const payload=Object.fromEntries(new FormData(e.currentTarget))
  if(reset&&payload.password!==payload.confirm){fail('Passwords do not match.');return}
  delete payload.confirm
  waiting(true);fail('')
  try{
   const writer=strict&&!rotate?await createWriteKey():undefined
   const result=await api(action,{...payload,...writer?{writeKey:writer.publicKey}:{}})
   if(!rotate)writeKey=writer?.privateKey
   if(result.code){show(result.code);waiting(false)}
   else await finish()
  }catch(e){fail((e as Error).message);waiting(false)}
 }}>
 {create&&<label>Full name<input required name="name" autoComplete="name" maxLength={70}/></label>}
 {create&&invite&&<label>Private invitation<input required type="password" name="invite" autoComplete="off"/></label>}
 <label>Email<input type="email" readOnly={rotate} defaultValue={user?.email} required name="email" autoComplete="username" maxLength={254}/></label>
 {reset&&<label>Recovery code<input name="code" required autoComplete="off"/></label>}
 <label>{reset?'New password':'Password'}<input type="password" autoComplete={create||reset?'new-password':'current-password'} name="password" required minLength={create||reset?15:12} maxLength={256} placeholder={create||reset?"At least 15 characters":"Current password"}/></label>
 {!create&&<label>Authenticator or MFA recovery code (if enabled)<input type="password" name="otp" autoComplete="one-time-code" maxLength={24} placeholder="Fresh code or unused MFA recovery code"/></label>}
 {reset&&<label>Confirm password<input required name="confirm" type="password" autoComplete="new-password"/></label>}
 <div className="row">{!rotate&&<button type="button" disabled={busy} onClick={()=>change(create||reset?'login':'register')}>{create||reset?'Back to sign in':'Create account'}</button>}<button disabled={busy||hosted===undefined} className="primary">{busy?'Please wait…':create?'Register':reset?'Reset password':rotate?'Generate new code':'Sign in'}</button></div>
 {action==='login'&&<button type="button" disabled={busy} onClick={()=>change('reset')}>Forgot password?</button>}
 </form></>}
 {error&&<p role="alert" className="loss">{error}</p>}
 </dialog>
}
