import {createCipheriv,createDecipheriv,randomBytes,scrypt} from 'node:crypto'
import {promisify} from 'node:util'
const derive=promisify(scrypt)
export const makeKey=(password,salt)=>derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
export function seal(data,key){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 const body=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),body])
}
export function unseal(bytes,key){
 const cipher=createDecipheriv('aes-256-gcm',key,bytes.slice(0,12))
 cipher.setAuthTag(bytes.slice(12,28))
 return JSON.parse(Buffer.concat([cipher.update(bytes.slice(28)),cipher.final()]).toString())
}
export function recovery(key){
 const secret=randomBytes(32)
 return {code:secret.toString('hex').match(/.{8}/g).join('-'),wrapped:seal(key.toString('hex'),secret)}
}
export function unlock(code,wrapped){
 const key=String(code).replace(/[-\s]/g,'')
 if(!/^[a-f0-9]{64}$/i.test(key))throw Error()
 return Buffer.from(unseal(wrapped,Buffer.from(key,'hex')),'hex')
}
