import {useState} from 'react'
import {cash,cumulative,monthDate,shift} from './finance'
import type {Entry} from './ledger'
export const label=(m:string)=>monthDate(m).toLocaleString('en-US',{month:'long'})
export function Chart({rows,m}:{rows:Entry[],m:string}){
 const [hover,set]=useState<number>()
 const prev=shift(m,-1),a=cumulative(rows,m),b=cumulative(rows,prev)
 const has=rows.some(e=>e.date.startsWith(prev))
 const end=Math.max(a.length,has?b.length:0)-1
 const max=Math.max(...a,...b,100),unit=10**Math.floor(Math.log10(max/5))
 const step=Math.ceil(max/5/unit)*unit
 const x=(i:number)=>85+490*i/end,y=(v:number)=>207-190*v/(step*5)
 const line=(arr:number[])=>arr.map((v,i)=>x(i)+','+y(v)).join(' ')
 const i=hover===undefined?undefined:Math.min(end,hover)
 return <section className="chart"><h2>Monthly spending</h2>
 <svg viewBox="0 0 590 262" role="img" aria-label={'Cumulative spending in '+label(m)+' '+cash(a[a.length-1])} onPointerLeave={()=>set(undefined)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();set(Math.max(1,Math.round(((e.clientX-r.left)*590/r.width-85)*end/490)))}}>
 <defs><linearGradient id="area" x2="0" y2="1"><stop stopColor="var(--blue)" stopOpacity=".23"/><stop offset="1" stopColor="var(--blue)" stopOpacity=".01"/></linearGradient></defs>
 {[0,1,2,3,4,5].map(j=><g key={j}><line x1="85" x2="575" y1={y(step*j)} y2={y(step*j)} stroke="#deded7" strokeDasharray="3 4"/><text x="72" y={y(step*j)+5} textAnchor="end">{cash(step*j)}</text></g>)}
 {[1,5,10,15,20,25,end].map(j=><text key={j} x={x(j)} y="229" textAnchor="middle">{j}</text>)}
 <text x="330" y="257" textAnchor="middle">Day of month</text>
 <polygon points={line(a)+' '+x(a.length-1)+',207'} fill="url(#area)"/>
 {has&&<polyline points={line(b)} fill="none" stroke="var(--blue)" strokeDasharray="7 6" strokeWidth="2.5"/>}
 <polyline points={line(a)} stroke="var(--navy)" strokeLinejoin="round" fill="none" strokeWidth="3"/>
 {a.map((v,j)=>j>0&&(a[j-1]!==v||j===a.length-1)&&<circle key={j} cx={x(j)} cy={y(v)} r="3.5" fill="var(--navy)"/>)}
 {i!==undefined&&<line x1={x(i)} x2={x(i)} y1="10" y2="207" stroke="var(--gold)"/>}
 </svg>
 <div className="legend"><span>{label(m)}</span>{has&&<span>{label(prev)}</span>}</div>
 {i!==undefined&&<div className="tip">Day {i} {a[i]!=null&&' · '+label(m)+' '+cash(a[i])}{has&&b[i]!=null&&' · '+label(prev)+' '+cash(b[i])}</div>}
 </section>
}
