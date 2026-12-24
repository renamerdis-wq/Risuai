// 가상 자료에서 표현 없는 문장만 비교한다. 원문은 출력하지 않는다.
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, matchSentence, matchWords, type LexEntry, type WordEntry, type WordMatch } from '../src/core/lexicon';
import rp from '../src/data/lexicon/lexicon-300.json';
import old from '../src/data/lexicon/words-300.json';
import draft from '../src/data/lexicon/words-600.json';

const ix = buildIndex(rp as LexEntry[]);
const variants = [old, draft.slice(0, 300), draft].map((data) => buildWordIndex(data as WordEntry[]));
const empty = () => ({ bundles: 0, pool: 0, three: 0, threeB2: 0, shown: 0, b2: 0, hints: 0 });
const totals = variants.map(empty);
for (const dir of ['corpus', 'corpus2', 'corpus3', 'corpus4', 'corpus5']) {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/' + dir + '/bundles.json', 'utf8'));
  const rows = variants.map(empty);
  for (const b of bundles) {
    const sentences = [...new Set(answersOf(b).flatMap((a) => a.enSentences))].filter((en) => !matchSentence(en, ix).length);
    variants.forEach((index, i) => {
      const row = rows[i];
      const used = new Set<number>();
      const picks = new Map<string, WordMatch>();
      const matches = sentences.map((en) => matchWords(en, index));
      for (const level of ['B2', 'B1']) {
        matches.forEach((list, n) => {
          if (used.has(n)) return;
          const m = list.find((x) => x.level === level && !picks.has(x.lemma));
          if (!m) return;
          if (m.auto || sentences[n].slice(m.start, m.end) !== m.answer) throw Error('출제 또는 위치 오류');
          picks.set(m.lemma, m);
          used.add(n);
        });
      }
      const shown = [...picks.values()].slice(0, 3);
      const b2 = shown.filter((m) => m.level === 'B2').length;
      row.bundles++;
      row.pool += picks.size;
      row.three += Number(shown.length === 3);
      row.threeB2 += Number(b2 === 3);
      row.shown += shown.length;
      row.b2 += b2;
      row.hints += shown.filter((m) => m.particle).length;
    });
  }
  rows.forEach((row, i) => {
    for (const key of Object.keys(row) as (keyof typeof row)[]) totals[i][key] += row[key];
  });
  console.log(dir, rows);
}
console.table({ original: totals[0], revised: totals[1], expanded: totals[2] });
