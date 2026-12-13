import {useState} from 'react'
import type {Entry} from './ledger'
import {cash} from './finance'
const banks=[
 ['Axis Bank','1800 4030','https://www.axis.bank.in/fraud-awareness/fraudulent-transaction'],
 ['HDFC Bank','1800 258 6161','https://www.hdfc.bank.in/upi/report-frauds'],
 ['ICICI Bank','1800 2662','https://www.icici.bank.in/personal-banking/help/online-safe-banking/report-unauthorized-transaction'],
 ['State Bank of India','1800 1111 09','https://sbi.bank.in/en/web/customer-care/contact-centre']
]
export function Fraud({tx}:{tx?:Entry}){
 const [index,select]=useState(-1)
 const bank=banks[index]
 return <details className="fraud"><summary>Report suspected fraud</summary>
 <p>Contact your bank immediately. Ask it to secure the affected card or account. In India, call <a href="tel:1930">1930</a> and report at <a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer">cybercrime.gov.in ↗</a>.</p>
 <label>Your bank<select value={index} onChange={e=>select(+e.target.value)}>
 <option value="-1">Choose a bank</option>{banks.map(([name],i)=><option key={name} value={i}>{name}</option>)}<option value="-2">Another bank</option></select></label>
 {bank?<p><a href={'tel:'+bank[1].replaceAll(' ','')}>Call {bank[1]}</a> · <a href={bank[2]} target="_blank" rel="noreferrer">{bank[0]} reporting instructions ↗</a></p>:<p>Use the number on your card or your bank’s official app.</p>}
 {tx&&<p><b>Suggested wording</b><br/>I suspect fraud involving a {tx.amount<0?'debit':'credit'} of {cash(Math.abs(tx.amount))} on {tx.date}. Please investigate, secure my account and give me a complaint reference.</p>}
 <small>Keep the transaction ID, screenshots and complaint number. Never share a PIN, OTP, CVV or password. Artha sends no report or statement.</small>
 </details>
}
