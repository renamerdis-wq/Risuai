// Run from englisu with npx vite-node eval/l11/run.ts
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {answersOf,type Bundle} from '../run';
import {scanAll,buildIndex,buildWordIndex,chooseWords,matchSentence,validateLexicon,type LexEntry,type WordEntry,type LexPick} from '../../src/core/lexicon';
import original from '../../src/data/lexicon/lexicon-300.json';
import words from '../../src/data/lexicon/words-1500.json';

const base = original as LexEntry[];
const extra:LexEntry[] = readFileSync('eval/l11/common.txt','utf8').trim().split('\n').map(line=>{
  const [lhs,ko]=line.trim().split('|');
  const [level,...tokens]=lhs.split(' ');
  assert(/^(A2|B1|B2)$/.test(level) && tokens.filter(t=>t.startsWith('*')).length===1);
  const mask=[tokens.findIndex(t=>t.startsWith('*'))];
  const forms=tokens.map(t=>t.replace(/^\*/,'').split('/'));
  const display=forms.map(f=>f[0]).join(' ');
  return {id:'en.'+display.replaceAll(' ','_'),revision:1,display,
    senses:[{id:'main',ko,levelHint:level as 'A2'|'B1'|'B2'}],
    patterns:[{t:forms.map(f=>f.length===1?f[0]:{oneOf:f}),mask,sense:'main',auto:false}],
    tags:['daily'],source:'original',review:'draft'};
});
const all=[...base,...extra];
assert.equal(all.length,500);
assert.deepEqual(validateLexicon(all),[]);
assert.equal(new Set(all.map(x=>x.display)).size,500);
const old=buildIndex(base), merged=buildIndex(all), add=buildIndex(extra);
const wi=buildWordIndex(words as WordEntry[]);
const freq=new Map(extra.map(e=>[e.id,0]));
let forms=0;
for(const e of extra){
  const pattern=e.patterns[0];
  const variable=pattern.t.findIndex(t=>typeof t!=="string");
  const token=pattern.t[variable];
  const variants=token && typeof token!=="string" && "oneOf" in token ? token.oneOf : [""];
  for(const v of variants){
    const phrase=pattern.t.map((t,i)=>i===variable?v:t).join(" ");
    const hit=matchSentence(phrase,merged).find(m=>m.exprId===e.id);
    assert(hit && !hit.auto,phrase);
    assert.equal(hit.answer,phrase.split(" ")[pattern.mask[0]]);
    forms++;
  }
}
const rows=Array.from({length:13},(_,i)=>JSON.parse(readFileSync('eval/corpus'+(i?i+1:'')+'/bundles.json','utf8')) as Bundle[]).flat();
assert.equal(rows.length,410);
const key=(p:LexPick)=>JSON.stringify([p.en,p.match]);
const enough=(p:LexPick[])=>Number(new Set(p.map(x=>x.match.exprId)).size>=3);
const stats={forms,autoChanged:0,lostConfirm:0,base3:0,merged3:0,fill3:0,fillBundles:0,fillCount:0,wordSlotsChanged:0};
for(const b of rows){
  const a=answersOf(b),opt={level:'B1' as const};
  const before=scanAll(a,old,opt),after=scanAll(a,merged,opt);
  stats.autoChanged+=Number(JSON.stringify(before.picks)!==JSON.stringify(after.picks));
  stats.lostConfirm+=before.confirm.filter(c=>!after.confirm.some(x=>key(x)===key(c))).length;
  stats.base3+=enough([...before.picks,...before.confirm]);
  stats.merged3+=enough([...after.picks,...after.confirm]);
  const takenSentences=new Set(before.candidates.map(c=>c.en));
  const savedWords=chooseWords(a,old,wi,{...opt,takenSentences});
  const nextWords=chooseWords(a,merged,wi,{...opt,takenSentences:new Set(after.candidates.map(c=>c.en))});
  stats.wordSlotsChanged+=Number(JSON.stringify(savedWords)!==JSON.stringify(nextWords));
  // Keep every existing phrase and word. Offer up to two additional distinct expressions.
  for(const w of savedWords)takenSentences.add(w.en);
  const found=scanAll(a,add,{...opt,maxCandidates:Infinity}).confirm;
  for(const id of new Set(found.map(p=>p.match.exprId)))freq.set(id,freq.get(id)!+1);
  const fill:LexPick[]=[];
  for(const p of found){
    if(fill.length>=Math.min(2,10-before.candidates.length))break;
    if(takenSentences.has(p.en)||fill.some(q=>q.match.exprId===p.match.exprId))continue;
    fill.push(p);takenSentences.add(p.en);
  }
  if(process.env.L11_REVIEW==="1") for(const p of fill) console.log(JSON.stringify([b.id,p.match.display,p.match.ko,p.en,p.match.answer]));
  stats.fillCount+=fill.length;
  stats.fillBundles+=Number(fill.length>0);
  stats.fill3+=enough([...before.picks,...before.confirm,...fill]);
}
console.log(stats,'seen', [...freq.values()].filter(Boolean).length);
console.log([...freq].sort((a,b)=>b[1]-a[1]).slice(0,12));
