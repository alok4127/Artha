import {empty,type Book} from './ledger.ts'
import type {Packet} from './secure.ts'
import {valid} from './validate.mjs'

// The single-file build can also be served over HTTPS without an account API or CSV worker.
export const standalone=(typeof location!=='undefined'&&location.protocol==='file:')||
 (typeof document!=='undefined'&&document.documentElement?.dataset?.standalone==='true')

export const storage='artha.private.v1'
export const conflict='Offline records changed elsewhere. Reload to unlock the latest copy. Nothing was overwritten.'

// Keep the exact original string as the revision, including whitespace in legacy files.
export function parseOffline(raw:string|null):Book|Packet{
 if(raw===null)return empty()
 try{
  const value=JSON.parse(raw)
  if(value&&typeof value==='object'&&!Array.isArray(value)){
   if(!('format' in value)&&valid(value))return value
   if(['artha-v1','artha-v2'].includes(value.format)&&['iv','salt','data'].every(k=>typeof value[k]==='string'&&value[k]))return value
  }
 }catch{}
 throw Error('These offline records cannot be read. Keep this browser’s storage intact and check your encrypted backup.')
}

export function checkRevision(store:Pick<Storage,'getItem'>,expected:string|null){
 if(store.getItem(storage)!==expected)throw Error(conflict)
}

// Compare and commit within one lock. Encryption happens before the lock is acquired.
// Browsers without Web Locks still check for a stale revision immediately before writing.
export async function commitOffline(expected:string|null,packet:Packet,active:()=>boolean,
 store:Pick<Storage,'getItem'|'setItem'>=localStorage,locks:Pick<LockManager,'request'>|undefined=globalThis.navigator?.locks){
 const encoded=JSON.stringify(packet)
 function write(){
  if(!active())throw Error('The vault is locked. Unlock it again before saving.')
  checkRevision(store,expected)
  try{store.setItem(storage,encoded)}
  catch{throw Error('Could not save in this browser. Check available storage and permissions, then retry. Do not clear your browser data.')}
  return encoded
 }
 return locks?locks.request(storage,write):write()
}
