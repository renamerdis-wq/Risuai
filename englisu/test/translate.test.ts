import { describe, expect, it } from 'vitest';
import { buildTranslateRequest, validateTranslation } from '../src/core/analysis';

describe('번역하기(AI): 요청과 응답 검사', () => {
  const en = 'Mina stared at the sign for a moment.';
  it('그 문장 하나만 보낸다', () => {
    const m = buildTranslateRequest(en);
    expect(m).toHaveLength(2);
    expect(JSON.parse(m[1].content)).toEqual({ en });
    expect(m.map((x) => x.content).join(' ')).not.toMatch(/card|level|history|character/i);
  });
  it('한국어 한 줄을 받는다. 따옴표·머리말·코드 울타리·JSON 껍데기는 떼어 낸다', () => {
    expect(validateTranslation('미나는 잠시 간판을 바라보았다.', en)).toBe('미나는 잠시 간판을 바라보았다.');
    expect(validateTranslation('"미나는 잠시 간판을 바라보았다."', en)).toBe('미나는 잠시 간판을 바라보았다.');
    expect(validateTranslation('번역: 미나는 잠시 간판을 바라보았다.', en)).toBe('미나는 잠시 간판을 바라보았다.');
    expect(validateTranslation('```\n미나는 잠시 간판을 바라보았다.\n```', en)).toBe('미나는 잠시 간판을 바라보았다.');
    expect(validateTranslation('{"ko":"미나는 잠시 간판을 바라보았다."}', en)).toBe('미나는 잠시 간판을 바라보았다.');
    expect(validateTranslation('미나는 잠시\n간판을 바라보았다.', en)).toBe('미나는 잠시 간판을 바라보았다.');
  });
  it('번역으로 보이지 않으면 버린다: 빈 답, 영어뿐인 답, 지나치게 긴 답', () => {
    expect(() => validateTranslation('', en)).toThrow();
    expect(() => validateTranslation('Sure, here is the translation you asked for.', en)).toThrow();
    expect(() => validateTranslation('Mina는 the sign을 for a moment 바라보았다 stared at', en)).toThrow();
    expect(() => validateTranslation('가'.repeat(400), en)).toThrow();
  });
  it('이름 같은 영어 낱말이 조금 섞인 번역은 받는다', () => {
    expect(validateTranslation('Mina는 잠시 간판을 바라보았다.', en)).toBe('Mina는 잠시 간판을 바라보았다.');
  });
  it('추론이나 설명을 길게 덧붙인 답에서도 번역만 골라낸다', () => {
    const ko = '미나는 잠시 간판을 바라보았다.';
    const long = 'Let me think about this sentence. The subject is Mina and the verb is stared. '.repeat(12);
    // 생각 꼬리표 + JSON
    expect(validateTranslation(`<Thoughts>${long}</Thoughts>\n{"ko":"${ko}"}`, en)).toBe(ko);
    expect(validateTranslation(`<think>\n${long}\n</think>\n\n${ko}`, en)).toBe(ko);
    // 긴 영어 추론 뒤에 마지막 줄로 온 번역
    expect(validateTranslation(`${long}\n\n1. stared at = 빤히 바라보다\n2. for a moment = 잠시\n\n${ko}`, en)).toBe(ko);
    // "번역:" 으로 표시한 줄이 있으면 그 줄
    expect(validateTranslation(`${long}\n**번역:** ${ko}\n\n참고: 간판은 sign 의 번역이에요.`, en)).toBe(ko);
    expect(validateTranslation(`Translation: "${ko}"`, en)).toBe(ko);
    // 글 중간에 JSON 이 있어도
    expect(validateTranslation(`Here is the result:\n\`\`\`json\n{"ko": "${ko}"}\n\`\`\`\nHope this helps!`, en)).toBe(ko);
  });
  it('요청은 JSON 한 줄로 답해 달라고 한다', () => {
    expect(buildTranslateRequest(en)[0].content).toContain('{"ko":"');
  });
});

