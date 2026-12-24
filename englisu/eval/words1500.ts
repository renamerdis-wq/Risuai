// 기존 가상 자료를 앱의 chooseWords로 비교한다. 원문은 출력하지 않는다.
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, chooseWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
import rp from '../src/data/lexicon/lexicon-300.json';
import old from '../src/data/lexicon/words-1000.json';
import draft from '../src/data/lexicon/words-1500.json';

const phrases = buildIndex(rp as LexEntry[]);
const variants = [old, draft].map(data => buildWordIndex(data as WordEntry[]));
const corpora = ["", "2", "3", "4", "5", "6", "7", "8"].map((suffix) => {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/corpus' + suffix + '/bundles.json', 'utf8'));
  return bundles.map(answersOf);
});
for (const [name, bundles] of [['8차', corpora[7]], ['7차', corpora[6]], ['6차', corpora[5]], ['전체', corpora.flat()]] as const) {
  for (const level of ['A2', 'B1', 'B2'] as const) {
    const rows = variants.map((words) => {
      const picks = bundles.map((answers) => chooseWords(answers, phrases, words, { level }));
      const all = picks.flat();
      if (all.some(({ en, match: m }) => m.auto || en.slice(m.start, m.end) !== m.answer)) throw Error('후보 검증 실패');
      return { shown: all.length, three: picks.filter((p) => p.length === 3).length, higher: all.filter((p) => p.match.level !== level).length };
    });
    console.log(name, level, JSON.stringify(rows));
  }
}
