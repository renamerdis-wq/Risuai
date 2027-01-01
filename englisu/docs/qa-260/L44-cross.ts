import {recentAnswers} from './src/core/extract'
import {cardFromMatch,scanAll} from './src/core/lexicon'
import {rpIndex} from './src/core/lexiconData'
import {buildQuestion} from './src/core/cards'
import {blockedPhrase} from './src/core/lexContext'
import fs from 'fs'
let rows=0,multi=0,any=0,long=0,sets=new Set(),no=0,targets={}
for(let i=1;i<=9;i++)for(let b of JSON.parse(fs.readFileSync('eval/corpus'+(i==1?'':i)+'/bundles.json'))){
let q=recentAnswers({messages:b.replies.map((data,k)=>({data,id:String(k),role:'char'}))}).answers
for(let level of ['A1','A2','B1','B2','C1','C2']){
let s=scanAll(q,rpIndex(),{level,maxPicks:5,block:blockedPhrase})
let list=s.picks.map(({en,match})=>{
let sn={id:'peek',en,savedAt:''},c=cardFromMatch(sn,match,{id:'peek',at:''})
if(!c){no++;return null}
let {before,after,target}=buildQuestion(c,sn);rows++
const hide=(text)=>{let at=target.trim().length>1?text.toLowerCase().indexOf(target.toLowerCase()):-1;return at>=0&&!/[a-z]/i.test(text[at-1]||'')&&!/[a-z]/i.test(text[at+target.length]||'')?text.slice(0,at)+'___'+hide(text.slice(at+target.length)):text}
return [target.toLowerCase(),hide(before)+'___'+hide(after)]
}).filter(Boolean)
if(list.length<2)continue;multi++
let seen=list.filter(([t],j)=>/^[a-z ]+$/.test(t)&&list.some(([,e],k)=>j!=k&&new RegExp('(?<![a-z])'+t+'(?![a-z])','i').test(e)))
if(seen.length){any++;for(let [t] of seen)targets[t]=(targets[t]||0)+1}
if(seen.some(([t])=>t.length>=4)){long++;sets.add(i+'-'+b.id);console.log(i,b.id,level,seen.map(x=>x[0]).join(','))}
}}
console.log({rows,multi,any,long,bundles:sets.size,no,targets})
