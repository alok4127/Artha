export function market(path:URL,request?:typeof fetch):Promise<{
 time:number
 offline?:boolean
 schemes?:{schemeCode:number,schemeName:string}[]
 code?:string
 nav?:number
 date?:string
 name?:string
 category?:string
}>
