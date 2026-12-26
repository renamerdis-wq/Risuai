import { describe, expect, it } from 'vitest';
import { compareAnswers } from '../src/core/answerDiff';

const show = (m: { ch: string; off: boolean }[]) => m.map((c) => (c.off ? `[${c.ch}]` : c.ch)).join('');

describe('정답 보기: 내가 쓴 답과 정답 견주기', () => {
  it('철자 하나가 다르면 그 글자만 표시한다', () => {
    const r = compareAnswers('monent', 'moment')!;
    expect([show(r.mine), show(r.target)]).toEqual(['mo[n]ent', 'mo[m]ent']);
  });
  it('빠뜨린 글자는 정답 쪽에, 남는 글자는 내 답 쪽에 표시한다', () => {
    expect(show(compareAnswers('momnt', 'moment')!.target)).toBe('mom[e]nt');
    expect(show(compareAnswers('momnt', 'moment')!.mine)).toBe('momnt');
    // (같은 글자가 이어지면 어느 쪽을 남는 글자로 보든 같다)
    expect(['mom[e]ent', 'mome[e]nt']).toContain(show(compareAnswers('momeent', 'moment')!.mine));
  });
  it('여러 낱말도 글자 단위로 견준다. 대소문자는 가리지 않는다', () => {
    const r = compareAnswers('Picked it op', 'picked it up')!;
    expect([show(r.mine), show(r.target)]).toEqual(['Picked it [o]p', 'picked it [u]p']);
  });
  it('전혀 다른 답도 그대로 견준다', () => {
    const r = compareAnswers('time', 'moment')!;
    expect(r.mine.some((c) => c.off) && r.target.some((c) => c.off)).toBe(true);
    expect(r.mine.map((c) => c.ch).join('')).toBe('time');
    expect(r.target.map((c) => c.ch).join('')).toBe('moment');
  });
  it('같은 답 · 빈 답 · 너무 긴 답은 견주지 않는다', () => {
    expect(compareAnswers('moment', 'moment')).toBeNull();
    expect(compareAnswers(' Moment. ', 'moment')).toBeNull();
    expect(compareAnswers('', 'moment')).toBeNull();
    expect(compareAnswers('   ', 'moment')).toBeNull();
    expect(compareAnswers('a'.repeat(121), 'moment')).toBeNull();
  });
});
