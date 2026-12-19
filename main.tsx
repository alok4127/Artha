import {GoalBands} from './GuideQuestions'
import {SecurityCentre,VerifyFields,verifyAction} from './SecurityCentre'
import {Enrollment} from './Enrollment'
import {ShieldCheck,ArrowDownLeft,PiggyBank} from 'lucide-react'
import {Fraud} from './Fraud'
import './security.css'
import Portfolio from './Portfolio'
import {Unlock,storage,type Pending} from './Unlock'
import type {Vault} from './secure'
import {Guide} from './Guide'
import {scan} from './risk'
import Brand from './Brand'
import {BackupPanel} from './BackupPanel'
import {Planner,Recurring} from './Planner'
import {createRoot} from 'react-dom/client'
import {AccountForm,api,loadPersonal,clearWriteKey,type Account} from './Account'
import {Analysis} from './Analysis'
import {insights} from './insights'
import {useEffect,useState,useMemo,useRef} from 'react'
import {Compass,LayoutDashboard,ArrowLeftRight,Wallet,Target,FileText,ChevronDown,ArrowUpRight,Plus,Upload,Menu,X,ChevronRight,TrendingUp} from 'lucide-react'
import {demo,empty,totals,type Book} from './ledger'
import {cash,pad,monthDate,plan,shift,projection} from './finance'
import Editor,{type Edit} from './Editor'
import {Chart,label} from './Chart'
import './style.css'
import './responsive.css'
import './branding.css'
import './phone.css'

const pages=['Overview','Transactions','Budgets','Goals','Investments','Reports','Financial guide','Security Centre']
const icons=[LayoutDashboard,ArrowLeftRight,Wallet,Target,TrendingUp,FileText,Compass,ShieldCheck]
const now=new Date(),today=now.getFullYear()+'-'+pad(now.getMonth()+1)

