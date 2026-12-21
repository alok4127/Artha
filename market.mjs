const cache=new Map()
export async function market(path,request=fetch){
 const q=path.searchParams.get('q')?.trim()
 const code=path.searchParams.get('code')
 const search=Boolean(q)
 if(search?q.length<3||q.length>80:!/^\d{4,9}$/.test(code||''))throw Object.assign(Error('Enter at least three letters or a scheme code.'),{status:400})
 const url='https://api.mfapi.in/mf/'+(search?'search?q='+encodeURIComponent(q):code+'/latest')
 const cached=cache.get(url)
 if(cached&&Date.now()-cached.time<300000)return cached
 try{
  async function load(latest){
   const options={signal:AbortSignal.timeout(5500),redirect:'error',headers:{Accept:'application/json'}}
   // User input is always a query value or one numeric path component.
   const res=search
    ?await request('https://api.mfapi.in/mf/search?q='+encodeURIComponent(q),options)
    :await request('https://api.mfapi.in/mf/'+encodeURIComponent(code)+(latest?'/latest':''),options)
   if(!res.ok)throw Error()
   const data=await res.json()
   if(!search&&!data?.data?.length)throw Error()
   return data
  }
  const value=await load(true).catch(err=>{
   if(search)throw err
   return load(false)
  })
  let result
  if(search){
   if(!Array.isArray(value))throw Error()
   result={schemes:value.filter(x=>/^\d{4,9}$/.test(x?.schemeCode)&&typeof x.schemeName==='string').slice(0,15)}
  }else{
   const {date,nav}=value.data[0]
   const iso=date.split('-').reverse().join('-')
   if(String(value.meta.scheme_code)!==code||typeof value.meta.scheme_name!=='string'||!Number.isFinite(+nav)||+nav<=0||new Date(iso).toISOString().slice(0,10)!==iso||Date.parse(iso)>Date.now()+86400000)throw Error()
   result={name:value.meta.scheme_name,category:typeof value.meta.scheme_category==="string"?value.meta.scheme_category:"",code,nav:+nav,date:iso}
  }
  const entry={...result,time:Date.now()}
  if(cache.size>=200)cache.delete(cache.keys().next().value)
  cache.set(url,entry)
  return entry
 }catch{
  if(cached)return {...cached,offline:true}
  throw Object.assign(Error('Fund data is unavailable. Check your connection and retry.'),{status:503})
 }
}
