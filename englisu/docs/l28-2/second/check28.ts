import fs from 'node:fs'
import {validateLexicon,lintLexicon,buildIndex,matchSentence,scanAll} from '../src/core/lexicon'
import {answersOf} from './run'
import {blockedPhrase} from '../src/core/lexContext'
const read=(f:string)=>JSON.parse(fs.readFileSync(f+'.json','utf8'))
const d=read('phrases-advanced'),t=read('examples'),old=[...read('src/data/lexicon/lexicon-300'),...read('first28')],common=read('src/data/lexicon/phrases-common'),all=[...old,...common,...d],idx=buildIndex([...old,...d]),base=buildIndex(old)
let errors=[...validateLexicon(all),...lintLexicon(d)],v=0
for(const [i,x] of d.entries()){
 const ex=t[i],p=x.patterns[0],get=(e:string)=>matchSentence(e,idx).find(a=>a.exprId===x.id)
 if(all.filter(a=>a.display===x.display).length!==1)errors.push('dup '+x.display)
 const r=get(ex.en)
 const scan=scanAll(answersOf({id:'x',replies:[ex.en]} as any),idx,{level:x.senses[0].levelHint,block:blockedPhrase})
 if(!r||r.auto||!scan.confirm.some(y=>y.match.exprId===x.id))errors.push(ex.en)
 else ex.blank=ex.en.slice(r.mask.start,r.mask.end)
 if(get(ex.negative))errors.push(ex.negative)
 for(const seq of p.t.reduce((a:string[],b:any)=>a.flatMap(u=>(b.oneOf||[b]).map((z:string)=>u+' '+z)),[''])){
 v++;let m=get('They said'+seq+' today.');if(!m||m.auto)errors.push(seq)
 }
}
console.log({errors,v});let hits=0,changed=0
for(const n of [10,11,12,13,14,15,16,17])for(const b of read('eval/corpus'+n+'/bundles'))for(const level of ['C1','C2'] as const){
 const run=(z:any)=>scanAll(answersOf(b),z,{level,block:blockedPhrase})
 const a=run(idx),o=run(base)
 if(level==="C2")for(const y of a.confirm)if(d.some(x=>x.id===y.match.exprId)) console.log(n,b.id,y.match.display,a.picks.some(p=>p.en===y.en)?"hidden":"candidate");if(a.confirm.some(y=>d.some(x=>x.id===y.match.exprId)))hits++
 if(JSON.stringify(a.picks)!==JSON.stringify(o.picks))changed++
}
console.log({hits,changed});fs.writeFileSync('tested.json',JSON.stringify(t,null,2))
const quotes=read('quotesB'),stats={}
for(const [id,lines] of Object.entries( quotes ) as any){
let short=0,match=0,eligible=0
for(const en of lines){
const isNew=y=>d.some(x=>x.id===y.exprId)
if(matchSentence(en,idx).some(isNew))match++
const n=en.match(/[a-z]+(?:['-][a-z]+)*/gi)?.length||0
if(n>=3&&n<=32)short++
const result=scanAll(answersOf({id,replies:[en]} as any),idx,{level:'C1',block:blockedPhrase})
if(result.confirm.some(y=>isNew(y.match)))eligible++
}
stats[id]={quotes:lines.length,match,eligible}
}
fs.writeFileSync('quote-stats.json',JSON.stringify(stats,null,2))
