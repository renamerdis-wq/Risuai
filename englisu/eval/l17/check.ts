import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersOf,type Bundle } from '../run';
import { extractAnswer } from '../../src/core/extract';
import { buildIndex,matchSentence,validMatch,validateLexicon,lintLexicon,scanAll } from '../../src/core/lexicon';
import {fillPhrases,planWords} from '../../src/core/lexContext';
import {LEVELS} from '../../src/core/types';
import { advIndex,BASIC_VERBS,wordIndex,commonIndex,rpIndex } from '../../src/core/lexiconData';
import { entries, changed } from './pilot';
import rows from '../l15/pairs.json';

assert.deepEqual(validateLexicon(entries),[]);
assert.deepEqual(lintLexicon(entries),[]);
const old=rpIndex(),fresh=buildIndex(entries);
const ids=new Set(changed.map(e=>e.id));
const key={ 'put on':'put_obj_on','put down':'put_obj_down' } as Record<string,string>;
const expected:Record<string,string>={
 r11:'main',r12:'main',r15:'gain',r16:'pretend',r17:'pretend',r18:'play',r19:'switch',r20:'stage',
 r24:'release',r25:'release',r26:'widen',r31:'main',r35:'suppress',r36:'hangup',r39:'main',r40:'belittle'
};
let before=0,after=0,recovered=0;
for(const r of rows){
 const exprId='en.'+(key[r.verb]||r.verb.replace(' ','_'));
 const a=extractAnswer(r.en.join(' ')+'\n<GigaTrans>'+r.ko.join(' ')+'</GigaTrans>');
 const find=(idx:typeof old)=>a.enSentences.flatMap(en=>matchSentence(en,idx)).find(m=>m.exprId===exprId);
 const x=find(old),y=find(fresh);
 if(x)before++;
 if(y)after++;
 if(x)assert(y,r.id);
 if(!x&&y){
   assert.equal(y.senseId,expected[r.id],r.id);
   assert(!y.auto);
   assert(scanAll([{...a,msgId:r.id,recency:0}],fresh,{level:'B1'}).confirm.some(p=>p.match.exprId===exprId),r.id);
   recovered++;
 }
 if(r.id==='r13')for(const idx of [old,fresh])assert(matchSentence(r.en[r.at-1],idx).some(m=>m.exprId==='en.put_the_kettle_on'&&!m.auto));
 if(r.id==='r30')for(const idx of [old,fresh])assert(matchSentence(r.en[1],idx).some(m=>m.exprId==='en.let_out_a_groan'&&m.auto));
}
assert.equal(recovered,Object.keys(expected).length);
console.log({before,after,recovered});
const good=[
 ['Put on your winter boots.','Put on','main'],
 ['She puts her red coat on.','puts her red coat on','main'],
 ['He is putting the lamp on.','putting the lamp on','switch'],
 ['Put down that heavy box.','Put down','main'],
 ['I put my notebook down.','put my notebook down','main'],
 ['Let the dogs out!','Let the dogs out','release'],
 ['She lets out the prisoners.','lets out','release'],
 ['They are letting the seams out.','letting the seams out','widen'],
 ['“Put on an old record.”','Put on','play'],
 ['She put down the receiver.','put down','hangup'],
 ['School let out early.','let out','finish'],
 ['He let out the secret.','let out','reveal']
];
for(const [en,span,id] of good){
 const m=matchSentence(en,fresh).find(m=>ids.has(m.exprId));
 assert(m && !m.auto && m.senseId===id && validMatch(en,m),en);
 assert.equal(en.slice(m.start,m.end),span);
 assert.equal(m.answer,span.split(' ').pop());
}
const traps=['Put the coat on the chair.','She put her glasses on his desk.','He put his jacket on display.',
 'She put the kettle on the floor.','He put the book down the chute.','He put down the road.',
 'We put the light on a stand.','Put the record on sale.','They let it out of the box.',
 'They let the cat out of the bag.','He let his dog out of sight.','She put down her guilt.',
 'Put, on your coat.','Put her hat\non.','I put on hold music.','A put-down hurts.'];
for(const line of traps)assert(!matchSentence(line,fresh).some(m=>ids.has(m.exprId)),line);
console.log({positive:good.length,traps:traps.length});
const impact=LEVELS.map(level=>({level,wordsLost:0,fillsLost:0,lowerLost:0,autoChanged:0}));
let bundles=0,sentences=0,added=0,loss=0,autoLost=0;
for(let n=1;n<=16;n++)for(const b of JSON.parse(readFileSync('eval/corpus'+(n===1?'':n)+'/bundles.json','utf8')) as Bundle[]){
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
    loss++; if(m.auto)autoLost++;console.log('lost',m.exprId,en);
  }
  for(const m of now)if(!prev.some(x=>m.exprId===x.exprId&&m.start===x.start&&m.end===x.end)){
    assert(!m.auto&&validMatch(en,m));added++;if(process.env.DETAIL)console.log('new',m.senseId,en);
  }
 }
}
console.log({bundles,sentences,added,loss,autoLost});
assert.equal(loss,0);

console.table(impact);
assert(impact.every(s=>!s.autoChanged));
