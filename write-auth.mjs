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
