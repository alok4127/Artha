import {parseCSV,type Entry} from './ledger'
// Dedicated client worker: only the selected CSV bytes enter, only validated rows or a controlled error leave.
const scope=globalThis as unknown as {onmessage:(e:MessageEvent<ArrayBuffer>)=>void,postMessage:(value:{entries:Entry[]}|{error:string})=>void}
scope.onmessage=e=>{
 if(e.origin && e.origin!==globalThis.location.origin)return
 try{
  if(!(e.data instanceof ArrayBuffer)||!e.data.byteLength||e.data.byteLength>5000000)throw Error('Choose a non-empty CSV under 5 MB.')
  let text:string
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(e.data)}catch{throw Error('Choose a valid UTF-8 CSV.')}
  scope.postMessage({entries:parseCSV(text)})
 }catch(error){scope.postMessage({error:error instanceof Error?error.message:'CSV validation failed.'})}
}
