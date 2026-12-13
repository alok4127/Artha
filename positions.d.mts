export type Kind='stock'|'fund'|'gold'
export type Trade={id:string,date:string,kind:Kind,code:string,name:string,side:'buy'|'sell',qty:number,total:number}
export type Mark={key:string,price:number,date:string,source:string}
export type Position={key:string,kind:Kind,code:string,name:string,qty:number,cost:number,realised:number,latest:string,mark?:Mark,value?:number}
export const metals:Record<string,string>
export function fixed(v:string,digits:number):number
export function valuation(qty:number,price:number):number
export function positions(trades?:Trade[],marks?:Mark[]):Position[]
