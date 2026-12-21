import assert from 'node:assert/strict'
import app from './dist/server/index.js'
const base='https://artha.example.test'
export function setup(overrides={}){
 const db=new Map()
 let version=0
 const env={...overrides,BUCKET:{
  async get(key){const row=db.get(key);return row?{etag:row.etag,json:async()=>JSON.parse(row.body)}:null},
  async put(key,body,{onlyIf}){
   const old=db.get(key)
   if(onlyIf.etagDoesNotMatch==='*'?old:old?.etag!==onlyIf.etagMatches)return null
   db.set(key,{etag:String(++version),body})
   return {etag:String(version)}
  }
 }}
 const api=async(path,expected,cookie='',data,origin=base)=>{
  const req=new Request(base+'/api/'+path,{method:data?path==='book'?'PUT':'POST':'GET',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify(data)})
  const res=await app.fetch(req,env)
  const json=await res.json()
  assert.equal(res.status,expected,json.error)
  return {...json,cookie:res.headers.get('set-cookie')?.split(';')[0],cookies:res.headers.getSetCookie().map(x=>x.split(';')[0])}
 }
 return {db,api,env}
}
