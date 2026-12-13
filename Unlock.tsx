import {available,openDevice,type DeviceLink} from './device'
import {VerifyFields,verifyAction} from './SecurityCentre'
import {useState,useRef,useEffect} from 'react'
import {api,type Account} from './Account'
import {vault,type Vault,type Packet} from './secure'
import Brand from './Brand'
export type Pending=Omit<Account,'book'>&{link?:DeviceLink,book:Account['book']|Packet,protectionRequired?:boolean}
export const storage='artha.private.v1'
export function Unlock({data,done,cancel,changing}:{changing?:boolean,data:Pending,done:(a:Account,v:Vault)=>void,cancel:()=>void}){
 const ref=useRef<HTMLDialogElement>(null)
 const [error,fail]=useState(''),[busy,wait]=useState(false)
 const setup=!('format' in data.book)
 useEffect(()=>{ref.current?.showModal()},[])
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();if(!busy)cancel()}} aria-label="Artha vault">
 <Brand/><h2>{changing?'Change vault passphrase':setup?'Protect your records':'Unlock your records'}</h2>
 <p>{data.name} · {data.email}</p>
 <p>{setup?'Choose a separate passphrase from your login password. This device will encrypt your current records before saving. Save your passphrase somewhere safe. A recovery code cannot restore it.':'Enter your vault passphrase on this device. Password resets cannot unlock your vault.'}</p>
 {!setup&&data.link&&available()&&<button type="button" className="outline" disabled={busy} onClick={async()=>{
  if(!data.link||!('format' in data.book))return
  wait(true);fail('')
  try{
   const v=await openDevice(data.id,data.link)
   const book=await v.open(data.book)
   if(!ref.current?.isConnected)return
   const latest=await api('book')
   if(latest.id!==data.id||latest.version!==data.version||latest.link?.cipher!==data.link.cipher)throw Error()
   if(ref.current?.isConnected)done({...data,book},v)
  }catch{fail('Passkey unavailable or cancelled. Use your vault passphrase.');wait(false)}
 }}>Unlock with device PIN or biometrics</button>}
 <form onSubmit={async e=>{
  e.preventDefault()
  const form=new FormData(e.currentTarget),password=String(form.get('secret'))
  wait(true);fail('')
  try{
   if(setup&&password!==form.get('again'))throw Error('Passphrases do not match.')
   const v=await vault(data.id,password,'format' in data.book?data.book.salt:undefined)
   let version=data.version
   if('format' in data.book){const book=await v.open(data.book);if(ref.current?.isConnected)done({...data,book},v);return}
   const book=await v.seal(data.book)
   if(changing){
    if(password===form.get('accountPassword'))throw Error('Use a separate vault passphrase.')
    await verifyAction(data.id,'rekey',form)
   }
   if(data.id==='offline'){
    const current=localStorage.getItem(storage)
    if(current&&JSON.stringify(JSON.parse(current))!==JSON.stringify(data.book))throw Error('Records changed. Reload first.')
    localStorage.setItem(storage,JSON.stringify(book))
   }else version=(await api('book',{id:data.id,version,book})).version
   if(ref.current?.isConnected)done({...data,version,book:data.book},v)
  }catch(err){fail((err as Error).message);wait(false)}
 }}>
 {changing&&<><p>Other sessions will be signed out. Existing backups will keep their previous passwords.</p><VerifyFields/></>}
 <label>Vault passphrase<input required name="secret" type="password" minLength={15} maxLength={256} autoComplete={setup?'new-password':'current-password'} placeholder="At least 15 characters"/></label>
 {setup&&<><label>Confirm passphrase<input required name="again" type="password" autoComplete="new-password"/></label><label><input style={{width:'auto'}} type="checkbox" required/> I have saved my passphrase.</label></>}
 {error&&<p role="alert">{error}</p>}
 <div className="row"><button type="button" disabled={busy} onClick={cancel}>Cancel</button><button className="primary" disabled={busy}>{busy?'Please wait…':setup?'Encrypt and save':'Unlock'}</button></div>
 </form></dialog>
}
