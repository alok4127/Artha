// Browser integration against isolated Node and Worker fixtures. Never open a user's browser profile.
import {chromium} from 'playwright-core'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {authenticatorCode} from './security.mjs'
import {service} from './server.mjs'
import {setup} from './hosted/fixture.mjs'
import worker from './hosted/dist/server/index.js'

const axe=readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'),'utf8')
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']})
try{
 for(const target of ['Node','Worker']){
  const local=target==='Node'
  let mailCode,codes=[]
  const actualFetch=globalThis.fetch
  const fixture=setup(local?{}:{ARTHA_SECURITY_MODE:'staging',ARTHA_MAIL_KEY:'synthetic',ARTHA_MAIL_FROM:'qa@example.test'})
  if(!local)globalThis.fetch=async (url,options)=>{
   assert.equal(url,'https://api.resend.com/emails')
   mailCode=JSON.parse(options.body).text.match(/[0-9a-f]{16}/)[0]
   return Response.json({id:'synthetic'})
  }
  const server=local?service(':memory:',{env:{}}):null
  if(server){server.listen(0,'127.0.0.1');await once(server,'listening')}
  const origin=local?'http://localhost:'+server.address().port:'https://artha.example.test'
  const context=await browser.newContext({viewport:{width:local?1280:320,height:840}})
  try{
   const page=await context.newPage()
   page.setDefaultTimeout(20000)
   const cdp=await context.newCDPSession(page)
   await cdp.send('WebAuthn.enable')
   const {authenticatorId}=await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',ctap2Version:'ctap2_1',transport:'internal',hasResidentKey:true,
    hasUserVerification:true,isUserVerified:true,hasPrf:true,automaticPresenceSimulation:true
   }})
   let previous,external=false
   await context.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url())
    if(url.origin!==origin){external=true;return route.abort()}
    if(url.pathname==='/api/passkey-login')previous=r.postDataJSON()
    if(local)return route.continue()
    const req=new Request(url,{method:r.method(),headers:await r.allHeaders(),body:r.postData()})
    const res=await worker.fetch(req,fixture.env)
    const headers=Object.fromEntries(res.headers)
    if(headers['set-cookie'])headers['set-cookie']=res.headers.getSetCookie().join('\n')
    return route.fulfill({status:res.status,headers,body:Buffer.from(await res.arrayBuffer())})
   })
   const button=name=>page.getByRole('button',{name,exact:true})
   const field=name=>page.locator('input[name="'+name+'"]')
   const email='synthetic-passkey@example.test',password=randomUUID(),vault=randomUUID()
   const centre=async()=>{
    if(!local)await button('More').click()
    await button('Security Centre').click()
   }
   const signOut=async()=>{
    if(!local)await button('More').click()
    const response=page.waitForResponse(origin+'/api/logout')
    await button('Sign out').click()
    await response
   }
   async function scan(){
    const result=await page.evaluate(async()=>{
     const {violations}=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})
     return violations.map(v=>v.id)
    })
    assert.deepEqual(result,[])
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth||[...document.querySelectorAll('main,dialog')].some(el=>el.scrollWidth>el.clientWidth+1)),false)
   }
   async function submit(label){
    await button(label).click()
    await page.locator('form .primary').filter({hasText:label}).waitFor()
    await field('accountPassword').fill(password)
    if(!local)await field('otp').fill(codes.shift())
    await scan()
    const response=page.waitForResponse(r=>r.url()===origin+'/api/security'&&r.request().method()==='POST')
    await page.locator('form .primary').click()
    const status=await Promise.race([response.then(r=>r.status()),page.getByRole('alert').waitFor().then(async()=>page.getByRole('alert').first().innerText())])
    assert.equal(status,200)
   }
   await page.goto(origin)
   await page.evaluate(axe)
   await page.getByRole('button',{name:'Use my records',exact:true}).first().click()
   await button('Create account').click()
   await field('name').fill('Synthetic QA')
   await field('email').fill(email)
   await field('password').fill(password)
   await button('Register').click()
   await page.getByRole('button',{name:/saved my code/}).click()
   if(!local){
    await button('Send verification email').waitFor()
    const secure=async(action,extra={})=>page.evaluate(async({password,action,extra})=>{
     const {id}=await (await fetch('/api/profile')).json()
     const r=await fetch('/api/security',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,password,action,...extra})})
     if(!r.ok)throw Error('Synthetic enrollment failed '+r.status)
     return r.json()
    },{password,action,extra})
    await secure('email')
    await secure('verify',{verification:mailCode})
    const {seed}=await secure('setup')
    const otp=await authenticatorCode(seed,Math.floor(Date.now()/30000))
    codes=(await secure('enable',{otp})).codes
    await button('Refresh').click()
    await button('Continue to your vault').click()
   }
   await field('secret').fill(vault)
   await field('again').fill(vault)
   await page.locator('dialog input[type=checkbox]').check()
   await button('Encrypt and save').click()
   await page.locator('dialog').waitFor({state:'hidden'})
   await centre()
   await button('Add sign-in passkey').waitFor()
   await scan()
   await submit('Add sign-in passkey')
   await button('Remove sign-in passkey').waitFor()
   await signOut()
   async function login(){
    await page.getByRole('button',{name:'Use my records',exact:true}).first().click()
    await button('Use a passkey').click()
    await scan()
    assert.equal(await field('password').count(),0)
    await field('email').fill(email)
    if(process.argv.includes('--screens'))await page.screenshot({path:'dist/review/login-'+target+'.png'})
    if(!local)await field('otp').fill(codes.shift())
    const response=page.waitForResponse(origin+'/api/passkey-login')
    await button('Continue with passkey').click()
    return (await response).status()
   }
   if(!local){
    await cdp.send('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId,enabled:false})
    await button('Use my records').first().click()
    await button('Use a passkey').click()
    await field('email').fill(email)
    await button('Continue with passkey').click()
    await button('Cancel passkey request').click()
    await page.getByText(/Passkey request cancelled/).waitFor()
    assert.equal(previous,undefined)
    await cdp.send('WebAuthn.setAutomaticPresenceSimulation',{authenticatorId,enabled:true})
    await button('Close').click()
    await button('Use my records').first().click()
    await button('Use a passkey').click()
    await field('email').fill(email)
    const rejected=page.waitForResponse(origin+'/api/passkey-login')
    await button('Continue with passkey').click()
    assert.equal((await rejected).status(),403)
    await page.getByRole('alert').waitFor()
    await button('Close').click()
    console.log('Strict Worker · verified email and MFA enrollment, missing MFA denied')
   }
   assert.equal(await login(),200)
   await field('secret').waitFor()
   assert.ok(!previous.password&&!previous.assertion.clientExtensionResults.prf)
   assert.equal(await page.evaluate(async request=>(await fetch('/api/passkey-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)})).status,previous),401)
   await field('secret').fill(vault)
   await button('Unlock').click()
   await page.locator('dialog').waitFor({state:'hidden'})
   await centre()
   await submit('Remove sign-in passkey')
   await button('Add sign-in passkey').waitFor()
   await signOut()
   assert.equal(await login(),401)
   await button('Use account password').click()
   assert.equal(await field('email').inputValue(),email)
   await field('password').fill(password)
   if(!local)await field('otp').fill(codes.shift())
   await button('Sign in').click()
   await field('secret').waitFor()
   assert.equal(external,false)
   console.log(target+' · registration, passwordless sign-in, replay rejection, vault separation, removal, password fallback and five accessibility scans passed')
  }finally{globalThis.fetch=actualFetch;await context.close();server?.close()}
 }
}finally{await browser.close()}
