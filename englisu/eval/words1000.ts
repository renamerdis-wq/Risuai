// 기존 가상 자료를 앱의 chooseWords로 비교한다. 원문은 출력하지 않는다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, chooseWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
import rp from '../src/data/lexicon/lexicon-300.json';
import old from '../src/data/lexicon/words-600.json';
import draft from '../src/data/lexicon/words-1000.json';

// --round2는 Git에 저장된 앱 1.10.0 사전과 비교한다.
const round2 = process.argv.includes('--round2');
const baseline = (name: string) => JSON.parse(execFileSync('git', ['show', '83c82bd:englisu/src/data/lexicon/' + name + '.json'], { encoding: 'utf8' }));
const phrases = buildIndex(rp as LexEntry[]);
const previous = round2 ? buildIndex(baseline('lexicon-300')) : phrases;
const original: WordEntry[] = round2 ? baseline('words-1000') : [];
const variants = (round2
  ? [original, draft.map((e, i) => ({ ...e, level: original[i].level })), draft]
  : [old, draft.slice(0, 600), draft]).map((data) => buildWordIndex(data as WordEntry[]));
const corpora = ['', '2', '3', '4', '5', '6', '7'].map((suffix) => {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/corpus' + suffix + '/bundles.json', 'utf8'));
  return bundles.map(answersOf);
});
for (const [name, bundles] of [['7차', corpora[6]], ['6차', corpora[5]], ['전체', corpora.flat()]] as const) {
  for (const level of ['A2', 'B1', 'B2'] as const) {
    const rows = variants.map((words, i) => {
      const picks = bundles.map((answers) => chooseWords(answers, i === 0 ? previous : phrases, words, { level }));
      const all = picks.flat();
      if (all.some(({ en, match: m }) => m.auto || en.slice(m.start, m.end) !== m.answer)) throw Error('후보 검증 실패');
      return { shown: all.length, three: picks.filter((p) => p.length === 3).length, higher: all.filter((p) => p.match.level !== level).length };
    });
    console.log(name, level, JSON.stringify(rows));
  }
}
