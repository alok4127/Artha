// Offline operator snapshot for the small SQLite deployment. Never creates a plaintext staging copy.
import {DatabaseSync} from 'node:sqlite'
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {openSync,closeSync,fstatSync,existsSync,readFileSync,writeFileSync,statSync,readdirSync,realpathSync,renameSync,unlinkSync} from 'node:fs'
import {isAbsolute,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const magic=Buffer.from('Artha-DB-v1\0'),max=256*1024*1024
function backupKey(secret){
 if(typeof secret!=='string'||!/^[a-f0-9]{64}$/i.test(secret))throw Error('A separate 256-bit backup key is required.')
 return Buffer.from(secret,'hex')
}
function checkDatabase(db){
 const check=db.prepare('PRAGMA integrity_check').all()
 if(check.length!==1||Object.values(check[0])[0]!=='ok')throw Error('Database integrity check failed.')
 if(!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='accounts'").get())throw Error('Not an Artha account database.')
 const columns=db.prepare('PRAGMA table_info(accounts)').all().map(r=>r.name)
 if(!['id','email','salt','vault','version'].every(c=>columns.includes(c)))throw Error('Invalid Artha account database.')
}
function distinctPaths(source,target){
 if(!isAbsolute(source)||!isAbsolute(target)||resolve(source)===resolve(target)||existsSync(target))throw Error('Use absolute, distinct paths and a new destination file.')
}
export function encryptSnapshot(db,secret){
 const key=backupKey(secret)
 let raw
 try{
  checkDatabase(db)
  raw=db.serialize()
  if(raw.length>max)throw Error('Database exceeds offline snapshot size limit.')
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(magic)
  return Buffer.concat([magic,iv,cipher.update(raw),cipher.final(),cipher.getAuthTag()])
 }finally{key.fill(0);raw?.fill(0)}
}
export function decryptSnapshot(encrypted,secret){
 const key=backupKey(secret)
 let first,tail,raw,success=false,db
 try{
  if(encrypted.length<magic.length+12+16+100||encrypted.length>max+magic.length+28||!encrypted.subarray(0,magic.length).equals(magic))throw Error('Invalid Artha database snapshot.')
  const cipher=createDecipheriv('aes-256-gcm',key,encrypted.subarray(magic.length,magic.length+12));cipher.setAAD(magic);cipher.setAuthTag(encrypted.subarray(-16))
  first=cipher.update(encrypted.subarray(magic.length+12,-16));tail=cipher.final();raw=Buffer.concat([first,tail])
  db=new DatabaseSync(':memory:');db.deserialize(raw);checkDatabase(db);success=true
  return raw
 }catch{throw Error('Snapshot authentication or database integrity failed.')}
 finally{db?.close();key.fill(0);first?.fill(0);tail?.fill(0);if(!success)raw?.fill(0)}
}
export function snapshotFile(source,target,secret){
 distinctPaths(source,target)
 if(!existsSync(source)||statSync(source).size>max)throw Error('Source missing or exceeds snapshot limit.')
 // A stopped, checkpointed server is an explicit operational prerequisite. Do not copy WAL or journal files.
 if(['-wal','-journal','-shm'].some(s=>existsSync(source+s)))throw Error('Stop the server and checkpoint the database before taking a snapshot.')
 const db=new DatabaseSync(source,{readOnly:true})
 try{
  db.exec('BEGIN');const bytes=encryptSnapshot(db,secret);db.exec('COMMIT')
  writeFileSync(target,bytes,{flag:'wx',mode:0o600,flush:true})
 }finally{db.close()}
}
// Opt-in scheduled local snapshots. No silent overwrites or deletion; operators must
// configure offsite replication, retention and alerting before production approval.
export function scheduledSnapshot(db,dir,secret){
 if(!isAbsolute(dir)||!statSync(dir).isDirectory())throw Error('Backup directory must be an existing absolute directory.')
 if(readdirSync(dir).filter(n=>/^artha-scheduled-.*\.arthadb$/.test(n)).length>=30)throw Error('Scheduled backup quota reached; review retention.')
 const name='artha-scheduled-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(8).toString('hex')
 const partial=resolve(dir,name+'.partial'),target=resolve(dir,name+'.arthadb')
 let begun=false,created=false
 try{
  db.exec('BEGIN');begun=true
  const encrypted=encryptSnapshot(db,secret)
  db.exec('COMMIT');begun=false
  writeFileSync(partial,encrypted,{flag:'wx',mode:0o600,flush:true});created=true
  renameSync(partial,target);created=false
  return target
 }finally{
  if(begun)try{db.exec('ROLLBACK')}catch{}
  if(created)try{unlinkSync(partial)}catch{}
 }
}
export function scheduleBackups(db,file,env,report=console.error){
 const dir=env.ARTHA_BACKUP_DIR
 if(!dir&&!env.ARTHA_BACKUP_KEY&&!env.ARTHA_BACKUP_INTERVAL_MINUTES)return ()=>{}
 if(!dir||!isAbsolute(dir)||!statSync(dir).isDirectory()||realpathSync(dir)===realpathSync(resolve(file,'..')))throw Error('Use a dedicated, existing absolute backup directory separate from the database.')
 backupKey(env.ARTHA_BACKUP_KEY).fill(0)
 const minutes=Number(env.ARTHA_BACKUP_INTERVAL_MINUTES||1440)
 if(!Number.isInteger(minutes)||minutes<60||minutes>1440)throw Error('Backup interval must be 60 to 1440 minutes.')
 function run(){try{scheduledSnapshot(db,dir,env.ARTHA_BACKUP_KEY)}catch{report('Scheduled encrypted backup failed. Check backup storage and retention.')}}
 run()
 const timer=setInterval(run,minutes*60000);timer.unref()
 return ()=>clearInterval(timer)
}
export function restoreFile(source,target,secret){
 distinctPaths(source,target)
 const fd=openSync(source,'r')
 let raw
 try{
  const info=fstatSync(fd)
  if(!info.isFile()||info.size>max+magic.length+28)throw Error('Snapshot exceeds size limit.')
  raw=decryptSnapshot(readFileSync(fd),secret)
 }finally{closeSync(fd)}
 try{writeFileSync(target,raw,{flag:'wx',mode:0o600,flush:true})}finally{raw.fill(0)}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [command,source,target]=process.argv.slice(2)
 try{
  if(!source||!target||!['snapshot','restore'].includes(command))throw Error('Usage: node ops-backup.mjs snapshot|restore <absolute source> <new absolute destination>')
  if(command==='snapshot')snapshotFile(source,target,process.env.ARTHA_BACKUP_KEY)
  else restoreFile(source,target,process.env.ARTHA_BACKUP_KEY)
  console.log(command==='snapshot'?'Encrypted snapshot created.':'Recovered database written to a new file. Keep it offline until deletion reconciliation and review are complete.')
 }catch(e){console.error(e.message);process.exitCode=1}
}
