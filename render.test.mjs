import test from 'node:test'
import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
const src=readFileSync('main.tsx','utf8').replace(/^import '.+\.css'$/gm,'').split("createRoot(document")[0]
const require=createRequire(import.meta.url)
const greetings=[11,12,17].map(hour=>[0,'Sample monthly plan',hour])
const pages=['Transactions','Budgets','Goals','Investments','Reports','Financial guide','Security Centre'].map((title,i)=>[i+1,title,12])
for(const [i,title,hour] of [...greetings,...pages]){
 test('Render '+title+' at '+hour,()=>{
 const contents=src.replace('const now=new Date()', 'const now=new Date(2026,6,15,'+hour+')').replace('[page,go]=useState(0)','[page,go]=useState('+i+')')+"\ncapture(require('react-dom/server').renderToStaticMarkup(<App/>))"
 const result=buildSync({stdin:{contents,loader:'tsx',resolveDir:process.cwd()},jsx:'automatic',bundle:true,packages:'external',platform:'node',write:false,format:'cjs'})
 let html; Function('require','localStorage','capture',result.outputFiles[0].text)(require,{getItem:()=>null},s=>html=s)
 assert.ok(html.includes('<h1>'+title+'</h1>'))
 assert.equal(html.split('<strong>Artha</strong><em>Give your money a purpose.</em>').length,2)
 assert.ok(!html.includes('NaN'))
 if(!i)assert.ok(!html.includes('Alok Ramteke'))
 if(!i)for(const text of ['₹35,000','₹21,500','₹13,500','₹12,00,000','60%','25%'])assert.ok(html.includes(text),text)
 })
}

