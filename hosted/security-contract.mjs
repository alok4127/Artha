import assert from 'node:assert/strict'
import {authenticatorCode} from './worker/security.mjs'
export async function factorContract(call){
 const credentials={name:'Sample',password:'synthetic password for tests',email:'factor@example.test'}
 const a=await call('register',200,credentials)
 const b=await call('login',200,credentials)
 const {id}=await call('book',200,null,a.cookie)
 const run=(action,status,extra={})=>call('security',status,{id,password:credentials.password,action,...extra},a.cookie)
 const {seed}=await run('setup',200)
 const otp=await authenticatorCode(seed,Math.floor(Date.now()/30000))
 const {codes}=await run('enable',200,{otp})
 assert.equal(codes.length,6)
 await call('book',401,null,b.cookie)
 for(const endpoint of ['book','security']){
  const json=JSON.stringify(await call(endpoint,200,null,a.cookie))
  for(const secret of [seed,credentials.password,codes[0],a.code])assert.equal(json.includes(secret),false)
 }
 await call('login',403,credentials)
 await call('login',403,{...credentials,otp})
 await call('reset',403,{...credentials,code:a.code})
 const c=await call('login',200,{...credentials,otp:codes[0]})
 await call('login',403,{...credentials,otp:codes[0]})
 assert.equal((await call('security',200,null,c.cookie)).remaining,5)
 await run('disable',200,{otp:codes[1]})
 await call('book',401,null,c.cookie)
 assert.equal((await call('security',200,null,a.cookie)).mfa,false)
}
export async function accessContract(call){
 const credentials={name:'Sample',password:'synthetic password for tests',email:'control@example.test'}
 const a=await call('register',200,credentials)
 const b=await call('login',200,credentials)
 const other=await call('register',200,{...credentials,email:'isolated@example.test'})
 const {id}=await call('book',200,null,a.cookie)
 const run=(action,status,extra={})=>call('security',status,{id,password:credentials.password,action,...extra},a.cookie)
 const list=await call('security',200,null,a.cookie)
 const target=list.sessions.find(s=>!s.current).handle
 assert.equal(list.sessions.length,2)
 assert.ok(!JSON.stringify(list).includes(a.cookie.split('=').pop()))
 const unrelated=await call('security',200,null,other.cookie)
 await run('revoke',409,{target:unrelated.sessions[0].handle})
 await run('revoke',200,{target})
 await call('book',401,null,b.cookie)
 await call('book',200,null,other.cookie)
 await run('export',403,{password:'another synthetic password'})
 await run('export',200)
 await call('touch',200,{},a.cookie)
 await run('delete',400)
 await run('delete',200,{confirm:'DELETE'})
 await call('book',401,null,a.cookie)
 await call('login',401,credentials)
 await call('book',200,null,other.cookie)
}
export async function rotationContract(call){
 const credentials={name:'Sample',password:'synthetic password for tests',email:'rotation@example.test'}
 const a=await call('register',200,credentials)
 const b=await call('login',200,credentials)
 const {id}=await call('book',200,null,a.cookie)
 const book={format:'artha-v1',salt:'A'.repeat(22)+'==',iv:'B'.repeat(16),data:'C'.repeat(128)}
 await call('book',200,{id,version:0,book},a.cookie)
 const rotated={id,version:1,book:{...book,format:'artha-v2',wrapped:'D'.repeat(64),wrapIV:'E'.repeat(16),salt:'B'.repeat(21)+'A=='}}
 await call('book',403,rotated,a.cookie)
 await call('security',200,{id,password:credentials.password,action:'rekey'},a.cookie)
 await call('book',401,null,b.cookie)
 await call('book',200,rotated,a.cookie)
 await call('book',409,{id,version:2,book},a.cookie)
 await call('book',403,{id,version:2,book:{...rotated.book,salt:book.salt}},a.cookie)
 assert.deepEqual((await call('book',200,null,a.cookie)).book,rotated.book)
}

export async function passwordContract(call){
 const credentials={name:'Synthetic',email:'passchange@example.test',password:'first temporary credential'}
 const a=await call('register',200,credentials),b=await call('login',200,credentials)
 const {id,book}=await call('book',200,null,a.cookie)
 const post={id,action:'password',password:credentials.password,next:'second temporary credential'}
 await call('security',403,{...post,password:'incorrect credential'},a.cookie)
 await call('security',400,{...post,next:post.password},a.cookie)
 const {code}=await call('security',200,post,a.cookie)
 assert.ok(code&&code!==a.code)
 await call('book',401,null,a.cookie)
 await call('book',401,null,b.cookie)
 await call('login',401,credentials)
 await call('reset',401,{...credentials,code:a.code})
 const c=await call('login',200,{...credentials,password:post.next})
 assert.deepEqual((await call('book',200,null,c.cookie)).book,book)
 await call('reset',200,{...credentials,code})
}

export async function deviceContract(call){
 const credentials={name:'Sample',password:'synthetic password for tests',email:'device@example.test'}
 const a=await call('register',200,credentials)
 const {id}=await call('book',200,null,a.cookie)
 const link={credential:'Y3JlZGVudGlhbA==',salt:'A'.repeat(22)+'==',iv:'B'.repeat(16),cipher:'C'.repeat(64)}
 const book={format:'artha-v1',salt:link.salt,iv:link.iv,data:'C'.repeat(128)}
 const command={action:'device',password:credentials.password,id,link}
 await call('book',200,{id,version:0,book},a.cookie)
 await call('security',400,{...command,link:{}},a.cookie)
 await call('security',200,command,a.cookie)
 assert.deepEqual((await call('book',200,null,a.cookie)).link,link)
 await call('security',200,{...command,action:'unlink'},a.cookie)
 assert.equal((await call('book',200,null,a.cookie)).link,undefined)
}
