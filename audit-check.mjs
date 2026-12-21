import {createReadStream,statSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {pathToFileURL} from 'node:url'
import {verifyAuditEvent} from './audit.mjs'

// Accept only redacted audit records. Report counts, never identities, credentials or raw events.
export async function inspectAudit(records,key,{now=Date.now()}={}){
 if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('A valid independent audit key is required.')
 const result={events:0,invalid:0,duplicates:0,incomplete:0,mismatched:0,failedAuthenticationLastHour:0,rejectedWritesLastHour:0}
 const pairs=new Map()
 for await(const record of records){
  if(++result.events>250000)throw Error('Audit review exceeds record limit; review bounded time partitions.')
  if(!await verifyAuditEvent(key,record)){result.invalid++;continue}
  const e=record.event,pair=pairs.get(e.id)||{}
  if(pair[e.phase]){result.duplicates++;continue}
  pair[e.phase]=e;pairs.set(e.id,pair)
  if(e.phase==='result'&&Date.parse(e.at)<=now&&Date.parse(e.at)>now-3600000){
   if(['login','passkey.login','register','reset','rotate'].includes(e.operation)&&[401,403,429].includes(e.status))result.failedAuthenticationLastHour++
   if(e.operation==='vault.write'&&[401,403,429].includes(e.status))result.rejectedWritesLastHour++
  }
 }
 for(const {attempt,result:outcome} of pairs.values()){
  if(!attempt||!outcome){result.incomplete++;continue}
  if(attempt.actor!==outcome.actor||attempt.operation!==outcome.operation||Date.parse(attempt.at)>Date.parse(outcome.at))result.mismatched++
 }
 result.healthy=!(result.invalid||result.duplicates||result.incomplete||result.mismatched)
 return result
}
export async function checkAuditFile(file,key){
 if(statSync(file).size>128*1024*1024)throw Error('Audit file exceeds review limit; review bounded time partitions.')
 const lines=createInterface({input:createReadStream(file,{encoding:'utf8'}),crlfDelay:Infinity})
 async function* records(){for await(const line of lines){if(!line.trim())continue;try{yield JSON.parse(line)}catch{yield null}}}
 return inspectAudit(records(),key)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==3)throw Error('Usage: node audit-check.mjs <audit JSONL file>')
  const result=await checkAuditFile(process.argv[2],process.env.ARTHA_AUDIT_KEY)
  console.log(JSON.stringify(result,null,2));if(!result.healthy)process.exitCode=1
 }catch(e){console.error(e.message);process.exitCode=1}
}
