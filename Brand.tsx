// Fine lines inspired by the engraving on a banknote.
function Engraving(){
 return <svg className="engraving" viewBox="0 0 160 40" fill="none" stroke="currentColor" strokeWidth=".75" aria-hidden="true">
  {Array.from({length:13},(_,i)=><path key={i} d={`M0 20 C42 ${20+i*4} 77 ${-24+i*3} 114 20 Q140 ${34-i*2.4} 160 20`}/>)}
 </svg>
}

export default function Brand(){
 return <div className="masthead" role="banner">
  <Engraving/><strong>Artha</strong>
  <em>Give your money a purpose.</em><Engraving/>
 </div>
}
