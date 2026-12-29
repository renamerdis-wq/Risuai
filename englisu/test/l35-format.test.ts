/**
 * (L35 2순위 · 회귀 확인만) 추천 전용 6개 키 · 4개 키 형식이 지금의 검증기를 통과하는지, 통과했을 때 무엇이 빠지는지 본다.
 * 기본 지시문은 바꾸지 않았다(기본값 변경은 따로 판단한다). 실제 모델 호출 없음: 합성한 답만 쓴다.
 */
import { describe, expect, it } from 'vitest';
import { validateResponse } from '../src/core/analysis';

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
  it('빈 배열과 전부 무효인 배열이 지금은 구별되지 않는다(둘 다 0개): 문구 구분은 형식 변경과 함께 할 일', () => {
    expect(validateResponse('recommend', '[]', S, { knownQuotes: [] })).toEqual([]);
    expect(validateResponse('recommend', JSON.stringify([{ sentenceId: 's1', quote: 'not in the text', meaningKo: '없음' }]), S, { knownQuotes: [] })).toEqual([]);
  });
});
