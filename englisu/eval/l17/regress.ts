import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersOf,type Bundle } from '../run';
import { buildIndex,matchSentence,validMatch,validateLexicon,lintLexicon,scanAll } from '../../src/core/lexicon';
import {fillPhrases,planWords} from '../../src/core/lexContext';
import {LEVELS} from '../../src/core/types';
import { advIndex,BASIC_VERBS,wordIndex,commonIndex,rpIndex } from '../../src/core/lexiconData';
import { entries } from './followup';

assert.deepEqual(validateLexicon(entries),[]);
assert.deepEqual(lintLexicon(entries),[]);
const old=rpIndex(),fresh=buildIndex(entries);
const impact=LEVELS.map(level=>({level,wordsLost:0,fillsLost:0,lowerLost:0,autoChanged:0}));
let bundles=0,sentences=0,added=0,loss=0,autoLost=0;
for(let n=1;n<=17;n++)for(const b of JSON.parse(readFileSync('eval/corpus'+(n===1?'':n)+'/bundles.json','utf8')) as Bundle[]){
 bundles++;
 const answers=answersOf(b);
 for(const stat of impact){
  const {level}=stat;
  const [past,next]=[old,fresh].map(index=>{
    const scan=scanAll(answers,index,{level});
    const taken=new Set(scan.candidates.map(c=>c.en));
    const fills=fillPhrases(answers,commonIndex(),{level,have:scan.candidates.length,taken});
    const takenSentences=new Set([...taken,...fills.map(f=>f.en)]);
    const plan=planWords(answers,index,wordIndex(),advIndex(),BASIC_VERBS,{level,takenSentences,max:3});
    return {extra:fills.map(f=>f.match.display),found:scan.confirm.map(f=>f.match.display),auto:scan.picks.map(p=>[p.en,p.match.exprId,p.match.answer]),fills:fills.length,words:plan.own.length,lower:plan.lower.length};
  });
  stat.wordsLost+=Math.max(0,past.words-next.words);
  stat.lowerLost+=Math.max(0,past.lower-next.lower);
  if(past.fills>next.fills)console.log(n,b.id,level,past.extra,next.extra,next.found);
  stat.fillsLost+=Math.max(0,past.fills-next.fills);
  if(JSON.stringify(past.auto)!==JSON.stringify(next.auto))stat.autoChanged++;
 }
 for(const a of answers)for(const en of a.enSentences){
  sentences++;
  const prev=matchSentence(en,old),now=matchSentence(en,fresh);
  for(const m of prev)if(!now.some(x=>m.exprId===x.exprId&&m.start===x.start&&m.end===x.end&&m.mask.start===x.mask.start&&m.mask.end===x.mask.end&&(!m.auto||x.auto))){
    assert.equal(m.exprId,'en.let_out');assert.equal(m.senseId,'emit');loss++; if(m.auto)autoLost++;console.log('lost',m.exprId,en);
  }
  for(const m of now)if(!prev.some(x=>m.exprId===x.exprId&&m.start===x.start&&m.end===x.end)){
    assert(!m.auto&&validMatch(en,m));added++;if(process.env.DETAIL)console.log('new',m.senseId,en);
  }
 }
}
console.log({bundles,sentences,added,loss,autoLost});
assert.equal(autoLost,0);
assert(loss<=3);

console.table(impact);
assert(impact.every(s=>!s.autoChanged));
