import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/core/config';
import { seededRng } from '../src/core/dates';
import { answerDiag, applyDiagnostic, Bank, domainResult, effectiveLevel, emptyLevelState, levelSummary, newDiagSession, pinLevel, planCheckup, prepareNext, rankByDistribution, recordCheck, targetDistribution, type CheckKind } from '../src/core/level';
import { DOMAINS, LEVELS, type BankItem, type Cefr, type DiagResponse, type DiagSession, type Domain, type LevelState } from '../src/core/types';
import { PUBLIC_BANK } from '../src/ui';
import { fakeBank } from './helpers';

const AT = '2026-12-23T01:00:00.000Z';
const bank = new Bank(fakeBank());
const rng = () => seededRng(3);

/** answers(n) 이 true 면 정답, false 면 오답, null 이면 '모르겠어요' */
function run(b: Bank, answers: (n: number, s: DiagSession) => boolean | null, stopAfter = 99): DiagSession {
  const r = rng();
  let s = prepareNext(newDiagSession(b, AT), b, r);
  let n = 0;
  while (!s.done && s.pending && n < stopAfter) {
    const a = answers(n, s);
    const item = b.get(s.pending.itemId)!;
    s = answerDiag(s, b, a === null ? null : a ? item.answer : item.options.find((o) => o.id !== item.answer)!.id, AT);
    n++;
    s = prepareNext(s, b, r);
  }
  return s;
}
const resp = (domain: Domain, seq: [Cefr, 'correct' | 'wrong' | 'unknown'][]): DiagResponse[] => seq.map(([level, kind], i) => ({ itemId: `x${i}`, domain, level, kind, at: AT }));

describe('첫 진단', () => {
  it('건너뛰면 출제 기본값은 A2, 측정 상태는 미측정', () => {
    const st = emptyLevelState();
    for (const d of DOMAINS) {
      expect(effectiveLevel(st[d])).toBe('A2');
      expect(st[d].measured).toBeUndefined();
      expect(levelSummary(st[d], false)).toBe('아직 측정하지 않았어요');
    }
  });
  it('완료 시 영역별 응답 수는 8·5·4·3, 같은 문항을 두 번 내지 않는다', () => {
    const s = run(bank, (n) => n % 3 !== 0);
    expect(s.done).toBe(true);
    expect(DOMAINS.map((d) => s.responses.filter((r) => r.domain === d).length)).toEqual([8, 5, 4, 3]);
    expect(new Set(s.responses.map((r) => r.itemId)).size).toBe(20);
  });
  it('12번째 응답 뒤 닫았다 열면 13번째 문제부터, 같은 문항으로 이어간다', () => {
    const s = run(bank, () => true, 12);
    expect(s.responses).toHaveLength(12);
    const reopened: DiagSession = JSON.parse(JSON.stringify(s));
    const again = prepareNext(reopened, bank, seededRng(99));
    expect(again.pending).toEqual(s.pending);
    expect(again.responses).toHaveLength(12);
    const more = answerDiag(again, bank, null, AT);
    expect(more.responses).toHaveLength(13);
    // 닫기는 응답으로 세지 않는다: 미완료 영역은 결과를 만들지 않는다
    const st = applyDiagnostic(emptyLevelState(), s, AT);
    expect(st.vocab.measured).toBeDefined();
    expect(st.grammar.measured).toBeUndefined();
    expect(st.reading.measured).toBeUndefined();
  });
  it('맞히면 한 단계 올리고, 오답·모르겠어요는 내리며 양 끝에서 멈춘다', () => {
    const up = run(bank, () => true).responses.filter((r) => r.domain === 'vocab').map((r) => r.level);
    expect(up).toEqual(['A2', 'B1', 'B2', 'C1', 'C2', 'C2', 'C2', 'C2']);
    const down = run(bank, () => null).responses.filter((r) => r.domain === 'vocab').map((r) => r.level);
    expect(down).toEqual(['A2', 'A1', 'A1', 'A1', 'A1', 'A1', 'A1', 'A1']);
  });
  it('결과 예시: 표현 A2 정답 → B1 오답 → A2 정답 → B1 모르겠어요 = 잠정 B1', () => {
    expect(domainResult(resp('expression', [['A2', 'correct'], ['B1', 'wrong'], ['A2', 'correct'], ['B1', 'unknown']]), 'expression')).toBe('B1');
  });
  it('마지막 세 문항이 모두 정답이면 한 단계 올리고, 모두 오답이면 내리며 범위를 벗어나지 않는다', () => {
    expect(domainResult(resp('reading', [['A2', 'correct'], ['B1', 'correct'], ['B2', 'correct']]), 'reading')).toBe('B2');
    expect(domainResult(resp('reading', [['A2', 'wrong'], ['A1', 'unknown'], ['A1', 'wrong']]), 'reading')).toBe('A1');
    expect(domainResult(resp('vocab', [['C2', 'correct'], ['C2', 'correct'], ['C2', 'correct']]), 'vocab')).toBe('C2');
  });
  it('결과는 전 영역 잠정이고, 영역마다 따로 낸다', () => {
    const st = applyDiagnostic(emptyLevelState(), run(bank, (_n, s) => s.pending!.domain === 'vocab'), AT);
    expect(st.vocab).toMatchObject({ measured: 'C2', provisional: true, basis: { kind: 'diagnostic', count: 8 } });
    expect(st.reading.measured).toBe('A1');
    expect(levelSummary(st.vocab, false)).toBe('C2 · 진단 8문제 기준 · 잠정');
  });
  it('해당 단계에 문항이 없으면 가장 가까운 단계, 같은 거리면 쉬운 쪽을 쓰고 실제 난도를 기록한다', () => {
    const thin = new Bank(fakeBank(12).filter((i) => !(i.domain === 'vocab' && i.level === 'B1')));
    const s = run(thin, () => true, 2);
    expect(s.responses[1]).toMatchObject({ domain: 'vocab', level: 'A2' });
  });
  it('문항 자체가 부족하면 결과를 보류하고 임의로 만들지 않는다', () => {
    const noReading = new Bank(fakeBank(12).filter((i) => i.domain !== 'reading'));
    const s = run(noReading, () => true);
    expect(s.held).toEqual(['reading']);
    expect(applyDiagnostic(emptyLevelState(), s, AT).reading.measured).toBeUndefined();
    const unreviewed = new Bank(fakeBank(12, 'draft'));
    const s2 = run(unreviewed, () => true);
    expect(s2.responses).toHaveLength(0);
    expect(s2.held).toHaveLength(4);
    const st = applyDiagnostic(emptyLevelState(), s2, AT);
    for (const d of DOMAINS) expect(st[d].measured).toBeUndefined();
  });
  it('공개 문항은행: 모든 정오답 경로에서 단계별 문항이 충분하다', () => {
    const pub = new Bank(PUBLIC_BANK);
    for (const d of DOMAINS) {
      const n = CONFIG.diagnostic[d];
      for (let mask = 0; mask < 1 << n; mask++) {
        // 영역 하나만 떼어 모든 경로를 돈다
        const used = new Set<string>();
        let level: Cefr = 'A2';
        for (let i = 0; i < n; i++) {
          const it = pub.pick(d, level, used, () => 0, true);
          expect(it, `${d} ${level} 경로 ${mask}`).toBeDefined();
          used.add(it!.id);
          const idx: number = LEVELS.indexOf(level) + (mask & (1 << i) ? 1 : -1);
          level = LEVELS[Math.max(0, Math.min(5, idx))];
        }
      }
    }
  });
});

