export const securities={
 GOLDBEES:['Nippon India ETF Gold BeES','INF204KB17I5'],
 RELIANCE:['Reliance Industries','INE002A01018'],
 TCS:['Tata Consultancy Services','INE467B01029'],
 INFY:['Infosys','INE009A01021'],
 HDFCBANK:['HDFC Bank','INE040A01034'],
 ICICIBANK:['ICICI Bank','INE090A01021'],
 SBIN:['State Bank of India','INE062A01020'],
 ITC:['ITC','INE154A01025'],
 BHARTIARTL:['Bharti Airtel','INE397D01024'],
 WIPRO:['Wipro','INE075A01022'],
 LT:['Larsen & Toubro','INE018A01030']
}
export function basket(symbol,side,qty,price){
 if(!Object.hasOwn(securities,symbol)||!['BUY','SELL'].includes(side)||!Number.isInteger(qty)||qty<1||qty>100000||!Number.isFinite(price)||price<=0||price>1e7||Math.round(price*100)/100!==price)throw Error('Invalid order')
 return [{exchange:'NSE',tradingsymbol:symbol,transaction_type:side,quantity:qty,price,product:'CNC',order_type:'LIMIT',validity:'DAY'}]
}
export async function stock(symbol,token,request=fetch){
 if(!Object.hasOwn(securities,symbol))throw Object.assign(Error('Unknown NSE symbol.'),{status:400})
 if(!token)throw Object.assign(Error('Upstox quotes are not connected. Check the price with your broker.'),{status:503})
 const instrument='NSE_EQ|'+securities[symbol][1]
 try{
  const r=await request('https://api.upstox.com/v2/market-quote/quotes?instrument_key='+encodeURIComponent(instrument),{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store'})
  if(!r.ok)throw Error()
  const item=(await r.json()).data['NSE_EQ:'+symbol]
  const {last_price:price,net_change:change,volume,ohlc,last_trade_time}=item
  const time=Number(last_trade_time)
  if(item.instrument_token!==instrument||![price,ohlc.open,ohlc.high,ohlc.low].every(n=>Number.isFinite(n)&&n>0)||!Number.isFinite(change)||!Number.isSafeInteger(volume)||volume<0||!Number.isSafeInteger(time)||time<1e12||time>Date.now()+60000)throw Error()
  return {symbol,price,change,time,volume,open:ohlc.open,high:ohlc.high,low:ohlc.low}
 }catch{throw Object.assign(Error('Quote unavailable. Verify the price in your broker account.'),{status:503})}
}
