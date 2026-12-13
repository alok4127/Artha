import type {Entry,Goal} from './ledger'
export const cash=(n:number)=> (n<0?'−':'')+'₹'+(Math.abs(n)/100).toLocaleString('en-IN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2})
export const pad=(d:number)=>String(d).padStart(2,'0')
export const monthDate=(m:string)=>new Date(m+'-01T12:00:00')
export function shift(m:string,n:number){
 const d=monthDate(m);d.setMonth(d.getMonth()+n)
 return d.getFullYear()+'-'+pad(d.getMonth()+1)
}
export const periodName=(m:string,n=0)=>monthDate(shift(m,n)).toLocaleDateString('en-US',{month:'long',year:'numeric'})
export function plan(g:Goal,m:string){
 const d=monthDate(g.due),now=monthDate(m)
 const months=(d.getFullYear()-now.getFullYear())*12+d.getMonth()-now.getMonth()
 const remaining=Math.max(0,g.target-g.saved)
 return {months,remaining,monthly:Math.ceil(remaining/Math.max(1,months))}
}
export function cumulative(rows:Entry[],month:string){
 const d=monthDate(month);d.setMonth(d.getMonth()+1,0)
 const sums=Array<number>(d.getDate()+1).fill(0)
 for(const r of rows)if(r.amount<0&&r.date.startsWith(month))sums[Number(r.date.slice(-2))]-=r.amount
 for(let i=1;i<sums.length;i++)sums[i]+=sums[i-1]
 return sums
}
export function projection(payment:number,rate:number,months:number){
 let balance=0
 for(let i=0;i<months;i++)balance=balance*(1+rate/1200)+payment
 return Math.round(balance)
}
