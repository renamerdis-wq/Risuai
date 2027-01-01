import {recentAnswers} from './src/core/extract'
import {cardFromMatch,scanAll} from './src/core/lexicon'
import {rpIndex} from './src/core/lexiconData'
import {buildQuestion} from './src/core/cards'
import {blockedPhrase} from './src/core/lexContext'
import fs from 'fs'
const veil=()=> '░'
function veilText(text: string, targets: string[]): any[] {
  const list = [...new Set(targets.map((t) => t.trim()).filter((t) => t.length >= 2))].sort((a, b) => b.length - a.length);
  if (!list.length || !text) return [text];
  const re = new RegExp(list.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|'), 'giu');
  const out: any[] = [];
  let from = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const at = m.index;
    const end = at + m[0].length;
    const alone = !/[\p{L}\p{N}'’]/u.test(text.slice(0, at).slice(-1)) && !/[\p{L}\p{N}]/u.test(text.slice(end, end + 2).slice(0, 1));
    if (alone) {
      out.push(text.slice(from, at), veil());
      from = end;
    } else re.lastIndex = at + 1; // 부분 일치: 한 글자 뒤부터 다시 찾는다
  }
  out.push(text.slice(from));
  return out;
}
/** 다른 줄에서도 가릴 만한 말인지: 한 낱말이면 네 글자 이상(if · out 같은 흔한 말까지 지우면 문맥을 읽기 어렵다), 여러 낱말이면 그대로 */
const veilWorthy = (t: string) => /\s/.test(t.trim()) || t.trim().length >= 4;
const ex={}
for(let mode of [0,1,2]){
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

if(mode===1&&['out','if'].includes(target.toLowerCase())){let k=match.display;ex[k]=(ex[k]||0)+1}
return [target.toLowerCase(),before,after,hide(before)+'___'+hide(after),match.display]
}).filter(Boolean).map(([t,b,a,old,d],j,all)=>{
const ts=[t,...all.filter(([v],k)=>j!==k&&(mode===2||veilWorthy(v))).map(r=>r[0])]
return [t,mode?veilText(b,ts).join('')+'___'+veilText(a,ts).join(''):old,d]
})
if(list.length<2)continue;multi++
let seen=list.filter(([t],j)=>/^[a-z ]+$/.test(t)&&list.some(([,e],k)=>j!=k&&new RegExp('(?<![a-z])'+t+'(?![a-z])','i').test(e)))
if(seen.length){if(mode) console.log(i,b.id,level,seen.map(x=>[x[0],x[2]]));any++;for(let [t] of seen)targets[t]=(targets[t]||0)+1}
if(seen.some(([t])=>t.length>=4)){long++;sets.add(i+'-'+b.id);}
}}
console.log({rows,multi,any,long,bundles:sets.size,no,targets})
}
console.log(ex)
import {matchSentence} from './src/core/lexicon'
import {commonIndex,lemmaOfForm} from './src/core/lexiconData'
import {makeCardFromCandidate} from './src/core/cards'
import {blankLevels} from './src/core/blank'
import {sameLearned} from './src/core/analysis'
for(let [en,q] of [['I will find out tomorrow.','find out'],['She found out the truth.','found out'],['Please point out the mistake.','point out'],['He pointed out a flaw.','pointed out'],['She looked as if she knew.','as if'],['He let out a sigh.','let out']]){
let sn={id:'peek',en,savedAt:''}
let show=c=>blankLevels(c,sn).map(x=>en.slice(x.start,x.end))
console.log(q,'dict',[rpIndex(),commonIndex()].flatMap(ix=>matchSentence(en,ix)).map(m=>[m.display,show(cardFromMatch(sn,m,{id:'p',at:''}))]),'AI',show(makeCardFromCandidate(sn,{quote:q,meaningKo:'시험'},en.indexOf(q))))
}
for(let pair of 'go:went go:gone take:took take:taken see:saw see:seen write:wrote write:written find:found get:got run:ran come:came give:gave give:given fall:fell fall:fallen wind:wound lie:lay lay:laid rise:rose bear:bore bind:bound shake:shook hold:held leave:left say:said bring:brought buy:bought think:thought teach:taught eat:ate drink:drank drive:drove speak:spoke wear:wore break:broke make:made tell:told lose:lost feel:felt'.split(' ')){
let [b,v]=pair.split(':');let chk=k=>sameLearned(v,k,{answer:b,meaningKo:'기존뜻'},lemmaOfForm)
console.log('LEM',pair,lemmaOfForm(b),lemmaOfForm(v),chk('기존뜻'),chk('다른뜻'))
}
