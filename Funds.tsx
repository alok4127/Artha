import {standalone} from './offline'
import type {PickAsset} from './Portfolio'
import {parseNav} from './nav'
import {fundContext} from './risk'
import {useState} from 'react'
import {market} from './market.mjs'
import {api} from './Account'
import {cash} from './finance'
type Scheme={schemeCode:number,schemeName:string}
type Quote={category?:string,code:string,name:string,date:string,nav:number,time:number,offline?:boolean}
export function Funds({online=true,pickAsset}:{pickAsset:PickAsset,online?:boolean}){
 const [query,set]=useState(''),[matches,list]=useState<Scheme[]>([]),[quote,show]=useState<Quote>()
 const [local,report]=useState<ReturnType<typeof parseNav>>()
 const [provider,link]=useState('')
 const [busy,loading]=useState(false),[error,status]=useState(''),[units,count]=useState(''),[cost,paid]=useState('')
 async function lookup(input:string){
  if(local){
   status('');list([]);link('')
   const hit=local.get(input)
   if(quote?.code!==input){show(undefined);count('');paid('')}
   if(hit)show({name:hit.schemeName,code:input,date:hit.date,nav:hit.nav,time:Date.now()})
   else{
    const found=Array.from(local.values()).filter(x=>x.schemeName.toLowerCase().includes(input.toLowerCase())).slice(0,15)
    if(found.length)list(found);else status('No matching scheme in this file.')
   }
   return
  }
  if(!online){status("Enable online market data or load an AMFI file.");return}
  const code=/^\d{4,9}$/.test(input)
  link('https://api.mfapi.in/mf/'+(code?input+'/latest':'search?q='+encodeURIComponent(input)))
  loading(true);status('');list([])
  if(quote?.code!==input){show(undefined);count('');paid('')}
  try{
   const path='market?'+(code?'code=':'q=')+encodeURIComponent(input)
   let r
   try{if(standalone)throw Object.assign(Error(),{status:503});r=await api(path)}
   catch(e){
    if([400,429].includes((e as {status?:number}).status||0))throw e
    r=await market(new URL('/api/'+path,'https://artha.invalid'),(url,options)=>
     fetch(url,{...options,credentials:'omit',referrerPolicy:'no-referrer'}))
   }
   if(code)show(r)
   else if(r.schemes.length)list(r.schemes)
   else status('No matching schemes. Try another name or scheme code.')
  }catch(e){status((e as Error).message)}
  finally{loading(false)}
 }
 const valid=quote&&+units>0&&+units<=1e9
 const value=Math.round((quote?.nav||0)*Number(units)*100),delta=value-Math.round(+cost*100)
 const stale=quote&&(quote.offline||Date.now()-Date.parse(quote.date)>4*86400000)
 const asset=quote&&{kind:'fund' as const,code:quote.code,name:quote.name.slice(0,256),mark:{key:'fund/'+quote.code,price:Math.round(quote.nav*1e6),date:quote.date,source:local?'AMFI file':'MFapi'}}
 return <section>
 <h2>Indian mutual funds</h2>
 <p>{online?'Look up a published net asset value (NAV) by scheme name or code. Only your search or scheme code goes to MFapi.in.':'Load an AMFI report to search privately on this device.'} Units and cost stay in this calculator.</p>
 <details><summary>Use a daily NAV file instead</summary><p>Download the <a href="https://www.amfiindia.com/net-asset-value/nav-download" target="_blank" rel="noreferrer">Complete NAV Report from AMFI</a>. Search the file locally. Check its date and source before relying on it.</p>
 <input type="file" accept=".txt,text/plain" aria-label="AMFI NAV file" disabled={busy} onChange={async e=>{
  const f=e.target.files?.[0];if(!f)return
  e.target.value='';loading(true);show(undefined);list([]);link('');report(undefined);status('')
  try{if(f.size>15000000)throw Error('Use a text file under 15 MB.');report(parseNav(await f.text()))}
  catch(err){status((err as Error).message)}finally{loading(false)}
 }}/></details>
 {local&&<p>{local.size} schemes from your file, <button onClick={()=>{report(undefined);show(undefined);list([]);status('')}}>{online?'Return to online search':'Remove report'}</button></p>}
 {(online||local)&&<form className="row" onSubmit={e=>{e.preventDefault();lookup(query.trim())}}>
 <input aria-label="Fund name or scheme code" required minLength={3} maxLength={80} value={query} placeholder="Fund name or scheme code" onChange={e=>set(e.target.value)}/>
 <button disabled={busy} className="primary">{busy?'Checking…':'Search'}</button></form>}
 {error&&<p role="status">{error}{quote&&' The value below is from the prior lookup.'}</p>}
 {online&&error&&provider&&<div className="sources"><a href={provider} target="_blank" rel="noreferrer">Check the provider directly</a></div>}
 {matches.map(x=><button className="line" key={x.schemeCode} disabled={busy} onClick={()=>lookup(String(x.schemeCode))}>{x.schemeName}<small>{x.schemeCode}</small></button>)}
 {!quote&&<details><summary>Record a fund by scheme code</summary><form onSubmit={e=>{
  e.preventDefault();const d=new FormData(e.currentTarget)
  const code=String(d.get('code')),name=String(d.get('scheme')).trim()
  if(name)pickAsset({kind:'fund',code,name},'buy')
 }}><label>AMFI scheme code<input required inputMode="numeric" pattern="[0-9]{4,9}" name="code"/></label><label>Scheme and plan name<input required maxLength={256} name="scheme"/></label><button className="primary">Record purchase</button></form></details>}
 {asset&&<div className="tradeActions"><button className="primary" onClick={()=>pickAsset(asset,'buy')}>Record purchase</button><button className="outline" onClick={()=>pickAsset(asset,'sell')}>Record redemption</button><button onClick={()=>pickAsset(asset,'price')}>Use NAV</button></div>}
 {quote&&<><p><b>{quote.name}</b></p>
 <div className="line"><span>NAV on {quote.date}<small>{stale?'Older or cached value, ':''}{local?'From your file':'Fetched '+new Date(quote.time).toLocaleString('en-IN')}</small></span><b>₹{quote.nav.toFixed(4)}</b></div>
 <div className="finding"><b>{quote.category||'Risk check'}</b><p>{fundContext(quote.category||'')}</p><small>Category-level explanation only. Verify the current scheme Riskometer in the fund house’s latest factsheet.</small></div>
 <div className="fields"><label>Units held<input type="number" min="0" step="any" value={units} onChange={e=>count(e.target.value)}/></label>
 <label>Total cost (₹)<input type="number" min="0" step=".01" value={cost} onChange={e=>paid(e.target.value)}/></label>
 {!local&&<button disabled={busy} onClick={()=>lookup(quote.code)}>Refresh NAV</button>}</div>
 {valid&&<div className="line">Value at published NAV<b>{cash(value)}</b></div>}
 {valid&&cost&&+cost>=0&&<div className="line">Unrealised change<b className={delta===0?'':delta>0?'gain':'loss'}>{cash(delta)}</b></div>}</>}
 {!local&&online&&<small>Source is MFapi.in. Published NAVs are not intraday quotes. Results may be cached for five minutes.</small>}
 </section>
}
