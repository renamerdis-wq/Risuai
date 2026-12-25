// npx vite-node eval/l10/compare.ts [12]
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { answersOf, checkTraps, type Bundle } from '../run';
import { buildIndex, buildWordIndex, scanAll, chooseWords, validMatch } from '../../src/core/lexicon';
import { LEVELS } from '../../src/core/types';
import { rp306, words1560 } from './index';

const base = buildIndex(rp306.slice(0,300)), trial = buildIndex(rp306);
const vocab = [buildWordIndex(words1560.slice(0,1500)), buildWordIndex(words1560)];
const newIds = new Set(words1560.slice(1500).map(w=>w.id));
const additions = new Set(rp306.slice(300).map(e=>e.id));
const round = Number(process.argv[2]);
const rounds = round ? [round] : Array.from({length:11},(_,i)=>i+1);
const sets = rounds.flatMap(n=>{
  const rows: Bundle[] = JSON.parse(readFileSync('eval/corpus'+(n===1?'':n)+'/bundles.json','utf8'));
  return rows.map(answersOf);
});
const counts = new Map<string,number>(), exposed = new Set<string>();
const count = (k:string)=>counts.set(k,(counts.get(k)??0)+1);
const cases = sets.map(a=>{
  const scans = [base,trial].map(ix=>scanAll(a,ix,{level:'B1'}));
  const keys = scans.map(s=>s.picks.map(p=>[p.en,p.match.exprId,p.match.senseId,p.match.answer]));
  assert.deepEqual(keys[0],keys[1]);
  const add = scans[1].confirm.filter(p=>additions.has(p.match.exprId));
  if(add.length) count('bundles');
  for(const id of new Set(add.map(p=>p.match.exprId)))count(id);
  for(const p of add)assert(validMatch(p.en,p.match)&&!p.match.auto);
  for(const p of scans[0].confirm)if(!scans[1].confirm.some(t=>p.en===t.en&&p.match.exprId===t.match.exprId&&p.match.start===t.match.start))count('lostConfirm');
  return {a,scans};
});
console.log(sets.length,Object.fromEntries(counts));
console.log('level: old / phrases only / both [three, zero, total, retry three, new slots]');
for(const level of LEVELS){
 const metrics = [0,1,2].map(mode=>{
  const j = Number(mode>0), ix=j?trial:base, w=vocab[Number(mode===2)];
  let three=0,zero=0,total=0,retry=0,added=0;
  for(const {a,scans} of cases){
   const opt={level,takenSentences:new Set(scans[j].candidates.map(c=>c.en))};
   const first=chooseWords(a,ix,w,opt);
   const next=chooseWords(a,ix,w,{...opt,known:new Set(first.map(p=>p.match.exprId)),saved:first.map(p=>p.en)});
   three+=Number(first.length===3);zero+=Number(!first.length);total+=first.length;retry+=Number(next.length===3);
   for(const p of first)if(newIds.has(p.match.exprId)){added++;exposed.add(p.match.exprId)}
  }
  return [three,zero,total,retry,added];
 });
 console.log(level,...metrics);
}
console.log('not shown', [...newIds].filter(id=>!exposed.has(id)).join(','));
for(const name of ['controls','traps']){
 const rows=JSON.parse(readFileSync('eval/'+name+'.json','utf8'));
 const old=checkTraps(rows,rp306.slice(0,300)),now=checkTraps(rows,rp306);
 assert.deepEqual(old,now);
 console.log(name,now.pass,now.total,now.wrongAuto,now.badPositions);
}
