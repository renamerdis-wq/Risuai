// 16차 독립 자료로 앱의 보충 규칙(1.42.x)을 본다: 뜻 검수용 목록과, 낱말과 보충 표현이 서로 밀어내는 경우.
// npx vite-node eval/review16.ts [자료 경로]
import { readFileSync } from 'node:fs';
import { answersOf, type Bundle } from './run';
import { scanAll } from '../src/core/lexicon';
import { fillPhrases, planWords } from '../src/core/lexContext';
import { advIndex, BASIC_VERBS, commonIndex, rpIndex, wordIndex } from '../src/core/lexiconData';
import { LEVELS } from '../src/core/types';
import { wordCount } from '../src/core/text';

const rows = JSON.parse(readFileSync(process.argv[2] || 'eval/corpus16/bundles.json', 'utf8')) as Bundle[];
const NEW = new Set<string>([...(JSON.parse(readFileSync('src/data/lexicon/words-basic.json', 'utf8')) as any[]), ...(JSON.parse(readFileSync('src/data/lexicon/words-adv.json', 'utf8')) as any[])].map((w) => w.id));
for (const level of LEVELS) {
  const st = { level, words3: 0, words0: 0, own2: 0, fills: 0, three: [0, 0], lower: 0, fillLostToWord: 0, bundlesLost: 0, ifFillFirst: { fills: 0, wordsLost: 0, words3: 0 } };
  for (const b of rows) {
    const a = answersOf(b);
    const scan = scanAll(a, rpIndex(), { level });
    const taken = new Set(scan.candidates.map((c) => c.en));
    // 지금 순서: 낱말 먼저, 보충 표현은 남는 문장에서
    const plan = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, takenSentences: taken, max: 3 });
    const fills = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken: new Set([...taken, ...plan.own.map((w) => w.en)]) });
    // 낱말이 없었다면 나왔을 보충 표현
    const free = fillPhrases(a, commonIndex(), { level, have: scan.candidates.length, taken });
    const lost = free.filter((f) => !fills.some((x) => x.en === f.en && x.match.exprId === f.match.exprId) && plan.own.some((w) => w.en === f.en));
    st.fillLostToWord += Math.max(0, free.length - fills.length);
    st.bundlesLost += Number(free.length > fills.length);
    for (const f of lost) console.log(JSON.stringify(['PUSH', level, b.id, f.match.display, '←', plan.own.find((w) => w.en === f.en)!.match.lemma, f.en.slice(0, 110)]));
    // 반대 순서(보충 표현 먼저)였다면
    const plan2 = planWords(a, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level, takenSentences: new Set([...taken, ...free.map((f) => f.en)]), max: 3 });
    st.ifFillFirst.fills += free.length;
    st.ifFillFirst.wordsLost += Math.max(0, plan.own.length - plan2.own.length);
    st.ifFillFirst.words3 += Number(plan2.own.length === 3);
    st.words3 += Number(plan.own.length === 3);
    st.words0 += Number(!plan.own.length);
    st.own2 += Number(plan.own.filter((p) => p.match.level === level).length >= 2);
    st.fills += fills.length;
    st.lower += Number(plan.lower.length > 0);
    const have = [...scan.picks, ...scan.confirm];
    st.three[0] += Number(new Set(have.map((p) => p.match.exprId)).size >= 3);
    st.three[1] += Number(new Set([...have, ...fills].map((p) => p.match.exprId)).size >= 3);
    for (const p of plan.own) if (level === 'A1' || level === 'A2' || NEW.has(p.match.exprId)) console.log(JSON.stringify(['WORD', level, b.id, p.match.answer, p.match.ko, p.match.level, NEW.has(p.match.exprId) ? 'new' : 'old', wordCount(p.en), p.en.slice(0, 120)]));
    for (const p of fills) console.log(JSON.stringify(['FILL', level, b.id, p.match.display, p.en.slice(p.match.mask.start, p.match.mask.end), p.match.ko, p.match.levelHint, wordCount(p.en), p.en.slice(0, 120)]));
    if (level === 'C2') for (const p of plan.lower) console.log(JSON.stringify(['LOWER', level, b.id, p.match.answer, p.match.ko, NEW.has(p.match.exprId) ? 'new' : 'old', p.en.slice(0, 120)]));
  }
  console.log(JSON.stringify(st));
}
