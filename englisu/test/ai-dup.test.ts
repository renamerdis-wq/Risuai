/** (2.6.2) AI 추천의 중복 판정: 새 응답과 저장된 결과가 같은 기준(기본형 + 뜻)을 쓴다. 활용형은 사전에 적힌 목록으로 기본형을 찾는다 */
import { describe, expect, it } from 'vitest';
import { validateResponse, type ValidateStats } from '../src/core/analysis';
import { lemmaOfForm } from '../src/core/lexiconData';

const run = (en: string, quote: string, meaningKo: string, known: { answer: string; meaningKo: string }[]) => {
  const stats: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
  const out = validateResponse('recommend', JSON.stringify([{ sentenceId: 's1', quote, meaningKo }]), [{ n: 's1', en }], { known, lemmaOf: lemmaOfForm, stats });
  return { n: out.length, known: stats.known };
};

describe('활용형 → 기본형(사전에 적힌 목록만)', () => {
  it('표현 사전의 활용형 목록으로 기본형을 찾는다(어미를 잘라 짐작하지 않는다)', () => {
    expect(['gave', 'given', 'giving', 'gives'].map(lemmaOfForm)).toEqual(['give', 'give', 'give', 'give']);
    expect(lemmaOfForm('backed')).toBe('back');
    // 목록에 없는 말은 그대로 둔다
    expect(lemmaOfForm('zyxed')).toBe('zyxed');
    // 서로 다른 낱말을 모아 둔 목록(his · her · my …)은 기본형으로 쓰지 않는다
    expect(lemmaOfForm('her')).not.toBe('his');
    expect(lemmaOfForm('down')).toBe('down');
  });
});

describe('이미 담은 표현과의 대조', () => {
  const have = [{ answer: 'give up', meaningKo: '포기하다' }, { answer: 'back down', meaningKo: '물러서다' }];
  it('같은 뜻이면 활용형이 달라도 뺀다', () => {
    expect(run('Zyla backed down.', 'backed down', '물러서다', have)).toEqual({ n: 0, known: 1 });
    expect(run('He gave up at last.', 'gave up', '포기하다', have)).toEqual({ n: 0, known: 1 });
    expect(run('Zyla might back down.', 'back down', '물러서다', have)).toEqual({ n: 0, known: 1 });
  });
  it('철자가 같아도 뜻이 다르면 남긴다(다른 뜻의 give up)', () => {
    expect(run('He will give up his seat.', 'give up', '양보하다', have)).toEqual({ n: 1, known: 0 });
    expect(run('He gave up his seat.', 'gave up', '자리를 양보하다', have)).toEqual({ n: 1, known: 0 });
  });
  it('담은 것이 없으면 모두 남는다', () => {
    expect(run('Zyla backed down.', 'backed down', '물러서다', [])).toEqual({ n: 1, known: 0 });
  });
});

describe('(2.6.3) 한 문장에 여러 표현이 온 응답: 처음 보인 것과 다시 열었을 때가 같다', () => {
  const en = 'He gave up and walked away.';
  const have = [{ answer: 'give up', meaningKo: '포기하다' }];
  const first = (raw: unknown[]) => validateResponse('recommend', JSON.stringify(raw), [{ n: 's1', en }], { known: have, lemmaOf: lemmaOfForm }).map((c) => c.quote);
  /** 저장해 두었다가 다시 쓰는 길: 상한 없이 남긴 것을 다시 같은 판정으로 고른다 */
  const reopened = (raw: unknown[]) => {
    const keep = validateResponse('recommend', JSON.stringify(raw), [{ n: 's1', en }], { uncapped: true });
    const stored = keep.map((c) => ({ sentenceId: c.sentenceN, quote: c.quote, meaningKo: c.meaningKo }));
    return validateResponse('recommend', JSON.stringify(stored), [{ n: 's1', en }], { known: have, lemmaOf: lemmaOfForm }).map((c) => c.quote);
  };
  const oldFirst = [{ sentenceId: 's1', quote: 'gave up', meaningKo: '포기하다' }, { sentenceId: 's1', quote: 'walked away', meaningKo: '걸어 나가다' }];
  it('이미 담은 표현이 먼저 와도 그 뒤의 새 표현이 남고, 다시 열어도 같다', () => {
    expect(first(oldFirst)).toEqual(['walked away']);
    expect(reopened(oldFirst)).toEqual(['walked away']);
  });
  it('순서를 뒤집어도, 새 표현만 와도 같다', () => {
    expect(first([...oldFirst].reverse())).toEqual(['walked away']);
    expect(reopened([...oldFirst].reverse())).toEqual(['walked away']);
    expect(reopened([oldFirst[1]])).toEqual(['walked away']);
  });
  it('새 표현이 둘이면 문장당 하나: 처음과 다시 열었을 때 같은 것이 남는다', () => {
    const two = [{ sentenceId: 's1', quote: 'walked away', meaningKo: '걸어 나가다' }, { sentenceId: 's1', quote: 'gave up', meaningKo: '자리를 내주다' }];
    expect(first(two)).toEqual(['walked away']);
    expect(reopened(two)).toEqual(first(two));
  });
});

describe('(2.6.3) 불규칙 활용형', () => {
  const PAIRS: [string, string][] = [['take', 'took'], ['take', 'taken'], ['see', 'saw'], ['find', 'found'], ['get', 'got'], ['wind', 'wound'], ['lay', 'laid'], ['buy', 'bought'], ['teach', 'taught'], ['drink', 'drank'], ['drive', 'drove'], ['go', 'went'], ['give', 'gave']];
  const same = (a: string, b: string, ka: string, kb: string) => validateResponse('recommend', JSON.stringify([{ sentenceId: 's1', quote: `${b} it`, meaningKo: kb }]), [{ n: 's1', en: `They ${b} it at last.` }], { known: [{ answer: `${a} it`, meaningKo: ka }], lemmaOf: lemmaOfForm }).length === 0;
  it('같은 뜻이면 활용형이 달라도 이미 담은 것으로 본다(검수에서 놓친 11쌍 포함)', () => {
    for (const [a, b] of PAIRS) expect(same(a, b, '같은 뜻', '같은 뜻'), `${a} – ${b}`).toBe(true);
  });
  it('뜻이 다르면 남는다(동형어: found 설립하다 · saw 톱 · wound 상처)', () => {
    for (const [a, b] of PAIRS) expect(same(a, b, '한 뜻', '다른 뜻'), `${a} – ${b}`).toBe(false);
    expect(lemmaOfForm('lay')).not.toBe('lie');
  });
});
