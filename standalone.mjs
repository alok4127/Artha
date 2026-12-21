import {readFileSync,writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
const read=path=>readFileSync('dist/'+path,'utf8')
const page=read('index.html').replace(/<link[^>]+rel="(?:manifest|icon)"[^>]*>/g,'').replace(/<link rel="stylesheet" crossorigin href="\/(.*?)">/,(_,p)=>'<style>'+read(p)+'</style>')
// Vite emits an import.meta.url reference for the served CSV worker. Offline mode never starts that worker.
const js=read(page.match(/src="\/(.*?)"/)[1]).replace(/(\/assets\/csv-worker-[\w-]+\.js["'`],)(?:["'`]{2}\+)?import\.meta\.url/g,'$1location.href')
const html=page.replace(/<script.*?<\/script>/,'').replace('</body>',()=>'<script>'+js.replaceAll('</script','<\\/script')+'</script></body>')
new Script(html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>')))
writeFileSync('Artha.html',html)
