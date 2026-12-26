// 앱에 연결한 보충 규칙(planWords · fillPhrases)을 평가 자료로 잰다. npx vite-node eval/appcheck15.ts
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { scanAll, chooseWords } from '../src/core/lexicon';
import { fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';
import { LEVELS } from '../src/core/types';
import { wordCount } from '../src/core/text';

const load = (n: number) => JSON.parse(readFileSync('eval/corpus' + (n === 1 ? '' : n) + '/bundles.json', 'utf8')) as Bundle[];
for (const [name, rounds] of [['1~14차', Array.from({ length: 14 }, (_, i) => i + 1)], ['15차', [15]]] as const) {
  const rows = rounds.flatMap(load);
  for (const level of LEVELS) {
    const st = { level, n: rows.length, words3: 0, words0: 0, own2: 0, fills: 0, three: [0, 0], lowerOffer: 0, long: 0, bad: [] as string[] };
    for (const b of rows) {
      const a = answersOf(b);
      const scan = scanAll(a, rpIndex(), { level });
      const taken = new Set(scan.candidates.map((c) => c.en));
      const plan = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, takenSentences: taken, max: 3 });
      const fills = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken: new Set([...taken, ...plan.own.map((w) => w.en)]) });
      st.words3 += Number(plan.own.length === 3);
      st.words0 += Number(!plan.own.length);
      st.own2 += Number(plan.own.filter((p) => p.match.level === level).length >= 2);
      st.fills += fills.length;
      const have = [...scan.picks, ...scan.confirm];
      st.three[0] += Number(new Set(have.map((p) => p.match.exprId)).size >= 3);
      st.three[1] += Number(new Set([...have, ...fills].map((p) => p.match.exprId)).size >= 3);
      st.lowerOffer += Number(plan.lower.length > 0);
      if (level === 'A1' || level === 'A2') st.long += [...plan.own, ...fills].filter((p) => wordCount(p.en) > 20).length;
      for (const p of plan.own) if (/\b(sees to|gave way)\b/i.test(p.en) && ['see', 'give'].includes(p.match.lemma)) st.bad.push(p.en.slice(0, 50));
      for (const p of fills) if (p.match.exprId === 'en.hang_on' && /hung on it/.test(p.en)) st.bad.push(p.en.slice(0, 50));
      // 기존 추천이 그대로인지: 초급이 아니면 기존 낱말 추천이 앞자리에 그대로 있어야 한다
      if (level !== 'A1' && level !== 'A2') {
        const before = chooseWords(a, rpIndex(), wordIndex(), { level, takenSentences: taken, max: 3 });
        if (before.some((p, i) => plan.own[i]?.en !== p.en || plan.own[i]?.match.exprId !== p.match.exprId)) st.bad.push('기존 낱말 추천이 바뀜 ' + b.id);
      }
    }
    console.log(name, JSON.stringify(st));
  }
}
