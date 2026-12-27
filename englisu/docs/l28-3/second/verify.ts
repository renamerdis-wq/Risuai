import fs from 'node:fs'
import {chooseWords,validateWords,buildWordIndex,matchWords,buildIndex,scanAll} from '../src/core/lexicon'
import {answersOf} from './run'
import {blockedPhrase,fillPhrases,planWords} from '../src/core/lexContext'
import {wordIndex,advIndex,commonIndex,BASIC_VERBS,rpIndex} from '../src/core/lexiconData'
const read=(f:string)=>JSON.parse(fs.readFileSync(f+'.json','utf8'))
const lex=(s:string)=>read('src/data/lexicon/'+s)
const d=read('emotion'),t=read('emotion-examples'),prev=[...read('words-l28'),...['1500','basic','adv'].flatMap(s=>lex('words-'+s))],newIdx=buildWordIndex([...lex('words-adv'),...d]),ids=new Set(d.map(e=>e.id))
const errors=validateWords([...prev,...d])
for(const [i,x] of d.entries()){
 for(const f of x.forms)if(prev.some(y=>y.forms.includes(f))||matchWords('They said '+f+' today.',newIdx).filter(m=>m.exprId===x.id).length!==1)errors.push(f)
 if(!matchWords(t[i].en,newIdx).some(m=>m.exprId===x.id))errors.push(t[i].en)
}
for(const [w,e] of read("contrasts")) if(!matchWords(e,newIdx).some(m=>m.exprId==="w."+w))errors.push(e)
if(errors.length)throw Error(JSON.stringify(errors));console.log("ok")
const extra=buildWordIndex(d),rows=[],merged=buildIndex([...lex('lexicon-300'),...read('first28'),...read('second28'),...read('third')])
const first=buildWordIndex(read('words-l28'))
for(let n=1;n<=19;n++)for(const b of (n===19?read('scenes').map((replies,i)=>({id:'s'+(i+1),replies})):n===18?read('emotion-corpus'):read('eval/corpus'+(n===1?'':n)+'/bundles')))for(const level of ['C1','C2'] as const){
const plus=true
 const ans=answersOf(b),z=plus?merged:rpIndex()
 const s=scanAll(ans,z,{level,block:blockedPhrase}),taken=new Set(s.candidates.map(c=>c.en)),f=fillPhrases(ans,commonIndex(),{level,taken,have:s.candidates.length})
 const run=(idx:any)=>planWords(ans,z,wordIndex(),idx,BASIC_VERBS,{level,takenSentences:new Set([...taken,...f.map(p=>p.en)]),max:3})
 const o=run(advIndex())
 const keys=w=>w.map(p=>p.match.exprId)
 const add=(lv,prior,index=extra)=>prior.length>=3?[]:chooseWords(ans,z,index,{level:lv,max:999,takenSentences:new Set([...taken,...f.map(p=>p.en),...prior.map(p=>p.en)])}).filter(p=>p.match.level===lv || level==='C1').slice(0,3-prior.length)
 const before=[...o.own,...add(level,o.own,first)]
 const kept=[...before,...add(level,before)]
 const low=level==='C2'?o.lower.filter(p=>!kept.some(q=>q.en===p.en)).slice(0,3-kept.length):[]
 if(level==='C2')for(const z2 of [first,extra])low.push(...add('C1',[...kept,...low],z2))
 if(kept.length+low.length>3||new Set([...kept,...low].map(p=>p.en)).size!==kept.length+low.length)throw Error('duplicate')
 rows.push({n,id:b.id,level,original:keys(o.own),before:keys(before),after:keys(kept),low:keys(low),hits:kept.filter(p=>ids.has(p.match.exprId)).map(p=>[p.match.exprId,p.en])})
}
fs.writeFileSync('emo-results.json',JSON.stringify(rows))
