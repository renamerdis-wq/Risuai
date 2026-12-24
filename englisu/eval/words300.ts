// 기존 가상 자료만 읽는다. 원문은 결과에 남기지 않는다.
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { buildIndex, buildWordIndex, matchSentence, matchWords, validateWords, type LexEntry, type WordEntry } from '../src/core/lexicon';
import rp from '../src/data/lexicon/lexicon-300.json';
import original from '../src/data/lexicon/words-80.json';
import draft from '../src/data/lexicon/words-300.json';

const phrases = buildIndex(rp as LexEntry[]);
const sets = [original, draft.slice(0, 80), draft].map((entries) => {
  const w = entries as WordEntry[];
  const index = buildWordIndex(w);
  const issues = [...validateWords(w), ...index.shared];
  if (issues.length) throw Error(issues.join(', '));
  return index;
});
for (const dir of ['corpus', 'corpus2', 'corpus3', 'corpus4']) {
  const bundles: Bundle[] = JSON.parse(readFileSync('eval/' + dir + '/bundles.json', 'utf8'));
  const rows = sets.map(() => ({ hits: 0, candidates: 0, three: 0, b2: 0, threeB2: 0 }));
  for (const b of bundles) {
    const seen = sets.map(() => new Set<string>());
    for (const en of new Set(answersOf(b).flatMap((a) => a.enSentences))) {
      const taken = matchSentence(en, phrases).map((m) => m.ctx);
      sets.forEach((index, i) => {
        const matches = matchWords(en, index, taken);
        rows[i].hits += matches.length;
        if (matches.some((m) => m.auto || en.slice(m.start, m.end) !== m.answer)) throw Error('출제 또는 위치 오류');
        if (taken.length) return;
        // B1 학습자 가정. 표현 없는 문장마다 B2 → B1 → A2 순으로 새 낱말 하나만 고른다.
        const pool = matches.filter((m) => !seen[i].has(m.lemma));
        const pick = pool.find((m) => m.level === 'B2') ?? pool.find((m) => m.level === 'B1') ?? pool[0];
        if (!pick) return;
        seen[i].add(pick.lemma);
        rows[i].candidates++;
        if (pick.level === 'B2') rows[i].b2++;
      });
    }
    seen.forEach((lemmas, i) => {
      if (lemmas.size >= 3) rows[i].three++;
      if ([...lemmas].filter((l) => sets[i].byForm.get(l)?.[0].level === 'B2').length >= 3) rows[i].threeB2++;
    });
  }
  console.log(dir, bundles.length, { original: rows[0], revised: rows[1], expanded: rows[2] });
}
