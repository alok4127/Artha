import {readFileSync,writeFileSync,copyFileSync,readdirSync} from 'node:fs'
import {build} from 'esbuild'
// The existing runtime image already includes dist. Keep the verifier out of browser assets.
await build({entryPoints:['passkeys.mjs'],outfile:'dist/passkeys.mjs',bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'inline'})
const read=p=>readFileSync(p,'utf8')
const server=read('server.mjs')
const validation=server.slice(server.indexOf('function valid('),server.indexOf('async function body('))
if(!validation.startsWith('function valid('))throw Error('Missing validation')
writeFileSync('hosted/worker/validation.mjs','export '+validation)
copyFileSync('security.mjs','hosted/worker/security.mjs')
copyFileSync('write-auth.mjs','hosted/worker/write-auth.mjs')
copyFileSync('audit.mjs','hosted/worker/audit.mjs')
copyFileSync('stocks.mjs','hosted/worker/stocks.mjs')
copyFileSync('market.mjs','hosted/worker/market.mjs')
const index=read('dist/index.html'),assets={'/':index}
for(const [,path] of index.matchAll(/(?:src|href)="(\/assets\/[\w.-]+)"/g))assets[path]=read('dist'+path)
if(Object.keys(assets).length!==3)throw Error('Check asset manifest')
const workers=readdirSync('dist/assets').filter(name=>/^csv-worker-[a-zA-Z0-9_-]+\.js$/.test(name))
if(workers.length!==1)throw Error('Expected one CSV parser worker')
assets['/assets/'+workers[0]]=read('dist/assets/'+workers[0])
for(const path of ['/manifest.webmanifest','/artha.svg'])assets[path]=read('dist'+path)
writeFileSync('hosted/worker/assets.mjs','export const assets='+JSON.stringify(assets)+';\n')
await import('./hosted/build.mjs')
