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
