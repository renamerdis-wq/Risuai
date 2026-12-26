// npx vite-node eval/l12/run.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { buildIndex, buildWordIndex, chooseWords, matchWords, scanAll, validateWords,
  type LexEntry, type WordEntry, type WordPick } from '../../src/core/lexicon';
import phrases from '../../src/data/lexicon/lexicon-300.json';
import current from '../../src/data/lexicon/words-1500.json';
import draft from './basic.json';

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
assert.equal(added.filter(w => w.level === "A1").length, 100);
assert.equal(added.filter(w => w.level === "A2").length, 40);
assert.equal(matchWords("going", combined).length, 0);
console.log('forms', added.flatMap(w => w.forms).length);
const rp = buildIndex(phrases as LexEntry[]);
const baseline = buildWordIndex(base);
const data = Array.from({ length: 13 }, (_, i) => {
  const file = 'eval/corpus' + (i ? i + 1 : '') + '/bundles.json';
  return (JSON.parse(readFileSync(file, 'utf8')) as Bundle[]).map(answersOf);
}).flat();
assert.equal(data.length, 410);
for (const level of ['A1','A2'] as const) {
  const rows = data.map(a => ({
    a, takenSentences: new Set(scanAll(a, rp, {level}).candidates.map(c => c.en))
  }));
  for (const mode of ['current','orderOnly','expanded','two'] as const) {
    const original = mode === "current" || mode === "orderOnly";
    const own = buildWordIndex((original ? base : all).filter(w => w.level === level));
    const seen = new Set<string>();
    const stats = Array.from({length: 2}, () => ({ full:0, empty:0, total:0, own:0, twoOwn:0 }));
    for (const [i,{a,takenSentences}] of rows.entries()) {
      const previous: WordPick[] = [];
      for (const [pass,s] of stats.entries()) {
        const options = (used: WordPick[]) => ({
          level, takenSentences, known: new Set(used.map(p => p.match.exprId)),
          saved: used.map(p => p.en)
        });
        const first = (mode === "two" || mode === "orderOnly") ? chooseWords(a, rp, own, {...options(previous), max:2}) : [];
        const rest = chooseWords(a, rp, original ? baseline : combined,
          {...options([...previous,...first]), max:3-first.length});
        const batch = [...first,...rest];
        previous.push(...batch);
        assert.equal(new Set(previous.map(p => p.match.exprId)).size, previous.length);
        assert.equal(new Set(previous.map(p => p.en)).size, previous.length);
        assert(batch.length <= 3);
        for (const p of batch) {
          assert(!takenSentences.has(p.en));
          if (!ids.has(p.match.exprId)) continue;
          seen.add(p.match.exprId);
          if (process.env.L12_REVIEW === '1' && mode === 'two')
            console.log(JSON.stringify([level,i,pass,p.match.answer,p.match.ko,p.en]));
        }
        const count = batch.filter(p => p.match.level === level).length;
        s.own += count;
        s.twoOwn += Number(count >= 2);
        s.total += batch.length;
        s.full += Number(batch.length === 3);
        s.empty += Number(!batch.length);
      }
    }
    console.log(level,mode,JSON.stringify(stats),'new types',seen.size);
  }
}
