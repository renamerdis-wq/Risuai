import fs from 'node:fs'
import {answersOf} from './run'
import {scanAll,matchWords,buildIndex} from '../src/core/lexicon'
import {planWords,fillPhrases,blockedPhrase} from '../src/core/lexContext'
import {wordIndex,advIndex,rpIndex,commonIndex,BASIC_VERBS} from '../src/core/lexiconData'
const out=[]
for(const n of [15,16,17,28]){
const bundles=n===28?[
'Mina felt her resolve waver for a moment.',
'The awning sagged for a moment.',
'The awning sagged in the rain.',
'We heard a faint clink in the hall. A tarpaulin covered the cart. Her smile was lopsided.',
'She gave him a lopsided smile. The curtains began to flicker.',
'The envoy repudiated the agreement. His equivocal reply exacerbated the impasse.',
'He paused for a moment. She spoke as if she knew him. She left without looking back.',
'We argued about the allotment of funds.',
'The tarpaulin tore as if it were paper.',
'The tarpaulin tore in the wind.'
].map((s,i)=>({id:'p'+(i+1),replies:[s]})):JSON.parse(fs.readFileSync('eval/corpus'+n+'/bundles.json','utf8'))
for(const b of bundles)for(const level of ['C1','C2'] as const){
const a=answersOf(b),s=scanAll(a,rpIndex(),{level,block:blockedPhrase}),taken=new Set(s.candidates.map(c=>c.en))
const f=fillPhrases(a,commonIndex(),{level,have:s.candidates.length,taken})
const w=planWords(a,rpIndex(),wordIndex(),advIndex(),BASIC_VERBS,{level,max:3,takenSentences:new Set([...taken,...f.map(p=>p.en)])})
const fmt=(p:any)=>[p.match.display||p.match.answer,p.match.levelHint||p.match.level,p.match.ko,p.en]
const used=new Set(s.picks.map(x=>x.en)),ids=new Set()
const cf=[...s.confirm,...f].filter(p=>{if(used.has(p.en)||ids.has(p.match.exprId))return false;used.add(p.en);ids.add(p.match.exprId);return true}).map(fmt)
const raw=a.flatMap(x=>x.enSentences.flatMap(en=>[...matchWords(en,wordIndex()),...matchWords(en,advIndex())].filter(m=>m.level==='C2').map(m=>[m.answer,en])))
const alt=planWords(a,buildIndex([]),wordIndex(),advIndex(),BASIC_VERBS,{level,max:3,takenSentences:new Set()});out.push({alt:alt.own.map(fmt),n,id:b.id,level,p:s.picks.map(fmt),cf,w:w.own.map(fmt),l:w.lower.map(fmt),raw})
}}
fs.writeFileSync('results.json',JSON.stringify(out,null,1))
