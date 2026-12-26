// 14차 자료(L12 를 만들 때 쓰지 않은 자료)로 "초급 낱말 140종 + 자기 수준 두 칸 우선"을 본다. englisu 에서: npx vite-node eval/l12/review14.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { buildIndex, buildWordIndex, chooseWords, scanAll, type LexEntry, type WordEntry, type WordPick } from '../../src/core/lexicon';
import { wordCount } from '../../src/core/text';
import phrases from '../../src/data/lexicon/lexicon-300.json';
import current from '../../src/data/lexicon/words-1500.json';
import draft from './basic.json';

const base = current as WordEntry[];
const added = draft as WordEntry[];
const all = [...base, ...added];
const ids = new Set(added.map((w) => w.id));
const rp = buildIndex(phrases as LexEntry[]);
const baseline = buildWordIndex(base);
const combined = buildWordIndex(all);
const data = (JSON.parse(readFileSync(process.argv[2] || 'eval/corpus14/bundles.json', 'utf8')) as Bundle[]).map((b) => ({ id: b.id, a: answersOf(b) }));
const out: any[] = [];
for (const level of ['A1', 'A2'] as const) {
  const own = buildWordIndex(all.filter((w) => w.level === level));
  for (const mode of ['current', 'two'] as const) {
    const st = { level, mode, full: 0, empty: 0, total: 0, own: 0, twoOwn: 0, newShown: 0, words: 0, long: 0 };
    const types = new Set<string>();
    for (const { id, a } of data) {
      const takenSentences = new Set(scanAll(a, rp, { level }).candidates.map((c) => c.en));
      const opt = (used: WordPick[]) => ({ level, takenSentences, known: new Set(used.map((p) => p.match.exprId)), saved: used.map((p) => p.en) });
      const first = mode === 'two' ? chooseWords(a, rp, own, { ...opt([]), max: 2 }) : [];
      const rest = chooseWords(a, rp, mode === 'two' ? combined : baseline, { ...opt(first), max: 3 - first.length });
      const batch = [...first, ...rest];
      st.total += batch.length;
      st.full += Number(batch.length === 3);
      st.empty += Number(!batch.length);
      const mine = batch.filter((p) => p.match.level === level).length;
      st.own += mine;
      st.twoOwn += Number(mine >= 2);
      for (const p of batch) {
        const n = wordCount(p.en);
        st.words += n;
        st.long += Number(n > 20);
        if (!ids.has(p.match.exprId)) continue;
        st.newShown++;
        types.add(p.match.exprId);
        if (mode === 'two') out.push({ level, b: id, lemma: p.match.lemma, lv: p.match.level, ko: p.match.ko, answer: p.match.answer, n, en: p.en });
      }
    }
    console.log(JSON.stringify({ ...st, avgWords: +(st.words / Math.max(1, st.total)).toFixed(1), newTypes: types.size }));
  }
}
out.forEach((r, i) => console.log(`${String(i + 1).padStart(3)} ${r.level} ${r.b} [${r.lv}] ${r.lemma} = ${r.ko} | 빈칸 ${r.answer} (${r.n}단어) :: ${r.en.slice(0, 150)}`));
writeFileSync('eval/out/l12-review14.json', JSON.stringify(out, null, 1));
