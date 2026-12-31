// 앱이 실제로 쓰는 추천 경로(planWords)로 192문장 × 6수준을 본다(개발 도구). npx vite-node eval/context57-app.ts <cases.json>
import { readFileSync } from 'node:fs';
import { planWords } from '../src/core/lexContext';
import { advIndex, commonIndex, rpIndex, wordIndex, BASIC_VERBS } from '../src/core/lexiconData';
const cases: string[][] = JSON.parse(readFileSync(process.argv[2], 'utf8')).filter((c: string[]) => c[7] !== '?');
const run = (en: string, level: string) => planWords([{ enSentences: [en], groups: [], msgId: '1' } as any], rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { level: level as any, max: 3, cover: commonIndex(), takenSentences: new Set() } as any).own;
let ok = 0; const bad: string[][] = [];
const why = new Map<string, number>();
for (const c of cases) {
  const picks = run(c[2], c[6]);
  const m = picks.find((p) => p.match.answer.toLowerCase() === c[1])?.match;
  const got = m ? m.level : '.';
  if (got === c[7]) ok++;
  else { bad.push([...c, got]); const k = got !== '.' && c[7] !== '.' ? '표시 난도 다름' : c[7] === '.' ? '추가 노출' : picks[0] ? '다른 낱말이 자리를 차지: ' + picks[0].match.answer + '(' + picks[0].match.level + ')' : '후보 없음'; why.set(k, (why.get(k) || 0) + 1); }
}
console.log(`앱 경로(planWords · 전체 사전 · 표현 보호): ${ok}/${cases.length} 일치`);
const kinds = { extra: bad.filter((b) => b[7] === '.').length, level: bad.filter((b) => b[7] !== '.' && b[b.length - 1] !== '.').length, miss: bad.filter((b) => b[b.length - 1] === '.').length };
console.log(kinds, JSON.stringify([...why].sort((a, b) => b[1] - a[1]).slice(0, 16)));
for (const b of bad.filter((b) => b[7] === '.' || (b[b.length - 1] !== '.')).slice(0, 12)) console.log('  ', b[2], b[6], '기대', b[7], '실제', b[b.length - 1]);
const none = bad.filter((b) => b[b.length - 1] === '.' && !run(b[2], b[6]).length);
console.log('후보가 하나도 없던 문장:', JSON.stringify([...new Set(none.map((b) => b[2] + ' @' + b[6]))].slice(0, 12)));
for (const lv of ['A1', 'A2', 'B1']) console.log('saw/leave', lv, run('Under the awning we saw them leave.', lv).map((p) => `${p.match.answer}(${p.match.level})`));
