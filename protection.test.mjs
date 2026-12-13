import {sampleStatement} from './sampleStatement.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import {vault} from './secure.ts'
import {demo,parseCSV,totals,fresh} from './ledger.ts'
import {scan} from './risk.ts'
import {parseNav} from './nav.ts'
import {stock,basket} from './stocks.mjs'
test('Vault is bound to the account and detects tampering, reuses no IV and validates records',async()=>{
 const pass='test only separate phrase',key=await vault(1,pass),book=demo(),packet=await key.seal(book)
 assert.notEqual(packet.iv,(await key.seal(book)).iv)
 assert.equal(JSON.stringify(packet).includes(book.entries[0].name),false)
 assert.deepEqual(await (await vault(1,pass,packet.salt)).open(packet),book)
 await assert.rejects((await vault(2,pass,packet.salt)).open(packet))
 await assert.rejects((await vault(1,pass+'x',packet.salt)).open(packet))
 await assert.rejects(key.open({...packet,data:(packet.data[0]==='A'?'B':'A')+packet.data.slice(1)}))
 await assert.rejects(key.seal({...book,goals:[{}]}))
})
test('Artha tester CSV reconciles in paise and duplicate import adds nothing',()=>{
 const entries=parseCSV(sampleStatement)
 assert.equal(entries.length,29)
 assert.equal(scan(entries).size,4)
 assert.equal(fresh(entries,entries).length,0)
 const {income,expenses,savings}=totals(entries.filter(e=>e.date.startsWith('2026-12')))
 assert.deepEqual([income,expenses,savings],[3500000,1700000,1800000])
})
test('AMFI text reads the latest valid NAV and rejects malformed or unavailable values',()=>{
 const row='125497;ISIN;-;Sample fund;'
 const data=parseNav(row+'212.79980;10-Dec-2025\n'+row+'200;09-Dec-2025\n'+row+'N.A.;11-Dec-2025')
 assert.equal(data.get('125497').nav,212.7998)
 assert.equal(data.get('125497').date,'2025-12-10')
 assert.throws(()=>parseNav(row+'10;31-Feb-2025'))
})
test('Quotes require configuration, restrict instruments, omit credentials and reject mismatches',async()=>{
 await assert.rejects(stock('TCS',''),{status:503})
 await assert.rejects(stock('UNKNOWN','example'),{status:400})
 const item={instrument_token:'NSE_EQ|INE467B01029',last_price:3312,net_change:5,volume:10,ohlc:{high:3313,open:3310,low:3300},last_trade_time:String(Date.now())}
 const fake=async(url,options)=>{
  assert.equal(url,'https://api.upstox.com/v2/market-quote/quotes?instrument_key=NSE_EQ%7CINE467B01029')
  assert.equal(options.headers.Authorization,'Bearer example')
  assert.equal(options.redirect,'error')
  return Response.json({data:{'NSE_EQ:TCS':{...item,private:'example'}}})
 }
 const result=await stock('TCS','example',fake)
 assert.equal(result.price,3312)
 assert.ok(!JSON.stringify(result).includes('example'))
 item.instrument_token='wrong'
 await assert.rejects(stock('TCS','example',fake),{status:503})
})
test('Drafts are day delivery limit orders only',()=>{
 for(const side of ['BUY','SELL'])assert.deepEqual(basket('TCS',side,2,100.05),[{exchange:'NSE',tradingsymbol:'TCS',transaction_type:side,quantity:2,price:100.05,product:'CNC',order_type:'LIMIT',validity:'DAY'}])
 for(const qty of [0,0.5,-2,Infinity])assert.throws(()=>basket('TCS','SELL',qty,1))
 assert.throws(()=>basket('TCS','BUY',1,0))
})

import {key as deriveBackupKey} from './backup.ts'
test('Version one records migrate on the next write and envelopes cannot be mixed',async()=>{
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const password='synthetic migration password'
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode('artha-v1/7')},await deriveBackupKey(password,salt),new TextEncoder().encode(JSON.stringify(demo())))
 const legacy={format:'artha-v1',salt:Buffer.from(salt).toString('base64'),iv:Buffer.from(iv).toString('base64'),data:Buffer.from(bytes).toString('base64')}
 const client=await vault(7,password,legacy.salt)
 const b=await client.open(legacy)
 assert.deepEqual(b,demo())
 const p=await client.seal(b),q=await client.seal(b)
 assert.equal(p.format,'artha-v2')
 assert.notEqual(p.wrapped,q.wrapped)
 assert.deepEqual(await client.open(p),b)
 await assert.rejects(client.open({...p,wrapped:q.wrapped,wrapIV:q.wrapIV}))
 await assert.rejects(client.open({...p,format:'artha-v1'}))
})

import {protectDeviceKey,recoverDeviceKey} from './device.ts'
test('Vault shortcut uses a device secret, binds account and rejects wrong password and modified data',async()=>{
 const key=await vault(77,'mock device test secret')
 const book=await key.seal(demo()),prf=crypto.getRandomValues(new Uint8Array(32))
 const link=await protectDeviceKey(77,book,'mock device test secret','Y3JlZGVudGlhbA==',prf.slice())
 assert.deepEqual(await (await recoverDeviceKey(77,link,prf.slice())).open(book),demo())
 await assert.rejects(recoverDeviceKey(78,link,prf.slice()))
 await assert.rejects(recoverDeviceKey(77,{...link,credential:'changed'},prf.slice()))
 await assert.rejects(recoverDeviceKey(77,link,crypto.getRandomValues(new Uint8Array(32))))
 await assert.rejects(protectDeviceKey(77,book,'wrong long user password','Y3JlZGVudGlhbA==',prf.slice()))
})
