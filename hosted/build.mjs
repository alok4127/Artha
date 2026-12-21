import {build} from 'esbuild'
import {mkdirSync,copyFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('dist/server',{recursive:true})
// An ordinary source checkout must not require or publish a live hosting project binding.
if(existsSync('.openai/hosting.json')){
 mkdirSync('dist/.openai',{recursive:true})
 copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
}
await build({absWorkingDir:process.cwd(),entryPoints:['worker/index.mjs'],outfile:'dist/server/index.js',bundle:true,platform:'browser',format:'esm',target:'es2022',legalComments:'inline'})
const app=(await import('./dist/server/index.js')).default
const page=await app.fetch(new Request('https://artha.example.test/'),{})
if(page.status!==200||!(await page.text()).includes('Give your money a purpose.'))throw Error('Invalid bundle')
console.log('Validated worker and embedded assets')
