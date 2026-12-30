/**
 * (L35 2순위 · 회귀 확인만) 추천 전용 6개 키 · 4개 키 형식이 지금의 검증기를 통과하는지, 통과했을 때 무엇이 빠지는지 본다.
 * 기본 지시문은 바꾸지 않았다(기본값 변경은 따로 판단한다). 실제 모델 호출 없음: 합성한 답만 쓴다.
 */
import { describe, expect, it } from 'vitest';
import { sameLearned, unusableQuote, validateResponse, type ValidateStats } from '../src/core/analysis';

const S = [{ n: 's1', en: 'She held back a smile.' }, { n: 's2', en: 'He let out a sigh and looked around.' }, { n: 's3', en: 'They ran out of time.' }];
const six = [{ sentenceId: 's1', quote: 'held back', meaningKo: '(웃음 등을) 참다', usageKo: '감정이 드러나지 않도록 억누를 때 써요.', level: 'B2', hintKo: '웃음을 밖으로 드러내지 않았어요.' }];
const full = [{ ...six[0], reasonKo: '자주 쓰는 표현이에요.', register: 'neutral', choiceTarget: 'held back', distractors: ['held up', 'held on'], alternatives: ['kept back'], example: { en: 'He held back his tears.', ko: '그는 눈물을 참았다.' }, noteKo: 'hold back + 감정' }];

describe('L35 추천 형식 회귀', () => {
  it('6개 키 형식: 검증을 통과하고 뜻 · 용법 · 수준 · 힌트가 남는다', () => {
    const [c] = validateResponse('recommend', JSON.stringify(six), S, { knownQuotes: [] });
    expect(c).toMatchObject({ sentenceN: 's1', quote: 'held back', meaningKo: '(웃음 등을) 참다', usageKo: '감정이 드러나지 않도록 억누를 때 써요.', estLevel: 'B2', hintKo: '웃음을 밖으로 드러내지 않았어요.' });
  });
  it('6개 키 형식에서 빠지는 것: 보기형 문제(choice) · 예문 · 해설. 기존 형식에는 있다', () => {
    const [lean] = validateResponse('recommend', JSON.stringify(six), S, { knownQuotes: [] });
    const [rich] = validateResponse('recommend', JSON.stringify(full), S, { knownQuotes: [] });
    expect(lean.choice).toBeUndefined();
    expect(rich.choice).toBeTruthy();
    // 예문 · 해설(noteKo)도 간소 형식에는 없다
    expect([lean.example, lean.noteKo]).toEqual([undefined, undefined]);
    expect(rich.noteKo).toBeTruthy();
  });
  it('4개 키(절약) 형식도 통과한다: 수준과 힌트가 없다', () => {
    const four = [{ sentenceId: 's1', quote: 'held back', meaningKo: '(웃음 등을) 참다', usageKo: '감정을 억누를 때 써요.' }];
    const [c] = validateResponse('recommend', JSON.stringify(four), S, { knownQuotes: [] });
    expect(c.quote).toBe('held back');
    expect(c.estLevel).toBeUndefined();
    expect(c.hintKo || '').toBe('');
  });
  it('빈 배열과 전부 무효인 배열을 가를 수 있다(L35 후속): 둘 다 후보는 0개지만 검증 수가 다르다', () => {
    const a: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
    expect(validateResponse('recommend', '[]', S, { stats: a })).toEqual([]);
    expect(a).toEqual({ raw: 0, invalid: 0, known: 0, over: 0 });
    const b: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
    expect(validateResponse('recommend', JSON.stringify([{ sentenceId: 's1', quote: 'not in the text', meaningKo: '없음' }, { sentenceId: 9, quote: 'held back', meaningKo: '참다' }]), S, { stats: b })).toEqual([]);
    expect(b).toEqual({ raw: 2, invalid: 2, known: 0, over: 0 });
  });
});

describe('L35 후속: 쓸 수 없는 인용과 뜻 단위 중복', () => {
  const one = (quote: string, sid = 's1', meaningKo = '뜻') => JSON.stringify([{ sentenceId: sid, quote, meaningKo }]);
  it('단독 인칭대명사와 긴 문장 전체 인용은 후보로 쓰지 않는다', () => {
    const st: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
    expect(validateResponse('recommend', one('She'), S, { stats: st })).toEqual([]);
    expect(st.invalid).toBe(1);
    expect(validateResponse('recommend', one('She held back a smile.'), S)).toEqual([]);
    expect(validateResponse('recommend', one('He let out a sigh and looked around.', 's2'), S)).toEqual([]);
    expect(unusableQuote('She', 'She held back a smile.')).toBe(true);
    expect(unusableQuote('held back', 'She held back a smile.')).toBe(false);
  });
  it('짧은 문장 자체가 표현이면 남긴다(Give up! · Never mind.). 숙어 속 대명사는 막지 않는다', () => {
    const T = [{ n: 't1', en: 'Give up!' }, { n: 't2', en: 'Never mind.' }, { n: 't3', en: 'She made it up to him.' }];
    expect(validateResponse('recommend', one('Give up', 't1'), T).map((c) => c.quote)).toEqual(['Give up']);
    expect(validateResponse('recommend', one('Never mind', 't2'), T).length).toBe(1);
    expect(validateResponse('recommend', one('made it up to', 't3'), T).length).toBe(1);
  });
  it('이미 담은 것과는 기본형 + 뜻으로 견준다: give up 을 담았으면 같은 뜻의 gave up 은 빼고, 뜻이 다른 gave up 은 남긴다', () => {
    const T = [{ n: 'g1', en: 'She gave up before dawn.' }, { n: 'g2', en: 'He gave up his seat.' }];
    const lemmaOf = (w: string) => ({ gave: 'give', given: 'give', gives: 'give' })[w] || w;
    const known = [{ answer: 'give up', meaningKo: '포기하다' }];
    const st: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
    expect(validateResponse('recommend', one('gave up', 'g1', '포기하다, 그만두다'), T, { known, lemmaOf, stats: st })).toEqual([]);
    expect(st).toMatchObject({ raw: 1, known: 1, invalid: 0 });
    expect(validateResponse('recommend', one('gave up', 'g2', '(자리를) 양보하다'), T, { known, lemmaOf }).map((c) => c.quote)).toEqual(['gave up']);
    expect(sameLearned('gave up', '포기하다', known[0], lemmaOf)).toBe(true);
    expect(sameLearned('gave up', '내주다', known[0], lemmaOf)).toBe(false);
    expect(sameLearned('give in', '포기하다', known[0], lemmaOf)).toBe(false);
    // 기본형 사전이 없으면 활용형이 다른 것은 같은 것으로 보지 않는다(막지 않는다)
    expect(sameLearned('gave up', '포기하다', known[0])).toBe(false);
  });
  it('문장 분석(analyze)에는 새 거르기를 적용하지 않는다(기존 계약 그대로)', () => {
    const out = validateResponse('analyze', JSON.stringify([{ sentenceId: 's1', candidates: [{ quote: 'She', meaningKo: '그녀' }] }]), S);
    expect(out.map((c) => c.quote)).toEqual(['She']);
  });
});
