import { describe, expect, it } from 'vitest';
import { blankLevels } from '../src/core/blank';
import { splitOf } from '../src/core/splitExpr';
import { matchSentence } from '../src/core/lexicon';
import { rpIndex } from '../src/core/lexiconData';

const span = (en: string, phrase: string, nth = 0) => {
  let i = -1;
  for (let k = 0; k <= nth; k++) i = en.indexOf(phrase, i + 1);
  return [i, i + phrase.length] as const;
};
const cut = (en: string, r: { start: number; end: number }) => en.slice(r.start, r.end);
const split = (en: string, phrase: string, id: string | null = 'en.set_down', nth = 0) => splitOf(id ?? undefined, en, ...span(en, phrase, nth));

describe('L21 · 표현의 핵심과 사이에 들어간 목적어', () => {
  it('사전의 네 가지 모양: 갈라진 것만 핵심 둘과 목적어로 나눈다', () => {
    const a = split('She set it down on the desk.', 'set it down')!;
    expect([a.cores.map((c) => cut('She set it down on the desk.', c)), a.objectText]).toEqual([['set', 'down'], 'it']);
    // 붙어 있으면 나누지 않는다(the bag 은 표현 밖이다)
    expect(split('He set down the bag.', 'set down')).toBeUndefined();
    const c = split('He set the bag down on the mat.', 'set the bag down')!;
    expect([c.cores.map((x) => cut('He set the bag down on the mat.', x)), c.objectText, c.label, c.shape]).toEqual([['set', 'down'], 'the bag', 'set … down', 'set + 목적어 + down']);
    const d = split('He set the heavy bag down.', 'set the heavy bag down')!;
    expect(d.objectText).toBe('the heavy bag');
  });
  it('사전이 실제로 잡은 자리와 같다(패턴의 목록으로 잡힌 명사구도)', () => {
    for (const en of ['He set the bag down on the mat.', 'She sets the heavy box down.', 'Mina was setting it down.']) {
      const m = matchSentence(en, rpIndex()).find((x) => x.exprId === 'en.set_down')!;
      const s = splitOf(m.exprId, en, m.start, m.end)!;
      expect(s.cores.length, en).toBe(2);
      expect(cut(en, s.cores[1]), en).toBe('down');
      // 사전의 첫 빈칸(mask)은 뒤 핵심이다
      expect([m.mask.start, m.mask.end], en).toEqual([s.cores[1].start, s.cores[1].end]);
    }
  });
  it('같은 표현이 두 번 나오면 그 자리의 것만 본다. 긴 목적어도 실제 범위로', () => {
    const en = 'He set the bag down, then set the old paper box down again.';
    expect(split(en, 'set the bag down')!.objectText).toBe('the bag');
    const second = splitOf('en.set_down', en, en.indexOf('set the old'), en.indexOf('down again') + 4)!;
    expect(second.objectText).toBe('the old paper box');
    expect(cut(en, second.cores[0])).toBe('set');
    expect(second.cores[0].start).toBe(en.indexOf('set the old'));
  });
  it('검수하지 않은 표현 · 고정 표현 · 원문과 어긋난 범위는 나누지 않는다', () => {
    expect(splitOf('en.pick_up', 'She picked it up.', 4, 16)).toBeUndefined();
    expect(splitOf('en.take_a_deep_breath', 'He took a deep breath.', 3, 21)).toBeUndefined();
    expect(splitOf('en.set_down', 'He set the bag down.', 3, 99)).toBeUndefined();
    expect(splitOf('en.set_down', 'He set the bag aside.', 3, 20)).toBeUndefined();
    expect(splitOf('en.set_down', 'He put the bag down.', 3, 19)).toBeUndefined();
  });
  it('사전 연결이 없는 옛 카드: 같은 자리에서 그 표현이 잡힐 때만 복원한다', () => {
    const en = 'He set the bag down on the mat.';
    expect(split(en, 'set the bag down', null)!.objectText).toBe('the bag');
    // 사전이 그 자리에서 이 표현을 잡지 못하면(직접 고른 다른 범위) 복원하지 않는다
    const en2 = 'He set out the cups and sat down.';
    expect(split(en2, 'set out the cups and sat down', null)).toBeUndefined();
    expect(splitOf(undefined, en, en.indexOf('the bag'), en.indexOf('down') + 4)).toBeUndefined();
  });
  it('빈칸: 목적어가 딸려 들어가지 않는다. 먼저 down, 다음은 set. 직접 고른 빈칸은 그대로', () => {
    const en = 'He set the bag down on the mat.';
    const [start, end] = span(en, 'set the bag down');
    const card: any = { start, end, answer: 'set the bag down', exprId: 'en.set_down', short: { start: en.indexOf('down'), end: en.indexOf('down') + 4 } };
    expect(blankLevels(card, { en } as any).map((r) => cut(en, r))).toEqual(['down', 'set']);
    const long = 'He set the heavy bag down.';
    const lc: any = { start: 3, end: 25, answer: 'set the heavy bag down', exprId: 'en.set_down' };
    expect(blankLevels(lc, { en: long } as any).map((r) => cut(long, r))).toEqual(['down', 'set']);
    const own: any = { ...card, blank: { start: en.indexOf('bag'), end: en.indexOf('bag') + 3 } };
    expect(blankLevels(own, { en } as any).map((r) => cut(en, r))).toEqual(['bag']);
    // 붙어 있는 경우는 예전 그대로(표현 전체 복원까지)
    const tight = 'He set down the bag.';
    const tc: any = { start: 3, end: 11, answer: 'set down', exprId: 'en.set_down', short: { start: 7, end: 11 } };
    expect(blankLevels(tc, { en: tight } as any).map((r) => cut(tight, r))).toEqual(['down', 'set', 'set down']); // (L45) 붙어 있는 구동사는 짝말 → 동사 → 전체의 세 단계다(예전: down → set down)
  });
});
