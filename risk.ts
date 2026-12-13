import type {Book,Entry} from './ledger'
import {cash} from './finance.ts'
import {insights} from './insights.ts'
const merchant=(e:Entry)=>e.name.trim().toLowerCase().replace(/\s+/g,' ')
const signature=(e:Entry)=>JSON.stringify([merchant(e),e.date,e.amount])
export function scan(entries:Entry[]){
 const counts=new Map<string,number>(),history=new Map<string,number[]>()
 const flags=new Map<Entry,string[]>()
 const ordered=entries.filter(e=>e.amount<0).sort((a,b)=>a.date.localeCompare(b.date))
 for(const e of ordered)counts.set(signature(e),(counts.get(signature(e))||0)+1)
 for(const e of ordered){
  const notes:string[]=[],values=history.get(merchant(e))||[]
  if((counts.get(signature(e))||0)>1)notes.push('Possible duplicate. The same description, date and amount appear more than once. Compare the bank reference numbers.')
  if(values.length>=3){
   const sorted=[...values].sort((a,b)=>a-b)
   const median=(sorted[Math.floor((sorted.length-1)/2)]+sorted[Math.floor(sorted.length/2)])/2
   if(-e.amount>=3*median)notes.push('Unusual amount. At least three times the prior median of '+cash(Math.round(median))+' for this description. Check the receipt and payee.')
  }
  if(/guaranteed (?:profit|return)|double (?:your )?money|lottery fee|prize fee|refund pin|otp sharing/i.test(e.name))notes.push('Suspicious wording. Verify the request independently before paying.')
  if(notes.length)flags.set(e,notes)
  history.set(merchant(e),[...values.slice(-11),-e.amount])
 }
 return flags
}
export function profile(b:Book,m:string,months:number,tolerance:number,flexible:boolean,reserve:number){
 const {balance,average,required}=insights(b,m)
 const current=b.entries.filter(e=>e.date.startsWith(m))
 const available=Math.max(0,balance-reserve)
 const options=[
  ['Savings or fixed deposit','Lower market risk','Check that the bank is insured, when you can withdraw and any early closure penalty. Inflation can reduce purchasing power.'],
  ['Short-duration debt fund','Credit and interest-rate risk','NAV can fall. Check credit quality, duration and exit costs. There is no deposit guarantee.'],
  ['Broad-market equity index fund','High market risk','Prices can drop sharply and may still be down when you need the money. Compare diversification, fees and tracking error.']
 ]
 const first=months<=24||tolerance===0||!flexible?0:months>=60&&tolerance>=20?2:1
 return {available,required,average,balance,hasIncome:current.some(e=>e.amount>0),options,first}
}
export function checkPayment(b:Book,m:string,amount:number,unverified:boolean,secret:boolean,pressure:boolean){
 const notes:string[]=[]
 if(secret)notes.push('Stop. Never disclose an OTP or UPI PIN. You do not need a UPI PIN to receive money.')
 if(pressure)notes.push('Pressure or promised returns are warning signs. Pause and verify through an independent channel.')
 if(unverified)notes.push('Verify the recipient name and payment address directly before sending money.')
 const entries=b.entries.filter(e=>e.date.startsWith(m))
 const surplus=entries.reduce((sum,e)=>sum+e.amount,0)-insights(b,m).required
 if(entries.length&&amount>Math.max(0,surplus))notes.push('This exceeds the '+cash(Math.max(0,surplus))+' left after recorded spending and goal contributions this month. This is a budget check, not a bank balance.')
 return {notes,level:secret||pressure?'High concern':unverified||notes.length?'Review first':'No listed warning signs'}
}
export function fundContext(category:string){
 if(/small cap|mid cap|sectoral|thematic/i.test(category))return 'Concentration risk. Exposure to a narrower part of the market can mean sharper drops. Check how much you already hold in similar funds.'
 if(/equity scheme|elss/i.test(category))return 'Equity exposure. Prices can fall sharply, including near a withdrawal date. Compare the scheme with your timeline and ability to wait.'
 if(/debt scheme|gilt|liquid fund/i.test(category))return 'Interest-rate exposure. Check duration and the issuers of the holdings. The NAV can fall and the fund is not a guaranteed deposit.'
 if(/hybrid/i.test(category))return 'Mixed exposure. Check the actual share and debt holdings, credit quality and how much the allocation can change.'
 return 'A NAV alone cannot establish risk. Check the holdings, fees and the latest factsheet before deciding.'
}
