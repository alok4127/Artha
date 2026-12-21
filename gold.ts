export class GoldReferenceError extends Error {}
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
 const today=Date.parse(indiaDate(now))
 const stamp=metal?.updatedAt
 const time=Date.parse(stamp),day=Date.parse(fx?.date)
 if(metal?.symbol!=='XAU'||(metal.currency!==undefined&&metal.currency!=='USD')||!Number.isFinite(metal.price)||metal.price<=0||
  typeof stamp!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(stamp)||
  !Number.isFinite(time)||new Date(stamp.slice(0,10)).toISOString().slice(0,10)!==stamp.slice(0,10)||
  fx?.base!=='USD'||fx.quote!=='INR'||!Number.isFinite(fx.rate)||fx.rate<=0||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==fx.date)
  throw new GoldReferenceError('The provider returned an invalid gold or currency quote.')
 // The metal price is an instant. The exchange rate is a calendar date in the portfolio's reporting day.
 if(day>today||time>now+60000)throw new GoldReferenceError('The reference is dated in the future. Check the device clock.')
 if(time<now-4*86400000)throw new GoldReferenceError('The gold quote is more than four days old.')
 if(day<today-7*86400000)throw new GoldReferenceError('The exchange rate is more than seven days old.')
 const perGram=metal.price*fx.rate/31.1034768
 if(!Number.isFinite(perGram)||perGram<=0||perGram>1000000)throw Error('Invalid gold price.')
 return {perGram,time,date:indiaDate(time),fxDate:fx.date,rate:fx.rate}
}
