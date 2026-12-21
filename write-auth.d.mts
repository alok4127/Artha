import type {Packet} from './secure'
export function rekeyDigest(id:string|number,version:number,book:Packet):Promise<string>
export function createWriteKey():Promise<{publicKey:string,privateKey:CryptoKey}>
export function writeSignature(key:CryptoKey,id:string|number,version:number,book:Packet):Promise<string>
export function validateWriteKey(value:unknown):Promise<string|undefined>
export function requireWriteProof(publicKey:string|undefined,payload:{id:string|number,version:number,book:Packet,signature?:string}):Promise<void>
