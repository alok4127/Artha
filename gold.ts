export function indiaDate(ms=Date.now()){return new Date(ms+19800000).toISOString().slice(0,10)}
export async function goldReference(request:typeof fetch=fetch,now=Date.now()){
 const options:RequestInit={credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(8000)}
 const [a,b]=await Promise.all([
  request('https://api.gold-api.com/price/XAU',options),
  request('https://api.frankfurter.dev/v2/rates?base=USD&quotes=INR',options)
 ])
 if(!a.ok||!b.ok)throw Error('Price source unavailable.')
 const metal=await a.json(),rates=await b.json()
 const fx=Array.isArray(rates)&&rates.length===1?rates[0]:null
 const time=Date.parse(metal?.updatedAt),day=Date.parse(fx?.date)
 if(metal?.symbol!=='XAU'||(metal.currency!==undefined&&metal.currency!=='USD')||!Number.isFinite(metal.price)||metal.price<=0||!Number.isFinite(time)||time>now+60000||time<now-4*86400000||
  fx?.base!=='USD'||fx.quote!=='INR'||!Number.isFinite(fx.rate)||fx.rate<=0||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==fx.date||day>now||day<now-7*86400000)throw Error('Gold or currency reference is stale or invalid.')
 const perGram=metal.price*fx.rate/31.1034768
 if(!Number.isFinite(perGram)||perGram<=0||perGram>1000000)throw Error('Invalid gold price.')
 return {perGram,time,date:indiaDate(time),fxDate:fx.date,rate:fx.rate}
}
