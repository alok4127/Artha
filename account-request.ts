import type {Packet} from './secure.ts'

type Change={id:string|number,version:number,book:Packet}

export async function requestAccount(path:string,data?:unknown,signal?:AbortSignal){
 const timeout=AbortSignal.timeout(30000)
 const controller=new AbortController()
 const stop=()=>controller.abort()
 if(signal?.aborted)stop()
 signal?.addEventListener('abort',stop,{once:true})
 timeout.addEventListener('abort',stop,{once:true})
 let response:Response,result
 try{
  response=await fetch('/api/'+path,{signal:controller.signal,redirect:'error',credentials:'same-origin',cache:'no-store',
   ...data===undefined?{}:{method:path==='book'?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}})
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error()
  result=await response.json()
  if(!result||typeof result!=='object'||Array.isArray(result))throw Error()
 }catch{
  if(signal?.aborted)throw Error('Session ended. Sign in again to review your records.')
  const reason=timeout.aborted?'Request timed out.':'Could not confirm a response from Artha.'
  throw Object.assign(Error(reason+(data===undefined?' Check the connection and retry.':' The change may have completed. Check the latest records before retrying.')),{uncertain:data!==undefined})
 }finally{
  signal?.removeEventListener('abort',stop)
  timeout.removeEventListener('abort',stop)
 }
 if(!response.ok)throw Object.assign(Error(result.error||'Request failed. Please try again.'),{status:response.status})
 return result
}

// A lost acknowledgement must never cause a second PUT. Confirm the exact ciphertext with a read.
export async function saveAccount(change:Change,signal:AbortSignal){
 try{
  const result=await requestAccount('book',change,signal)
  if(result.version!==change.version+1)throw Object.assign(Error('Could not confirm the save. Review your records before retrying.'),{uncertain:true})
  return result
 }catch(error){
  if(!(error as {uncertain?:boolean}).uncertain||signal.aborted)throw error
  const latest=await requestAccount('book',undefined,signal).catch(()=>undefined)
  if(!signal.aborted&&latest?.id===change.id&&latest.version===change.version+1&&
    latest.book&&Object.keys(latest.book).length===Object.keys(change.book).length&&
    Object.entries(change.book).every(([key,value])=>latest.book[key]===value)){
   return {version:latest.version}
  }
  throw error
 }
}
