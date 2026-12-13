import {securities} from './stocks.mjs'
export const metals={'999':'Fine gold · 999','916':'22K gold · 916','750':'18K gold · 750'}
export function fixed(text,digits){
 const s=String(text).trim()
 if(!/^\d{1,12}(?:\.\d{1,8})?$/.test(s))throw Error('Use positive decimal amounts without commas.')
 const [a,b='']=s.split('.')
 if(b.length>digits)throw Error('Too many decimal places.')
 const n=Number(a+b.padEnd(digits,'0'))
 if(!Number.isSafeInteger(n)||n<=0)throw Error('Enter a positive value.')
 return n
}
function rounded(n,d){
 const result=Number((n+d/2n)/d)
 if(!Number.isSafeInteger(result)||result>1000000000000)throw Error('Investment amount exceeds the supported limit.')
 return result
}
// Quantities are millionths, prices are millionths of a rupee, money totals are paise.
export const valuation=(qty,price)=>rounded(BigInt(qty)*BigInt(price),10000000000n)
const isDay=s=>typeof s==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const positive=n=>Number.isSafeInteger(n)&&n>0&&n<=1000000000000
export function positions(trades=[],marks=[]){
 if(!Array.isArray(trades)||trades.length>2000||!Array.isArray(marks)||marks.length>300)throw Error('Use at most 2,000 investment records and 300 valuations.')
 const map=new Map(),seen=new Set()
 for(const t of trades){
  if(!t||typeof t.id!=='string'||!/^[\da-f-]{36}$/.test(t.id)||seen.has(t.id)||!isDay(t.date)||!['buy','sell'].includes(t.side)||!positive(t.qty)||!positive(t.total)||typeof t.code!=='string'||typeof t.name!=='string'||!t.name.trim()||t.name.length>256)throw Error('Check the date, name, units and total.')
  if(t.kind==='stock'?!Object.hasOwn(securities,t.code)||t.qty%1000000:t.kind==='fund'?!/^\d{4,9}$/.test(t.code):t.kind==='gold'?!Object.hasOwn(metals,t.code):true)throw Error('Choose a valid asset. Shares must be whole numbers.')
  seen.add(t.id)
 }
 for(const t of [...trades].sort((a,b)=>a.date.localeCompare(b.date))){
  const key=t.kind+'/'+t.code
  const p=map.get(key)||{key,kind:t.kind,code:t.code,name:t.name,qty:0,cost:0,realised:0,latest:t.date}
  if(t.side==='buy'){
   p.qty+=t.qty;p.cost+=t.total
   if(!positive(p.qty)||!positive(p.cost))throw Error('Position exceeds the supported limit.')
  }else{
   if(t.qty>p.qty)throw Error('Sale exceeds the units held on '+t.date+'. Check the transaction date and order.')
   const basis=rounded(BigInt(p.cost)*BigInt(t.qty),BigInt(p.qty))
   p.qty-=t.qty;p.cost-=basis;p.realised+=t.total-basis
  }
  p.latest=t.date;map.set(key,p)
 }
 for(const m of marks){
  const p=map.get(m?.key)
  if(!p||p.mark||!positive(m.price)||!isDay(m.date)||!['Manual','MFapi','AMFI file','Upstox','Gold API + Frankfurter'].includes(m.source))throw Error('Invalid valuation data.')
  p.mark=m
  if(m.date>=p.latest)p.value=valuation(p.qty,m.price)
 }
 return Array.from(map.values())
}
export function validPositions(book){
 try{positions(book.trades,book.marks);return true}catch{return false}
}
