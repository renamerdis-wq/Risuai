// 동형어 문맥 규칙 57개의 재검(개발 도구. 번들에 들어가지 않는다).
// npx vite-node eval/context57.ts <cases.json> <words.json>
// 1) 전달받은 조건(대상 25항목 · 빈 표현 색인) 2) 전체 사전(표현 색인 포함)에서 192문장 × 6수준의 노출과 표시 난도를 견준다.
import { readFileSync } from 'node:fs';
import { buildIndex, buildWordIndex, chooseWords, matchWords, type WordEntry } from '../src/core/lexicon';
import { rpIndex, wordIndex } from '../src/core/lexiconData';

const [casesPath, wordsPath] = process.argv.slice(2);
const cases: string[][] = JSON.parse(readFileSync(casesPath, 'utf8'));
const small: WordEntry[] = JSON.parse(readFileSync(wordsPath, 'utf8'));
const rows = cases.filter((c) => c[7] !== '?');
const pick = (en: string, form: string, level: string, rp: ReturnType<typeof buildIndex>, words: ReturnType<typeof buildWordIndex>, any = false) => {
  const out = chooseWords([{ enSentences: [en], groups: [], msgId: '1' } as any], rp, words, { level: level as any, max: 50 });
  const m = any ? out.find((p) => p.match.answer.toLowerCase() === form)?.match : out[0]?.match;
  return m && m.answer.toLowerCase() === form ? m.level : '.';
};
const report = (name: string, get: (c: string[]) => string, getRev?: (c: string[]) => string) => {
  const bad = rows.filter((c) => get(c) !== c[7]);
  const rev = getRev ? rows.filter((c) => get(c) !== getRev(c)).length : '-';
  console.log(`${name}: ${rows.length - bad.length}/${rows.length} 일치 · 추가 노출 ${bad.filter((c) => c[7] === '.').length} · 누락 ${bad.filter((c) => get(c) === '.').length} · 표시 난도 다름 ${bad.filter((c) => c[7] !== '.' && get(c) !== '.').length} · 역순 차이 ${rev}`);
  return bad;
};
const empty = buildIndex([]);
const s1 = buildWordIndex(small);
const s2 = buildWordIndex([...small].reverse());
const b1 = report('① 전달 조건(25항목 · 빈 표현 색인)', (c) => pick(c[2], c[1], c[6], empty, s1), (c) => pick(c[2], c[1], c[6], empty, s2));
for (const c of b1) console.log('   ', c[2], c[6], '기대', c[7], '실제', pick(c[2], c[1], c[6], empty, s1));
const full = wordIndex();
const b2 = report('② 전체 사전 · 표현 색인 포함(문장의 첫 후보)', (c) => pick(c[2], c[1], c[6], rpIndex(), full));
const lost = b2.filter((c) => c[7] !== '.' && pick(c[2], c[1], c[6], rpIndex(), full) === '.');
const taken = new Map<string, number>();
for (const c of lost) {
  const o = chooseWords([{ enSentences: [c[2]], groups: [], msgId: '1' } as any], rpIndex(), full, { level: c[6] as any, max: 50 })[0];
  const k = o ? `${o.match.answer}(${o.match.level})` : '(후보 없음)';
  taken.set(k, (taken.get(k) || 0) + 1);
}
console.log('   누락의 까닭(그 자리를 차지한 다른 낱말):', JSON.stringify([...taken].sort((a, b) => b[1] - a[1]).slice(0, 14)));
for (const c of b2.filter((c) => !(c[7] !== '.' && pick(c[2], c[1], c[6], rpIndex(), full) === '.')).slice(0, 20)) console.log('   ', c[2], c[6], '기대', c[7], '실제', pick(c[2], c[1], c[6], rpIndex(), full));
// ③ 자리 다툼과 무관하게: 그 표기 자체의 대표 낱말 · 먼저 보이는 풀이가 기대한 낱말의 것인지(문장마다 한 번)
const seen = new Set<string>();
let ok = 0, n = 0;
const off: string[] = [];
for (const c of rows) {
  if (seen.has(c[2] + '|' + c[1])) continue;
  seen.add(c[2] + '|' + c[1]);
  const m = matchWords(c[2], full).find((x) => x.answer.toLowerCase() === c[1]);
  n++;
  const lead = m?.lead?.[0];
  const leadOpt = lead ? m!.opts!.find((o) => o.id === lead) : undefined;
  const owner = leadOpt ? leadOpt.expr?.id || m!.exprId : m?.exprId;
  const optId = lead ? lead.split(':').pop() : undefined;
  if (m && owner === c[3] && optId === c[4] && m.auto === false) ok++;
  else off.push(`${c[2]} → 기대 ${c[3]}:${c[4]} / 실제 ${owner}:${optId ?? '(먼저 보이는 풀이 없음)'}`);
}
console.log(`③ 전체 사전 · 표기별: 기대한 낱말과 풀이가 첫 줄 ${ok}/${n} (자동 확정 0)`);
for (const x of off.slice(0, 30)) console.log('   ', x);
for (const ownFirst of [false, true]) {
  const r = chooseWords([{ enSentences: ['Under the awning we saw them leave.'], groups: [], msgId: '1' } as any], rpIndex(), full, { level: 'A1', max: 50, ownFirst });
  console.log('saw/leave 전체 사전 A1', { ownFirst, picks: r.map((x) => `${x.match.answer}(${x.match.level})`) });
}
