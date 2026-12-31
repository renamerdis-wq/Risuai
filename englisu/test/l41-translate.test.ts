/** (L41 개정) 학습용 해석: 고른 표현마다 그 뜻이 드러나는 한 문장. 대응 구절 하나를 [[ ]] 로 표시해 받는다. 이상하면 해석만 버리고 추천은 유지한다 */
import { describe, expect, it } from 'vitest';
import { buildRequest, studyKoOf, validateResponse } from '../src/core/analysis';
import { makeCardFromCandidate, studyKey, studyKoFor } from '../src/core/cards';

const S = [{ n: 's1', en: 'Where could you possibly be taking me?', ko: '저를 어디로 데려가시는 건가요?' }, { n: 's2', en: 'They gave up the search at dawn.' }];
const item = (n: string, quote: string, meaningKo: string, extra: any = {}) => ({ sentenceId: n, quote, meaningKo, ...extra });
const at = (x: { ko: string; start?: number; end?: number } | undefined) => (x && x.start !== undefined ? x.ko.slice(x.start, x.end) : null);

describe('L41 개정 · 학습용 해석', () => {
  it('끄면 요청은 예전과 글자 하나 다르지 않다. 켜면 지시문과 필드 이름이 더해진다(기존 번역이 있는 문장도 대상이다). 문장 분석에는 붙이지 않는다', () => {
    const old = buildRequest('recommend', S as any, 'B1', false);
    expect(buildRequest('recommend', S as any, 'B1', false, false, false)).toEqual(old);
    const now = buildRequest('recommend', S as any, 'B1', false, false, true);
    expect(now[1].content).toContain('"studyTranslationKo"');
    expect(now[1].content).toContain('[[');
    expect(now[1].content.length - old[1].content.length).toBeLessThan(520);
    // 보내는 문장 자료는 그대로다(기존 번역을 더 보내지 않는다)
    expect(now[1].content.split('\n').at(-1)).toBe(old[1].content.split('\n').at(-1));
    expect(buildRequest('analyze', S as any, 'B1', false, false, true)).toEqual(buildRequest('analyze', S as any, 'B1', false));
  });
  it('표식이 한 쌍이면 그 구절의 자리를 남긴다(표식은 글에서 뺀다)', () => {
    const k = studyKoOf('[[도대체]] 나를 어디로 데려가시는 걸까?', S[0].en)!;
    expect(k.ko).toBe('도대체 나를 어디로 데려가시는 걸까?');
    expect(at(k)).toBe('도대체');
    const mid = studyKoOf('그들은 새벽에 수색을 [[포기했다]].', S[1].en)!;
    expect([mid.ko, at(mid)]).toEqual(['그들은 새벽에 수색을 포기했다.', '포기했다']);
  });
  it('표식이 없거나 여럿이거나 어긋났으면 강조 없이 글만 남긴다', () => {
    for (const raw of ['도대체 나를 어디로 데려가시는 걸까?', '[[도대체]] 나를 [[어디로]] 데려가시는 걸까?', '[[도대체 나를 어디로 데려가시는 걸까?', '도대체]] 나를 어디로 데려가시는 걸까?', '[[ ]] 도대체 나를 어디로 데려가시는 걸까?']) {
      const k = studyKoOf(raw, S[0].en)!;
      expect(k.ko, raw).toBe('도대체 나를 어디로 데려가시는 걸까?');
      expect(k.start, raw).toBeUndefined();
    }
  });
  it('해석으로 볼 수 없으면 해석만 버린다: 영어 그대로 · JSON 조각 · 지나치게 긴 글 · 빈 값 · 꼬리표 · 주소', () => {
    for (const bad of ['This is not Korean at all.', '{"ko":"조각"}', '길다 '.repeat(400), '', '  ', 3, null, '해석: [[도대체]] 어디로', '<b>도대체</b> 어디로 가요', 'https://example.com 도대체 어디로']) expect(studyKoOf(bad, S[0].en), String(bad).slice(0, 16)).toBeUndefined();
  });
  it('부탁했을 때만 읽는다. 이상한 해석은 해석만 버리고 추천은 남는다. 구형 응답(필드 없음)도 통과한다', () => {
    const raw = JSON.stringify([item('s1', 'possibly', '도대체', { studyTranslationKo: '[[도대체]] 나를 어디로 데려가시는 걸까?' }), item('s2', 'gave up', '포기하다', { studyTranslationKo: 'not korean' })]);
    const on = validateResponse('recommend', raw, S as any, { study: true });
    expect(on.map((c) => [c.sentenceN, c.studyKo?.ko, at(c.studyKo)])).toEqual([['s1', '도대체 나를 어디로 데려가시는 걸까?', '도대체'], ['s2', undefined, null]]);
    expect(validateResponse('recommend', raw, S as any, {}).every((c) => c.studyKo === undefined)).toBe(true);
    expect(validateResponse('recommend', JSON.stringify([item('s2', 'gave up', '포기하다')]), S as any, { study: true })[0].studyKo).toBeUndefined();
    expect(validateResponse('recommend', '[]', S as any, { study: true })).toEqual([]);
  });
  it('카드에 따로 저장하고, 원문 · 표현 · 뜻이 그대로일 때만 쓴다(뜻을 고치면 낡은 해석을 쓰지 않는다). 문장의 기존 번역은 그대로다', () => {
    const sentence: any = { id: 'x', en: S[0].en, ko: S[0].ko, link: 'confirmed', work: 'w', savedAt: '2026-06-01T00:00:00.000Z' };
    const cand = validateResponse('recommend', JSON.stringify([item('s1', 'possibly', '도대체', { studyTranslationKo: '[[도대체]] 나를 어디로 데려가시는 걸까?' })]), S as any, { study: true })[0];
    const card = makeCardFromCandidate(sentence, cand, cand.start)!;
    expect(card.studyKo).toMatchObject({ ko: '도대체 나를 어디로 데려가시는 걸까?', start: 0, end: 3, for: studyKey(S[0].en, 'possibly', '도대체') });
    expect(sentence.ko).toBe('저를 어디로 데려가시는 건가요?');
    expect(at(studyKoFor(card, sentence))).toBe('도대체');
    expect(studyKoFor({ ...card, meaningKo: '어쩌면' }, sentence)).toBeUndefined();
    expect(studyKoFor(card, { en: 'Another sentence.' })).toBeUndefined();
    expect(studyKoFor({ ...card, studyKo: { ...card.studyKo!, start: 5, end: 99 } }, sentence)).toEqual({ ko: card.studyKo!.ko });
  });
});
