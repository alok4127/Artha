import {useId,useEffect,useMemo,useRef,useState} from 'react'
import {cash,monthDate,periodName} from './finance'
import type {Entry} from './ledger'
import {spendingDays} from './monthly'

export const label=(m:string)=>monthDate(m).toLocaleString('en-IN',{month:'long'})
const short=(m:string)=>monthDate(m).toLocaleString('en-IN',{month:'short'})
function tick(paise:number){
 const n=paise/100
 for(const [amount,unit] of [[1e7,'Cr'],[1e5,'L'],[1000,'k']] as const){
  if(n>=amount)return '₹'+Number((n/amount).toPrecision(3))+unit
 }
 return cash(paise)
}
export function Chart({rows,m}:{rows:Entry[],m:string}){
 const {prev,current,prior,hasPrior,end,days}=useMemo(()=>spendingDays(rows,m),[rows,m])
 const mask=useId()
 const [playing,play]=useState(false)
 const [selected,seek]=useState(Math.min(current.length,hasPrior?prior.length:current.length)-1)
 function set(next:number){play(false);seek(next)}
 useEffect(()=>{
  if(!playing)return
  if(selected>=end){play(false);return}
  const timer=setTimeout(()=>seek(d=>Math.min(d+1,end)),155)
  return ()=>clearTimeout(timer)
 },[selected,end,playing])
 const [width,resize]=useState(500)
 const plot=useRef<SVGSVGElement>(null)
 useEffect(()=>{
  const observer=new ResizeObserver(([entry])=>resize(Math.max(220,Math.round(entry.contentRect.width))))
  observer.observe(plot.current!)
  return ()=>observer.disconnect()
 },[])
 const day=Math.min(end,selected),{now,before}=days[day-1]
 const dailyMax=Math.max(1,...days.map(d=>d.now?.daily??0))
 const purchases=rows.filter(row=>row.amount<0 && row.date===m+'-'+String(day).padStart(2,'0'))
 const max=Math.max(current.at(-1)!,prior.at(-1)!,4)
 const unit=10**Math.floor(Math.log10(max/4))
 const step=Math.ceil(max/4/unit)*unit
 const ticks=[0,1,2,3,4].map(n=>tick(n*step))
 const left=Math.max(...ticks.map(t=>t.length))*7.5+10,right=width-14
 const bottom=width<400?158:186
 const x=(i:number)=>left+(right-left)*i/end,y=(v:number)=>bottom-(bottom-12)*v/(step*4)
 const line=(arr:number[])=>arr.map((v,i)=>x(i)+','+y(v)).join(' ')
 const peak=days.reduce((best,d)=>(d.now?.daily??0)>(best.now?.daily??0)?d:best,days[0])
 const summary=periodName(m)+' spending totals '+cash(current.at(-1)!)+'. '+(hasPrior?periodName(prev)+' total '+cash(prior.at(-1)!) +'.':'No previous month records.')
 const describe=(name:string,v:typeof now)=>name+' '+day+(v?', spent '+cash(v.daily)+', running total '+cash(v.total):' does not exist')
 const valueText=describe(label(m),now)+(hasPrior?'. '+describe(label(prev),before):'')
 function point(e:React.PointerEvent<SVGSVGElement>){
  const r=e.currentTarget.getBoundingClientRect()
  set(Math.min(end,Math.max(1,Math.round(((e.clientX-r.left)*width/r.width-left)*end/(right-left)))))
 }
 return <section className="chart" data-playing={playing}><div className="chart-heading"><h2>Monthly spending</h2>
        {typeof document !== 'undefined' && document.fullscreenEnabled && <button type="button" className="focus-object" onClick={event=>{
          const panel = event.currentTarget.closest<HTMLElement>('.chart')
          if (!panel) return
          const action = document.fullscreenElement === panel ? document.exitFullscreen() : panel.requestFullscreen()
          action.catch(()=>panel.scrollIntoView({block:'center',behavior:'instant'}))
        }}><span>Focus month</span><span>Exit focus</span></button>}
 {(peak.now?.daily??0)>0&&<button className="peak-day" type="button" title={'Highest spending day, '+peak.day+' '+label(m)}
   onClick={()=>set(peak.day)}>{day===peak.day?'Peak · '+short(m)+' '+peak.day:'Find peak day'}</button>}</div>
 <small>Running total by day · {hasPrior?short(m)+' '+cash(current.at(-1)!)+' vs '+short(prev)+' '+cash(prior.at(-1)!):'No records for '+label(prev)}</small>
 <svg ref={plot} viewBox={'0 0 '+width+' '+(bottom+26)} role="img" aria-label={summary}
  onPointerDown={point} onPointerMove={e=>{if((!playing&&e.pointerType==='mouse')||e.buttons)point(e)}}>
 {ticks.map((text,j)=><g key={j}><line x1={left} x2={right} y1={y(step*j)} y2={y(step*j)} stroke="var(--border)" strokeDasharray="3 4"/>
 <text x={left-9} y={y(step*j)+4} textAnchor="end">{text}</text></g>)}
 {(width<340?[1,10,20,end]:[1,5,10,15,20,25,end]).map(j=><text key={j} x={x(j)} y={bottom+20} textAnchor="middle">{j}</text>)}
 <defs><clipPath id={mask}><rect width={playing?x(day):width} height={bottom+10}/></clipPath></defs>
 <g clipPath={'url(#'+mask+')'}>
 <polygon points={line(current)+' '+x(current.length-1)+','+bottom} fill="var(--accent)" opacity=".065"/>
 {hasPrior&&<polyline points={line(prior)} fill="none" stroke="var(--blue)" strokeDasharray="6 5"/>}
 <polyline points={line(current)} stroke="var(--navy)" strokeLinejoin="round" fill="none"/>
 </g>
 {now&&<circle cx={x(day)} cy={y(now.total)} r="13" fill="var(--navy)" opacity=".13"/>}
 <line x1={x(day)} x2={x(day)} y1="10" y2={bottom} stroke="var(--muted)"/>
 {before&&<circle cx={x(day)} cy={y(before.total)} r="4" fill="var(--blue)"/>}
 {now&&<circle cx={x(day)} cy={y(now.total)} r="5" fill="var(--navy)"/>}
 </svg>
 <div className="legend" aria-label="Running totals through selected day"><span>{short(m)} {now?cash(now.total):'—'}</span>{hasPrior&&<span>{short(prev)} {before?cash(before.total):'—'}</span>}</div>
 <div className="playhead">
 <button className="playMonth" type="button" onClick={()=>{if(!playing)seek(1);play(!playing)}}>
 <svg aria-hidden="true" viewBox="0 0 16 16"><path fill="currentColor" d={playing?'M3 2H7V14H3ZM9 2H13V14H9Z':'M3 1L14 8L3 15Z'}/></svg>
 {playing?'Stop':'Replay month'}</button>
 <label className="daySelect">Day {day}<input type="range" min="1" max={end} value={day}
  aria-label="Inspect spending day" aria-valuetext={valueText} onChange={e=>set(+e.target.value)}/></label></div>
 <small aria-live={playing?"off":"polite"} className="daily">Spent that day · {short(m)} {now?cash(now.daily):'—'}{hasPrior&&' / '+short(prev)+' '+(before?cash(before.daily):'—')}</small>
 <div className="spend-film">
  <div className="spend-days" role="group" aria-label="Daily expenses">
   {days.map(d=><button key={d.day} type="button" disabled={!d.now} aria-pressed={day===d.day}
    tabIndex={Math.min(day,current.length-1)===d.day?0:-1} onKeyDown={e=>{
     if(!['ArrowLeft','ArrowRight'].includes(e.key))return
     e.preventDefault()
     const n=Math.max(1,Math.min(current.length-1,d.day+(e.key==='ArrowRight'?1:-1)))
     set(n)
     e.currentTarget.parentElement?.querySelectorAll('button')[n-1]?.focus()
    }}
    title={short(m)+' '+d.day+' · '+(d.now?cash(d.now.daily):'—')}
    aria-label={short(m)+' '+d.day+', '+(d.now?cash(d.now.daily):'Outside month')}
    onClick={()=>set(d.day)}><i style={{height:(d.now?.daily??0)*100/dailyMax+'%'}}/></button>)}
  </div>
  <div className="purchase-line"><b>{short(m)} {day}</b><span>{!now?'Outside this month':purchases.length?
    purchases.slice(0,2).map(row=>row.category+' '+cash(-row.amount)).join(' · ')+(purchases.length>2?' + '+(purchases.length-2)+' more':''):'No expenses recorded'}</span></div>
 </div>
 <details className="dayTable"><summary>Daily spending table</summary>
 <div tabIndex={0} role="region" aria-label="Scrollable spending data">
 <table><caption>{summary} A dash marks a day outside the month.</caption>
 <thead><tr><th scope="col">Day</th><th scope="col">{short(m)} spent</th><th scope="col">{short(m)} total</th>
 {hasPrior&&<><th scope="col">{short(prev)} spent</th><th scope="col">{short(prev)} total</th></>}</tr></thead>
 <tbody>{days.map(({day,now,before})=><tr key={day} data-spending-day={selected===day}><th scope="row">
 <span className="plain-day">{day}</span>
 <button className="trace-day" aria-label={'Inspect day '+day} onClick={e=>{set(day);const slider=e.currentTarget.closest('.chart')?.querySelector<HTMLInputElement>('.daySelect input');slider?.focus({preventScroll:true});slider?.scrollIntoView({block:'center',behavior:'instant'})}} type="button">{day}</button></th>
 <td>{now?cash(now.daily):'—'}</td><td>{now?cash(now.total):'—'}</td>
 {hasPrior&&<><td>{before?cash(before.daily):'—'}</td><td>{before?cash(before.total):'—'}</td></>}</tr>)}</tbody></table>
 </div></details></section>
}
