import fs from 'node:fs'
import {validateLexicon,lintLexicon,buildIndex,matchSentence,scanAll} from '../src/core/lexicon'
import {answersOf} from './run'
import {blockedPhrase,fillPhrases,planWords} from '../src/core/lexContext'
import {wordIndex,advIndex,commonIndex,BASIC_VERBS} from '../src/core/lexiconData'
const read=(f:string)=>JSON.parse(fs.readFileSync(f+'.json','utf8'))
const d=read('third'),t=read('third-examples'),old=[...read('src/data/lexicon/lexicon-300'),...read('first28'),...read('second28')],all=[...old,...read('src/data/lexicon/phrases-common'),...d],idx=buildIndex([...old,...d]),base=buildIndex(old)
let errors=[...validateLexicon(all),...lintLexicon(d)],variants=0
for(const [i,x] of d.entries()){
 const ex=t[i],get=(e:string)=>matchSentence(e,idx).find(a=>a.exprId===x.id)
 if(all.filter(a=>a.display===x.display).length!==1)errors.push('dup '+x.display)
 const r=get(ex.en)
 const scan=scanAll(answersOf({id:'x',replies:[ex.en]} as any),idx,{level:x.senses[0].levelHint,block:blockedPhrase})
 if(!r||r.auto||!scan.confirm.some(y=>y.match.exprId===x.id))errors.push(ex.en)
 else ex.blank=ex.en.slice(r.mask.start,r.mask.end)
 if(get(ex.negative))errors.push(ex.negative)
 for(const p of x.patterns)for(const seq of p.t.reduce((a:string[],b:any)=>a.flatMap(u=>(b.oneOf||[b]).map((z:string)=>u+' '+z)),[''])){
 variants++;let m=get('They said'+seq+' today.');if(!m||m.auto)errors.push(seq)
 }
}
console.log({errors,variants})
const rows=[]
for(let n=1;n<=17;n++)for(const b of read('eval/corpus'+(n===1?'':n)+'/bundles'))for(const level of ['C1','C2'] as const){
 const ans=answersOf(b)
 const run=(z:any)=>{const s=scanAll(ans,z,{level,block:blockedPhrase}),taken=new Set(s.candidates.map(c=>c.en)),f=fillPhrases(ans,commonIndex(),{level,taken,have:s.candidates.length}),w=planWords(ans,z,wordIndex(),advIndex(),BASIC_VERBS,{level,takenSentences:new Set([...taken,...f.map(p=>p.en)]),max:3});return {p:s.picks.map(y=>y.match.exprId),w:[...w.own,...w.lower].map(y=>y.match.exprId),hits:s.confirm.filter(y=>d.some(x=>x.id===y.match.exprId)).map(y=>[y.match.display,s.picks.some(p=>p.en===y.en),y.en])}}
 const a=run(idx),o=run(base)
 rows.push({n,id:b.id,level,hits:a.hits,changed:String(a.p)!==String(o.p),lost:o.w.filter(x=>!a.w.includes(x))})
}
fs.writeFileSync('third-log.json',JSON.stringify(rows))
fs.writeFileSync('third-tested.json',JSON.stringify(t,null,2))
