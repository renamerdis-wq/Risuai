import assert from 'node:assert/strict';
import {buildIndex,matchSentence,validMatch} from '../../src/core/lexicon';
import {rpIndex} from '../../src/core/lexiconData';
import {extractAnswer} from '../../src/core/extract';
import {entries,changed} from './followup';
import pairs from './pairs.json';

const baseline=rpIndex(), next=buildIndex(entries);
const ids=new Set(changed.map(e=>e.id));
const expected: Record<string,string>={
 p01:'main',p02:'main',p09:'play',p11:'switch',p14:'stage',p22:'register',
 p26:'euthanize',p29:'suppress',p38:'emit',p42:'exhale',p43:'release',p45:'release',
 p49:'reveal',p50:'rent',p53:'finish'
};
let added=0,corrected=0;
const skipped:string[]=[];
for(const row of pairs){
 const lines=extractAnswer(row.en.join(' ')).enSentences;
 const find=(idx:typeof next)=>lines.flatMap(en=>matchSentence(en,idx).filter(m=>ids.has(m.exprId)));
 const old=find(baseline), now=find(next);
 if(expected[row.id]){
  assert.equal(now.length,1,row.id);
  assert.equal(now[0].senseId,expected[row.id],row.id);
  assert(!now[0].auto);
  assert(lines.some(en=>validMatch(en,now[0])),row.id);
  if(old.length) corrected++; else added++;
 }else if(old.length&&!now.length)skipped.push(row.id);
 else assert.deepEqual(now.map(m=>[m.exprId,m.senseId]),old.map(m=>[m.exprId,m.senseId]),row.id);
}
assert.deepEqual(skipped,['p37','p51']);
assert.equal(added+corrected,Object.keys(expected).length);
console.log({added,corrected,skipped});
const examples=[
 ['The inmates were let out at noon.','release'],
 ['The lecture ended when the meeting let out.','finish'],
 ['A cottage was let out last June.','rent'],
 ['She let out a sharp cry.','emit'],
 ['He lets out a whoop.','emit'],
 ['They put their thick winter coats on the rack.',''],
 ['She put the porch light on the shelf.',''],
 ['The dog was let out of sight.',''],
 ['They let out an apartment.',''],
 ['He let out a secret.','reveal'],
 ['Her coat was put on display.',''],
 ['The revolt had been put down.','suppress'],
 ['She put her old leather jacket on.','main'],
 ['They put on a talent show.','stage']
];
for(const [line,want] of examples){
 const found=matchSentence(line,next).filter(m=>ids.has(m.exprId));
 assert.equal(found[0]?.senseId??'',want,line);
 assert(found.every(m=>!m.auto&&validMatch(line,m)),line);
}
console.log({examples:examples.length});
