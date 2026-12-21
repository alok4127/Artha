import {requestAccount,saveAccount} from './account-request'
import {supportsPasskeys,useCredential,passkeyError} from './passkey-client'
import {useModal} from './useModal'
import Brand from './Brand'
import {useEffect,useState,useRef} from 'react'
import type {Book} from './ledger'
import type {Pending} from './Unlock'
import {createWriteKey,writeSignature} from './write-auth.mjs'
import type {Packet} from './secure'
import {X} from 'lucide-react'
export type Account={name:string,email:string,id:number|string,version:number,book:Book}
let writeKey:CryptoKey|undefined
let pending=new AbortController()
export function clearWriteKey(){
 writeKey=undefined
 pending.abort()
 pending=new AbortController()
}
export async function api(path:string,data?:unknown){
 if(path==='book'&&data){
  const change=data as {id:string|number,version:number,book:Packet}
  const signal=pending.signal
  const signature=writeKey?await writeSignature(writeKey,change.id,change.version,change.book):undefined
  if(signal.aborted)throw Error('Your session ended. Unlock your vault again.')
  return saveAccount({...change,...signature?{signature}:{}},signal)
 }
 return requestAccount(path,data,path==='logout'?undefined:pending.signal)
}
export async function loadPersonal():Promise<Pending>{
 const profile=await api('profile')
 // A reload loses the non-extractable write key. Require a fresh authenticated session rather than persisting it.
 if(profile.strictProtection&&!writeKey){await api('logout',{}).catch(()=>{});throw Object.assign(Error('Sign in again to access your vault securely.'),{status:401})}
 if(profile.protectionRequired)return {...profile,book:{entries:[],goals:[],limits:{}}}
 return api('book')
}
export function AccountForm({done,close,user}:{done:(user:Pending)=>void,close:()=>void,user?:Account}){
 const ref=useModal()
 const ceremony=useRef<AbortController | undefined>(undefined)
 const [prompting,setPrompting]=useState(false)
 const [email,setEmail]=useState(user?.email||'')
 useEffect(()=>()=>ceremony.current?.abort(),[])
 const [action,mode]=useState(user?'rotate':'login'),[busy,waiting]=useState(false),[error,fail]=useState('')
 const [invite,requireInvite]=useState(false)
 const [strict,policy]=useState(false)
 const [code,show]=useState(''),[hosted,host]=useState<boolean>()
 const create=action==='register',reset=action==='reset',rotate=action==='rotate'
 useEffect(()=>{
  api('config').then(r=>{host(r.hosted);requireInvite(r.hosted&&r.invite!==false);policy(!!r.strictProtection)}).catch(e=>fail(e.message))
 },[])
 const passkey=action==='passkey'
 const title=code?'Save your recovery code':create?'Create your account':reset?'Reset password':rotate?'Replace recovery code':passkey?'Sign in with a passkey':'Sign in'
 function change(value:string){fail('');mode(value)}
 useEffect(()=>{
  if(action==='passkey'||action==='login')ref.current?.querySelector<HTMLInputElement>('[name=email]')?.focus()
 },[action])
 useEffect(()=>{
  if(passkey&&error&&!busy){
   const otp=ref.current?.querySelector<HTMLInputElement>('[name=otp]')
   if(otp)otp.value=''
   ref.current?.querySelector<HTMLElement>('[role=alert]')?.focus()
  }
 },[passkey,error,busy])
 async function finish(){
  waiting(true)
  try{
   if(rotate)close()
   else{
    const data=await loadPersonal()
    if(ref.current?.isConnected)done(data)
   }
  }
  catch(e){fail((e as Error).message);waiting(false)}
 }
 return <dialog ref={ref} aria-label={title} onCancel={e=>{if(busy||code){e.preventDefault();if(prompting)ceremony.current?.abort()}else close()}}>
 <Brand/>
 <div className="row"><h2>{title}</h2>{!code&&<button disabled={busy} aria-label="Close" onClick={close}><X/></button>}</div>
 {code?<><p>Store this code separately from your password. Password reset requires this code and your email, plus MFA if enabled. This code is shown once and replaces any previous one.</p>
 <code style={{overflowWrap:'anywhere',userSelect:'all',lineHeight:2}}>{code}</code>
 <p>If you lose both your password and this code, your records cannot be recovered.</p>
 <button disabled={busy} className="primary" onClick={finish}>I’ve saved my code</button></>:<>
 <p>{rotate?'Enter your current password. Your old recovery code will stop working immediately.':reset?'Use the code saved when you registered or last replaced it. All sessions will end. This removes any sign-in passkey and device unlock link.':hosted?'Your records sync with this private server.':'Your records stay on this computer.'}</p>
 {!strict&&hosted!==undefined&&!rotate&&<p className="notice">Development mode: use synthetic records only until production protections are verified.</p>}
 {(action==='login'||passkey)&&<button type="button" className="outline passkeyChoice" disabled={busy} onClick={()=>change(passkey?'login':'passkey')} hidden={!supportsPasskeys()}>{passkey?'Use account password':'Use a passkey'}</button>}
 {passkey&&<small>Choose your sign-in passkey. You’ll unlock the vault separately.</small>}
 <form key={action} onSubmit={async e=>{
  e.preventDefault()
  const payload=Object.fromEntries(new FormData(e.currentTarget))
  if(reset&&payload.password!==payload.confirm){fail('Passwords do not match.');return}
  delete payload.confirm
  waiting(true);fail('')
  try{
   const writer=strict&&!rotate?await createWriteKey():undefined
   if(passkey){
    if(!ref.current?.isConnected)return
    ceremony.current=new AbortController()
    const options=await api('passkey-options',{email:payload.email,writeKey:writer?.publicKey})
    setPrompting(true)
    const signed=await useCredential(options,String(payload.email),ceremony.current.signal)
    if(!ref.current?.isConnected)return
    ceremony.current.signal.throwIfAborted()
    setPrompting(false)
    Object.assign(payload,signed)
   }
   const result=await api(passkey?'passkey-login':action,{...payload,...writer?{writeKey:writer.publicKey}:{}})
   if(!ref.current?.isConnected)return
   if(!rotate)writeKey=writer?.privateKey
   if(result.code){show(result.code);waiting(false)}
   else await finish()
  }catch(e){fail(passkey?passkeyError(e):(e as Error).message);waiting(false)}
  finally{ceremony.current=undefined;setPrompting(false)}
 }}>
 {create&&<label>Full name<input required name="name" autoComplete="name" maxLength={70}/></label>}
 {create&&invite&&<label>Private invitation<input required type="password" name="invite" autoComplete="off"/></label>}
 <label>Email<input type="email" readOnly={rotate||busy} value={email} onChange={e=>setEmail(e.target.value)} required name="email" autoComplete="username" maxLength={254}/></label>
 {reset&&<label>Recovery code<input name="code" required autoComplete="off"/></label>}
 {!passkey&&<label>{reset?'New password':'Password'}<input type="password" autoComplete={create||reset?'new-password':'current-password'} name="password" required minLength={create||reset?15:12} maxLength={256} placeholder={create||reset?"At least 15 characters":"Current password"}/></label>}
 {!create&&<label>Authenticator or MFA recovery code{!strict||!passkey?' (if enabled)':''}<input type="password" name="otp" autoComplete="one-time-code" maxLength={24} placeholder="Fresh code or spare code"/></label>}
 {reset&&<label>Confirm password<input required name="confirm" type="password" autoComplete="new-password"/></label>}
 <div className="row">{!rotate&&!passkey&&<button type="button" disabled={busy} onClick={()=>change(create||reset?'login':'register')}>{create||reset?'Back to sign in':'Create account'}</button>}<button disabled={busy||hosted===undefined} className="primary">{busy?'Please wait…':create?'Register':reset?'Reset password':rotate?'Generate new code':passkey?'Continue with passkey':'Sign in'}</button></div>
 {passkey&&busy&&<span role="status">Waiting for verification…</span>}
 {prompting&&<button type="button" onClick={()=>ceremony.current?.abort()}>Cancel passkey request</button>}
 {action==='login'&&<button type="button" disabled={busy} onClick={()=>change('reset')}>Forgot password?</button>}
 </form></>}
 {error&&<p role="alert" tabIndex={-1} className="loss">{error}</p>}
 </dialog>
}
