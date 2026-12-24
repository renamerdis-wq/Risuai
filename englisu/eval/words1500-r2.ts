// 1.11.0과 비교한다. 원문은 메모리에서만 처리한다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, chooseWords, matchSentence, type LexEntry, type WordEntry } from '../src/core/lexicon';
import rp from '../src/data/lexicon/lexicon-300.json';
import words from '../src/data/lexicon/words-1500.json';

function baseline(name: string) {
  return JSON.parse(execFileSync('git', ['show', 'b8e1dfd:englisu/src/data/lexicon/' + name + '.json'], { encoding: 'utf8' }));
}
const old: WordEntry[] = baseline('words-1500');
const before = buildIndex(baseline('lexicon-300'));
const after = buildIndex(rp as LexEntry[]);
const restored = words.map((e, i) => {
  if (old[i].id !== e.id) throw Error(e.id);
  return { ...e, level: old[i].level };
});
const indices = [old, restored, words].map(data => buildWordIndex(data as WordEntry[]));
for (let n = 1; n <= 9; n++) {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/corpus' + (n === 1 ? '' : n) + '/bundles.json', 'utf8'));
  const sets = bundles.map(answersOf);
  const removed: string[] = [];
  for (const set of sets) {
    for (const en of new Set(set.flatMap(a => a.enSentences))) {
      const matches = (ix: typeof before) => matchSentence(en, ix).map(m => [m.exprId, m.senseId, m.start, m.end, m.auto].join('|'));
      const a = matches(before), b = matches(after);
      if (b.some(k => !a.includes(k))) throw Error('새 표현 일치');
      for (const k of a.filter(k => !b.includes(k))) {
        if (k.endsWith('|true')) throw Error('자동 후보 손실');
        removed.push(k.split('|')[0]);
      }
    }
  }
  console.log(n, '제외', removed);
  for (const level of ['A2','B1','B2'] as const) {
    const results = indices.map((ix, i) => {
      const picks = sets.map(a => chooseWords(a, i ? after : before, ix, { level }));
      return [picks.filter(p => p.length === 3).length, picks.flat().length, picks.flat().filter(p => p.match.level !== level).length];
    });
    console.log(n, level, JSON.stringify(results));
  }
}
