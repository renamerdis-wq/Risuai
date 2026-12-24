// npx vite-node eval/words1500-r4.ts (저장소 루트 아래 englisu에서 실행)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkTraps, answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, chooseWords, matchSentence, validMatch, type LexEntry, type WordEntry } from '../src/core/lexicon';
import rp from '../src/data/lexicon/lexicon-300.json';
import words from '../src/data/lexicon/words-1500.json';

function baseline(name: string) {
  return JSON.parse(execFileSync('git', ['show', '7878868:englisu/src/data/lexicon/' + name + '.json'], { encoding: 'utf8' }));
}
const dicts = [buildIndex(baseline('lexicon-300')), buildIndex(rp as LexEntry[])];
const vocab = [buildWordIndex(baseline('words-1500')), buildWordIndex(words as WordEntry[])];
for (let n = 1; n <= 11; n++) {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/corpus' + (n === 1 ? '' : n) + '/bundles.json', 'utf8'));
  const sets = bundles.map(answersOf);
  const changes = new Map<string, number>();
  const count = (key: string) => changes.set(key, (changes.get(key) ?? 0) + 1);
  for (const set of sets) {
    for (const en of new Set(set.flatMap(a => a.enSentences))) {
      const [old, current] = dicts.map(ix => matchSentence(en, ix));
      for (const m of current) if (!validMatch(en, m)) throw Error(m.exprId);
      for (const m of old) {
        const hit = current.find(x => x.exprId === m.exprId && x.start === m.start && x.end === m.end);
        if (!hit) count('-' + m.exprId);
        else if (hit.auto !== m.auto || hit.senseId !== m.senseId) count(m.exprId + '→' + hit.senseId + (m.auto ? '*' : ''));
      }
      for (const m of current) if (!old.some(x => x.exprId === m.exprId && x.start === m.start)) count('+' + m.exprId);
    }
  }
  const counts = dicts.map((ix, i) => (['B1', 'B2'] as const).map(level =>
    sets.flatMap(a => chooseWords(a, ix, vocab[i], { level })).length));
  console.log(n, sets.length, JSON.stringify(counts), [...changes].join(' '));
}
for (const name of ['controls','traps']) {
  const rows = JSON.parse(readFileSync('eval/' + name + '.json', 'utf8'));
  for (const entries of [baseline('lexicon-300'), rp as LexEntry[]]) {
    const { total, pass, wrongAuto, missed, badPositions, fails } = checkTraps(rows, entries);
    console.log(name, { total, pass, wrongAuto, missed, badPositions }, fails.map(f => f.expr + ':' + f.got).join(' '));
  }
}
