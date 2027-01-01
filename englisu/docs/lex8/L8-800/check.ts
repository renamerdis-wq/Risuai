import fs from 'node:fs'
import assert from 'node:assert/strict'
import {recentAnswers} from './src/core/extract'
import {rpIndex,commonIndex,commonBaseIndex,wordIndex,advIndex,BASIC_VERBS} from './src/core/lexiconData'
import {buildIndex,validateLexicon,scanAll,matchSentence} from './src/core/lexicon'
import {planWords,blockedPhrase,fillPhrases} from './src/core/lexContext'
const d=process.argv[2]+'/',read=f=>JSON.parse(fs.readFileSync(f,'utf8')),data=f=>read('src/data/lexicon/'+f+'.json')
const added=read(d+'phrases8.json'),old=['lexicon-300','phrases-common','phrases-advanced'].flatMap(data),all=[...old,...added]
assert.deepEqual(validateLexicon(all),[])
const ix=buildIndex(added),full=buildIndex([...data('phrases-common'),...added,...data('phrases-advanced')])
let forms=0
const lines=fs.readFileSync(d+'source.txt','utf8').trim().split('\n')
for(let [i,e] of added.entries()){
assert(!old.some(x=>x.display===e.display))
let p=e.patterns[0],test=(en,v)=>{let m=matchSentence(en,full).find(x=>x.exprId===e.id);assert(m&&!m.auto&&(!v||m.answer===v),en)}
test(lines[i].split('|').pop(),null)
for(let v of p.t[0].oneOf){test('They '+v+' '+p.t[1]+' today.',v);forms++}
}
for(let en of ['She pointed at the door.','The point of the story was clear.','The light went out.','He handed me the pen.','He gave up too soon.','She found out later.'])assert(!matchSentence(en,ix).length,en)
console.log({old:old.length,total:all.length,forms,senses:added.flatMap(e=>e.senses).length})
const first=buildIndex(added.slice(0,40)),second=buildIndex(added.slice(40));let firstHit=0,secondHit=0;let loss=0,insert=0,n=0,plain=0,protectedCount=0,changed=[]
for(let i=1;i<=9;i++)for(let b of read('eval/corpus'+(i===1?'':i)+'/bundles.json')){
const a=recentAnswers({messages:b.replies.map((data,k)=>({data,id:String(k),role:'char'}))}).answers
for(let level of ['A1','A2','B1','B2','C1','C2']){
const scan=scanAll(a,rpIndex(),{level,maxPicks:5,block:blockedPhrase}),taken=new Set(scan.candidates.map(x=>x.en)),o={level,have:scan.candidates.length,taken,base:commonBaseIndex()}
function plan(index){
const f=fillPhrases(a,index,o)
const w=planWords(a,rpIndex(),wordIndex(),advIndex(),BASIC_VERBS,{level,known:new Set(),saved:[],cover:index,takenSentences:new Set([...taken,...f.map(x=>x.en)])})
return [...f,...w.own,...w.lower]}
const key=x=>[x.match.exprId,x.match.senseId,x.en,x.match.start,x.match.end].join('|')
const orig=plan(commonIndex()),merged=plan(full),prefix=v=>orig.every((x,j)=>v[j]&&key(x)===key(v[j]))
if(!prefix(merged)){if(orig.some(x=>!merged.map(key).includes(key(x))))loss++;else insert++;plain++;if(plain<4)console.log(i,b.id,level,orig.map(x=>x.match.exprId),merged.map(x=>x.match.exprId))}
const num=orig.filter(x=>!('lemma' in x.match)).length
const fill=(index,prev)=>fillPhrases(a,index,{...o,base:index,taken:new Set([...taken,...orig.map(x=>x.en),...prev.map(x=>x.en)]),have:o.have+num+prev.length}).slice(0,Math.max(0,2-num-prev.length))
const one=fill(first,[]),two=fill(second,one)
if(one.length)firstHit++
if(two.length)secondHit++
const extra=[...one,...two]
const next=[...orig,...extra]
assert(prefix(next));n++
if(extra.length){protectedCount++;changed.push([i,b.id,level,extra.map(x=>x.match.display)])}
}}
console.log({n,plain,loss,insert,protectedCount,firstHit,secondHit},JSON.stringify(changed,null,1))
let hit=0
for(let [i,line] of lines.entries()){
const en=line.split('|').pop(),a=recentAnswers({messages:[{data:en,id:'0',role:'char'}]}).answers
let level=added[i].senses[0].levelHint
let out=fillPhrases(a,ix,{level,have:0,taken:new Set()})
if(out.some(x=>x.match.exprId===added[i].id))hit++;else console.log('missing',en)
}
console.log('isolated fills',hit)
const splits=read(d+'split8.json'),sp=buildIndex(added.map(e=>({...e,patterns:[...e.patterns,...splits.filter(s=>s.id===e.id).map(s=>s.pattern)]})))
let splitN=0
for(let s of splits)for(let v of s.head)for(let obj of ['it','them']){
const en='They '+v+' '+obj+' '+s.tail+'.'
const m=matchSentence(en,sp).find(x=>x.exprId===s.id)
assert(m&&!m.auto&&m.answer===v,en);splitN++
}
console.log({splitN,splitIds:splits.length})
