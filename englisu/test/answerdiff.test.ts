import { describe, expect, it } from 'vitest';
import { diffAnswer } from '../src/core/answerDiff';

const show = (input: string, target: string) => {
  const d = diffAnswer(input, target);
  return d ? [d.tokens.map((x) => (x.kind === 'ok' ? x.text : x.kind === 'miss' ? '＋' : x.kind === 'extra' ? `~${x.text}~` : x.kind === 'swap' ? '↔' : `*${x.text}*`)).join(' '), d.line] : undefined;
};

describe('오답 비교 줄', () => {
  const T = 'with one eye open';
  it('빠진 자리는 ＋ 로, 무엇이 빠졌는지는 드러내지 않는다', () => {
    expect(show('one eye open', T)).toEqual(['＋ one eye open', '맨 앞에 한 단어가 빠졌어요.']);
    expect(show('with one eye', T)).toEqual(['with one eye ＋', '맨 뒤에 한 단어가 빠졌어요.']);
    expect(show('with open', T)).toEqual(['with ＋ ＋ open', '두 번째 자리에 두 단어가 빠졌어요.']);
    expect(JSON.stringify(diffAnswer('one eye open', T))).not.toMatch(/with/);
  });
  it('빠진 것과 필요 없는 단어를 한 줄에 함께 보여 준다', () => {
    expect(show('one eye on open', T)).toEqual(['＋ one eye ~on~ open', '맨 앞에 한 단어가 빠졌어요. on은 빼고 다시 써 볼까요?']);
    expect(show('with one eye wide open', T)).toEqual(['with one eye ~wide~ open', 'wide는 빼고 다시 써 볼까요?']);
  });
  it('순서가 바뀐 두 단어', () => {
    expect(show('with one open eye', T)).toEqual(['with one ↔ open eye', '마지막 두 단어의 순서를 바꿔 볼까요?']);
    expect(show('one with eye open', T)).toEqual(['↔ one with eye open', '처음 두 단어의 순서를 바꿔 볼까요?']);
    expect(show('open eye one with', T)).toEqual(['', '단어의 순서를 다시 살펴볼까요?']);
  });
  it('철자가 가까운 단어는 철자를 보라고 하고, 전혀 다른 단어는 바꾸라고만 한다', () => {
    expect(show('with one eye opne', T)).toEqual(['with one eye *opne*', '마지막 단어의 철자를 살펴볼까요?']);
    expect(show('with one ear open', T)).toEqual(['with one ~ear~ open', 'ear은 다른 단어로 바꿔 볼까요?']);
  });
  it('반복되는 단어가 있어 위치가 모호하면 단정하지 않는다', () => {
    expect(show('day day', 'day by day')).toEqual(['', '한 단어가 더 필요해요. 어디에 들어갈지 살펴볼까요?']);
    expect(show('the the door', 'by the door')).toEqual(['', '단어를 다시 살펴볼까요?']);
  });
  it('말할 것이 없으면 아무것도 돌려주지 않는다: 한 단어 답, 겹치는 것이 없는 답, 정답', () => {
    expect(diffAnswer('opne', 'open')).toBeUndefined();
    expect(diffAnswer('something else entirely', T)).toBeUndefined();
    expect(diffAnswer('With one eye open.', T)).toBeUndefined();
    expect(diffAnswer('', T)).toBeUndefined();
  });
});
