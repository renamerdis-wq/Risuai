/**
 * 첫 진단의 신뢰도 모의실험. 실제 진단 엔진(src/core/level.ts)과 공개 문항은행을 그대로 쓰고,
 * 응답자만 모형으로 바꾼다. 진단 로직은 건드리지 않는다.
 *   npm run sim:diag
 *
 * 응답 모형: 실력 a(난도 색인 0=A1 … 5=C2, 소수 가능)인 사람이 난도 l 문항을 아는 확률
 *   know = 1 / (1 + exp(-SLOPE × (a − l)))
 * 모르면 4지선다를 찍거나(guess: 정답 확률 1/4) '모르겠어요'를 누른다(honest).
 */
import { CONFIG } from '../src/core/config';
import { seededRng } from '../src/core/dates';
import { answerDiag, Bank, domainResult, levelIndex, newDiagSession, prepareNext } from '../src/core/level';
import { DOMAINS, LEVELS, type BankItem, type Domain } from '../src/core/types';
import vocab from '../src/data/bank/vocab.json';
import grammar from '../src/data/bank/grammar.json';
import expression from '../src/data/bank/expression.json';
import reading from '../src/data/bank/reading.json';

const bank = new Bank([...vocab, ...grammar, ...expression, ...reading] as BankItem[]);
const SLOPE = 1.6;
const RUNS = 20000;
const rng = seededRng(20261223);

function run(ability: number, guess: boolean) {
  let s = prepareNext(newDiagSession(bank, ''), bank, rng);
  while (!s.done && s.pending) {
    const item = bank.get(s.pending.itemId)!;
    const know = 1 / (1 + Math.exp(-SLOPE * (ability - levelIndex(item.level))));
    const knows = rng() < know;
    const pick = knows ? item.answer : guess ? item.options[Math.floor(rng() * 4)].id : null;
    s = prepareNext(answerDiag(s, bank, pick, ''), bank, rng);
  }
  const out = {} as Record<Domain, number>;
  for (const d of DOMAINS) out[d] = levelIndex(domainResult(s.responses, d)!);
  return { out, items: new Set(s.responses.map((r) => r.itemId)) };
}

const pct = (n: number) => (n * 100).toFixed(0).padStart(3) + '%';
console.log(`모의실험 ${RUNS}회 · 기울기 ${SLOPE} · 문항은행 ${bank.items.length}문항 · 규칙 ${CONFIG.version}\n`);

for (const guess of [true, false]) {
  console.log(guess ? '■ 모르는 문항을 찍는 경우(정답 확률 1/4)' : "■ 모르는 문항에 '모르겠어요'를 누르는 경우");
  for (const [label, a] of [['A2', 1], ['B1', 2], ['B1~B2 사이', 2.5], ['B2', 3], ['C1', 4]] as const) {
    const res = Array.from({ length: RUNS }, () => run(a, guess).out);
    const again = Array.from({ length: RUNS }, () => run(a, guess).out);
    console.log(`  실력 ${label}`);
    for (const d of DOMAINS) {
      const dist = LEVELS.map((_, i) => res.filter((r) => r[d] === i).length / RUNS);
      const exact = dist[Math.round(a)] ?? 0;
      const near = res.filter((r) => Math.abs(r[d] - a) <= 1).length / RUNS;
      const same = res.filter((r, i) => r[d] === again[i][d]).length / RUNS;
      const jump = res.filter((r, i) => Math.abs(r[d] - again[i][d]) >= 2).length / RUNS;
      console.log(`    ${d.padEnd(10)} ${String(CONFIG.diagnostic[d])}문항  분포 ${LEVELS.map((l, i) => `${l}${pct(dist[i])}`).join(' ')} | 가까운 단계 ${pct(exact)} · ±1 이내 ${pct(near)} | 재진단 일치 ${pct(same)} · 두 단계 이상 차이 ${pct(jump)}`);
    }
  }
  console.log('');
}

// 응답 하나가 결과를 얼마나 바꾸는가: 영역별 모든 정오답 경로를 돌려, 답 하나만 뒤집었을 때의 최대 변화
console.log('■ 응답 하나를 뒤집었을 때 결과가 움직이는 폭(모든 정오답 경로)');
for (const d of DOMAINS) {
  const n = CONFIG.diagnostic[d];
  const result = (mask: number) => {
    const resp: any[] = [];
    let lv = 1;
    for (let i = 0; i < n; i++) {
      const ok = !!(mask & (1 << i));
      resp.push({ itemId: String(i), domain: d, level: LEVELS[lv], kind: ok ? 'correct' : 'wrong', at: '' });
      lv = Math.max(0, Math.min(5, lv + (ok ? 1 : -1)));
    }
    return levelIndex(domainResult(resp, d)!);
  };
  const hist = [0, 0, 0, 0];
  let worst = 0;
  for (let m = 0; m < 1 << n; m++)
    for (let i = 0; i < n; i++) {
      const diff = Math.abs(result(m) - result(m ^ (1 << i)));
      hist[Math.min(3, diff)]++;
      worst = Math.max(worst, diff);
    }
  const total = hist.reduce((a, b) => a + b, 0);
  console.log(`    ${d.padEnd(10)} ${n}문항  변화 없음 ${pct(hist[0] / total)} · 한 단계 ${pct(hist[1] / total)} · 두 단계 ${pct(hist[2] / total)} · 세 단계 이상 ${pct(hist[3] / total)} (최대 ${worst}단계) · 도달 가능한 결과 ${[...new Set(Array.from({ length: 1 << n }, (_, m) => result(m)))].sort().map((i) => LEVELS[i]).join(' ')}`);
}

// 재진단에서 같은 문항을 다시 만날 가능성
const a = 2.5;
let overlap = 0;
for (let i = 0; i < 4000; i++) {
  const x = run(a, true).items;
  const y = run(a, true).items;
  overlap += [...x].filter((id) => y.has(id)).length;
}
console.log(`\n■ 재진단에서 다시 만나는 문항(실력 B1~B2 가정): 20문항 중 평균 ${(overlap / 4000).toFixed(1)}문항`);
console.log(`  단계별 문항 수: ${DOMAINS.map((d) => `${d} ${bank.items.filter((i) => i.domain === d && i.level === 'B1').length}`).join(' · ')}`);
