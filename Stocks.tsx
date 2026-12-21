import type {PickAsset} from './Portfolio'
import {indiaDate} from './gold'
import {VerifyFields,verifyAction} from './SecurityCentre'
import {useEffect,useState} from 'react'
import {api} from './Account'
import {securities,basket} from './stocks.mjs'
type Quote={symbol:string,price:number,change:number,time:number,volume:number,open:number,high:number,low:number}
export function Stocks({id,signed,pickAsset}:{pickAsset:PickAsset,id?:number|string,signed:boolean}){
 const [approved,approve]=useState(''),[checking,wait]=useState(false)
 const [symbol,pick]=useState('RELIANCE'),[side,set]=useState(''),[qty,count]=useState('1'),[price,limit]=useState('')
 const [quote,show]=useState<Quote>(),[error,fail]=useState(''),[refresh,reload]=useState(0),[publisher,connect]=useState('')
 useEffect(()=>{
  if(!signed)return
  let active=true,timer:number
  async function read(){
   try{
    const r=await api('stock?symbol='+symbol)
    if(active){show(r);fail('')}
   }catch(e){if(active){show(undefined);fail((e as Error).message)};return}
   if(active)timer=window.setTimeout(()=>{if(document.hidden)return;read()},15000)
  }
  function resume(){if(!document.hidden)reload(n=>n+1)}
  read()
  document.addEventListener('visibilitychange',resume)
  return ()=>{active=false;clearTimeout(timer);document.removeEventListener('visibilitychange',resume)}
 },[symbol,signed,refresh])
 useEffect(()=>{if(signed)api('config').then(r=>connect(r.publisher||'')).catch(()=>{})},[signed])
 let order
 try{if(side)order=basket(symbol,side,+qty,+price)}catch{}
 const q=quote?.symbol===symbol?quote:undefined
 const asset={kind:'stock' as const,code:symbol,name:securities[symbol][0],mark:q?{key:'stock/'+symbol,price:Math.round(q.price*1e6),date:indiaDate(q.time),source:'Upstox'}:undefined}
 return <section><div className="row"><h2>NSE stocks and ETFs</h2>{signed&&<button onClick={()=>reload(refresh+1)}>Refresh</button>}</div>
 <div className="fields"><label>Stock<select value={symbol} onChange={e=>{pick(e.target.value);limit('');set('');fail('');show(undefined)}}>
 {Object.entries(securities).map(([code,[name]])=><option key={code} value={code}>{code} · {name}</option>)}</select></label>
 {['BUY','SELL'].map(s=><button key={s} className={side===s?'primary':'outline'} onClick={()=>set(s)}>{s==='BUY'?'Buy':'Sell'}</button>)}</div>
 {q?<><div className="line"><b>₹{q.price.toFixed(2)}</b><span>Change ₹{q.change.toFixed(2)}</span></div>
 <p>Open ₹{q.open.toFixed(2)} · High ₹{q.high.toFixed(2)} · Low ₹{q.low.toFixed(2)} · Volume {q.volume.toLocaleString('en-IN')}</p>
 <small>Upstox · Last trade {new Date(q.time).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST · {Date.now()-q.time>60000?'Older trade or market closed':'Refreshes every 15 seconds'}</small></>:<p role="status">{signed?error||'Checking quote…':'Open your online records for configured Upstox quotes. Offline, private and sample views have no live feed.'}</p>}
 <div className="sources"><a href={'https://www.nseindia.com/get-quotes/equity?symbol='+encodeURIComponent(symbol)} target="_blank" rel="noreferrer">Check {symbol} on NSE ↗</a></div>
 <div className="tradeActions"><button className="primary" onClick={()=>pickAsset(asset,'buy')}>Record purchase</button><button className="outline" onClick={()=>pickAsset(asset,'sell')}>Record sale</button>{q&&<button onClick={()=>pickAsset(asset,'price')}>Use quote</button>}</div>
 {side&&<><div className="fields"><label>Shares<input type="number" min="1" step="1" max="100000" value={qty} onChange={e=>count(e.target.value)}/></label>
 <label>Limit price (₹)<input type="number" min="0.01" step="0.01" value={price} onChange={e=>limit(e.target.value)}/></label></div>
 {order?<p><b>{side} {qty} × {symbol} at ₹{(+price).toFixed(2)}</b> · ₹{(+qty*+price).toLocaleString('en-IN',{minimumFractionDigits:2})} before charges. Delivery, day limit. Verify price, tick size, funds and holdings at your broker.</p>:<p>Enter a whole share count and a positive limit price with up to two decimals.</p>}
 {signed&&publisher&&order&&id&&approved!==JSON.stringify(order)?<form onSubmit={async e=>{
  e.preventDefault();const f=e.currentTarget
  wait(true)
  try{await verifyAction(id,'broker',new FormData(f));f.reset();approve(JSON.stringify(order))}
  catch(e){fail((e as Error).message)}finally{wait(false)}
 }}><VerifyFields/><button className="primary" disabled={checking}>Verify for broker review</button>{error&&<p role="alert">{error}</p>}</form>:signed&&publisher&&order&&id?<form onSubmit={()=>setTimeout(()=>approve(''),0)} method="post" target="_blank" rel="noreferrer noopener" action="https://kite.zerodha.com/connect/basket">
 <input type="hidden" name="api_key" value={publisher}/><input type="hidden" name="data" value={JSON.stringify(order)}/>
 <button className="primary">Review {side.toLowerCase()} on Kite ↗</button></form>:<p>Order estimate only. No broker is connected and no order is sent.</p>}
 <small>Only your broker can confirm execution. Artha does not track order status.</small></>}
 </section>
}
