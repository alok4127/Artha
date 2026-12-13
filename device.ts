import {fromMaterial,type Packet} from './secure.ts'
export type DeviceLink={credential:string,salt:string,iv:string,cipher:string}
const b64=(a:ArrayBuffer)=>btoa(String.fromCharCode(...new Uint8Array(a)))
const binary=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
const rand=()=>crypto.getRandomValues(new Uint8Array(32))
const text=(s:string)=>new TextEncoder().encode(s)
const linkContext=(id:string|number,salt:string,credential:string)=>text(JSON.stringify(['artha-device-v1',id,salt,credential]))
async function prfKey(result:BufferSource){
 const bytes=new Uint8Array(result instanceof ArrayBuffer?result:result.buffer,result instanceof ArrayBuffer?0:result.byteOffset,result.byteLength)
 if(bytes.length!==32)throw Error('Invalid authenticator response.')
 try{return await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])}
 finally{bytes.fill(0)}
}
export async function protectDeviceKey(id:string|number,book:Packet,password:string,credential:string,prf:BufferSource){
 const source=await crypto.subtle.importKey('raw',text(password),'PBKDF2',false,['deriveBits'])
 const material=await crypto.subtle.deriveBits({name:'PBKDF2',salt:binary(book.salt),iterations:600000,hash:'SHA-256'},source,256)
 try{
  await (await fromMaterial(id,new Uint8Array(material.slice(0)),book.salt)).open(book)
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:linkContext(id,book.salt,credential)},await prfKey(prf),material)
  return {salt:book.salt,credential,iv:b64(iv.buffer),cipher:b64(cipher)}
 }finally{new Uint8Array(material).fill(0)}
}
export async function recoverDeviceKey(id:string|number,link:DeviceLink,prf:BufferSource){
 const material=await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(link.iv),additionalData:linkContext(id,link.salt,link.credential)},await prfKey(prf),binary(link.cipher))
 return fromMaterial(id,new Uint8Array(material),link.salt)
}
export function available(){return typeof window!=='undefined'&&window.isSecureContext&&location.protocol!=='file:'&&typeof PublicKeyCredential!=='undefined'&&!!navigator.credentials}
async function assertDevice(id:string|number,salt:string,credential:string){
 const item=await navigator.credentials.get({publicKey:{challenge:rand(),timeout:60000,userVerification:'required',
  allowCredentials:[{type:'public-key',id:binary(credential)}],extensions:{prf:{eval:{first:linkContext(id,salt,credential)}}}}}) as PublicKeyCredential|null
 const result=item?.getClientExtensionResults().prf?.results?.first
 if(!item||b64(item.rawId)!==credential||!result)throw Error('This passkey cannot unlock the vault. Use the vault passphrase.')
 return result
}
export async function createDevice(id:string|number,book:Packet,password:string){
 const item=await navigator.credentials.create({publicKey:{
  challenge:rand(),rp:{name:'Artha'},user:{id:rand(),name:'Artha vault',displayName:'Artha vault'},
  pubKeyCredParams:[{alg:-7,type:'public-key'},{alg:-257,type:'public-key'}],
  timeout:60000,attestation:'none',authenticatorSelection:{userVerification:'required',residentKey:'preferred'},extensions:{prf:{}}
 }}) as PublicKeyCredential|null
 if(!item?.getClientExtensionResults().prf?.enabled)throw Error('PRF is unavailable on this authenticator. No vault key was linked.')
 const credential=b64(item.rawId)
 return protectDeviceKey(id,book,password,credential,await assertDevice(id,book.salt,credential))
}
export async function openDevice(id:string|number,link:DeviceLink){
 return recoverDeviceKey(id,link,await assertDevice(id,link.salt,link.credential))
}
