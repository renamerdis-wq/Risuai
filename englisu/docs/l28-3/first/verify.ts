import fs from 'node:fs'
import {chooseWords,validateWords,buildWordIndex,matchWords,buildIndex,scanAll} from '../src/core/lexicon'
import {answersOf} from './run'
import {blockedPhrase,fillPhrases,planWords} from '../src/core/lexContext'
import {wordIndex,advIndex,commonIndex,BASIC_VERBS,rpIndex} from '../src/core/lexiconData'
const read=(f:string)=>JSON.parse(fs.readFileSync(f+'.json','utf8'))
const lex=(s:string)=>read('src/data/lexicon/'+s)
const d=read('words-l28'),t=read('examples28'),prev=['1500','basic','adv'].flatMap(s=>lex('words-'+s)),newIdx=buildWordIndex([...lex('words-adv'),...d]),ids=new Set(d.map(e=>e.id))
const errors=validateWords([...prev,...d])
for(const [i,x] of d.entries()){
 for(const f of x.forms)if(prev.some(y=>y.forms.includes(f))||matchWords('They said '+f+' today.',newIdx).filter(m=>m.exprId===x.id).length!==1)errors.push(f)
 if(!matchWords(t[i].en,newIdx).some(m=>m.exprId===x.id))errors.push(t[i].en)
}
console.log(errors)
const extra=buildWordIndex(d),rows=[],merged=buildIndex([...lex('lexicon-300'),...read('first28'),...read('second28'),...read('third')])
for(let n=1;n<=17;n++)for(const b of read('eval/corpus'+(n===1?'':n)+'/bundles'))for(const level of ['C1','C2'] as const)for(const plus of [false,true]){
 const ans=answersOf(b),z=plus?merged:rpIndex()
 const s=scanAll(ans,z,{level,block:blockedPhrase}),taken=new Set(s.candidates.map(c=>c.en)),f=fillPhrases(ans,commonIndex(),{level,taken,have:s.candidates.length})
 const run=(idx:any)=>planWords(ans,z,wordIndex(),idx,BASIC_VERBS,{level,takenSentences:new Set([...taken,...f.map(p=>p.en)]),max:3})
 const a=run(newIdx),o=run(advIndex())
 const keys=w=>w.map(p=>p.match.exprId)
 const add=(lv,prior)=>prior.length>=3?[]:chooseWords(ans,z,extra,{level:lv,max:999,takenSentences:new Set([...taken,...f.map(p=>p.en),...prior.map(p=>p.en)])}).filter(p=>p.match.level===lv || level==='C1').slice(0,3-prior.length)
 const kept=[...o.own,...add(level,o.own)]
 const low=level==='C2'?o.lower.filter(p=>!kept.some(q=>q.en===p.en)).slice(0,3-kept.length):[]
 if(level==='C2')low.push(...add('C1',[...kept,...low]))
 if(kept.length+low.length>3||new Set([...kept,...low].map(p=>p.en)).size!==kept.length+low.length)throw Error('duplicate')
 rows.push({kept:keys(kept),low:keys(low),n,id:b.id,level,plus,before:keys(o.own),after:keys(a.own),lo:keys(o.lower),la:keys(a.lower),new:a.own.filter(p=>ids.has(p.match.exprId)).map(p=>[p.match.exprId,p.en])})
}
fs.writeFileSync('report28.json',JSON.stringify(rows))
