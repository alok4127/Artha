// Shared by Node and the Worker. Only persist this state inside the account's encrypted envelope.
const encText=new TextEncoder()
function denied(status,message){throw Object.assign(Error(message),{status})}
const randomHex=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>b.toString(16).padStart(2,'0')).join('')
const hashText=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encText.encode(s))),b=>b.toString(16).padStart(2,'0')).join('')
function sameText(a,b){
 if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false
 let d=0
 for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i)
 return d===0
}
function base32Seed(){
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
 let value='',bits=0,acc=0
 for(const b of crypto.getRandomValues(new Uint8Array(20))){
  acc=(acc<<8)|b;bits+=8
  while(bits>=5){bits-=5;value+=alphabet[(acc>>>bits)&31]}
 }
 return value
}
export async function authenticatorCode(seed,step){
 if(!/^[A-Z2-7]{32}$/.test(seed))throw Error('Bad authenticator seed')
 let bits=0,acc=0
 const raw=[]
 for(const c of seed){
  acc=(acc<<5)|'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c);bits+=5
  if(bits>=8){bits-=8;raw.push((acc>>>bits)&255)}
 }
 const key=await crypto.subtle.importKey('raw',new Uint8Array(raw),{name:'HMAC',hash:'SHA-1'},false,['sign'])
 const data=new ArrayBuffer(8)
 new DataView(data).setBigUint64(0,BigInt(step))
 const mac=new Uint8Array(await crypto.subtle.sign('HMAC',key,data))
 return String((new DataView(mac.buffer).getUint32(mac[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}
export function deviceLabel(ua=''){
 const os=/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'Device'
 const browser=/Edg/.test(ua)?'Edge':/Firefox/.test(ua)?'Firefox':/Chrome/.test(ua)?'Chromium':/Safari/.test(ua)?'Safari':'browser'
 return os+' · '+browser
}
export function note(state,action,device){
 state.events=[{action,device,time:Date.now()},...(state.events||[])].slice(0,50)
}
// This identifier is not an authentication credential. It is retained only as a per-account hash.
export async function recognizeBrowser(state,raw,subject,device,register=false,now=Date.now()){
 const token=typeof raw==='string'&&/^[a-f0-9]{64}$/.test(raw)?raw:randomHex(32)
 const hash=await hashText('artha-browser-v1/'+subject+'/'+token)
 const recent=(state.recognizedBrowsers||[]).filter(x=>x.seen>now-90*86400000)
 const unfamiliar=!recent.some(x=>sameText(x.hash,hash))
 state.recognizedBrowsers=[{hash,seen:now},...recent.filter(x=>!sameText(x.hash,hash))].slice(0,20)
 if(unfamiliar&&!register)note(state,'Unfamiliar browser or device',device)
 return {token,unfamiliar:unfamiliar&&!register}
}
// Rate-limit notification attempts in encrypted account state before committing sign-in.
export function reserveBrowserAlert(state,browser,env,now=Date.now()){
 if(!state.verified||!browser?.unfamiliar||env.ARTHA_SECURITY_ALERTS!=='true'||!canMail(env)||state.lastBrowserAlert>now-1800000)return false
 state.lastBrowserAlert=now
 return true
}
export async function sendBrowserAlert(email,env,deliver=fetch){
 try{
  const response=await deliver('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.ARTHA_MAIL_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.ARTHA_MAIL_FROM,to:[email],subject:'Artha security alert',text:'A sign-in from an unfamiliar browser was recorded. If this was not you, open Artha directly to review active sessions, revoke unfamiliar sessions and change your password.'})})
  return response.ok
 }catch{return false}
}
export function newSession(device){
 const created=Date.now()
 return {handle:randomHex(16),device,created,expires:created+8*3600000,idle:created+300000}
}
export function liveSession(s){return s?.expires>Date.now()&&s.idle>Date.now()&&!!s.handle}
export async function requireFactor(state,input){
 if(!state.seed)return
 const otp=String(input||'').trim()
 if(/^[0-9a-f]{24}$/i.test(otp)){
  const hash=await hashText(otp.toLowerCase())
  const i=state.spares.findIndex(x=>sameText(x,hash))
  if(i!==-1){
   state.spares.splice(i,1);return 'recovery'
  }
 }
 if(/^\d{6}$/.test(otp)){
  const now=Math.floor(Date.now()/30000)
  for(const step of [now,now-1,now+1]){
   if(step>(state.last??-1)&&sameText(otp,await authenticatorCode(state.seed,step))){
    state.last=step;return 'totp'
   }
  }
 }
 denied(403,'Enter a fresh six-digit authenticator code or an unused MFA recovery code.')
}
export function canMail(env){return !!(env.ARTHA_MAIL_KEY&&env.ARTHA_MAIL_FROM)}
// Production and staging require a real mail configuration. Development remains synthetic-only.
export function strictProtection(env){
 const mode=env.ARTHA_SECURITY_MODE||'development'
 if(!['development','staging','production'].includes(mode))denied(503,'Invalid security configuration.')
 if(mode!=='development'&&!canMail(env))denied(503,'Account protection is unavailable. Contact the service operator.')
 return mode!=='development'
}
export function protectionRequired(state,env){return strictProtection(env)&&(!state.verified||!state.seed)}
export function requireProtection(state,env){if(protectionRequired(state,env))denied(403,'Verify your email and enable an authenticator before accessing financial records.')}
export function describeSecurity(state,sessions,current,env){
 return {passkey:!!state.signInKey,required:strictProtection(env),auditConfigured:!!env.ARTHA_AUDIT_KEY,deviceLinked:!!state.deviceLink,mfa:!!state.seed,remaining:state.spares?.length||0,verified:!!state.verified,mail:canMail(env),
  events:state.events||[],sessions:sessions.filter(liveSession).map(({handle,device,created,expires})=>({handle,device,created,expires,current:handle===current.handle}))}
}
export async function actionFor(state,current,payload,email,env,deliver=fetch){
 const {action,otp}=payload
 const strict=strictProtection(env)
 if(strict&&action==='disable')denied(403,'Authenticator protection is required. Replace your authenticator instead.')
 if(strict&&protectionRequired(state,env)&&!['email','verify','setup','enable','delete','revoke','others','password','spares'].includes(action))requireProtection(state,env)
 if(strict&&!state.verified&&['setup','enable'].includes(action))denied(403,'Verify your email before setting up an authenticator.')
 const result={}
 const device=current.device
 if(action==='enable'){
  const pending=state.setup
  if(!pending||pending.handle!==current.handle||pending.until<Date.now()||state.seed&&!strict)denied(409,'Start authenticator setup again.')
  const check={seed:pending.seed}
  if(!/^\d{6}$/.test(otp||''))denied(403,'Enter a six-digit code.')
  await requireFactor(check,otp)
  state.seed=check.seed;state.last=check.last;delete state.setup
  result.codes=Array.from({length:6},()=>randomHex(12))
  state.spares=await Promise.all(result.codes.map(hashText))
  result.others=true
  note(state,pending.replacing?'Authenticator replaced':'Authenticator enabled',device)
  return result
 }
 const factor=await requireFactor(state,otp)
 if(factor==='recovery')note(state,'MFA recovery code used',device)
 switch(action){
  case 'passkey-add':
   if(state.signInKey)denied(409,'Remove the existing sign-in passkey first.')
   result.others=true
   note(state,'Sign-in passkey added',device)
   break
  case 'passkey-remove':
   delete state.signInKey
   result.others=true
   note(state,'Sign-in passkey removed',device)
   break
  case 'device':{
   const link=payload.link
   if(!link||typeof link.credential!=='string'||!/^[A-Za-z0-9+/]{8,1400}={0,2}$/.test(link.credential)||typeof link.salt!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(link.salt)||typeof link.iv!=='string'||!/^[A-Za-z0-9+/]{16}$/.test(link.iv)||typeof link.cipher!=='string'||!/^[A-Za-z0-9+/]{64}$/.test(link.cipher))denied(400,'Invalid device key.')
   const {credential,salt,iv,cipher}=link
   state.deviceLink={credential,salt,iv,cipher}
   result.others=true;note(state,'Vault passkey linked',device);break
  }
  case 'unlink':case 'rekey':
   delete state.deviceLink
   result.others=true;note(state,action==='rekey'?'Vault key change authorised':'Vault passkey removed',device);break
  case 'password':
   if(typeof payload.next!=='string'||payload.next.length<15||payload.next.length>256||payload.next===payload.password)denied(400,'Choose a different password of 15 to 256 characters.')
   delete state.setup;delete state.mail;delete state.deviceLink;delete state.signInKey
   note(state,'Account password changed',device)
   break
  case 'setup':
   if(state.seed&&!strict)denied(409,'Authenticator already enabled.')
   state.setup={seed:base32Seed(),handle:current.handle,until:Date.now()+600000,replacing:!!state.seed}
   result.seed=state.setup.seed
   note(state,'Authenticator setup started',device);break
  case 'spares':
   if(!state.seed)denied(409,'Enable MFA first.')
   result.codes=Array.from({length:6},()=>randomHex(12))
   state.spares=await Promise.all(result.codes.map(hashText))
   result.others=true
   note(state,'MFA recovery codes replaced',device);break
  case 'disable':
   if(!state.seed)denied(409,'Authenticator is already off.')
   delete state.seed;delete state.last;delete state.spares;delete state.setup
   result.others=true;note(state,'Authenticator disabled',device);break
  case 'others':
   result.others=true;note(state,'Other sessions revoked',device);break
  case 'revoke':
   if(!/^[a-f0-9]{32}$/.test(payload.target||'')||payload.target===current.handle)denied(400,'Select another session.')
   result.target=payload.target;note(state,'Session revoked',device);break
  case 'delete':
   if(payload.confirm!=='DELETE')denied(400,'Type DELETE to confirm.')
   result.remove=true;break
  case 'export':case 'restore':case 'broker':case 'print':
   if(action==='export'&&state.events?.filter(e=>e.action==='Backup export authorised'&&e.time>Date.now()-600000).length>=3){
    if(!state.seed)denied(429,'Repeated exports. Wait ten minutes or enable MFA.')
    note(state,'Frequent exports',device)
   }
   note(state,({export:'Backup export authorised',restore:'Backup restore authorised',broker:'Broker handoff authorised',print:'Financial report print authorised',rekey:'Vault key change authorised'})[action],device);break
  case 'email':
   if(!canMail(env))denied(503,'Email delivery is unavailable.')
   if(state.verified||state.mail?.sent>Date.now()-60000)denied(429,'Wait before requesting a new code.')
   {
    const code=randomHex(8)
    try{
     const response=await deliver('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Authorization:'Bearer '+env.ARTHA_MAIL_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:env.ARTHA_MAIL_FROM,to:[email],subject:'Verify your Artha email',text:'Your Artha verification code is '+code+'. It expires in 10 minutes. If you did not request this code, ignore this message.'})})
     if(!response.ok)throw Error()
    }catch{denied(503,'Verification email could not be delivered.')}
    state.mail={hash:await hashText(code),sent:Date.now()}
    note(state,'Email verification requested',device)
   }
   break
  case 'verify':
   if(!state.mail||state.mail.sent<Date.now()-600000||!sameText(state.mail.hash,await hashText(String(payload.verification||'').trim().toLowerCase())))denied(403,'Incorrect or expired email code.')
   state.verified=true;delete state.mail;note(state,'Email verified',device);break
  default:denied(400,'Unknown security action.')
 }
 return result
}
