import {readFileSync} from 'node:fs';
import {answersOf,type Bundle} from '../run';
import {scanAll} from '../../src/core/lexicon';
import {planWords} from '../../src/core/lexContext';
import {advIndex,BASIC_VERBS,rpIndex,wordIndex} from '../../src/core/lexiconData';
const known=new Set(['1500','basic','adv'].flatMap(k=>JSON.parse(readFileSync('src/data/lexicon/words-'+k+'.json','utf8')).flatMap((w:any)=>w.forms)));
const counts=new Map<string,number>();
for(let n=1;n<=12;n++)for(const b of JSON.parse(readFileSync('eval/corpus'+(n===1?'':n)+'/bundles.json','utf8')) as Bundle[]){
 const a=answersOf(b),level='C1';
 const taken=new Set(scanAll(a,rpIndex(),{level}).candidates.map(c=>c.en));
 const plan=planWords(a,rpIndex(),wordIndex(),advIndex(),BASIC_VERBS,{level,takenSentences:taken,max:3});
 if(plan.own.length===3)continue;
 for(const w of plan.own)taken.add(w.en);
 for(const word of new Set(a.flatMap(m=>m.enSentences.filter(s=>!taken.has(s)).flatMap(s=>s.match(/\b[a-z]{6,}\b/g)||[]))))
 if(!known.has(word))counts.set(word,(counts.get(word)||0)+1);
}
console.log([...counts].sort((a,b)=>b[1]-a[1]).map(([w,n])=>w+':'+n).join(' '));
