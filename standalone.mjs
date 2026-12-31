import {readFileSync,writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
import {checkBuild} from './public-assets.mjs'
checkBuild('dist')
const read=path=>readFileSync('dist/'+path,'utf8')
const page=read('index.html').replace(/<link[^>]+rel="(?:manifest|icon)"[^>]*>/g,'').replace(/<link rel="stylesheet" crossorigin href="\/(.*?)">/,(_,p)=>'<style>'+read(p)+'</style>')
// Vite emits an import.meta.url reference for the served CSV worker. Offline mode never starts that worker.
const js=read(page.match(/src="\/(.*?)"/)[1]).replace(/(\/assets\/csv-worker-[\w-]+\.js["'`],)(?:["'`]{2}\+)?import\.meta\.url/g,'$1location.href')
const entry=page.match(/src="\/(assets\/index-[\w-]+\.js)"/)?.[1]
const tag='<script type="module" crossorigin src="/'+entry+'"></script>'
if(!entry||!page.includes(tag))throw Error('Unexpected Vite entry tag')
// Encode HTML parser delimiters inside the trusted compiled JavaScript.
const inline=js.replace(/<(?=\/?script|!--)/gi,'\\x3c')
const html=page.replace('<html ', '<html data-standalone="true" ').replace(tag,'').replace('</body>',()=>'<script>'+inline+'</script></body>')
if(!html.includes('data-standalone="true"'))throw Error('Missing standalone edition marker')
new Script(html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>')))
writeFileSync('Artha.html',html)
