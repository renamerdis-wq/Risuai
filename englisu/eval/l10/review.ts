// npx vite-node eval/l10/review.ts
import { wordCount } from '../../src/core/text';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { answersOf, type Bundle } from '../run';
import { buildIndex, buildWordIndex, scanAll, matchSentence, chooseWords } from '../../src/core/lexicon';
import { LEVELS } from '../../src/core/types';
import rp from '../../src/data/lexicon/lexicon-300.json';
import app from '../../src/data/lexicon/words-1500.json';
import { words1560 } from './index';
import type { LexEntry, WordEntry } from '../../src/core/lexicon';

const ids = new Set(app.map(w => w.id));
const pending = words1560.filter(w => !ids.has(w.id));
const forms = new Set(words1560.flatMap(w => w.forms));
const phrases = buildIndex(rp as LexEntry[]);
const indexes = [app as WordEntry[], words1560].map(w => buildWordIndex(w));
const rounds = Array.from({length:12}, (_,i) => {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/corpus'+(i ? i+1 : '')+'/bundles.json','utf8'));
  return bundles.map(answersOf);
});
console.log(rp.length, ids.size, pending.length);
for (const sets of [rounds.slice(0,11).flat(),rounds[11]]) {
  const hits = new Map<string,number>();
  const pool = sets.map(a => {
    for (const en of a.flatMap(r=>r.enSentences)) if (/grumbling/i.test(en) && sets.length===30) console.log('grumbling words',wordCount(en),matchSentence(en,phrases).map(m=>m.exprId));
    const tokens = new Set(a.flatMap(r => r.enSentences.flatMap(s => s.toLowerCase().match(/[a-z]+/g) || [])));
    for (const w of pending) if (w.forms.some(f => tokens.has(f))) hits.set(w.lemma,(hits.get(w.lemma)||0)+1);
    return {a,tokens};
  });
  console.log(sets.length, 'raw bundle hits',Object.fromEntries(hits));
  for (const level of LEVELS) {
    const gaps = new Map<string,number>();
    const counts = indexes.map(()=>[0,0,0,0]);
    let rescued=0, lost=0;
    for (const {a,tokens} of pool) {
      const takenSentences = new Set(scanAll(a,phrases,{level}).candidates.map(c=>c.en));
      const picks = indexes.map(ix => chooseWords(a,phrases,ix,{level,takenSentences}));
      picks.forEach((ps,i)=>{
        counts[i][0]+=Number(ps.length===0);
        counts[i][1]+=Number(ps.length===3);
        counts[i][2]+=ps.length;
        counts[i][3]+=ps.filter(p=>!ids.has(p.match.exprId)).length;
      });
      if (!picks[0].length && picks[1].length) rescued++;
      if (picks[0].length && !picks[1].length) lost++;
      if (!picks[1].length) for (const t of tokens) if (t.length>=7 && !forms.has(t)) gaps.set(t,(gaps.get(t)||0)+1);
    }
    assert.equal(lost,0);
    console.log(level,...counts,'rescued',rescued);
    if (level==='C1'||level==='C2') console.log([...gaps].filter(x=>x[1]>=2).sort((a,b)=>b[1]-a[1]).slice(0,35).map(x=>x.join(':')).join(' '));
  }
}

// Coverage probe only. Difficulty labels are provisional.
const probes = [
  ['tarpaulin','C2','방수포'], ['stairwell','C1','계단이 놓인 수직 공간'],
  ['constable','C1','순경'], ['firelight','C1','불빛, 장작불이 비추는 빛'],
  ['spectacles','C1','안경 / 장관들'], ['magnifying','C1','확대하는'],
] as const;
for (const [lemma,level,ko] of probes) {
  const w: WordEntry = {id:'w.'+lemma,lemma,level,pos:lemma==='magnifying'?'adj':'noun',
    forms:[lemma],senses:[{id:'main',ko}],source:'original',review:'draft',revision:1,auto:false};
  assert(!forms.has(lemma));
  const probe = buildWordIndex([w]);
  const stats = rounds.map(set => {
    const results = [0,0];
    for (const a of set) {
      if (!a.some(r=>r.enSentences.some(s=>s.toLowerCase().includes(lemma)))) continue;
      for (const [j,learner] of (['C1','C2'] as const).entries()) {
        const opt = {level:learner,takenSentences:new Set(scanAll(a,phrases,{level:learner}).candidates.map(c=>c.en))};
        if (!chooseWords(a,phrases,indexes[1],opt).length && chooseWords(a,phrases,probe,opt).length) results[j]++;
      }
    }
    return results;
  });
  console.log(lemma,'C1/C2 gaps filled',stats.slice(0,11).reduce(([a,b],[x,y])=>[a+x,b+y],[0,0]),stats[11]);
}
