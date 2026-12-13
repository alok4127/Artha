import {existsSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'

export function lockIssues(manifest,lock){
 const issues=[]
 if(!lock?.packages?.['']||lock.lockfileVersion!==3)return ['Missing or invalid npm v3 lockfile.']
 for(const field of ['dependencies','devDependencies']){
  const expected=manifest[field]||{},actual=lock.packages[''][field]||{}
  if(Object.keys(expected).length!==Object.keys(actual).length||Object.entries(expected).some(([name,spec])=>actual[name]!==spec))issues.push('Lockfile does not match '+field+'.')
 }
 for(const [name,entry] of Object.entries(lock.packages)){
  if(!name)continue
  const digest=typeof entry.integrity==='string'&&/^sha512-[A-Za-z0-9+/]+={0,2}$/.test(entry.integrity)?entry.integrity.slice(7):''
  const bytes=Buffer.from(digest,'base64')
  if(entry.link||bytes.length!==64||bytes.toString('base64')!==digest||typeof entry.resolved!=='string'||!entry.resolved.startsWith('https://registry.npmjs.org/'))issues.push('Dependency lacks registry-backed integrity: '+name)
 }
 if(Object.keys(lock.packages).length<2)issues.push('Lockfile contains no dependency records.')
 return issues
}
export function preflight(root){
 const problems=[]
 const manifest=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8'))
 const lockPath=resolve(root,'package-lock.json')
 if(!existsSync(lockPath))problems.push('Registry-backed package-lock.json is missing.')
 else try{problems.push(...lockIssues(manifest,JSON.parse(readFileSync(lockPath,'utf8'))))}catch{problems.push('Package lockfile could not be parsed.')}
 try{
  const gitRoot=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()
  if(resolve(gitRoot)!==resolve(root))problems.push('Main project must have its own private source repository.')
 }catch{problems.push('Main project is not under Git version control.')}
 return problems
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const root=fileURLToPath(new URL('.',import.meta.url)),issues=preflight(root)
 if(issues.length){console.error('Release preflight blocked:\n- '+issues.join('\n- '));process.exitCode=1}
 else console.log('Source and lockfile preflight passed. Dependency audit, tests and independent release approval remain required.')
}