const latest=(b:Book)=>b.entries.map(e=>e.date).sort().pop()?.slice(0,7)||today
const period=(m:string)=>monthDate(m).toLocaleDateString('en-US',{month:'short',year:'numeric'})
function Bar({value}:{value:number}){return <div className="track"><div style={{width:Math.min(100,value)+'%'}}/></div>}
function App(){
 const offline=typeof location!=='undefined'&&location.protocol==='file:'
 const [sample,mode]=useState(true),[trial,change]=useState(demo),[own,update]=useState(empty)
 const [tab,start]=useState(0)
 function guide(n:number){start(n);navigate(6)}
 const [user,account]=useState<Account>(),[auth,prompt]=useState(false),[importing,intend]=useState(false)
 const [message,notice]=useState(''),[ready,loaded]=useState(false)
 const b=sample?trial:own
 const flags=useMemo(()=>scan(b.entries),[b])
 const [m,month]=useState(()=>latest(b)),[page,go]=useState(0),[menu,open]=useState(false)
 const drawer=useRef<HTMLElement>(null),content=useRef<HTMLElement>(null),dock=useRef<HTMLElement>(null),opener=useRef<HTMLElement|null>(null)
 function toggleMenu(event:React.MouseEvent<HTMLButtonElement>){opener.current=event.currentTarget;open(!menu)}
 useEffect(()=>{
  const media=window.matchMedia('(max-width:970px)')
  function resize(){if(!media.matches)open(false)}
  if(!menu)return
  const panel=drawer.current,main=content.current,bottom=dock.current
  if(!panel||!media.matches){open(false);return}
  if(main)main.inert=true;if(bottom)bottom.inert=true
  const buttons=()=>Array.from(panel.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
  buttons()[0]?.focus()
  function keyboard(event:KeyboardEvent){
   if(event.key==='Escape'){event.preventDefault();open(false);return}
   if(event.key!=='Tab')return
   const items=buttons(),first=items[0],last=items[items.length-1]
   if(event.shiftKey&&(document.activeElement===first||!panel!.contains(document.activeElement))){event.preventDefault();last?.focus()}
   else if(!event.shiftKey&&(document.activeElement===last||!panel!.contains(document.activeElement))){event.preventDefault();first?.focus()}
  }
  document.addEventListener('keydown',keyboard);media.addEventListener('change',resize)
  return ()=>{document.removeEventListener('keydown',keyboard);media.removeEventListener('change',resize);if(main)main.inert=false;if(bottom)bottom.inert=false;if(opener.current?.isConnected&&media.matches)opener.current.focus()}
 },[menu])
 const [editor,edit]=useState<Edit>(),[q,search]=useState(''),[filter,select]=useState('')
 function navigate(n:number){confirmPrint(false);setPrintError('');go(n);open(false);search('');select('');window.scrollTo(0,0)}
 const [replacement,replaceCode]=useState(''),[printing,confirmPrint]=useState(false),[printBusy,setPrintBusy]=useState(false),[printError,setPrintError]=useState('')
 const [warning,warn]=useState('')
 const [online,allowOnline]=useState(false)
 const [changing,rekey]=useState(false)
 const [locked,lock]=useState<Pending>(),[key,setKey]=useState<Vault>(),[testing,test]=useState(false)
 const privateEpoch=useRef(0)
 function enter(data:Pending){prompt(false);lock(data)}
 function local(){
  try{const raw=localStorage.getItem(storage)
   enter({name:'Offline',email:'This browser only',id:'offline',version:0,book:raw===null?empty():JSON.parse(raw)})
  }catch{notice('Could not read saved records.')}
 }
 function unlock(data:Account,v:Vault){
  privateEpoch.current++
  rekey(false);setKey(v);lock(undefined)
  account(data);update(data.book);month(latest(data.book));mode(false);prompt(false);notice('');navigate(0)
  if(importing)edit({kind:'import'})
  intend(false)
 }
 function clear(){
  privateEpoch.current++
  clearWriteKey()
  warn('');allowOnline(false);rekey(false);setKey(undefined);lock(undefined);intend(false);prompt(false);account(undefined);update(empty());edit(undefined);month(latest(trial));mode(true);navigate(0);notice('')
 }
 useEffect(()=>{
  let active=true
  if(offline){
   try{if(localStorage.getItem(storage))local()}catch{notice("Storage unavailable.")}
   loaded(true);return
  }
  loadPersonal().then(data=>{if(active)enter(data)}).catch(e=>{if(active&&e.status!==401)notice(e.message)}).finally(()=>{if(active)loaded(true)})
  return ()=>{active=false}
 },[])
 useEffect(()=>{
  if(!key&&!locked)return
  let last=Date.now(),sent=last
  function checkIdle(){
   if(Date.now()-last>=300000){clear();if(!offline)void api('logout',{}).catch(()=>{});return false}
   return true
  }
  function concealed(){if(document.hidden)document.documentElement.classList.add('privateHidden');else{checkIdle();document.documentElement.classList.remove('privateHidden')}}
  function activity(event:Event){
   if(!event.isTrusted)return
   if(!checkIdle())return
   last=Date.now()
   if(!offline&&last-sent>=45000){
    sent=last
    api('touch',{}).catch(e=>{if(e.status===401)clear()})
   }
  }
  const events=['pointerdown','keydown','scroll','input']
  events.forEach(e=>window.addEventListener(e,activity,true))
  document.addEventListener('visibilitychange',concealed)
  const timer=setInterval(checkIdle,5000)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',concealed);document.documentElement.classList.remove('privateHidden');events.forEach(e=>window.removeEventListener(e,activity,true))}
 },[key,locked])
 useEffect(()=>{
  if(!user||offline||!key)return
  let active=true
  async function checkWarnings(){
   try{
    const status=await api('security')
    if(!active)return
    const event=status.events.find((e:{action:string,time:number})=>e.time>Date.now()-86400000&&/^(Unfamiliar|Failed verification|MFA recovery code used|Authenticator (disabled|replaced)|Account password changed|Password reset|Vault key change authorised|Frequent exports)/.test(e.action))
    if(event)warn(event.action+' · '+new Date(event.time).toLocaleString('en-IN'))
   }catch{}
  }
  checkWarnings()
  const timer=setInterval(checkWarnings,60000)
  window.addEventListener('focus',checkWarnings)
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',checkWarnings)}
 },[user?.id,key])
 useEffect(()=>{
  if(!user||offline||!key)return
  let active=true
  async function check(){
   try{
    const data=await api('book')
    if(!active)return
    if(data.id!==user!.id){clear();return}
    if(data.version!==user!.version){
     if(editor||page===5||page===4||page===7){notice('Records changed elsewhere. Reload before making another change.');return}
     let book
     try{book=await key!.open(data.book)}catch{clear();notice('Vault changed. Sign in again.');return}
     if(!active)return
     update(book);account({...data,book})
    }
    notice('')
   }catch(e){if(active){if([401,403].includes((e as any).status))clear();else notice('Connection lost. Waiting for the server.')}} 
  }
  const timer=setInterval(check,30000)
  window.addEventListener('focus',check)
  return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',check)}
 },[user,editor,page])
 async function logout(){
  clear();if(offline)return
  try{await api('logout',{}).catch(e=>{if(e.status===409)return api('logout',{});throw e})}catch{clear();notice('Sign-out could not be confirmed. Retry when the connection returns.')}
 }
 function switchBook(){
  if(!user&&offline){open(false);local();return}
  if(!user&&!offline){open(false);prompt(true);return}
  month(latest(sample?own:trial));mode(!sample);navigate(0)
 }
 async function save(next:Book,date?:string){
  const epoch=privateEpoch.current
  if(sample){change(next);test(false)}
  else if(offline){const packet=await key!.seal(next);if(epoch!==privateEpoch.current)return;localStorage.setItem("artha.private.v1",JSON.stringify(packet));update(next)}
  else {
   if(!user)throw Error('Sign in to save your records.')
   const packet=await key!.seal(next)
   if(epoch!==privateEpoch.current)return
   const result=await api('book',{id:user.id,version:user.version,book:packet})
   if(epoch!==privateEpoch.current)return
   account({...user,version:result.version,book:next});update(next);notice('')
  }
  if(date)month(date)
  edit(undefined)
 }
 const prev=shift(m,-1)
 const records=(s:string)=>b.entries.filter(e=>e.date.startsWith(s))
 const rows=records(m),old=records(prev),t=totals(rows),last=totals(old),diff=t.savings-last.savings
 const costs=new Map(t.groups),goals=b.goals.map(g=>plan(g,m))
 const need=goals.reduce((n,g)=>n+g.monthly,0)
 const stats=<section className="stats">{(['income','expenses','savings'] as const).map(k=><div key={k}><span>
 {k==='income'?<ArrowDownLeft aria-hidden="true"/>:k==='expenses'?<ArrowUpRight aria-hidden="true"/>:<PiggyBank aria-hidden="true"/>}{k}</span>
 <strong className={k==='savings'&&t.savings<0?'loss':''}>{cash(t[k])}</strong>
 <small className={k==='savings'&&old.length&&diff?(diff>0?'gain':'loss'):''}>{!old.length?'No data for '+label(prev):k==='savings'?(diff>0?'↑ +':diff<0?'↓ −':'')+cash(Math.abs(diff))+' vs '+label(prev):cash(last[k])+' in '+label(prev)}</small></div>)}</section>
 const goalTable=<section className="goals"><div className="row"><h2>Savings goals</h2>{!page&&<button onClick={()=>navigate(3)}>View all <ArrowUpRight size={17}/></button>}</div>
 {b.goals.length?<><div className="goal headings"><span>Goal</span><span>Saved</span><span>Target</span><span>Progress</span><span>Due date</span></div>
 {b.goals.slice(0,page?undefined:2).map((g,i)=>{
 const p=Math.floor(100*g.saved/g.target),a=goals[i]
 return <button className="goal" key={i} onClick={()=>edit({kind:'goal',index:i})}><span>{g.name}{!!page&&<small>{a.remaining?(a.months>0?cash(a.monthly)+' / month':(a.months<0?'Overdue · ':'Due now · ')+cash(a.remaining)):'Reached'}</small>}</span><span>{cash(g.saved)}</span><span>{cash(g.target)}</span><span><Bar value={p}/>{p}%</span><span>{period(g.due)}</span></button>
 })}</>:<button className="empty" onClick={()=>edit({kind:'goal'})}>Set your first savings goal <Plus/></button>}</section>
 const indices=useMemo(()=>new Map(b.entries.map((e,i)=>[e,i])),[b])
 const matching=rows.filter(e=>(!filter||filter===e.category)&&e.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date))
 const name=sample?'Alok Ramteke':user?.name||'Alok Ramteke'
 const initials=name.split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase()
 const greeting=sample?'evening':now.getHours()<12?'morning':now.getHours()<17?'afternoon':'evening'
 const actions=['','transaction','budget','goal'] as const
 useEffect(()=>{
  if(!replacement)return
  const timer=setTimeout(()=>replaceCode(''),300000)
  return ()=>clearTimeout(timer)
 },[replacement])
 if(replacement)return <div className="opening"><Brand/><section className="protection"><h2>Save your new recovery code</h2><p>Your password changed. All sessions have ended. Your old recovery code expired. Store this one separately before it disappears in five minutes.</p><code>{replacement}</code><button className="primary" onClick={()=>replaceCode('')}>I saved the code</button></section></div>
 if(typeof window!=='undefined'&&!ready)return <div className="opening"><Brand/><p>Opening your records…</p></div>
 return <>
 <Brand/>
 <aside id="main-navigation" ref={drawer} className={menu?'open':''} role={menu?'dialog':undefined} aria-modal={menu||undefined} aria-label="Navigation">
 <button className="drawer-close" onClick={()=>open(false)}><X size={20}/> Close navigation</button>
 <nav aria-label="Main">{pages.map((title,i)=>{const Icon=icons[i];return <button key={title} aria-current={page===i?'page':undefined} onClick={()=>i===6?guide(0):navigate(i)}><Icon/>{title}</button>})}</nav>
 <div className="account"><div className="avatar">{initials}</div><div style={{overflowWrap:'anywhere',minWidth:0}}>{name}<small>{sample?'Sample data':'My records'}</small></div></div>
 <button className="switch" onClick={switchBook}>{sample?'Use my records':'View sample data'} <ArrowUpRight size={16}/></button>

 {user&&<button className="switch" onClick={logout}>Sign out</button>}
 </aside>
 {menu&&<button className="shade" aria-label="Close navigation" tabIndex={-1} onClick={()=>open(false)}/>}
 <main ref={content}><div className="mobile row"><button aria-label="Menu" aria-controls="main-navigation" aria-expanded={menu} onClick={toggleMenu}>{menu?<X/>:<Menu/>}</button><button onClick={switchBook}>{sample?'Use my records':'View sample'}</button></div>
 <header><div><label className="month">{label(m)} {m.slice(0,4)} <ChevronDown size={14}/><input type="month" aria-label="Reporting month" value={m} onClick={e=>{try{e.currentTarget.showPicker?.()}catch{e.currentTarget.focus()}}} onChange={e=>{if(e.target.value){month(e.target.value);select('')}}}/></label>
 <h1>{page?pages[page]:'Good '+greeting+', '+name.split(/\s+/)[0]+'.'}</h1></div>
 <div className="actions">{(page===4||page===1)&&<button className="outline" onClick={()=>guide(page===4?0:1)}><Compass size={17}/>{page===4?'Investment guide':'Check payment'}</button>}{page<2&&<button className={page?'outline':'primary'} onClick={()=>{if(!user){intend(true);switchBook();return}if(sample)switchBook();edit({kind:'import'})}}><Upload size={17}/>Import CSV</button>}
 {page>0&&page<4&&<button className="primary" onClick={()=>edit({kind:actions[page] as Edit['kind']})}><Plus size={17}/>New {actions[page]}</button>}
 {page===5&&<button className="primary" onClick={()=>sample?window.print():confirmPrint(true)}>Print report</button>}</div></header>
 <article key={page+'-'+m+sample}>
 {warning&&!sample&&page!==7&&<div className="fraud" role="status">{warning} <button onClick={()=>{warn('');navigate(7)}}>Review security activity</button></div>}
 {message&&<div role="alert" className="loss">{message}</div>}
 {sample&&page>0&&<div className="notice">Sample data · Changes last until you reload. {page===1&&<button onClick={()=>{test(true);edit({kind:"import"})}}>Test CSV (replace sample only)</button>} <button onClick={switchBook}>Use my records <ArrowUpRight size={15}/></button></div>}
 {(page===0||page===5)&&<>{stats}
 <div className="grid"><Chart rows={b.entries} m={m}/><section><h2>Expense breakdown</h2>
 <div className="groups">{t.groups.map(([name,v],i)=><button key={name} onClick={()=>{navigate(1);select(name)}}><span>{i+1}.</span>{name}<Bar value={100*v/t.groups[0][1]}/><b>{cash(v)}</b></button>)}
 {!t.groups.length&&<button className="empty" onClick={()=>edit({kind:'transaction'})}>Add a transaction <Plus/></button>}</div>
 </section></div></>}
 {(page===0||page===3)&&goalTable}
 {(page===1||page===6)&&<Fraud/>}
 {page===1&&<section><div className="row filters"><input type="search" placeholder="Search transactions" value={q} onChange={e=>search(e.target.value)}/><select aria-label="Category filter" value={filter} onChange={e=>select(e.target.value)}><option value="">All categories</option>{Array.from(new Set(rows.map(e=>e.category))).map(c=><option key={c}>{c}</option>)}</select></div>
 {matching.map((e,i)=><button key={i} className="line" onClick={()=>edit({kind:'transaction',index:indices.get(e)})}><span>{e.name}<small>{e.date} · {e.category}</small>{flags.has(e)&&<small className="warning">Review · {flags.get(e)![0].split(".")[0]}</small>}</span><b className={e.amount>0?'gain':''}>{e.amount>0?'+':''}{cash(e.amount)}</b><ChevronRight size={17}/></button>)}
 {!matching.length&&<p>No matching transactions for {period(m)}.</p>}</section>}
 {page===2&&<section><h2>Monthly limits</h2><p>Limits repeat each month. Spending comes from the selected month.</p>
 {Object.entries(b.limits).map(([k,v])=>{const used=costs.get(k)||0;return <button className="line budget" key={k} onClick={()=>edit({kind:'budget',key:k})}><span>{k}<small>{cash(used)} of {cash(v)}</small></span><Bar value={100*used/v}/><b className={used>v?'loss':''}>{cash(Math.abs(v-used))} {used>v?'over':'left'}</b></button>})}
 {!Object.keys(b.limits).length&&<button className="empty" onClick={()=>edit({kind:'budget'})}>Set a monthly limit <Plus/></button>}</section>}
 {page===3&&<GoalBands b={b} m={m}/>}
 {page===3&&<section><h2>Monthly savings plan</h2><p>From {period(m)}, your goals need {cash(need)} per month at the current pace. {t.savings>=need?cash(t.savings-need)+' remains after goals.':'The gap is '+cash(need-t.savings)+' based on this month’s savings.'}</p><small>Equal monthly contributions starting next month through each deadline. Overdue balances count in full. Update saved amounts manually.</small></section>}
 {page===4&&<Portfolio book={b} save={save} id={user?.id} sample={sample} online={online} enable={()=>allowOnline(true)} offline={offline}>
 <Planner key={user?.version} b={b} m={m}/>
 <Invest key={insights(b,m).balance} available={Math.max(0,insights(b,m).balance)}/>
 <Analysis b={b} m={m} page={page}/></Portfolio>}
 {page===5&&<section><h2>Monthly review</h2><p>{t.income?'You saved '+(100*t.savings/t.income).toFixed(1)+'% of income. ':'No income recorded. '}{t.groups.length>0&&t.groups[0][0]+' made up '+Math.round(100*t.groups[0][1]/t.expenses)+'% of spending.'}</p>
 {t.groups.map(([k,v])=>{const before=new Map(last.groups).get(k)||0;return <div className="line" key={k}><span>{k}<small>{cash(before)} in {label(prev)}</small></span>{cash(v)}<b>{old.length?cash(Math.abs(v-before))+(v>before?' more':v<before?' less':' change'):'—'}</b></div>})}</section>}
 {page===6&&<Guide b={b} m={m} go={navigate} tab={tab} start={start}/>}
 {(page===3||page===5)&&<Analysis b={b} m={m} page={page}/>}
 {page===0&&<div className="guideLink"><button onClick={()=>guide(0)}><Compass size={18}/>Financial guide</button><button onClick={()=>guide(1)}>Check a payment <ArrowUpRight size={16}/></button></div>}
 {page===7&&(user&&!offline&&!sample?<SecurityCentre user={user} clear={code=>{clear();replaceCode(code||"")}} rotate={()=>prompt(true)} online={online} allowOnline={allowOnline} backup={()=>navigate(5)} rekey={()=>rekey(true)}/>:<section><h2>Account protection</h2><p>{offline?'The standalone edition has local vault encryption only. Open the account edition for session and authenticator controls.':'Open your personal records to manage authenticator codes, active sessions, encrypted backups and privacy.'}</p>{!offline&&<button className="primary" onClick={switchBook}>Use my records</button>}</section>)}
 {page===5&&!sample&&printing&&<section className="protection private-print-confirm"><h2>Confirm private report print</h2><p>Printed reports and PDFs contain readable financial data. Only use a trusted printer or destination. Browser print shortcuts are outside Artha's control.</p>
 <form onSubmit={async e=>{
  e.preventDefault();const data=new FormData(e.currentTarget),epoch=privateEpoch.current;setPrintBusy(true);setPrintError('')
  try{if(user&&!offline)await verifyAction(user.id,'print',data);if(epoch!==privateEpoch.current)return;confirmPrint(false);window.print()}
  catch(err){setPrintError((err as Error).message)}finally{setPrintBusy(false)}
 }}>
 {!offline&&<VerifyFields/>}
 {printError&&<p role="alert">{printError}</p>}
 <div className="row"><button type="button" onClick={()=>confirmPrint(false)} disabled={printBusy}>Cancel</button><button className="primary" disabled={printBusy}>Confirm print</button></div></form></section>}
 {page===5&&!sample&&<BackupPanel id={user?.id} key={user?.id} book={b} save={save}/>}
 {page===5&&<Recurring b={b} m={m}/>}
 </article></main>
 <nav ref={dock} className="dock" aria-label="Phone navigation">{[0,1,6,4,-1].map((i,j)=>{
 const Icon=i===-1?Menu:icons[i]
 return <button key={i} aria-current={i===page?'page':undefined} aria-controls={i<0?'main-navigation':undefined} aria-expanded={i<0?menu:undefined} onClick={e=>i<0?toggleMenu(e):i===6?guide(0):navigate(i)}><Icon/>{['Home','Activity','Guide','Invest','More'][j]}</button>
 })}</nav>
 {changing&&user&&<Unlock changing data={user} done={unlock} cancel={()=>rekey(false)}/>}
 {locked&&(locked.protectionRequired?<Enrollment data={locked} done={enter} cancel={logout}/>:<Unlock data={locked} done={unlock} cancel={logout}/>)}
 {auth&&<AccountForm user={user} done={enter} close={()=>{prompt(false);intend(false)}}/>}
 {editor&&<Editor testing={testing} book={testing?empty():b} month={m} edit={editor} close={()=>{test(false);edit(undefined)}} save={save}/>}
 </>
}
function Invest({available}:{available:number}){
 const [amount,set]=useState(available/100),[years,time]=useState(5),[rate,change]=useState(0)
 const paid=Math.round(amount*100)*12*years,total=projection(Math.round(amount*100),rate,years*12)
 return <section><h2>Monthly investment planner</h2><p>{cash(available)} of estimated monthly savings remains after planned goal contributions. Try a monthly amount and compare outcomes.</p>
 <div className="fields"><label>Monthly amount (₹)<input type="number" min="0" value={amount} onChange={e=>set(Math.max(0,Math.min(1e9,+e.target.value)))}/></label>
 <label>Years · {years}<input type="range" min="1" max="40" value={years} onChange={e=>time(+e.target.value)}/></label>
 <label>Assumed annual return · {rate}%<input type="range" min="-20" max="25" step=".5" value={rate} onChange={e=>change(+e.target.value)}/></label></div>
 {amount*100>available&&<p className="loss">This amount exceeds the remaining monthly savings.</p>}
 <div className="line">Contributions<b>{cash(paid)}</b></div><div className="line">Estimated change<b className={total>paid?'gain':total<paid?'loss':''}>{cash(total-paid)}</b></div><div className="line">Projected balance<b>{cash(total)}</b></div>
 <p>Illustration only. Assumes month-end contributions and a constant annual rate divided by 12. Excludes fees, taxes and inflation. Actual returns can vary.</p></section>
}
createRoot(document.getElementById('root')!).render(<App/>)
