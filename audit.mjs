// Integrity-protected security events. Never accept request bodies, headers, tokens, financial records or arbitrary labels.
const auditEncoder=new TextEncoder()
const auditHex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
const auditBytes=hex=>Uint8Array.from(hex.match(/../g),x=>parseInt(x,16))
const auditActions=new Set(['passkey-add','passkey-remove','device','unlink','password','spares','setup','enable','disable','revoke','others','email','verify','delete','rekey','export','restore','broker','print'])
export function auditOperation(path,method,action){
 if(method==='POST'&&path==='/api/passkey-options')return 'passkey.options'
 if(method==='POST'&&path==='/api/passkey-login')return 'passkey.login'
 if(method==='POST'&&['/api/register','/api/login','/api/reset','/api/rotate','/api/logout'].includes(path))return path.slice(5)
 if(path==='/api/security'&&method==='POST')return 'security.'+(auditActions.has(action)?action:'unknown')
 if(path==='/api/book'&&['GET','PUT'].includes(method))return method==='GET'?'vault.read':'vault.write'
 return null
}
async function auditMac(secret,value){
 const key=await crypto.subtle.importKey('raw',auditBytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
 return auditHex(await crypto.subtle.sign('HMAC',key,auditEncoder.encode(value)))
}
export function auditConfig(env,sink){
 const secret=env.ARTHA_AUDIT_KEY
 if(!secret&&!sink&&env.ARTHA_SECURITY_MODE!=='production')return undefined
 if(typeof secret!=='string'||!/^[a-f0-9]{64}$/i.test(secret)||!sink)throw Object.assign(Error('Security audit configuration is unavailable.'),{status:503})
 return {async begin(operation,subject){
  if(!operation)return undefined
  const id=crypto.randomUUID()
  const actor=subject?await auditMac(secret,'artha-audit-actor-v1:'+subject):null
  async function append(phase,status){
   const event={schema:1,id,at:new Date().toISOString(),operation,actor,phase,status}
   const mac=await auditMac(secret,'artha-audit-event-v1:'+JSON.stringify(event))
   try{await sink({event,mac})}catch{throw Object.assign(Error('Security audit storage unavailable.'),{status:503})}
  }
  await append('attempt',null)
  return status=>append('result',status)
 }}
}
export async function verifyAuditEvent(secret,entry){
 if(!/^[a-f0-9]{64}$/i.test(secret||'')||!/^[a-f0-9]{64}$/i.test(entry?.mac||''))return false
 try{
  const {schema,id,at,operation,actor,phase,status}=entry.event
  if(Object.keys(entry.event).length!==7||schema!==1||typeof id!=='string'||!Number.isFinite(Date.parse(at))||typeof operation!=='string'||!(actor===null||/^[a-f0-9]{64}$/.test(actor))||!['attempt','result'].includes(phase)||!(phase==='attempt'?status===null:Number.isInteger(status)&&status>=100&&status<=599))return false
  const key=await crypto.subtle.importKey('raw',auditBytes(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  return crypto.subtle.verify('HMAC',key,auditBytes(entry.mac),auditEncoder.encode('artha-audit-event-v1:'+JSON.stringify({schema,id,at,operation,actor,phase,status})))
 }catch{return false}
}
