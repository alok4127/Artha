import './navigationMotion'
import {scrollToStart} from './navigation'
import {GoalBands} from './GuideQuestions'
import {SecurityCentre,VerifyFields,verifyAction} from './SecurityCentre'
import {Enrollment} from './Enrollment'
import {ShieldCheck,FlaskConical,LockKeyhole} from 'lucide-react'
import {SavingsSplit} from './SavingsSplit'
import {Bar,Breakdown,MonthlySummary,ReportReview} from './MonthlyReview'
import {monthly} from './monthly'
import {valid} from './validate.mjs'
import {Fraud} from './Fraud'
import './security.css'
import Portfolio from './Portfolio'
import {Unlock,type Pending} from './Unlock'
import {parseOffline,commitOffline,storage,conflict} from './offline'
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
import {Moon,Sun,Compass,LayoutDashboard,ArrowLeftRight,Wallet,Target,FileText,ChevronDown,Plus,Upload,Menu,X,TrendingUp} from 'lucide-react'
import {demo,empty,type Book} from './ledger'
import {cash,pad,monthDate,projection} from './finance'
import Editor,{type Edit} from './Editor'
import {Chart,label} from './Chart'
import './style.css'
import './responsive.css'
import './branding.css'
import './phone.css'
import './experience.css'

const pages=['Overview','Transactions','Budgets','Goals','Investments','Reports','Financial guide','Security Centre']
const icons=[LayoutDashboard,ArrowLeftRight,Wallet,Target,TrendingUp,FileText,Compass,ShieldCheck]
const now=new Date(),today=now.getFullYear()+'-'+pad(now.getMonth()+1)

