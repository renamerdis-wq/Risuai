// 14차 독립 자료로 "기존 추천 뒤 보충" 방식을 본다. englisu 에서: npx vite-node eval/l11/review14.ts
// 출력: 수준별 집계와, 보충으로 들어오는 후보 한 줄씩(묶음 · 표현 · 뜻 · 빈칸 답 · 문장). 판단은 사람이 아닌 검수자(🐑)가 따로 적는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { answersOf, type Bundle } from '../run';
import { scanAll, buildIndex, buildWordIndex, chooseWords, type LexEntry, type WordEntry, type LexPick } from '../../src/core/lexicon';
import original from '../../src/data/lexicon/lexicon-300.json';
import words from '../../src/data/lexicon/words-1500.json';

const base = original as LexEntry[];
const extra: LexEntry[] = readFileSync('eval/l11/common.txt', 'utf8').trim().split('\n').map((line) => {
  const [lhs, ko] = line.trim().split('|');
  const [level, ...tokens] = lhs.split(' ');
  const mask = [tokens.findIndex((t) => t.startsWith('*'))];
  const forms = tokens.map((t) => t.replace(/^\*/, '').split('/'));
  const display = forms.map((f) => f[0]).join(' ');
  return { id: 'en.' + display.replaceAll(' ', '_'), revision: 1, display, senses: [{ id: 'main', ko, levelHint: level as 'A2' | 'B1' | 'B2' }], patterns: [{ t: forms.map((f) => (f.length === 1 ? f[0] : { oneOf: f })), mask, sense: 'main', auto: false }], tags: ['daily'], source: 'original', review: 'draft' } as LexEntry;
});
const levelOf = new Map(extra.map((e) => [e.id, e.senses[0].levelHint]));
const old = buildIndex(base);
const add = buildIndex(extra);
const wi = buildWordIndex(words as WordEntry[]);
const rows = JSON.parse(readFileSync(process.argv[2] || 'eval/corpus14/bundles.json', 'utf8')) as Bundle[];
const distinct = (p: LexPick[]) => new Set(p.map((x) => x.match.exprId)).size;
const out: any[] = [];
const seen = new Map<string, number>();
for (const level of ['A2', 'B1', 'B2', 'C1'] as const) {
  const st = { level, bundles: rows.length, base3: 0, fill3: 0, baseZero: 0, fillZero: 0, fillBundles: 0, noFill: 0, fillCount: 0, noRoom: 0, rawOnly: 0 };
  for (const b of rows) {
    const a = answersOf(b);
    const opt = { level };
    const before = scanAll(a, old, opt);
    const have = [...before.picks, ...before.confirm];
    const taken = new Set(before.candidates.map((c) => c.en));
    for (const w of chooseWords(a, old, wi, { ...opt, takenSentences: taken })) taken.add(w.en);
    const found = scanAll(a, add, { ...opt, maxCandidates: Infinity }).confirm;
    const room = Math.min(2, 10 - before.candidates.length);
    const fill: LexPick[] = [];
    for (const p of found) {
      if (fill.length >= room) break;
      if (taken.has(p.en) || fill.some((q) => q.match.exprId === p.match.exprId)) continue;
      fill.push(p);
      taken.add(p.en);
    }
    st.base3 += Number(distinct(have) >= 3);
    st.fill3 += Number(distinct([...have, ...fill]) >= 3);
    st.baseZero += Number(distinct(have) === 0);
    st.fillZero += Number(distinct([...have, ...fill]) === 0);
    st.fillBundles += Number(fill.length > 0);
    st.noFill += Number(fill.length === 0);
    st.fillCount += fill.length;
    st.noRoom += Number(room <= 0);
    st.rawOnly += Number(fill.length === 0 && found.length > 0);
    if (level === 'B1') {
      for (const id of new Set(found.map((p) => p.match.exprId))) seen.set(id, (seen.get(id) || 0) + 1);
      for (const p of fill) out.push({ b: b.id, expr: p.match.display, lv: levelOf.get(p.match.exprId), ko: p.match.ko, answer: p.match.answer, en: p.en });
    }
  }
  console.log(JSON.stringify(st));
}
console.log('B1 에서 찾은 시험판 표현 종류', seen.size, '/ 194');
console.log([...seen].sort((x, y) => y[1] - x[1]).slice(0, 15).map((x) => x[0].replace('en.', '') + '×' + x[1]).join(', '));
out.forEach((r, i) => console.log(`${String(i + 1).padStart(2)} ${r.b} [${r.lv}] ${r.expr} = ${r.ko} | 빈칸 ${r.answer} :: ${r.en}`));
writeFileSync('eval/out/l11-review14.json', JSON.stringify(out, null, 1));