describe('짧은 점검과 난도 조정', () => {
  const measured = (lv: Cefr): LevelState => ({ ...emptyLevelState(), vocab: { ...emptyLevelState().vocab, measured: lv, provisional: true, basis: { kind: 'diagnostic', count: 8 } } });
  function feed(kinds: CheckKind[], start: LevelState = measured('A2')) {
    let st = start;
    let last: ReturnType<typeof recordCheck> | undefined;
    const items = bank.items.filter((i) => i.domain === 'vocab' && i.level === 'A2');
    kinds.forEach((k, i) => {
      last = recordCheck(st, 'vocab', items[i], k, AT);
      st = last.state;
    });
    return { st, last: last! };
  }
  const rep = (k: CheckKind, n: number) => Array<CheckKind>(n).fill(k);

  it('8개 정답·1개 힌트 정답·1개 오답 = 0.85 → 상승, 잠정 해제', () => {
    const { st, last } = feed([...rep('correct', 8), 'hinted', 'wrong']);
    expect(last.avg).toBe(0.85);
    expect(last.decided).toBe('up');
    expect(st.vocab).toMatchObject({ measured: 'B1', provisional: false, batch: [] });
  });
  it('5개 정답·5개 오답 = 0.50 → 유지', () => {
    const { st, last } = feed([...rep('correct', 5), ...rep('wrong', 5)]);
    expect(last.avg).toBe(0.5);
    expect(last.decided).toBe('keep');
    expect(st.vocab.measured).toBe('A2');
  });
  it('4개 정답·6개 오답 = 0.40 → 하락', () => {
    const { st, last } = feed([...rep('correct', 4), ...rep('wrong', 6)]);
    expect(last.avg).toBe(0.4);
    expect(st.vocab.measured).toBe('A1');
  });
  it('한 번에 최대 5문항, 평가 이력에서 본 문항은 다시 쓰지 않는다', () => {
    let st = measured('A2');
    const p1 = planCheckup(st, 'vocab', bank, seededRng(1));
    expect(p1.items).toHaveLength(5);
    for (const it of p1.items) st = recordCheck(st, 'vocab', it, 'correct', AT).state;
    const p2 = planCheckup(st, 'vocab', bank, seededRng(1));
    expect(p2.items.some((i) => p1.items.includes(i))).toBe(false);
  });
  it('같은 문항 재시도, 건너뜀, 미검수·다른 난도 문항은 집계하지 않는다', () => {
    const item = bank.items.find((i) => i.domain === 'vocab' && i.level === 'A2')!;
    let st = recordCheck(measured('A2'), 'vocab', item, 'wrong', AT).state;
    for (let i = 0; i < 10; i++) st = recordCheck(st, 'vocab', item, 'correct', AT).state; // 오답 후 재시도 10회
    expect(st.vocab.batch).toHaveLength(1);
    expect(st.vocab.batch[0].score).toBe(0);
    const other = bank.items.filter((i) => i.domain === 'vocab' && i.level === 'A2')[1];
    st = recordCheck(st, 'vocab', other, 'skipped', AT).state;
    expect(st.vocab.batch).toHaveLength(1);
    const draft: BankItem = { ...other, id: 'ai-guess', review: 'draft' };
    const b1 = bank.items.find((i) => i.domain === 'vocab' && i.level === 'B1')!;
    for (let i = 0; i < 10; i++) st = recordCheck(st, 'vocab', { ...draft, id: `ai-${i}` }, 'correct', AT).state; // AI가 난도를 추측한 문제 10개
    st = recordCheck(st, 'vocab', b1, 'correct', AT).state;
    expect(st.vocab.batch).toHaveLength(1);
    expect(st.vocab.measured).toBe('A2');
  });
  it('문항이 떨어지면 점검을 비활성화하고 이유를 알린다', () => {
    const tiny = new Bank(fakeBank(1));
    let st = measured('A2');
    st = recordCheck(st, 'vocab', tiny.items.find((i) => i.domain === 'vocab' && i.level === 'A2')!, 'correct', AT).state;
    const plan = planCheckup(st, 'vocab', tiny, seededRng(1));
    expect(plan.items).toHaveLength(0);
    expect(plan.disabled).toBeTruthy();
  });
  it('A2로 고정한 상태에서 추천이 B1으로 바뀌어도 실제 난도는 A2, 해제하면 B1', () => {
    const pinned = pinLevel(measured('A2'), 'vocab', 'A2', AT);
    const { st } = feed([...rep('correct', 10)], pinned);
    expect(st.vocab.measured).toBe('B1');
    expect(effectiveLevel(st.vocab)).toBe('A2');
    expect(effectiveLevel(pinLevel(st, 'vocab', undefined, AT).vocab)).toBe('B1');
  });
  it('직접 선택은 측정 이력을 바꾸지 않고, 다른 영역 등급도 건드리지 않는다', () => {
    const st = pinLevel(measured('B1'), 'vocab', 'A1', AT);
    expect(st.vocab.measured).toBe('B1');
    expect(st.reading).toEqual(emptyLevelState().reading);
  });
  it('재진단 완료 시 그 영역의 미완료 점검 묶음만 초기화한다', () => {
    let st = feed(rep('correct', 4)).st;
    st = pinLevel(st, 'vocab', 'A1', AT);
    const after = applyDiagnostic(st, run(bank, () => true), AT);
    expect(after.vocab.batch).toEqual([]);
    expect(after.vocab.manual).toBe('A1');
  });
});

