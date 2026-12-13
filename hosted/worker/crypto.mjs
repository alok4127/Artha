const utf8=new TextEncoder()
export const bytes=n=>crypto.getRandomValues(new Uint8Array(n))
export const hex=data=>Array.from(new Uint8Array(data),i=>i.toString(16).padStart(2,'0')).join('')
export const digest=async s=>hex(await crypto.subtle.digest('SHA-256',utf8.encode(s)))
export function binary(s){
 if(typeof s!=='string'||!/^[0-9a-f]+$/i.test(s)||s.length%2)throw Error()
 return Uint8Array.from(s.match(/../g),x=>parseInt(x,16))
}
export async function derive(password,salt){
 let raw=utf8.encode(password)
 for(let round=0;round<6;round++){
  const key=await crypto.subtle.importKey('raw',raw,'PBKDF2',false,['deriveBits'])
  raw=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',iterations:100000,salt:utf8.encode(salt+'-'+round),hash:'SHA-256'},key,256))
 }
 return raw
}
const aes=key=>crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt','decrypt'])
export async function seal(key,obj){
 const iv=bytes(12)
 const data=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(key),utf8.encode(JSON.stringify(obj))))
 let text=''
 for(let i=0;i<data.length;i+=8192)text+=String.fromCharCode(...data.subarray(i,i+8192))
 return {iv:hex(iv),data:btoa(text)}
}
export async function unseal(key,box){
 const result=await crypto.subtle.decrypt({name:'AES-GCM',iv:binary(box.iv)},await aes(key),Uint8Array.from(atob(box.data),c=>c.charCodeAt(0)))
 return JSON.parse(new TextDecoder().decode(result))
}
