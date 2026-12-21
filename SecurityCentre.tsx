import {supportsPasskeys,useCredential,passkeyError} from './passkey-client'
import {scrollToStart} from './navigation'
import {available,createDevice,type DeviceLink} from './device'
import {useEffect,useState,useRef} from 'react'
import {api,type Account} from './Account'
type Status={passkey:boolean,required:boolean,auditConfigured:boolean,deviceLinked:boolean,mfa:boolean,mail:boolean,verified:boolean,remaining:number,sessions:{handle:string,current:boolean,device:string,created:number,expires:number}[],events:{action:string,time:number,device:string}[]}
const stamp=(time:number)=>new Date(time).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})
export function VerifyFields({required=false}:{required?:boolean}){
 return <><label>Current account password<input type="password" name="accountPassword" autoComplete="current-password" required maxLength={256}/></label>
 <label>Authenticator or MFA recovery code{required?'':' (if enabled)'}<input type="password" autoComplete="one-time-code" name="otp" required={required} maxLength={24} placeholder="Fresh code or spare code"/></label></>
}
export function verifyAction(id:Account['id'],action:string,d:FormData,target?:string,link?:DeviceLink){
 return api('security',{id,action,link,rekeyDigest:action==='rekey'?d.get('rekeyDigest'):undefined,next:d.get("next"),password:d.get('accountPassword'),otp:d.get('otp'),confirm:d.get('confirmDelete'),verification:d.get('verification'),target})
}
export function SecurityCentre({user,clear,rotate,backup,rekey,online,allowOnline,enrollment,onContinue}:{online:boolean,allowOnline:(b:boolean)=>void,user:Account,clear:(code?:string)=>void,rotate:()=>void,backup:()=>void,rekey:()=>void,enrollment?:boolean,onContinue?:()=>void}){
 const ceremony=useRef<AbortController | undefined>(undefined)
 const [prompting,setPrompting]=useState(false)
 const title=useRef<HTMLHeadingElement>(null)
 const passkeyControl=useRef<HTMLButtonElement>(null)
 const passkeyErrorMessage=useRef<HTMLParagraphElement>(null)
 const returnToPasskey=useRef(false)
 const [s,show]=useState<Status>(),[error,fail]=useState(''),[message,say]=useState(''),[busy,wait]=useState(false)
 const [action,set]=useState(''),[target,pick]=useState(''),[seed,setup]=useState(''),[codes,list]=useState<string[]>([])
 async function load(){
  try{show(await api('security'))}catch(e){fail((e as Error).message)}
 }
 useEffect(()=>{load();return ()=>ceremony.current?.abort()},[])
 useEffect(()=>{
  if(action||codes.length)title.current?.focus({preventScroll:true})
  else if(returnToPasskey.current){
   returnToPasskey.current=false
   passkeyControl.current?.focus()
  }
 },[action,codes.length])
 useEffect(()=>{
  if(action==='passkey-add'||action==='passkey-remove'){
   returnToPasskey.current=true
   if(error&&!busy)passkeyErrorMessage.current?.focus()
  }
 },[action,error,busy])
 function choose(name:string,handle=''){set(name);pick(handle);setup('');say('');fail('');scrollToStart()}
 const names:Record<string,string>={'passkey-add':'Add sign-in passkey','passkey-remove':'Remove sign-in passkey',device:'Link device PIN / biometric unlock',unlink:'Remove vault passkey',password:'Change account password',spares:'Replace MFA recovery codes',setup:s?.mfa?'Replace authenticator':'Set up authenticator',enable:'Confirm authenticator',disable:'Disable authenticator',revoke:'Revoke session',others:'Sign out other sessions',email:'Send verification email',verify:'Verify email',delete:'Delete account'}
 if(codes.length)return <section className="protection"><h2 tabIndex={-1} ref={title}>Save your MFA recovery codes</h2><p>Each replaces one authenticator code. Save them offline now, separate from your password. You cannot view them again. Your password reset code is separate.</p>
 {codes.map(code=><code key={code}>{code}</code>)}<button className="primary" onClick={()=>list([])}>I saved my codes</button></section>
 if(action)return <section className="protection"><h2 tabIndex={-1} ref={title}>{names[action]}</h2>
 {action==='passkey-add'&&<p>Confirm your password and any enabled second factor. Your device will ask you to create a passkey and then verify it. Choose a passkey with PRF support. Other sessions will end.</p>}
 {action==='passkey-remove'&&<p>Future sign-ins will require your password. This ends other sessions. You can delete the saved passkey separately in your device settings.</p>}
 {seed&&<><p>In your authenticator, add a time-based key named Artha using this secret. Enter the six digits it generates within ten minutes. Never share the key.</p><code>{seed}</code></>}
 {action==='setup'&&<p>Have an authenticator app ready. {s?.mfa?'Your existing authenticator remains active until you confirm the new one.':'Enabling MFA requires a fresh authenticator code.'} Other sessions will end and you will receive six single-use backup codes.</p>}
 {action==='disable'&&<p>This removes your second factor, invalidates its spare codes and signs out all other sessions.</p>}
 {action==='email'&&<p>Resend will receive your address and a verification code for delivery to {user.email}.</p>}
 {action==='delete'&&<p>This permanently removes the active Artha account and its financial records from this service. Downloaded files, independent backups and other installations are separate. Export a backup first if needed.</p>}
 <form key={action} onSubmit={async e=>{
  e.preventDefault();const f=e.currentTarget,d=new FormData(f);wait(true);fail('')
  try{
   if(action==='password'&&d.get('next')!==d.get('repeat'))throw Error('Passwords do not match.')
   let link
   if(action==='device'){
    const current=await api('book')
    if(current.id!==user.id||current.version!==user.version||!current.book?.format)throw Error('Reload and unlock the latest vault first.')
    link=await createDevice(user.id,current.book,String(d.get('vaultPassword')))
    if(!f.isConnected)return
   }
   let r
   if(action==='passkey-add'){
    ceremony.current=new AbortController()
    const options=await api('passkey-options',{action:'enroll'})
    setPrompting(true)
    const signed=await useCredential(options,user.email,ceremony.current.signal)
    if(!f.isConnected)return
    ceremony.current.signal.throwIfAborted()
    setPrompting(false)
    r=await api('security',{id:user.id,action,password:d.get('accountPassword'),otp:d.get('otp'),...signed})
   }else r=await verifyAction(user.id,action,d,target,link)
   if(!f.isConnected)return
   f.reset()
   if(r.code){clear(r.code);return}
   if(r.removed||r.remove){clear();return}
   if(r.seed){setup(r.seed);set('enable');return}
   if(action==='email'){set('verify');return}
   if(r.codes)list(r.codes)
   choose('');say('Security settings updated.');await load()
  }catch(err){
   if(action==='passkey-add'||action==='passkey-remove')f.reset()
   fail(action==='passkey-add'?passkeyError(err):(err as Error).message)
  }finally{ceremony.current=undefined;setPrompting(false);wait(false)}
 }}>
 {action==='device'&&<><p>After account sign-in, a supported passkey can unlock your vault using your device's PIN or biometrics. Your operating system controls PIN length and retry limits. Artha never receives the PIN, fingerprint or face data. Keep your strong vault passphrase as a fallback. Other sessions will end.</p><label>Vault passphrase<input name="vaultPassword" type="password" autoComplete="off" required minLength={15} maxLength={256}/></label></>}
 {action==='unlink'&&<p>Other sessions will end. Future unlocks require your passphrase. Remove the saved passkey separately in your device settings. Change your vault passphrase if you suspect compromise.</p>}
 {action==='verify'&&<label>Email verification code<input name="verification" required maxLength={16}/></label>}
 <VerifyFields required={!!s?.mfa||action==='enable'}/>
 {action==='password'&&<><p>All sessions will end, including this one. Save the replacement recovery code. Your vault passphrase stays the same. Any sign-in passkey and device unlock link will be removed.</p><label>New account password<input name="next" type="password" minLength={15} maxLength={256} autoComplete="new-password" required/></label><label>Confirm new password<input name="repeat" type="password" autoComplete="new-password" required/></label></>}
 {action==='delete'&&<label>Type DELETE to confirm<input name="confirmDelete" required pattern="DELETE"/></label>}
 {error&&<p ref={passkeyErrorMessage} tabIndex={-1} role="alert">{error}</p>}
 {prompting&&<><div role="status">Follow the prompts on your device.</div><button type="button" onClick={()=>ceremony.current?.abort()}>Cancel passkey request</button></>}
 <div className="row"><button type="button" disabled={busy} onClick={()=>choose('')}>Cancel</button><button className="primary" disabled={busy}>{busy?'Checking…':names[action]}</button></div></form></section>
 return <>
 {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
 <section className="protection"><div className="row"><h2>Account protection</h2><button onClick={()=>{fail('');load()}}>Refresh</button></div>
 {s&&<p>{s.required?'Verified email and authenticator are required.':'Development mode — synthetic records only.'} {s.auditConfigured?'Separate security audit recording is configured.':'Separate security audit recording is not configured.'}</p>}
 {s&&<><p>{user.email} · {s.verified?'Verified':s.mail?'Unverified':'Email verification unavailable'}</p>
 {!s.verified&&s.mail&&<><button onClick={()=>choose('email')}>Send verification email</button> <button onClick={()=>choose('verify')}>Enter email code</button></>}
 <p>Authenticator · {s.mfa?'On · '+s.remaining+' spare codes left':'Off'}</p>
 {(!enrollment||!s.mfa)&&<button disabled={s.required&&!s.verified} className="primary" onClick={()=>choose(s.mfa&&!s.required?'disable':'setup')}>{s.mfa?(s.required?'Replace authenticator':'Disable authenticator'):'Set up authenticator'}</button>}
 {enrollment&&s.verified&&s.mfa&&<button className="primary" onClick={onContinue}>Continue to your vault</button>}
 {enrollment&&<p>Verify your email and finish authenticator setup before accessing financial records.</p>}
 {!enrollment&&<>
 {s.mfa&&<div><button onClick={()=>choose('spares')}>Replace MFA recovery codes</button></div>}
 <p>Use a fresh code for each action. Codes change every 30 seconds. If you lose your phone, sign in with a spare code and use another to {s.required?'replace your authenticator':'disable MFA'}. Keep at least two spare codes. Without your authenticator or unused codes you can lose access.</p>
 <p>Sign-in passkey · {s.passkey?'Active':'Not linked'}</p>
 <small>Use a passkey instead of your password at sign-in. MFA and vault unlock are separate. Changing or resetting your account password removes this link.</small>
 {s.passkey?<button ref={passkeyControl} onClick={()=>choose('passkey-remove')}>Remove sign-in passkey</button>:supportsPasskeys()?<button ref={passkeyControl} onClick={()=>choose('passkey-add')}>Add sign-in passkey</button>:<small>Open Artha on localhost or HTTPS in a browser with passkey support.</small>}
 <p>Vault passkey · {s.deviceLinked?'Linked':'Not linked'}</p>
 {s.deviceLinked?<button onClick={()=>choose('unlink')}>Remove device PIN / biometric unlock</button>:available()?<button onClick={()=>choose('device')}>Link device PIN / biometric unlock</button>:<small>Use a compatible secure browser.</small>}
 <div><button onClick={()=>choose("password")}>Change account password</button></div>
 <button onClick={rotate}>Replace password recovery code</button></>}</>}
 </section>
 {!enrollment&&<>
 {s&&<section className="protection"><div className="row"><h2>Active sessions</h2>{s.sessions.length>1&&<button onClick={()=>choose('others')}>Sign out others</button>}</div>
 <p>Sessions expire after five idle minutes or eight hours. Browser labels are estimates. A separate random browser identifier detects unfamiliar sign-ins even on the same browser type; it is not a login credential. Clearing cookies may trigger an alert. New-browser alerts appear in recent activity; email delivery requires operator configuration.</p>
 {s.sessions.map(x=><div className="line" key={x.handle}><span>{x.device}<small>Signed in {stamp(x.created)}</small></span>{x.current?<b>This session</b>:<button onClick={()=>choose('revoke',x.handle)}>Revoke</button>}</div>)}</section>}
 <section className="protection"><h2>Privacy and financial data</h2>
 <p>Vault encryption is active. CSVs are read on this device. The guide runs locally. No banks or broker accounts are linked. Online fund searches send only search terms to the provider when you opt in for this session. No financial records are sent to external AI.</p>
 <button onClick={()=>allowOnline(!online)}>{online?'Disable online market data':'Enable online market data for this session'}</button>
 <p>Privacy and retention: recent security activity holds up to 50 events. Recognised browser identifiers expire after 90 days and are stored as per-account hashes. Account deletion removes active synced records and revokes sessions; independent backups and security audit records may be retained separately. Production retention and deletion reconciliation require operator verification.</p>
 <div className="row"><button onClick={backup}>Encrypted backups</button><button onClick={rekey}>Change vault passphrase</button></div></section>
 {s&&<section className="protection"><h2>Recent security activity</h2>
 {s.events.length===0&&<p>No recorded events yet.</p>}
 {s.events.map((x,i)=><div key={i} className="line"><span>{x.action}<small>{x.device} · {stamp(x.time)}</small></span></div>)}</section>}
 <section className="protection"><h2>Account deletion</h2><p>Remove your account, its active sessions and synced records.</p><button className="loss" onClick={()=>choose('delete')}>Delete account</button></section>
 </>}
 </>
}
