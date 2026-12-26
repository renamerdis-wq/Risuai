import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {answersOf,type Bundle} from '../run';
import {scanAll,buildWordIndex,validateWords,chooseWords,chooseLowerWords,type WordEntry} from '../../src/core/lexicon';
import {planWords} from '../../src/core/lexContext';
import {advIndex,BASIC_VERBS,rpIndex,wordIndex} from '../../src/core/lexiconData';
import pilot from './pilot.json';
const old=['1500','basic','adv'].flatMap(k=>JSON.parse(readFileSync('src/data/lexicon/words-'+k+'.json','utf8'))) as WordEntry[];
const all=[...old,...pilot as WordEntry[]];
assert.deepEqual(validateWords(all),[]);
assert.deepEqual(buildWordIndex(all).shared,[]);
const buildC1=buildWordIndex(all.filter(w=>w.level==="C1"));
const extra=buildWordIndex(pilot as WordEntry[]);
for(const [lo,hi] of [[1,12],[13,16]]) {
 const rows=Array.from({length:hi-lo+1},(_,i)=>JSON.parse(readFileSync('eval/corpus'+(lo+i===1?'':lo+i)+'/bundles.json','utf8')) as Bundle[]).flat();
 for(const level of ['C1','C2'] as const){
  const st={lo,hi,level,n:rows.length,empty:[0,0],full:[0,0],lower:[0,0],optional:0,combinedFull:[0,0],hidden:0,noOffer:[0,0],added:0};
  const types=new Set<string>();
  for(const b of rows){
   const a=answersOf(b),takenSentences=new Set(scanAll(a,rpIndex(),{level}).candidates.map(c=>c.en));
   const opt={level,takenSentences,max:3};
   const before=planWords(a,rpIndex(),wordIndex(),advIndex(),BASIC_VERBS,opt);
   const fill=(have:typeof before.own,lower=false)=>{
    if(have.length>=3)return [];
    const opts={...opt,max:3-have.length,saved:have.map(p=>p.en),known:new Set(have.map(p=>p.match.exprId))};
    return lower?chooseLowerWords(a,rpIndex(),extra,opts,[]):chooseWords(a,rpIndex(),extra,opts);
   };
   const more=fill(before.own);
   const own=[...before.own,...more];
   const lower=level==='C2'&&!own.length?[...before.lower,...fill(before.lower,true)]:[];
   if(level==="C2"){
    const optional=own.length===3?[]:chooseWords(a,rpIndex(),buildC1,{...opt,level:"C1",max:3-own.length,saved:own.map(p=>p.en)});
    if(own.length>0 && optional.length)st.optional++;
    if(own.length+lower.length===3)st.combinedFull[0]++;
    if(own.length+(own.length ? optional : lower).length===3)st.combinedFull[1]++;
   }
   if(before.lower.length&&own.length)st.hidden++;
   st.added+=more.length;
   for(const p of more){
    assert(!p.match.auto && (level!=='C2'||p.match.level==='C2'));
    types.add(p.match.lemma);
    if(process.env.DETAIL)console.log(p.match.lemma,p.en);
   }
   for(const [i,r] of [before,{own,lower}].entries()){
    const picks=[...r.own,...r.lower];
    assert(picks.length<=3 && new Set(picks.map(p=>p.en)).size===picks.length);
    assert(picks.every(p=>!takenSentences.has(p.en)));
    if(!r.own.length)st.empty[i]++;
    if(r.own.length===3)st.full[i]++;
    if(r.lower.length)st.lower[i]++;
    if(!picks.length)st.noOffer[i]++;
   }
  }
  console.log(JSON.stringify(st),[...types].join(','));
 }
}