const latest=(b:Book)=>b.entries.map(e=>e.date).sort().pop()?.slice(0,7)||today
const period=(m:string)=>monthDate(m).toLocaleDateString('en-US',{month:'short',year:'numeric'})
function AppearanceSwitch(){
 const [dark,setDark]=useState(()=>{
  try{
   const saved=localStorage.getItem('artha.appearance')
   if(saved==='dark'||saved==='light')return saved==='dark'
  }catch{/* Local storage may be disabled for offline files. */}
  return typeof window!=='undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
 })
 useEffect(()=>{
  document.documentElement.dataset.theme=dark?'dark':'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#16261F':'#203F34')
 },[dark])
 function toggle(){
  setDark(!dark)
  try{localStorage.setItem('artha.appearance',dark?'light':'dark')}catch{/* Use for this visit. */}
 }
 return <button type="button" className="switch appearance" title={dark?'Light mode':'Dark mode'} aria-label="Dark mode"  aria-pressed={dark} onClick={toggle}>
  {dark?'Light mode':'Dark mode'}{dark?<Sun size={16}/>:<Moon size={16}/>}
 </button>
}
import {ChevronLeft as RailChevron, LogOut as ExitIcon} from 'lucide-react'
function App(){
 const textTitle = 'Workspace'
 const [railCompact, setRailCompact] = useState(() => {
    try { return localStorage.getItem('artha.rail') === 'compact' } catch { return false }
  })
  const railName = railCompact ? 'Expand sidebar' : 'Collapse sidebar'
  function changeRail() {
    setRailCompact(!railCompact)
    try { localStorage.setItem('artha.rail', railCompact ? 'expanded' : 'compact') } catch { /* Session only */ }
  }

 const offline=typeof location!=='undefined'&&location.protocol==='file:'
 const [sample,mode]=useState(true),[trial,change]=useState(demo),[own,update]=useState(empty)
 const [planning,setPlanning]=useState(false)
 const [tab,start]=useState(0)
 function guide(n:number){start(n);navigate(6)}
 const [user,account]=useState<Account>(),[auth,prompt]=useState(false),[importing,intend]=useState(false)
 const [feedback,notify]=useState('')
 useEffect(()=>{
  if(!feedback)return
  const timer=setTimeout(()=>notify(''),4500)
  return ()=>clearTimeout(timer)
 },[feedback])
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
 function focusHeading(){
  const heading=content.current?.querySelector('h1')
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
 }
 useEffect(()=>{document.title=pages[page]+' | Artha'},[page])
 const previousPage=useRef(page)
 useEffect(()=>{
  if(previousPage.current===page)return
  previousPage.current=page
  if(!document.querySelector('dialog[open]'))focusHeading()
 },[page])
 const [editor,edit]=useState<Edit>(),[q,search]=useState(''),[filter,select]=useState('')
 function navigate(n:number,plan=false){setPlanning(plan);notify('');confirmPrint(false);setPrintError('');go(n);open(false);search('');select('');scrollToStart()}
 const [replacement,replaceCode]=useState(''),[printing,confirmPrint]=useState(false),[printBusy,setPrintBusy]=useState(false),[printError,setPrintError]=useState('')
 const printPanel=useRef<HTMLDialogElement>(null)
 useEffect(()=>{
  const panel=printPanel.current
  if(printing&&panel){
   panel.showModal()
   return ()=>panel.close()
  }
 },[printing])
 function printPrivateReport(){
  const main=content.current
  if(!main||sample||page!==5||!key)return
  main.setAttribute('data-authorized-print','')
  try{window.print()}finally{main.removeAttribute('data-authorized-print')}
 }
 const [warning,warn]=useState('')
 const [online,allowOnline]=useState(false)
 const [changing,rekey]=useState(false)
 const [locked,lock]=useState<Pending>(),[key,setKey]=useState<Vault>(),[testing,test]=useState(false)
 const privateEpoch=useRef(0)
 const offlineRevision=useRef<string|null>(null)
 function enter(data:Pending){prompt(false);lock(data)}
 function local(auto=false){
  try{
   const raw=localStorage.getItem(storage)
   if(auto&&raw===null)return
   enter({name:'Offline',email:'This browser only',id:'offline',version:0,offlineRevision:raw,book:parseOffline(raw)})
  }catch(err){
   intend(false)
   notice(err instanceof Error&&err.name==='Error'?err.message:'Browser storage unavailable. Check site permissions without clearing your records.')
  }
 }
 function unlock(data:Account,v:Vault,revision?:string|null){
  offlineRevision.current=revision??null
  privateEpoch.current++
  rekey(false);setKey(v);lock(undefined)
  account({id:data.id,version:data.version,email:data.email,name:data.name,book:data.book});update(data.book);month(latest(data.book));mode(false);prompt(false);notice('');navigate(0)
  if(importing)edit({kind:'import'})
  intend(false)
 }
 function clear(){
  privateEpoch.current++
  offlineRevision.current=null
  clearWriteKey()
  test(false);warn('');allowOnline(false);rekey(false);setKey(undefined);lock(undefined);intend(false);prompt(false);account(undefined);update(empty());edit(undefined);month(latest(trial));mode(true);navigate(0);notice('')
 }
 useEffect(()=>{
  let active=true
  if(offline){
   local(true)
   loaded(true);return
  }
  api('session').then(status=>active&&status.authenticated?loadPersonal():null)
   .then(data=>{if(active&&data)enter(data)}).catch(e=>{if(active&&e.status!==401)notice(e.message)}).finally(()=>{if(active)loaded(true)})
  return ()=>{active=false}
 },[])
 useEffect(()=>{
  if(!key&&!locked)return
  const epoch=privateEpoch.current
  function otherTab(event:StorageEvent){
   if(offline&&(event.key===storage||event.key===null)){
    clear()
    notice(conflict)
   }
  }
  function hidePage(){
   clear()
   notice('Private records locked. Unlock them again to continue.')
  }
  window.addEventListener('pagehide',hidePage)
  window.addEventListener('storage',otherTab)
  let last=Date.now(),sent=last
  function checkIdle(){
   if(epoch!==privateEpoch.current)return false
   if(Date.now()-last>=300000){clear();notice('Private records locked after five minutes of inactivity.');if(!offline)void api('logout',{}).catch(()=>{});return false}
   return true
  }
  function concealed(){if(document.hidden)document.documentElement.classList.add('privateHidden');else{checkIdle();document.documentElement.classList.remove('privateHidden')}}
  function activity(event:Event){
   if(!event.isTrusted)return
   if(!checkIdle())return
   last=Date.now()
   if(!offline&&last-sent>=45000){
    sent=last
    api('touch',{}).catch(e=>{if(e.status===401&&epoch===privateEpoch.current)clear()})
   }
  }
  const events=['pointerdown','keydown','scroll','input']
  events.forEach(e=>window.addEventListener(e,activity,true))
  document.addEventListener('visibilitychange',concealed)
  const timer=setInterval(checkIdle,5000)
  concealed()
  return ()=>{window.removeEventListener('pagehide',hidePage);window.removeEventListener('storage',otherTab);clearInterval(timer);document.removeEventListener('visibilitychange',concealed);document.documentElement.classList.remove('privateHidden');events.forEach(e=>window.removeEventListener(e,activity,true))}
 },[key,locked])
 useEffect(()=>{
  if(!user||offline||!key)return
  let active=true
  async function checkWarnings(){
   try{
    const status=await api('security')
    if(!active)return
    const event=status.events.find((e:{action:string,time:number})=>e.time>Date.now()-86400000&&/^(Unfamiliar|Failed verification|MFA recovery code used|Authenticator (disabled|replaced)|Sign-in passkey (added|removed)|Account password changed|Password reset|Vault key change authorised|Frequent exports)/.test(e.action))
    if(event)warn(event.action+' '+new Date(event.time).toLocaleString('en-IN'))
   }catch(error){
    if(active&&(error as {status?:number}).status===401)clear()
   }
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
  test(false);edit(undefined);notice('')
  month(latest(sample?own:trial));mode(!sample);navigate(0)
 }
 async function save(next:Book,date?:string){
  const epoch=privateEpoch.current
  if(!valid(next))throw Error('Check the dates and amounts. Use at most ₹1,00,00,00,000 per entry, 500 goals and 30,000 transactions.')
  if(sample){change(next);test(false)}
  else if(offline){
   const expected=offlineRevision.current
   const packet=await key!.seal(next)
   const revision=await commitOffline(expected,packet,()=>epoch===privateEpoch.current)
   if(epoch!==privateEpoch.current)return
   offlineRevision.current=revision
   update(next)
  }
  else {
   if(!user)throw Error('Sign in to save your records.')
   const packet=await key!.seal(next)
   if(epoch!==privateEpoch.current)return
   const result=await api('book',{id:user.id,version:user.version,book:packet}).catch(error=>{
    if(error.status===401&&epoch===privateEpoch.current){
     clear()
     notice('Session ended. Sign in again to check the latest records.')
    }
    throw error
   })
   if(epoch!==privateEpoch.current)return
   account({...user,version:result.version,book:next});update(next);notice('')
  }
  if(date){month(date);select('');search('')}
  if(editor){
   const action=editor.kind==='import'? (testing?'Sample replaced':(next.entries.length-b.entries.length)+' transactions imported'):
    editor.kind[0].toUpperCase()+editor.kind.slice(1)+(next.entries.length<b.entries.length||next.goals.length<b.goals.length||Object.keys(next.limits).length<Object.keys(b.limits).length?' removed':' saved')
   notify(action+(sample?' in temporary sample data':offline?'. Saved in this browser':'. Saved to your account'))
  }
  edit(undefined)
 }
 const data=useMemo(()=>monthly(b,m),[b,m])
 const {rows,current:t,goals,need,budgets}=data
 const add=()=>edit({kind:'transaction'})
 const modeLabel=sample?'Sample data':offline?'Private offline records':'Private account'
 const modeDetail=sample?'Changes reset on reload':offline?'Encrypted in this browser':'Encrypted account storage'
 const goalTable=<section className="goals"><div className="row"><h2>Savings goals</h2>{!page&&<button onClick={()=>navigate(3)}>View all</button>}</div>
 {b.goals.length?<><div className="goal headings"><span>Goal</span><span>Saved</span><span>Target</span><span>Progress</span><span>Due date</span></div>
 {b.goals.slice(0,page?undefined:2).map((g,i)=>{
 const p=Math.min(100,Math.floor(100*g.saved/g.target)),a=goals[i]
 return <button className="goal" key={i} onClick={()=>edit({kind:'goal',index:i})}><span>{g.name}<small>{a.remaining?(a.months>0?cash(a.monthly)+' / month':(a.months<0?'Overdue, ':'Due now, ')+cash(a.remaining)):'Reached'}</small></span><span>{cash(g.saved)}</span><span>{cash(g.target)}</span><span><Bar value={p}/>{p}%</span><span>{period(g.due)}</span></button>
 })}</>:<button className="empty" onClick={()=>edit({kind:'goal'})}>Set your first savings goal <Plus/></button>}</section>
 const indices=useMemo(()=>new Map(b.entries.map((e,i)=>[e,i])),[b])
 const matching=page!==1?[]:rows.filter(e=>(!filter||filter===e.category)&&e.name.toLowerCase().includes(q.toLowerCase())).sort((a,b)=>b.date.localeCompare(a.date))
 const name=sample?'Demo household':user?.name||'Private records'
 const initials=name.split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase()
 const greeting=now.getHours()<12?'morning':now.getHours()<17?'afternoon':'evening'
 const actions=['','transaction','budget','goal'] as const
 useEffect(()=>{
  if(!replacement)return
  const timer=setTimeout(()=>replaceCode(''),300000)
  return ()=>clearTimeout(timer)
 },[replacement])
 if(replacement)return <div className="opening"><Brand/><section className="protection"><h2>Save your new recovery code</h2><p>Your password changed. All sessions have ended. Your old recovery code expired. Store this one separately before it disappears in five minutes.</p><code>{replacement}</code><button className="primary" onClick={()=>replaceCode('')}>I saved the code</button></section></div>
 if(typeof window!=='undefined'&&!ready)return <div className="opening"><Brand/><p>Opening your records…</p></div>
 return <>
 {!menu&&<button className="skipContent" onClick={()=>{scrollToStart();focusHeading()}}>Skip to content</button>}
 <Brand/>
 <div role="status" className={'recordMode'+(sample?' sampleMode':'')}>
 {sample?<FlaskConical size={17}/>:<LockKeyhole size={16}/>}<span><b>{modeLabel}</b><small>{modeDetail}</small></span>
 </div>
 <aside data-compact={railCompact} id="main-navigation" ref={drawer} className={menu?'open':''} role={menu?'dialog':undefined} aria-modal={menu||undefined} aria-label="Navigation">
 <button className="drawer-close" onClick={()=>open(false)}><X size={20}/> Close navigation</button>
 <div className="railHeading"><span>{textTitle}</span><button type="button" className="railToggle" onClick={changeRail} aria-expanded={!railCompact}
          aria-label={railName} title={railName}><RailChevron size={18} aria-hidden="true"/></button></div>
 <nav aria-label="Main">{pages.map((title,i)=>{const Icon=icons[i];return <button key={title} title={title} aria-label={title} aria-current={page===i?'page':undefined} onClick={()=>i===6?guide(0):navigate(i)}><Icon/>{title}</button>})}</nav>
 <div className="account"><div className="avatar">{initials}</div><div style={{overflowWrap:'anywhere',minWidth:0}}>{name}<small>{modeLabel}</small></div></div>
 <AppearanceSwitch/>
 <button className="switch" title={sample?'Use my records':'View sample data'} aria-label={sample?'Use my records':'View sample data'} onClick={switchBook}>{sample?'Use my records':'View sample data'}</button>

 {user&&<button className="switch" title="Sign out" aria-label="Sign out" onClick={logout}>Sign out <ExitIcon size={16}/></button>}
 </aside>
 {menu&&<button className="shade" aria-label="Close navigation" tabIndex={-1} onClick={()=>open(false)}/>}
 <main ref={content} data-private={!sample}><div className="mobile row"><button aria-label="Menu" aria-controls="main-navigation" aria-expanded={menu} onClick={toggleMenu}>{menu?<X/>:<Menu/>}</button><span className={sample?'sampleMode':''}><b>{modeLabel}</b><small>{modeDetail}</small></span><button onClick={switchBook}>{sample?'Use my records':'View sample'}</button></div>
 <header><div><label className="month">{label(m)} {m.slice(0,4)} <ChevronDown size={14}/><input type="month" aria-label="Reporting month" min="1000-01" max="9999-12" value={m} onClick={e=>{try{e.currentTarget.showPicker?.()}catch{e.currentTarget.focus()}}} onChange={e=>{if(e.target.value&&e.target.validity.valid){month(e.target.value);select('');search('');notify('');confirmPrint(false)}}}/></label>
 <h1>{page?pages[page]:sample?'Sample monthly plan':'Good '+greeting+', '+name.split(/\s+/)[0]+'.'}</h1></div>
 <div className="actions">{page===0&&<button className="outline" onClick={add}><Plus size={17}/>New transaction</button>}{(page===4||page===1)&&<button className="outline" onClick={()=>guide(page===4?0:1)}><Compass size={17}/>{page===4?'Investment guide':'Check payment'}</button>}{page<2&&<button key={page} className={page||sample?'outline':'primary'} onClick={()=>{if(!user){intend(true);switchBook();return}if(sample)switchBook();edit({kind:'import'})}}><Upload size={17}/>{sample?'Import private CSV':'Import CSV'}</button>}
 {page>0&&page<4&&<button className="primary" onClick={()=>edit({kind:actions[page] as Edit['kind']})}><Plus size={17}/>New {actions[page]}</button>}
 {page===5&&<button className="primary" onClick={()=>sample?window.print():confirmPrint(true)}>Print report</button>}</div></header>
 <article data-screen={pages[page]} key={page+'-'+m+sample}>
 {warning&&!sample&&page!==7&&<div className="fraud" role="status">{warning} <button onClick={()=>{warn('');navigate(7)}}>Review security activity</button></div>}
 {message&&<div role="alert" className="loss">{message}</div>}
 {feedback&&<div className="feedback" role="status">{feedback}</div>}
 {page===1&&sample&&<div className="notice"><button onClick={()=>{test(true);edit({kind:'import'})}}>Test CSV with a sample statement</button></div>}
 {(page===0||page===5)&&<>
 <MonthlySummary data={data} navigate={navigate} add={add} showPlan={page!==0||!need||data.afterGoals>=0}>
 {page===0&&<SavingsSplit key={data.current.savings+'-'+need} data={data} goals={b.goals} month={m} openGoals={()=>navigate(3)}/>}
 </MonthlySummary>
 <div className="grid"><Chart rows={b.entries} m={m}/><Breakdown data={data} select={name=>{navigate(1);select(name)}} add={add}/></div></>}
 {(page===0||page===3)&&goalTable}
 {(page===1||page===6)&&<Fraud/>}
 {page===1&&<section><div className="row filters"><input type="search" aria-label="Search transactions" placeholder="Search transactions" value={q} onChange={e=>search(e.target.value)}/><select aria-label="Category filter" value={filter} onChange={e=>select(e.target.value)}><option value="">All categories</option>{Array.from(new Set(rows.map(e=>e.category))).map(c=><option key={c}>{c}</option>)}</select></div>
 <div className="ledger-count" role="status">
  <span>{matching.length} of {rows.length} transactions</span>
  {matching.length>0&&<strong>Net {cash(matching.reduce((total,row)=>total+row.amount,0))}</strong>}
 </div>
 {matching.length>0&&<small>Select a transaction to edit it.</small>}
 {matching.map((e,i)=><button key={i} className="line" onClick={()=>edit({kind:'transaction',index:indices.get(e)})}><span>{e.name}<small>{e.date}, {e.category}</small>{flags.has(e)&&<small className="warning">Review {flags.get(e)![0].split(".")[0]}</small>}</span><b className={e.amount>0?'gain':''}>{e.amount>0?'+':''}{cash(e.amount)}</b></button>)}
 {!matching.length&&(rows.length?<button className="empty" onClick={()=>{select('');search('')}}>No matches. Clear filters</button>:<button className="empty" onClick={add}>Add your first transaction for {period(m)} <Plus/></button>)}</section>}
 {page===2&&<section><h2>Monthly limits</h2>
 {budgets.length>0&&<p className="limit-summary">
   <strong>{cash(budgets.reduce((sum,b)=>sum+b.spent,0))}</strong> spent against {cash(budgets.reduce((sum,b)=>sum+b.limit,0))} in budgeted categories for {period(m)}.
 </p>}
 <small>Limits repeat each month. Select a category to change its limit.</small>
 {budgets.map(({name,spent,limit,left})=><button className={'line budget'+(left<0?' exceeded':'')} key={name} onClick={()=>edit({kind:'budget',key:name})}>
 <span>{name}<small>{cash(spent)} of {cash(limit)} ({Math.floor(100*spent/limit)}% used)</small></span><Bar value={100*spent/limit}/><b className={left<0?'loss':''}>{left===0?'At limit':cash(Math.abs(left))+(left<0?' over':' left')}</b></button>)}
 {!Object.keys(b.limits).length&&<button className="empty" onClick={()=>edit({kind:'budget'})}>Set a monthly limit <Plus/></button>}</section>}
 {page===3&&<GoalBands b={b} m={m}/>}
 {page===3&&need>0&&<section><h2>Monthly savings plan</h2><p>From {period(m)}, your goals need {cash(need)} per month at the current pace. {t.savings>=need?cash(t.savings-need)+' remains after goals.':'The gap is '+cash(need-t.savings)+' based on this month’s savings.'}</p><small>Equal contributions start next month. Amounts due now or overdue count in full. This estimate uses recorded savings and excludes future bills. Update saved amounts manually.</small><button className="guideLink" onClick={()=>navigate(4,true)}>Plan by deadline</button></section>}
 {page===4&&<Portfolio planning={planning} book={b} save={save} id={sample?undefined:user?.id} sample={sample} online={online} enable={()=>allowOnline(true)} offline={offline}>
 <Planner key={user?.version} b={b} m={m}/>
 <Invest key={insights(b,m).balance} available={Math.max(0,insights(b,m).balance)}/>
 <Analysis b={b} m={m} page={page}/></Portfolio>}
 {page===5&&<ReportReview data={data}/>}
 {page===6&&<Guide b={b} m={m} go={navigate} tab={tab} start={start}/>}
 {(page===3||page===5)&&<Analysis b={b} m={m} page={page}/>}
 {page===0&&<div className="guideLink"><button onClick={()=>guide(0)}><Compass size={18}/>Financial guide</button><button onClick={()=>guide(1)}>Check a payment</button></div>}
 {page===7&&(user&&!offline&&!sample?<SecurityCentre user={user} clear={code=>{clear();replaceCode(code||"")}} rotate={()=>prompt(true)} online={online} allowOnline={allowOnline} backup={()=>navigate(5)} rekey={()=>rekey(true)}/>:<section><h2>Account protection</h2><p>{offline?'The standalone edition has local vault encryption only. Open the account edition for session and authenticator controls.':'Open your personal records to manage authenticator codes, active sessions, encrypted backups and privacy.'}</p>{!offline&&<button className="primary" onClick={switchBook}>Use my records</button>}</section>)}
 {page===5&&!sample&&printing&&<dialog ref={printPanel} aria-label="Confirm private report print" onCancel={e=>{if(printBusy)e.preventDefault();else confirmPrint(false)}} className="protection private-print-confirm"><h2>Confirm private report print</h2><p>Printed reports and PDFs contain readable financial data. Only use a trusted printer or destination. Use this button for private reports. Browser shortcuts may produce a blank page.</p>
 <form onSubmit={async e=>{
  e.preventDefault();const form=e.currentTarget,data=new FormData(form),epoch=privateEpoch.current;setPrintBusy(true);setPrintError('')
  try{if(user&&!offline)await verifyAction(user.id,'print',data);if(!form.isConnected||epoch!==privateEpoch.current)return;printPanel.current?.close();confirmPrint(false);printPrivateReport()}
  catch(err){setPrintError((err as Error).message)}finally{setPrintBusy(false)}
 }}>
 {!offline&&<VerifyFields/>}
 {printError&&<p role="alert">{printError}</p>}
 <div className="row"><button type="button" onClick={()=>{setPrintError('');confirmPrint(false)}} disabled={printBusy}>Cancel</button><button className="primary" disabled={printBusy}>Confirm print</button></div></form></dialog>}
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
 {editor&&<Editor mode={modeLabel} testing={sample&&testing} book={sample&&testing?empty():b} month={m} edit={editor} close={()=>{test(false);edit(undefined)}} save={save}/>}
 </>
}
function Invest({available}:{available:number}){
 const [amount,set]=useState(available/100),[years,time]=useState(5),[rate,change]=useState(0)
 const paid=Math.round(amount*100)*12*years,total=projection(Math.round(amount*100),rate,years*12)
 return <section><h2>Monthly investment planner</h2><p>{cash(available)} of estimated monthly savings remains after planned goal contributions. Try a monthly amount and compare outcomes.</p>
 <div className="fields"><label>Monthly amount (₹)<input type="number" step=".01" min="0" value={amount} onChange={e=>set(Math.max(0,Math.min(1e9,+e.target.value)))}/></label>
 <label>{years} {years===1?'year':'years'}<input type="range" min="1" max="40" value={years} onChange={e=>time(+e.target.value)}/></label>
 <label>Assumed annual return of {rate}%<input type="range" min="-20" max="25" step=".5" value={rate} onChange={e=>change(+e.target.value)}/></label></div>
 {Math.round(amount*100)>available&&<p className="loss">This amount exceeds the remaining monthly savings.</p>}
 <div className="line">Contributions<b>{cash(paid)}</b></div><div className="line">Estimated change<b className={total>paid?'gain':total<paid?'loss':''}>{cash(total-paid)}</b></div><div className="line">Projected balance<b>{cash(total)}</b></div>
 <p>Illustration only. Assumes month-end contributions and a constant annual rate divided by 12. Excludes fees, taxes and inflation. Actual returns can vary.</p></section>
}
createRoot(document.getElementById('root')!).render(<App/>)
