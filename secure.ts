import {key} from './backup.ts'
import {valid} from './validate.mjs'
import type {Book} from './ledger'
export type Packet={salt:string,iv:string,data:string}&({format:'artha-v1'}|{format:'artha-v2',wrapIV:string,wrapped:string})
async function dataKey(material:Uint8Array<ArrayBuffer>){
 try{return await crypto.subtle.importKey('raw',material,{name:'AES-GCM'},false,['encrypt','decrypt'])}
 finally{material.fill(0)}
}
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
function encode(a:Uint8Array){
 let s=''
 for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192))
 return btoa(s)
}
export async function vault(id:string|number,password:string,saved?:string){
 if(password.length<15)throw Error('Use at least 15 characters.')
 const salt=saved?bytes(saved):crypto.getRandomValues(new Uint8Array(16))
 if(salt.length!==16)throw Error('Invalid vault salt.')
 return buildVault(id,salt,await key(password,salt))
}
export async function fromMaterial(id:string|number,raw:Uint8Array<ArrayBuffer>,saved:string){
 return buildVault(id,bytes(saved),await dataKey(raw))
}
function buildVault(id:string|number,salt:Uint8Array<ArrayBuffer>,secret:CryptoKey){
 const aad=(purpose:string)=>new TextEncoder().encode(purpose+'/'+id)
 return {
  async seal(book:Book):Promise<Packet>{
   if(!valid(book))throw Error('Check amounts, dates and descriptions. Maximum 30,000 transactions.')
   const plain=new TextEncoder().encode(JSON.stringify(book))
   if(plain.length>5900000)throw Error('Reduce the size of your records.')
   const iv=crypto.getRandomValues(new Uint8Array(12))
   const wrapIV=crypto.getRandomValues(new Uint8Array(12)),rawKey=crypto.getRandomValues(new Uint8Array(32))
   const wrapped=await crypto.subtle.encrypt({name:'AES-GCM',iv:wrapIV,additionalData:aad('artha-v2/key')},secret,rawKey)
   const dek=await dataKey(rawKey)
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad('artha-v2/book')},dek,plain)
   return {format:'artha-v2',salt:encode(salt),iv:encode(iv),wrapIV:encode(wrapIV),wrapped:encode(new Uint8Array(wrapped)),data:encode(new Uint8Array(data))}
  },
  async open(p:Packet):Promise<Book>{
   try{
    if(!['artha-v1','artha-v2'].includes(p.format)||p.salt!==encode(salt)||bytes(p.iv).length!==12)throw Error()
    let dek=secret
    if(p.format==='artha-v2'){
     if(bytes(p.wrapIV).length!==12||bytes(p.wrapped).length!==48)throw Error()
     const rawKey=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(p.wrapIV),additionalData:aad('artha-v2/key')},secret,bytes(p.wrapped))
     dek=await dataKey(new Uint8Array(rawKey))
    }
    const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(p.iv),additionalData:aad(p.format==='artha-v2'?'artha-v2/book':'artha-v1')},dek,bytes(p.data))
    const book=JSON.parse(new TextDecoder().decode(raw))
    if(!valid(book))throw Error()
    return book
   }catch{throw Error('Incorrect passphrase or damaged records. Nothing was changed.')}
  }
 }
}
export type Vault=Awaited<ReturnType<typeof vault>>
