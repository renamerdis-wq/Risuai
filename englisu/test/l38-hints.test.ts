/** (L38) 단계별 힌트: 첫 글자 → 앞 절반(홀수는 올림). 마지막 글자는 가리고, 새로 보여 줄 글자가 없는 단계는 건너뛴다 */
import { describe, expect, it } from 'vitest';
import { hintStages } from '../src/core/grade';

describe('L38 단계별 힌트', () => {
  it('기획서의 예: wake · hesitate · sit · up · 한 글자', () => {
    expect(hintStages('wake')).toEqual(['w___', 'wa__']);
    expect(hintStages('hesitate')).toEqual(['h_______', 'hesi____']);
    expect(hintStages('sit')).toEqual(['s__', 'si_']);
    expect(hintStages('up')).toEqual(['u_']);
    expect(hintStages('a')).toEqual([]);
  });
  it('홀수 길이는 올림, 마지막 글자는 늘 가린다', () => {
    expect(hintStages('apple')).toEqual(['a____', 'app__']);
    expect(hintStages('sit')[1].endsWith('_')).toBe(true);
    for (const w of ['wake', 'hesitate', 'sit', 'up', 'apple', 'strawberry']) for (const s of hintStages(w)) expect(s.endsWith('_'), w).toBe(true);
  });
  it('여러 단어: 단어마다 같은 규칙이고, 어느 단어도 새로 보여 줄 것이 없으면 그 단계는 없다', () => {
    expect(hintStages('give up')).toEqual(['g___  u_', 'gi__  u_']);
    expect(hintStages('pay for')).toEqual(['p__  f__', 'pa_  fo_']);
    expect(hintStages('go on')).toEqual(['g_  o_']);
    expect(hintStages('I am')).toEqual(['_  a_']);
  });
});
