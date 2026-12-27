import { describe, expect, it } from 'vitest';
import { cardStats, cleanSpec, defaultSpec, heroStat, STATS_MAX, toggleStat, withTheme, CARD_LINES } from '../src/core/shareCard';
import { emptyData } from '../src/core/store';
import type { AppData, ReviewLog } from '../src/core/types';
import { wrap2 } from '../src/ui/cardRender';

const log = (cardId: string, date: string, first: ReviewLog['first'] = 'correct'): ReviewLog => ({ cardId, at: date + 'T10:00:00Z', date, mode: 'recall', first, hint: false, stage: 1, fresh: false });
const fresh = (): AppData => {
  const d = emptyData();
  d.acorns.migrated = true;
  return d;
};
const stat = (d: AppData, today: string) => Object.fromEntries(cardStats(d, today).map((s) => [s.id, s.value]));

describe('자랑 카드: 숫자 계산', () => {
  it('서로 다른 카드 두 장을 풀고, 하나를 한 번 복습하고, 한 번 건너뛰면 누적 풀이 3회 · 풀어 본 카드 2장', () => {
    const d = fresh();
    d.reviews.push(log('a', '2026-06-09'), log('b', '2026-06-09', 'wrong'), log('a', '2026-06-10'), log('c', '2026-06-10', 'skipped'));
    const s = stat(d, '2026-06-10');
    expect(s.solves).toBe(3);
    expect(s.cards).toBe(2);
  });
  it('연속 학습은 홈과 같은 기준이다: 오늘 기록이 없으면 어제부터 세고, 실제로 한 장이라도 푼 날만 든다(건너뛰기만 한 날은 끊긴다)', () => {
    const d = fresh();
    d.reviews.push(log('a', '2026-06-07'), log('a', '2026-06-08', 'skipped'), log('a', '2026-06-09'));
    expect(stat(d, '2026-06-10').streak).toBe(1);
    expect(stat(d, '2026-06-09').streak).toBe(1);
    expect(stat(d, '2026-06-12').streak).toBe(0);
    d.reviews.push(log('b', '2026-06-08'));
    expect(stat(d, '2026-06-10').streak).toBe(3);
  });
  it('획득 배지는 업적과 겨울 기념장의 합집합이다(같은 기념장을 여러 해 받아도 하나)', () => {
    const d = fresh();
    d.book = { got: { R01: '2026-06-01', L01: '2026-06-02' }, n: { shop: 0, opens: {}, rpOpens: 0 } };
    d.acorns.bonuses.push('winter-2025:W01', 'winter-2026:W01');
    expect(stat(d, '2026-06-10').badges).toBe(3);
  });
  it('기록이 하나도 없어도 만들 수 있다(모두 0)', () => {
    const d = fresh();
    expect(Object.values(stat(d, '2026-06-10'))).toEqual([0, 0, 0, 0, 0]);
    expect(defaultSpec(d)).toMatchObject({ theme: 'strawberry', ratio: 'square', stats: ['streak', 'solves'], titleId: undefined, mascot: 'strawberry', line: 'first' });
  });
});

describe('자랑 카드: 구성', () => {
  const withTitle = () => {
    const d = fresh();
    d.book = { got: { R01: '2026-06-01' }, n: { shop: 0, opens: {}, rpOpens: 0 }, title: 'R01' };
    d.reviews.push(log('a', '2026-06-10'));
    return d;
  };
  it('처음에는 수첩의 대표 칭호를 가져오고, 카드에서 바꿔도 수첩은 그대로다', () => {
    const d = withTitle();
    const spec = defaultSpec(d);
    expect(spec).toMatchObject({ titleId: 'R01', badge: true, line: 'step' });
    const hidden = cleanSpec(d, { ...spec, titleId: undefined });
    expect(hidden.titleId).toBeUndefined();
    expect(d.book!.title).toBe('R01');
  });
  it('갖지 못한 칭호, 알 수 없는 기록·문구·테마는 걸러진다', () => {
    const d = withTitle();
    const bad = cleanSpec(d, { theme: 'x' as never, ratio: 'y' as never, stats: ['streak', 'streak', 'zzz' as never], titleId: 'L09', badge: true, mascot: 'q' as never, mascotAuto: true, line: 'nope' });
    expect(bad).toMatchObject({ theme: 'strawberry', ratio: 'square', stats: ['streak'], titleId: undefined, mascot: 'none', line: undefined });
    expect(cleanSpec(d, { ...defaultSpec(d), stats: [] }).stats).toEqual(['streak']);
  });
  it('기록은 하나에서 네 개까지, 대표로 올리면 맨 앞으로 간다', () => {
    let s = defaultSpec(withTitle());
    s = toggleStat(s, 'cards');
    s = toggleStat(s, 'words');
    expect(s.stats).toHaveLength(STATS_MAX);
    expect(toggleStat(s, 'badges').stats).toHaveLength(STATS_MAX);
    s = heroStat(s, 'words');
    expect(s.stats).toEqual(['words', 'streak', 'solves', 'cards']);
    expect(toggleStat({ ...s, stats: ['streak'] }, 'streak').stats).toEqual(['streak']);
  });
  it('테마를 바꾸면 잉수가 따라가지만, 직접 고른 뒤에는 그대로 둔다', () => {
    const s = defaultSpec(withTitle());
    expect(withTheme(s, 'cream').mascot).toBe('reading');
    expect(withTheme({ ...s, mascot: 'none', mascotAuto: false }, 'cream').mascot).toBe('none');
  });
  it('한마디는 미리 써 둔 문구뿐이다', () => {
    expect(Object.keys(CARD_LINES)).toEqual(['step', 'acorn', 'together', 'first']);
  });
});

describe('자랑 카드: 긴 칭호는 두 줄까지', () => {
  const m = (s: string) => s.length * 10;
  it('짧으면 한 줄, 길면 띄어쓰기에서 끊고, 띄어쓰기가 없으면 글자에서 끊는다', () => {
    expect(wrap2(m, '짧은 칭호', 100)).toEqual(['짧은 칭호']);
    expect(wrap2(m, '영어 공부하러 왔는데요 정말로', 100)).toEqual(['영어 공부하러', '왔는데요 정말로']);
    const cut = wrap2(m, '띄어쓰기없는아주긴칭호입니다', 100);
    expect(cut).toHaveLength(2);
    expect(cut.join('')).toBe('띄어쓰기없는아주긴칭호입니다');
  });
});
