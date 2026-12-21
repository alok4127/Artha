import {valid} from './validate.mjs'
import type {Book} from './ledger'
const prefix=new TextEncoder().encode('Artha-1:')
export async function key(password:string,salt:Uint8Array<ArrayBuffer>){
 const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function encodeBackup(book:Book,password:string){
 if(password.length<12)throw Error('Use at least 12 characters.')
 if(!valid(book))throw Error('Check the ledger before creating a backup.')
 const bytes=new TextEncoder().encode(JSON.stringify(book))
 if(bytes.length>5900000)throw Error('This ledger exceeds the vault restore limit. Reduce its size before exporting.')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(password,salt),bytes)
 return new Blob([prefix,salt,iv,data],{type:'application/octet-stream'})
}
export async function decodeBackup(file:Blob,password:string):Promise<Book>{
 if(file.size>6100000||file.size<52)throw Error('Check your Artha backup file.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 if(!prefix.every((v,i)=>bytes[i]===v))throw Error('Choose an Artha backup file.')
 try{
  const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36)},await key(password,bytes.slice(8,24)),bytes.slice(36))
  const book=JSON.parse(new TextDecoder().decode(data))
  if(!valid(book))throw Error()
  return book
 }catch{throw Error('Incorrect backup password or damaged backup.')}
}
