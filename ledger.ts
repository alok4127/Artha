import type {Trade,Mark} from './positions.mjs'
export type Entry={date:string,name:string,category:string,amount:number}
export type Goal={name:string,saved:number,target:number,due:string}
export type Book={trades?:Trade[],marks?:Mark[],entries:Entry[],goals:Goal[],limits:Record<string,number>}
export const empty=():Book=>({entries:[],goals:[],limits:{}})
export function money(value:string){
 const s=value.trim().replace(/^([+-]?)₹\s*/,'$1')
 if(!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(s))throw Error('Enter a valid amount with up to two decimals.')
 const [whole,fraction='']=s.replaceAll(',','').split('.')
 const n=Number(whole+fraction.padEnd(2,'0'))
 if(!Number.isSafeInteger(n))throw Error('Amount too large.')
 return n
}
export const categories=['Rent','Groceries','Dining','Transport','Shopping','Bills','Other']
export function guess(s:string){
 return [/rent|hostel/i,/grocer|blinkit|zepto|dmart/i,/zomato|swiggy|cafe|restaurant/i,/uber|ola\b|metro|irctc/i,/amazon|myntra|flipkart/i,/electric|recharge|broadband/i].map((re,i)=>re.test(s)?categories[i]:'').find(Boolean)||'Other'
}
export function parseCSV(raw:string):Entry[]{
 if(raw.length>5000000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(raw))throw Error('Use a UTF-8 CSV without hidden control characters.')
 raw=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 let closed=false,cells=0
 const rows:string[][]=[]
 let row:string[]=[],field='',quoted=false
 for(let i=0;i<=raw.length;i++){
  const c=raw[i]??'\n'
  if(field.length>512||row.length>64||rows.length>30001||cells>1000000)throw Error('CSV exceeds field, column or transaction limits.')
  if(closed&&c!==','&&c!=='\n')throw Error('Unexpected text after a quoted field.')
  if(c==='"'){
   if(!quoted&&field.length)throw Error('Invalid quote inside a CSV field.')
   if(quoted&&raw[i+1]==='"'){field+='"';i++}
   else {closed=quoted;quoted=!quoted}
  }else if(!quoted&&(c===','||c==='\n')){
   closed=false;cells++;row.push(field.trim());field=''
   if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else field+=c
 }
 if(quoted)throw Error('Unclosed quote in CSV.')
 const h=rows.shift()?.map(x=>x.toLowerCase())||[]
 if(new Set(h).size!==h.length||h.some(x=>!x))throw Error('Column names must be unique and non-empty.')
 const col=(...keys:string[])=>{
  if(h.filter(x=>keys.includes(x)).length>1)throw Error('Multiple columns have the same purpose.')
  return h.findIndex(x=>keys.includes(x))
 }
 const d=col('date','transaction date'),n=col('description','name','narration','particulars'),a=col('amount'),dr=col('debit','withdrawal'),cr=col('credit','deposit'),cat=col('category')
 if(a>=0&&(dr>=0||cr>=0))throw Error('Use Amount or separate Debit and Credit, not both.')
 if(d<0||n<0||(a<0&&(dr<0||cr<0))||!rows.length)throw Error('Include Date, Description and Amount or Debit and Credit, plus at least one transaction.')
 return rows.map((r,i)=>{
  try{
   const date=r[d].replace(/^(\d\d)[/-](\d\d)[/-](\d{4})$/,'$3-$2-$1')
   if(!/^[1-9]\d{3}-\d\d-\d\d$/.test(date)||new Date(date).toISOString().slice(0,10)!==date||!r[n]||r.length!==h.length)throw Error()
   const debit=a<0?money(r[dr]||'0'):0,credit=a<0?money(r[cr]||'0'):0
   const amount=a<0?credit-debit:money(r[a])
   // Formatting and invisible prefix characters must not hide a spreadsheet formula.
   if([r[n],r[cat]||''].some(x=>/^[=+@-]|[\r\n\t]/u.test(x.normalize('NFKC').replace(/^[\p{White_Space}\p{Cf}]+/u,''))))throw Error()
   if(Math.abs(amount)>100000000000||!amount||debit<0||credit<0||(debit&&credit))throw Error()
   return {date,name:r[n],amount,category:r[cat]||(amount>0?'Income':guess(r[n]))}
  }catch{throw Error('Check date, description and amount on CSV record '+(i+2)+'.')}
 })
}
export function fresh(entries:Entry[],incoming:Entry[]){
 const key=(e:Entry)=>JSON.stringify([e.date,e.name.toLowerCase(),e.amount])
 const counts=new Map<string,number>()
 for(const e of entries)counts.set(key(e),(counts.get(key(e))||0)+1)
 return incoming.filter(e=>{const k=key(e),count=counts.get(k)||0;if(!count)return true;counts.set(k,count-1);return false})
}
export function totals(entries:Entry[]){
 let income=0,expenses=0
 const groups=new Map<string,number>()
 for(const e of entries)if(e.amount>0)income+=e.amount
 else {expenses-=e.amount;groups.set(e.category,(groups.get(e.category)||0)-e.amount)}
 return {income,expenses,savings:income-expenses,groups:[...groups].sort((a,b)=>b[1]-a[1])}
}
export function demo(){
 const b=empty()
 for(const m of ['11','12']){
 const dec=m==='12'
 const add=(day:number,name:string,category:string,v:number)=>b.entries.push({date:'2026-'+m+'-'+String(day).padStart(2,'0'),name,category,amount:v*100})
 add(1,'Monthly salary','Income',dec?35000:32000)
 add(dec?3:5,'Apartment rent','Rent',-9000)
 ;[1,4,7,10,13,16,19,22,25,28,30].forEach((day,i)=>add(dec?day:Math.min(day+1,30),['Fresh market','Metro pass','Cafe','Household'][i%4],['Groceries','Transport','Dining','Other'][i%4],-(dec?[1500,800,1200,900,1800,900,900,1100,1700,800,900]:[900,900,800,1200,1500,900,800,800,1500,1000,1200])[i]))
 }
 b.goals=[{name:'Emergency fund',saved:6000000,target:10000000,due:'2027-04'},{name:'Home deposit',saved:30000000,target:120000000,due:'2030-12'}]
 b.limits={Dining:400000,Groceries:600000,Transport:300000}
 return b
}

