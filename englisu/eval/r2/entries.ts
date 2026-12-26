// Run from englisu with npx vite-node eval/r2/run.ts
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {buildIndex,matchSentence,validateLexicon,type LexEntry} from '../../src/core/lexicon';
import original from '../../src/data/lexicon/lexicon-300.json';

const base = original as LexEntry[];
export const extra:LexEntry[] = readFileSync('eval/r2/common.txt','utf8').trim().split('\n').map(line=>{
  const [lhs,ko]=line.trim().split('|');
  const [level,...tokens]=lhs.split(' ');
  assert(/^(A2|B1|B2)$/.test(level) && tokens.filter(t=>t.startsWith('*')).length===1);
  const mask=[tokens.findIndex(t=>t.startsWith('*'))];
  const forms=tokens.map(t=>t.replace(/^\*/,'').split('/'));
  const display=forms.map(f=>f[0]).join(' ');
  return {id:'en.'+display.replaceAll(' ','_'),revision:2,display,
    senses:[{id:'main',ko,levelHint:level as 'A2'|'B1'|'B2'}],
    patterns:[{t:forms.map(f=>f.length===1?f[0]:{oneOf:f}),mask,sense:'main',auto:false}],
    tags:['daily'],source:'original',review:'draft'};
});
const all=[...base,...extra];
assert.equal(all.length,500);
assert.deepEqual(validateLexicon(all),[]);
assert.equal(new Set(all.map(x=>x.display)).size,500);
const merged=buildIndex(all);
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
assert.equal(forms,309);
