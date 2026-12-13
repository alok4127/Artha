export function parseNav(text:string){
 const records=new Map<string,{schemeCode:number,schemeName:string,nav:number,date:string}>()
 for(const row of text.split(/\r?\n/)){
  const parts=row.split(';').map(s=>s.trim())
  const [code,,,schemeName,price]=parts,day=parts.at(-1)||''
  if(!/^\d{4,9}$/.test(code)||!schemeName||schemeName.length>512||!/^\d+(\.\d+)?$/.test(price)||!Number.isFinite(+price)||+price<=0)continue
  if(!/^\d\d-[a-z]{3}-\d{4}$/i.test(day))continue
  const ms=Date.parse(day.replaceAll('-',' ')+' UTC')
  if(!Number.isFinite(ms)||ms>Date.now()+86400000||new Date(ms).getUTCDate()!==+day.slice(0,2))continue
  const date=new Date(ms).toISOString().slice(0,10)
  if((records.get(code)?.date||'')<date)records.set(code,{schemeCode:+code,schemeName,nav:+price,date})
 }
 if(!records.size)throw Error('Choose the Complete NAV Report text file from AMFI.')
 return records
}
