/** (L41) 추천과 함께 받는 문장 번역: 부탁한 문장만, 번역으로 볼 수 있을 때만. 이상하면 번역만 버리고 추천은 유지한다 */
import { describe, expect, it } from 'vitest';
import { buildRequest, sentenceKoOf, validateResponse } from '../src/core/analysis';

const S = [{ n: 's1', en: 'He turned off the light before she could answer.' }, { n: 's2', en: 'They gave up the search at dawn.', ko: '그들은 새벽에 수색을 포기했다.' }, { n: 's3', en: 'She took a walk along the river.' }];
const item = (n: string, quote: string, meaningKo: string, extra: any = {}) => ({ sentenceId: n, quote, meaningKo, ...extra });

describe('L41 추천과 함께 번역', () => {
  it('부탁할 문장이 없으면 요청은 예전과 글자 하나 다르지 않다. 있으면 그 번호와 지시문이 더해진다', () => {
    const old = buildRequest('recommend', S as any, 'B1', false);
    expect(buildRequest('recommend', S as any, 'B1', false, false, [])).toEqual(old);
    const now = buildRequest('recommend', S as any, 'B1', false, false, ['s1', 's3']);
    const body = now[1].content;
    expect(JSON.parse(body.slice(body.lastIndexOf('\n') + 1)).translate).toEqual(['s1', 's3']);
    expect(body).toContain('"sentenceKo"');
    expect(body.length - old[1].content.length).toBeLessThan(420);
    // 요청에 없는 번호는 넣지 않고, 문장 분석(analyze)에는 붙이지 않는다
    expect(JSON.parse(buildRequest('recommend', S as any, 'B1', false, false, ['s9']).at(-1)!.content.split('\n').at(-1)!).translate).toBeUndefined();
    expect(buildRequest('analyze', S as any, 'B1', false, false, ['s1'])).toEqual(buildRequest('analyze', S as any, 'B1', false));
  });
  it('부탁한 문장의 번역만 받는다. 부탁하지 않은 문장(기존 번역이 있는 s2)의 것은 버린다', () => {
    const raw = JSON.stringify([item('s1', 'turned off', '끄다', { sentenceKo: '그는 그녀가 대답하기도 전에 불을 껐다.' }), item('s2', 'gave up', '포기하다', { sentenceKo: '부탁하지 않은 번역.' })]);
    const out = validateResponse('recommend', raw, S as any, { translate: new Set(['s1', 's3']) });
    expect(out.map((c) => [c.sentenceN, c.sentenceKo])).toEqual([['s1', '그는 그녀가 대답하기도 전에 불을 껐다.'], ['s2', undefined]]);
  });
  it('부탁하지 않았으면(번역 끄기 · 구형 요청) 번역 필드는 읽지 않는다', () => {
    const raw = JSON.stringify([item('s1', 'turned off', '끄다', { sentenceKo: '그는 불을 껐다.' })]);
    expect(validateResponse('recommend', raw, S as any, {})[0].sentenceKo).toBeUndefined();
  });
  it('이상한 번역은 그 번역만 버리고 추천은 남긴다', () => {
    for (const bad of ['This is not Korean at all.', '{"ko":"조각"}', '길다 '.repeat(400), '', 3, null, '번역: 그는 불을 껐다.', '<b>그는 불을 껐다</b>', 'https://example.com 그는 불을 껐다']) {
      const out = validateResponse('recommend', JSON.stringify([item('s1', 'turned off', '끄다', { sentenceKo: bad })]), S as any, { translate: new Set(['s1']) });
      expect(out.length, String(bad).slice(0, 20)).toBe(1);
      expect(out[0].sentenceKo, String(bad).slice(0, 20)).toBeUndefined();
    }
  });
  it('번역 다듬기: 앞뒤 공백 · 줄바꿈 · 따옴표를 떼고 한 줄로', () => {
    expect(sentenceKoOf('  "그는 불을\n껐다."  ', 'He turned off the light.')).toBe('그는 불을 껐다.');
    expect(sentenceKoOf('Alex는 불을 껐다.', 'Alex turned off the light.')).toBe('Alex는 불을 껐다.');
  });
  it('추천이 0개면 번역도 없다. 번역이 빠진 구형 응답도 그대로 통과한다', () => {
    expect(validateResponse('recommend', '[]', S as any, { translate: new Set(['s1']) })).toEqual([]);
    const out = validateResponse('recommend', JSON.stringify([item('s3', 'took a walk', '산책하다')]), S as any, { translate: new Set(['s3']) });
    expect(out.length).toBe(1);
    expect(out[0].sentenceKo).toBeUndefined();
  });
});