describe('오늘의 세 장: 난도 배분', () => {
  it('A2라면 A1 4 · A2 10 · B1 5 · B2 1, 경계 밖의 몫은 가까운 단계로 합친다', () => {
    expect(targetDistribution('A2')).toEqual({ A1: 4, A2: 10, B1: 5, B2: 1, C1: 0, C2: 0 });
    expect(targetDistribution('A1')).toMatchObject({ A1: 14, A2: 5, B1: 1 });
    expect(targetDistribution('C2')).toMatchObject({ C1: 4, C2: 16 });
  });
  it('초반에는 현재 난도부터, 이후에는 부족한 구간을 우선한다', () => {
    const c = (estLevel?: Cefr) => ({ estLevel });
    expect(rankByDistribution([c('B1'), c('A2'), c('A1')], [], 'A2')[0].estLevel).toBe('A2');
    const recent = Array<Cefr>(15).fill('A2');
    expect(rankByDistribution([c('A2'), c('B1')], recent, 'A2')[0].estLevel).toBe('B1');
    expect(rankByDistribution([c('C2'), c('A1')], recent, 'A2')[0].estLevel).toBe('A1');
  });
});

describe('공개 문항은행 형식', () => {
  it('고유 ID, 보기 네 개, 정답 ID 하나, 해설, 검수 상태', () => {
    const ids = new Set<string>();
    for (const it of PUBLIC_BANK) {
      expect(ids.has(it.id)).toBe(false);
      ids.add(it.id);
      expect(DOMAINS).toContain(it.domain);
      expect(LEVELS).toContain(it.level);
      expect(it.options).toHaveLength(4);
      expect(new Set(it.options.map((o) => o.text)).size).toBe(4);
      expect(it.options.filter((o) => o.id === it.answer)).toHaveLength(1);
      expect(it.q && it.prompt && it.explain).toBeTruthy();
    }
    expect(PUBLIC_BANK.length).toBe(288);
    expect(PUBLIC_BANK.some((i) => i.id.includes('fake'))).toBe(false);
  });
});
