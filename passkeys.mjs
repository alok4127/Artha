// Shared by the Node service and the packaged Worker. No biometric data or client vault keys.
import {generateAuthenticationOptions,generateRegistrationOptions,verifyAuthenticationResponse,verifyRegistrationResponse} from '@simplewebauthn/server'

function invalid(){throw Object.assign(Error('Passkey verification failed. Start again or use your account password.'),{status:401})}
function relyingParty(origin){
 const url=new URL(origin)
 const loopback=url.protocol==='http:'&&url.hostname==='localhost'
 if(url.origin!==origin||(!loopback&&url.protocol!=='https:')||url.hostname==='127.0.0.1')invalid()
 return url.hostname
}
const encode=bytes=>btoa(String.fromCharCode(...bytes))
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
export function wrappingKey(payload){
 if(typeof payload.unlock!=='string'||!/^[A-Za-z0-9+/]{43}=$/.test(payload.unlock))invalid()
 const raw=decode(payload.unlock)
 if(raw.length!==32||encode(raw)!==payload.unlock)invalid()
 return raw
}

export async function options(origin,account,session,writeKey,label=account){
 const rpID=relyingParty(origin)
 const request=await generateAuthenticationOptions({rpID,userVerification:'required',timeout:60000})
 const creation=session?await generateRegistrationOptions({
  rpName:'Artha',rpID,userName:label,attestationType:'none',timeout:60000,
  authenticatorSelection:{residentKey:'required',userVerification:'required'},
  supportedAlgorithmIDs:[-7,-257]
 }):undefined
 const pending={origin,account,session,writeKey,challenge:request.challenge,create:creation?.challenge,
  handle:creation?.user.id,until:Date.now()+(session?150000:90000)}
 return {pending,publicOptions:{request,creation}}
}

// Slots are per account and ceremony. Consume before verification, including failed attempts.
export function localChallenges(){
 const slots=new Map()
 return {
  async put(key,pending){
   for(const [id,p] of slots)if(p.until<=Date.now())slots.delete(id)
   if(slots.size>=512)slots.delete(slots.keys().next().value)
   slots.set(key,pending)
  },
  async take(key){
   const value=slots.get(key)
   slots.delete(key)
   return value
  }
 }
}
export function workerChallenges(bucket){
 async function replace(key,pending){
  const name='webauthn/'+key
  const prior=await bucket.get(name)
  if(!prior&&!pending)return
  const onlyIf=prior?{etagMatches:prior.etag}:{etagDoesNotMatch:'*'}
  if(!await bucket.put(name,JSON.stringify(pending),{onlyIf}))invalid()
  return !pending&&prior?prior.json():undefined
 }
 return {put:replace,take:key=>replace(key,null)}
}

function check(pending,origin,account,session,writeKey){
 if(!pending||!Number.isSafeInteger(pending.until)||pending.until<=Date.now()||pending.origin!==origin||pending.account!==account||
    pending.session!==session||pending.writeKey!==writeKey)invalid()
 return {expectedOrigin:origin,expectedRPID:relyingParty(origin),requireUserVerification:true}
}
function requireTopLevel(response){
 const json=JSON.parse(atob(response.response.clientDataJSON.replaceAll('-','+').replaceAll('_','/')))
 if(json.crossOrigin||json.topOrigin)invalid()
}
async function authenticate(pending,expected,assertion,credential,registration){
 if(assertion?.id!==credential.id||assertion.rawId!==credential.id||
    (assertion.response?.userHandle??(registration?credential.handle:null))!==credential.handle)invalid()
 requireTopLevel(assertion)
 const result=await verifyAuthenticationResponse({
  ...expected,response:assertion,expectedChallenge:pending.challenge,
  credential:{id:credential.id,publicKey:decode(credential.publicKey),counter:credential.counter}
 })
 if(!result.verified||!result.authenticationInfo.userVerified||pending.until<=Date.now())invalid()
 return result.authenticationInfo.newCounter
}

export async function registerPasskey(pending,origin,account,session,payload){
 try{
  if(!session)invalid()
  const expected=check(pending,origin,account,session,undefined)
  const response=payload.registration
  requireTopLevel(response)
  const result=await verifyRegistrationResponse({...expected,response,expectedChallenge:pending.create,supportedAlgorithmIDs:[-7,-257]})
  const info=result.registrationInfo
  if(!result.verified||!info?.userVerified||response.id!==info.credential.id||response.rawId!==response.id)invalid()
  const credential={id:info.credential.id,publicKey:encode(info.credential.publicKey),
   counter:info.credential.counter,handle:pending.handle,origin}
  // A second, fresh assertion proves possession before enabling the credential.
  credential.counter=await authenticate(pending,expected,payload.assertion,credential,true)
  return credential
 }catch{invalid()}
}

export async function verifyPasskey(pending,origin,account,payload,credential){
 try{
  const expected=check(pending,origin,account,undefined,payload.writeKey)
  if(!credential||credential.origin!==origin)invalid()
  return await authenticate(pending,expected,payload.assertion,credential,false)
 }catch{invalid()}
}
