// Session-bound proof of possession for encrypted ledger writes. No financial plaintext or private key crosses the API.
const text=new TextEncoder()
const decode=(value,length)=>{
 if(typeof value!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Invalid encoding')
 const raw=Uint8Array.from(atob(value),c=>c.charCodeAt(0))
 if(raw.length!==length||btoa(String.fromCharCode(...raw))!==value)throw Error('Invalid encoding')
 return raw
}
const encode=raw=>btoa(String.fromCharCode(...new Uint8Array(raw)))
const message=(id,version,book)=>text.encode(JSON.stringify(['artha-write-v1',String(id),version,book.format,book.salt,book.iv,book.data,book.wrapIV??null,book.wrapped??null]))
// Authorize one specific replacement envelope. Never send the vault passphrase to the server.
export async function rekeyDigest(id,version,book){
 return encode(await crypto.subtle.digest('SHA-256',message(id,version,book)))
}
export function rekeyGrant(payload,version,strict){
 const digest=payload.rekeyDigest
 // A development-only compatibility path supports the previous local account client.
 if(strict||digest!==undefined){
  try{decode(digest,32)}catch{throw Object.assign(Error('Reload Artha and verify the vault change again.'),{status:400})}
 }
 return {version,digest,until:Date.now()+60000}
}
export async function requireRekey(session,payload,strict){
 const grant=session.rekey
 const digest=await rekeyDigest(payload.id,payload.version,payload.book)
 if(!grant||grant!==session.rekey||grant.version!==payload.version||!(grant.until>Date.now())||
    ((strict||grant.digest!==undefined)&&grant.digest!==digest)){
  throw Object.assign(Error('Verify your identity for this vault change.'),{status:403})
 }
}

export async function createWriteKey(){
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
 return {publicKey:encode(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:pair.privateKey}
}
export async function writeSignature(key,id,version,book){
 return encode(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,message(id,version,book)))
}
export async function validateWriteKey(value){
 if(value===undefined)return undefined
 try{await crypto.subtle.importKey('raw',decode(value,65),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);return value}
 catch{throw Object.assign(Error('Invalid session write key.'),{status:400})}
}
export async function requireWriteProof(publicKey,payload){
 try{
  const key=await crypto.subtle.importKey('raw',decode(publicKey,65),{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,decode(payload.signature,64),message(payload.id,payload.version,payload.book)))throw Error()
 }catch{throw Object.assign(Error('Sign in again to authorise changes to your vault.'),{status:403})}
}
