import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {service} from './server.mjs'
import app from './hosted/dist/server/index.js'

test('Built isolated parser accepts synthetic CSV bytes and rejects false encoding, oversize files and concealed formulas',async t=>{
 const workers=readdirSync('dist/assets').filter(name=>/^csv-worker-[\w-]+\.js$/.test(name))
 assert.equal(workers.length,1)
 const file='dist/assets/'+workers[0]
 let reply
 const previous=globalThis.postMessage,previousHandler=globalThis.onmessage
 globalThis.postMessage=value=>{reply=value}
 t.after(()=>{globalThis.postMessage=previous;globalThis.onmessage=previousHandler})
 await import(pathToFileURL(resolve(file)).href)
 const parse=data=>{reply=undefined;globalThis.onmessage({data});return reply}
 const raw=new TextEncoder().encode('Date,Description,Amount\n2026-12-01,Test grocery,-10.05').buffer
 assert.equal(parse(raw).entries[0].amount,-1005)
 assert.match(parse(new Uint8Array([0xff]).buffer).error,/UTF-8/)
 assert.match(parse(new ArrayBuffer(5000001)).error,/5 MB/)
 assert.match(parse(new TextEncoder().encode('Date,Description,Amount\n2026-12-01,\u200b=1+2,-10').buffer).error,/CSV record/)
 const path='/assets/'+workers[0]
 const source=readFileSync(file,'utf8')
 const server=service(':memory:',{env:{}});server.listen(0,'127.0.0.1');await once(server,'listening')
 t.after(()=>new Promise(r=>server.close(r)))
 const local=await fetch('http://127.0.0.1:'+server.address().port+path)
 const hosted=await app.fetch(new Request('https://artha.example.test'+path),{})
 for(const response of [local,hosted]){
  assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/javascript/)
  assert.match(response.headers.get('content-security-policy'),/worker-src 'self'/)
  assert.equal(await response.text(),source)
 }
})
