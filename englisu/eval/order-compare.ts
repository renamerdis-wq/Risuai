// 표현 먼저(1.44.0)와 낱말 먼저(1.43.0)를 전체 평가 자료에서 비교한다. npx vite-node eval/order-compare.ts
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { scanAll } from '../src/core/lexicon';
import { fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';
import { LEVELS } from '../src/core/types';

const load = (n: number) => JSON.parse(readFileSync('eval/corpus' + (n === 1 ? '' : n) + '/bundles.json', 'utf8')) as Bundle[];
for (const [name, rounds] of [['1~15차', Array.from({ length: 15 }, (_, i) => i + 1)], ['16차', [16]]] as const) {
  const rows = rounds.flatMap(load);
  for (const level of LEVELS) {
    const st = { level, n: rows.length, words: [0, 0], words3: [0, 0], words0: [0, 0], fills: [0, 0], three: [0, 0], lostBundles: 0, lostWords: 0, gainedFills: 0, moved: 0, goCome: 0, twoMoves: 0, bad: [] as string[] };
    for (const b of rows) {
      const a = answersOf(b);
      const scan = scanAll(a, rpIndex(), { level });
      const taken = new Set(scan.candidates.map((c) => c.en));
      // 예전 순서: 낱말 → 보충 표현
      const w0 = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, takenSentences: taken, max: 3 }).own;
      const f0 = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken: new Set([...taken, ...w0.map((w) => w.en)]) });
      // 새 순서: 보충 표현 → 낱말
      const f1 = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken });
      const w1 = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, takenSentences: new Set([...taken, ...f1.map((f) => f.en)]), max: 3 }).own;
      st.words[0] += w0.length; st.words[1] += w1.length;
      st.words3[0] += Number(w0.length === 3); st.words3[1] += Number(w1.length === 3);
      st.words0[0] += Number(!w0.length); st.words0[1] += Number(!w1.length);
      st.fills[0] += f0.length; st.fills[1] += f1.length;
      const have = [...scan.picks, ...scan.confirm];
      st.three[0] += Number(new Set([...have, ...f0].map((p) => p.match.exprId)).size >= 3);
      st.three[1] += Number(new Set([...have, ...f1].map((p) => p.match.exprId)).size >= 3);
      st.lostBundles += Number(w1.length < w0.length);
      st.lostWords += Math.max(0, w0.length - w1.length);
      st.gainedFills += f1.length - f0.length;
      st.moved += Number(w0.map((w) => w.en + w.match.exprId).join('|') !== w1.map((w) => w.en + w.match.exprId).join('|'));
      const moves = w1.filter((w) => w.match.lemma === 'go' || w.match.lemma === 'come').length;
      st.goCome += moves; st.twoMoves += Number(moves > 1);
      for (const w of w1) if (/\b(let go|turned out|turns out|go by|went by|sees to|gave way)\b/i.test(w.en) && ['go', 'turn', 'see', 'give'].includes(w.match.lemma) && (level === 'A1' || level === 'A2')) st.bad.push(w.en.slice(0, 60));
      for (const f of f1) if (/back and forth|hung on it/.test(f.en) && ['en.go_back', 'en.hang_on'].includes(f.match.exprId)) st.bad.push(f.en.slice(0, 60));
    }
    console.log(name, JSON.stringify(st));
  }
}
