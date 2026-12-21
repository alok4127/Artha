import {scrollToStart} from './navigation'
import {useState,useMemo,type ReactNode} from 'react'
import {Stocks} from './Stocks.tsx'
import {Funds} from './Funds'
import {cash} from './finance'
import {goldReference,indiaDate,GoldReferenceError} from './gold'
import {securities} from './stocks.mjs'
import {fixed,metals,positions,type Kind,type Mark,type Trade} from './positions.mjs'
import type {Book} from './ledger'
type Asset={kind:Kind,code:string,name:string,mark?:Mark}
type Mode='buy'|'sell'|'price'
export type PickAsset=(asset:Asset,mode:Mode)=>void
const pages=['Portfolio','Stocks & ETFs','Mutual funds','Gold','Planning']
const units=(n:number)=>(n/1e6).toLocaleString('en-IN',{maximumFractionDigits:6})
const unitPrice=(n:number)=>'₹'+(n/1e6).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:6})
function Gold({online,pick}:{online:boolean,pick:PickAsset}){
 const [code,select]=useState('999'),[busy,wait]=useState(false),[error,fail]=useState('')
 const [quote,show]=useState<Awaited<ReturnType<typeof goldReference>>>()
 const price=quote?Math.round(quote.perGram*Number(code)*1000):0
 const asset:Asset={kind:'gold',code,name:metals[code],mark:quote?{key:'gold/'+code,price,date:quote.date,source:'Gold API + Frankfurter'}:undefined}
 return <section className="hold"><div className="row"><h2>Gold by weight</h2>{online&&<button disabled={busy} onClick={async()=>{
  wait(true);show(undefined);fail('')
  try{show(await goldReference())}catch(error){fail((error instanceof GoldReferenceError?error.message:'Current reference unavailable.')+' You can still enter a dated price in your portfolio.')}finally{wait(false)}
 }}>{busy?'Checking…':'Get reference price'}</button>}</div>
 <p>Track metal in grams. Choose Stocks &amp; ETFs for Gold BeES. No digital gold is sold here.</p>
 <label>Purity<select value={code} onChange={e=>select(e.target.value)}>{Object.entries(metals).map(([k,name])=><option key={k} value={k}>{name}</option>)}</select></label>
 {error&&<p role="status">{error}</p>}
 {quote&&<><div className="line"><span>Indicative value per gram</span><b>{cash(Math.round(price/10000))}</b></div>
 <small>Gold API · {new Date(quote.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST<br/>Frankfurter · USD/INR {quote.rate} on {quote.fxDate}</small>
 <p>International spot converted to rupees and adjusted for purity. Excludes local premiums, taxes, making charges and resale differences.</p></>}
 <div className="tradeActions"><button className="primary" onClick={()=>pick(asset,'buy')}>Record purchase</button><button className="outline" onClick={()=>pick(asset,'sell')}>Record sale</button>{quote&&<button onClick={()=>pick(asset,'price')}>Use price</button>}</div>
 </section>
}
export default function Portfolio({book,save,id,sample,online,enable,offline,children,planning}:{planning:boolean,book:Book,save:(b:Book)=>Promise<void>,id?:string|number,sample:boolean,online:boolean,enable:()=>void,offline:boolean,children:ReactNode}){
 const [page,tab]=useState(planning?4:0),[form,edit]=useState<{asset:Asset,mode:Mode}>(),[error,fail]=useState(''),[status,note]=useState('')
 const [busy,wait]=useState(false),[removing,remove]=useState(''),[duplicate,confirm]=useState('')
 const trades=book.trades||[],marks=book.marks||[]
 const all=useMemo(()=>positions(book.trades,book.marks),[book])
 const open=all.filter(x=>x.qty>0)
 const missing=open.filter(p=>p.value===undefined).length,complete=missing===0
 const cost=open.reduce((sum,p)=>sum+p.cost,0),value=open.reduce((sum,p)=>sum+(p.value||0),0),realised=all.reduce((sum,p)=>sum+p.realised,0)
 function go(n:number){tab(n);edit(undefined);fail('');note('');confirm('');remove('')}
 const pick:PickAsset=(asset,mode)=>{go(0);edit({asset,mode});scrollToStart()}
 const key=form&&form.asset.kind+'/'+form.asset.code,held=open.find(x=>x.key===key)
 async function commit(next:Book,ok:string){
  if(busy)return
  wait(true);fail('')
  try{positions(next.trades,next.marks);await save(next);go(0);note(ok)}
  catch(e){fail((e as Error).message)}finally{wait(false)}
 }
 const lookup=online||sample
 return <>
 <div className="tradeTabs" role="group" aria-label="Investment views">{pages.map((p,i)=><button key={p} disabled={busy} aria-pressed={i===page} onClick={()=>go(i)}>{p}</button>)}</div>
 {page>0&&page<4&&!lookup&&<section className="hold"><h2>Online prices are off</h2><p>Lookups share symbols or fund queries with providers. Gold uses public metal and currency prices. Quantities and purchase costs stay on your device during lookup.</p><button className="outline" onClick={enable}>Allow for this session</button></section>}
 {page===1&&<Stocks id={id} signed={lookup&&!sample&&!offline} pickAsset={pick}/>}
 {page===2&&<Funds online={lookup} pickAsset={pick}/>}
 {page===3&&<Gold online={lookup} pick={pick}/>}
 {page===4&&children}
 {page===0&&<section className="hold">
 {status&&<p role="status">{status}</p>}
 {form?<><div className="row"><h2>{form.mode==='price'?'Update valuation':form.mode==='buy'?'Record purchase':'Record sale'}</h2><button disabled={busy} onClick={()=>go(0)}>Cancel</button></div>
 <p><b>{form.asset.name}</b> · {form.asset.code}</p>
 {held&&<p>{units(held.qty)} {held.kind==='gold'?'grams':'units'} held · Cost {cash(held.cost)}</p>}
 {form.mode!=='buy'&&!held?<p>No open holding. Record a purchase first.</p>:
 <form onSubmit={e=>{
  e.preventDefault();if(busy)return
  const data=new FormData(e.currentTarget),get=(k:string)=>String(data.get(k)||'').trim()
  try{
   const {kind,code,name,mark}=form.asset,date=get('date')
   if(!date||date>indiaDate())throw Error('Choose a completed date.')
   if(form.mode==='price'){
    if(!held||date<held.latest)throw Error('Use a price dated on or after the latest transaction.')
    const price=fixed(get('price'),6)
    const source=mark&&mark.date===date&&mark.price===price?mark.source:'Manual'
    void commit({...book,marks:[...marks.filter(m=>m.key!==held.key),{key:held.key,date,price,source}]},'Valuation saved.')
    return
   }
   const qty=fixed(get('units'),6),total=fixed(get('amount'),2)
   const signature=JSON.stringify([kind,code,date,qty,total,form.mode])
   if(trades.some(t=>JSON.stringify([t.kind,t.code,t.date,t.qty,t.total,t.side])===signature)&&duplicate!==signature){
    confirm(signature);throw Error('A matching record exists. Submit again only if this was a separate transaction.')
   }
   const trade:Trade={kind,code,name,date,qty,total,side:form.mode,id:crypto.randomUUID()}
   const next=[...trades,trade]
   const keep=marks.filter(m=>m.key!==key||m.date>=date)
   if(mark&&mark.date>=date&&!keep.some(x=>x.key===key))keep.push(mark)
   void commit({...book,trades:next,marks:keep},'Investment recorded. Your cash ledger was left unchanged.')
  }catch(err){fail((err as Error).message)}
 }}>
 <label>Date<input required name="date" type="date" max={indiaDate()} defaultValue={form.mode==='price'?form.asset.mark?.date||indiaDate():indiaDate()}/></label>
 {form.mode==='price'?<label>Price per {form.asset.kind==='gold'?'gram':'unit'} (₹)<input required name="price" inputMode="decimal" defaultValue={form.asset.mark?form.asset.mark.price/1e6:''}/></label>:<>
 <label>{form.asset.kind==='gold'?'Grams':form.asset.kind==='stock'?'Whole shares or ETF units':'Fund units'}<input required name="units" inputMode="decimal"/></label>
 <label>{form.mode==='buy'?'Total paid including costs':'Total received after costs'} (₹)<input required name="amount" inputMode="decimal"/></label>
 <small>For tracking completed investments. This never places orders or adds bank transactions.</small></>}
 <button disabled={busy} className="primary">{busy?'Saving…':form.mode==='price'?'Save price':duplicate?'Confirm separate entry':'Save record'}</button></form>}</>:<>
 <h2>{sample?'Practice portfolio':'Investment portfolio'}</h2>{sample&&<p>No orders are sent. Sample holdings disappear on reload.</p>}
 <div className="tradeActions">{[1,2,3].map(i=><button key={i} className="outline" onClick={()=>go(i)}>+ {pages[i]}</button>)}</div>
 {!trades.length?<p>Choose an asset to record your first purchase. Your portfolio is separate from bank statement totals.</p>:<>
 <div className="line">Remaining cost<b>{cash(cost)}</b></div>
 <div className="line">Dated value<b>{complete?cash(value):missing+' unpriced'}</b></div>
 {!complete&&<p className="warning">Enter a price for each unpriced holding dated on or after its last trade to see total value and unrealised change.</p>}
 {!open.length&&<p>All positions closed. Review past purchases and sales in History.</p>}
 {complete&&<div className="line">Unrealised change<b>{cash(value-cost)}</b></div>}
 <div className="line">Realised change<b>{cash(realised)}</b></div>
 <small>All dates · Average cost with paise rounding. Values use the dates shown below. Excludes dividends and tax adjustments.</small>
 {open.map(p=><div className="position" key={p.key}><b>{p.name}</b>
 <p>{units(p.qty)} {p.kind==='gold'?'g':'units'} · Cost {cash(p.cost)} · Value {p.value===undefined?'unpriced':cash(p.value)}</p>
 {p.mark&&<small>{p.value===undefined?'Outdated price · ':''}{p.mark.date} · {p.mark.source} · {p.kind==='gold'?cash(Math.round(p.mark.price/10000)):unitPrice(p.mark.price)} each</small>}
 <div className="tradeActions"><button aria-label={'Enter price for '+p.name} disabled={busy} onClick={()=>pick({...p,mark:undefined},'price')}>Enter price</button><button disabled={busy} onClick={()=>pick({...p,mark:undefined},'buy')}>Record purchase</button><button disabled={busy} onClick={()=>pick({...p,mark:undefined},'sell')}>Record sale</button></div></div>)}
 <details><summary>History · {trades.length} entries</summary>{[...trades].reverse().map(t=><div className="position" key={t.id}><b>{t.name} · {cash(t.total)}</b><p>{t.date} · {t.side} · {units(t.qty)} {t.kind==='gold'?'grams':'units'}</p>
 {removing===t.id?<div className="tradeActions"><button disabled={busy} onClick={()=>{
  const next=trades.filter(x=>x.id!==t.id)
  void commit({...book,trades:next,marks:marks.filter(m=>next.some(x=>x.kind+'/'+x.code===m.key))},'Entry removed.')
 }}>Confirm removal</button><button disabled={busy} onClick={()=>remove('')}>Cancel</button></div>:<button disabled={busy} onClick={()=>remove(t.id)}>Remove record</button>}</div>)}</details></>}
 </>}
 {error&&<p role="alert" className="loss">{error}</p>}
 </section>}
 </>
}
