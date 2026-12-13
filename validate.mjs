import {validPositions} from './positions.mjs'
export function valid(book){
 const str=s=>typeof s==='string'&&s.trim()&&s.length<=512
 const money=n=>Number.isSafeInteger(n)&&Math.abs(n)<=100000000000
 const date=s=>typeof s==='string'&&/^[1-9]\d{3}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)
 return Array.isArray(book?.entries)&&validPositions(book)&&book.entries.length<=30000&&book.entries.every(e=>date(e?.date)&&str(e.name)&&str(e.category)&&money(e.amount)&&e.amount!==0)
 &&Array.isArray(book.goals)&&book.goals.length<=500&&book.goals.every(g=>str(g?.name)&&money(g.saved)&&g.saved>=0&&money(g.target)&&g.target>0&&date(g.due+'-01'))
 &&book.limits&&typeof book.limits==='object'&&!Array.isArray(book.limits)&&Object.entries(book.limits).every(([k,v])=>str(k)&&money(v)&&v>0)
}
