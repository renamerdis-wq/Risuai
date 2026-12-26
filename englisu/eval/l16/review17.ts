// 17차 독립 자료로 L16 고급 낱말 24종을 본다(앱 1.45.x 순서: 기존 표현 → 보충 표현 → 낱말 → 빈자리에 시험판).
// npx vite-node eval/l16/review17.ts [자료 경로]
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { buildWordIndex, chooseLowerWords, chooseWords, scanAll, type WordEntry, type WordPick } from '../../src/core/lexicon';
import { fillPhrases, planWords } from '../../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../../src/core/lexiconData';
import { wordCount } from '../../src/core/text';
import pilot from './pilot.json';

const rows = JSON.parse(readFileSync(process.argv[2] || 'eval/corpus17/bundles.json', 'utf8')) as Bundle[];
const extra = buildWordIndex(pilot as WordEntry[]);
const ids = new Set((pilot as WordEntry[]).map((w) => w.id));
const seen = new Set<string>();
for (const level of ['B2', 'C1', 'C2'] as const) {
  const st = { level, n: rows.length, any: [0, 0], three: [0, 0], empty: [0, 0], added: 0, fills: 0, offer: [0, 0], offerFull: [0, 0], lowerLost: 0 };
  for (const b of rows) {
    const a = answersOf(b);
    const scan = scanAll(a, rpIndex(), { level });
    const taken0 = new Set(scan.candidates.map((c) => c.en));
    const fills = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken: taken0 });
    st.fills += fills.length;
    const opt = { level, takenSentences: new Set([...taken0, ...fills.map((f) => f.en)]), max: 3 };
    const before = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, opt);
    const with_ = (have: WordPick[]) => ({ ...opt, known: new Set(have.map((p) => p.match.exprId)), saved: have.map((p) => p.en) });
    const more = before.own.length < 3 ? chooseWords(a, rpIndex(), extra, { ...with_(before.own), max: 3 - before.own.length }) : [];
    const own = [...before.own, ...more];
    // C2 학습자의 [C1 낱말도 보기]: 빈자리만큼(기존 → 고급 보충 → 시험판)
    const lower0 = before.lower;
    let lower1: WordPick[] = [];
    if (level === 'C2' && own.length < 3) {
      lower1 = [...chooseLowerWords(a, rpIndex(), wordIndex(), opt, own)];
      for (const ix of [advIndex(), extra]) if (own.length + lower1.length < 3) lower1.push(...chooseLowerWords(a, rpIndex(), ix, opt, [...own, ...lower1]));
    }
    [before.own, own].forEach((p, k) => { st.any[k] += Number(p.length > 0); st.three[k] += Number(p.length === 3); st.empty[k] += Number(!p.length); });
    st.added += more.length;
    st.offer[0] += Number(lower0.length > 0); st.offer[1] += Number(lower1.length > 0);
    st.offerFull[0] += Number(before.own.length + lower0.length === 3); st.offerFull[1] += Number(own.length + lower1.length === 3);
    st.lowerLost += Number(lower0.length > 0 && !lower1.length && own.length < 3);
    for (const p of more) { seen.add(p.match.lemma); console.log(JSON.stringify(['NEW', level, b.id, p.match.lemma, p.match.level, p.match.answer, p.match.ko, wordCount(p.en), p.en.slice(0, 150)])); }
    for (const p of lower1) if (ids.has(p.match.exprId)) { seen.add(p.match.lemma); console.log(JSON.stringify(['LOW', level, b.id, p.match.lemma, p.match.level, p.match.answer, p.match.ko, wordCount(p.en), p.en.slice(0, 150)])); }
  }
  console.log(JSON.stringify(st));
}
console.log('나온 종류', seen.size, '/ 24:', [...seen].join(' '));
console.log('안 나온 것:', (pilot as WordEntry[]).filter((w) => !seen.has(w.lemma)).map((w) => w.lemma).join(' '));
