import {readFileSync,writeFileSync,mkdirSync,copyFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('dist/server',{recursive:true})
// An ordinary source checkout must not require or publish a live hosting project binding.
if(existsSync('.openai/hosting.json')){
 mkdirSync('dist/.openai',{recursive:true})
 copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
}
let worker=readFileSync('worker/index.mjs','utf8')
const modules=['crypto','security','write-auth','audit','stocks','market','validation','assets']
worker=worker.replace(/^import .+$/gm,'')
const source=modules.map(m=>readFileSync('worker/'+m+'.mjs','utf8').replace(/^export /gm,'')).join('\n')
writeFileSync('dist/server/index.js',source+'\n'+worker)
const app=(await import('./dist/server/index.js')).default
const page=await app.fetch(new Request('https://artha.example.test/'),{})
if(page.status!==200||!(await page.text()).includes('Give your money a purpose.'))throw Error('Invalid bundle')
console.log('Validated worker and embedded assets')
