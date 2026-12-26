// npx vite-node eval/l13/run.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { buildIndex, buildWordIndex, chooseWords, matchWords, scanAll, validateWords,
  type LexEntry, type WordEntry, type WordPick } from '../../src/core/lexicon';
import phrases from '../../src/data/lexicon/lexicon-300.json';
import current from '../../src/data/lexicon/words-1500.json';
import basic from '../l12/basic.json';
import draft from './advanced.json';

const base = current as WordEntry[];
const added = draft as WordEntry[];
const all = [...base, ...added];
assert.deepEqual(validateWords(all), []);
const combined = buildWordIndex(all);
assert.deepEqual(combined.shared, []);
const ids = new Set(added.map(w => w.id));
for (const w of added) {
  assert.equal(w.auto, false);
  assert.equal(w.id, 'w.' + w.lemma);
  for (const form of w.forms) {
    const hit = matchWords(form, combined);
    assert.equal(hit.length, 1);
    assert.equal(hit[0].exprId, w.id);
    assert.equal(hit[0].auto, false);
    assert.equal(hit[0].answer, form);
  }
}
assert.deepEqual(buildWordIndex([...all,...basic as WordEntry[]]).shared, []);
console.log('forms',added.flatMap(w=>w.forms).length);
const rp = buildIndex(phrases as LexEntry[]);
const old = buildWordIndex(base);
const lower = buildWordIndex(all.filter(w=>w.level === 'C1'));
const seen = new Set<string>();
const fresh = buildWordIndex(added);
assert.equal(added.filter(w=>w.level==='C1').length,80);
assert.equal(added.filter(w=>w.level==='C2').length,40);
for (const rounds of [Array.from({length:13},(_,i)=>i+1), [14]]) {
  const rows = rounds.flatMap(n => {
    const file = 'eval/corpus' + (n === 1 ? '' : n) + '/bundles.json';
    return (JSON.parse(readFileSync(file,'utf8')) as Bundle[]).map(answersOf);
  });
  assert.equal(rows.length, rounds.length === 1 ? 30 : 410);
  for (const level of ['B2','C1','C2'] as const) {
    const make = () => ({full:0,empty:0,total:0,added:0});
    const stats = [[make(),make()],[make(),make()]];
    let fillFull = 0, fillEmpty = 0;
    let rescued = 0, displaced = 0, optional = 0, optionalFull = 0;
    for (const [i,a] of rows.entries()) {
      const takenSentences = new Set(scanAll(a,rp,{level}).candidates.map(c=>c.en));
      const options = (used:WordPick[]) => ({
        takenSentences, level, known:new Set(used.map(p=>p.match.exprId)), saved:used.map(p=>p.en)
      });
      const [before,after] = [old,combined].map((index,version)=>{
        const used:WordPick[] = [];
        return stats[version].map((s,pass)=>{
          const picks = chooseWords(a,rp,index,options(used));
          used.push(...picks);
          assert.equal(new Set(used.map(p=>p.match.exprId)).size,used.length);
          assert.equal(new Set(used.map(p=>p.en)).size,used.length);
          s.empty += Number(!picks.length);
          s.full += Number(picks.length === 3);
          s.total += picks.length;
          for (const p of picks) {
            assert(!takenSentences.has(p.en));
            if (!ids.has(p.match.exprId)) continue;
            seen.add(p.match.lemma);
            s.added++;
            if (process.env.L13_REVIEW === '1')
              console.log(JSON.stringify([rows.length,level,i,pass,p.match.lemma,p.match.answer,p.en]));
          }
          return picks;
        });
      });
      const room = 3 - before[0].length;
      const fill = room ? chooseWords(a,rp,fresh,{...options(before[0]),max:room}) : [];
      const protectedBatch = [...before[0],...fill];
      assert.equal(new Set(protectedBatch.map(p=>p.en)).size,protectedBatch.length);
      fillFull += Number(protectedBatch.length===3);
      fillEmpty += Number(!protectedBatch.length);
      rescued += Number(!before[0].length && after[0].length > 0);
      displaced += before[0].filter(b=>!after[0].some(p=>p.en===b.en && p.match.exprId===b.match.exprId)).length;
      if (level==='C2' && !after[0].length) {
        const alt = chooseWords(a,rp,lower,{...options([]),level:'C1'});
        optional += Number(alt.length>0);
        optionalFull += Number(alt.length===3);
      }
    }
    console.log(rows.length,level,JSON.stringify(stats),{fillFull,fillEmpty,rescued,displaced,optional,optionalFull});
  }
  console.log('cumulative unique',seen.size);
}
console.log('unseen',added.filter(w=>!seen.has(w.lemma)).map(w=>w.lemma).join(' '));
