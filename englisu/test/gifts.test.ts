import { describe, expect, it } from 'vitest';
import { ensureCare, mergeCare } from '../src/core/care';
import { buyPresent, ownsPresent, PRESENTS, toggleBed, noteCandidate, acceptOffer, nextOffer, prepareOffers, seasonOf, acceptReply, canWrite, cleanGifts, firstReplyText, giftsOf, LETTERS, memoriesOf, replyReady, writeLetter } from '../src/core/gifts';
import type { AppData } from '../src/core/types';

const T0 = Date.UTC(2026, 5, 10, 3);
const H = 3600000;
const fresh = (): AppData => ({ sentences: [], cards: [], reviews: [], settings: {} }) as unknown as AppData;

describe('선물과 추억', () => {
  it('손편지는 준비된 문구로 한 통만 보낸다', () => {
    const d = fresh();
    expect(canWrite(giftsOf(ensureCare(d, T0)))).toBe(true);
    expect(writeLetter(d, 9, T0, '2026-06-10')).toBeUndefined();
    const m = writeLetter(d, 1, T0, '2026-06-10')!;
    expect([m.from, m.kind, m.text]).toEqual(['me', 'letter', LETTERS[1]]);
    expect(writeLetter(d, 0, T0 + 5, '2026-06-10')).toBeUndefined();
    expect(giftsOf(d.care!).memories).toHaveLength(1);
  });
  it('첫 답례는 다음 방문에: 한 시간이 지났거나 학습일이 바뀌어야 준비된다', () => {
    const d = fresh();
    expect(replyReady(d.care, T0, '2026-06-10')).toBe(false);
    writeLetter(d, 0, T0, '2026-06-10');
    expect(replyReady(d.care, T0 + 10 * 60000, '2026-06-10')).toBe(false);
    expect(acceptReply(d, T0 + 10 * 60000, '2026-06-10')).toBeUndefined();
    expect(replyReady(d.care, T0 + H, '2026-06-10')).toBe(true);
    expect(replyReady(d.care, T0 + 60000, '2026-06-11')).toBe(true);
  });
  it('답례는 한 번만 받고, 그때의 호칭으로 문구를 남긴다(나중에 호칭을 바꿔도 그대로)', () => {
    const d = fresh();
    writeLetter(d, 0, T0, '2026-06-10');
    const m = acceptReply(d, T0 + H, '2026-06-10', ' 도토리 ')!;
    expect([m.id, m.from, m.item, m.title]).toEqual(['first-reply', 'ingsu', 'pebble', '하트 돌멩이']);
    expect(m.text.startsWith('도토리, 산책하다가')).toBe(true);
    expect(acceptReply(d, T0 + 2 * H, '2026-06-10', '다른이름')).toBeUndefined();
    expect(replyReady(d.care, T0 + 2 * H, '2026-06-11')).toBe(false);
    expect(giftsOf(d.care!).memories.find((x) => x.id === 'first-reply')!.text).toBe(m.text);
    expect(firstReplyText()).toMatch(/^산책하다가/);
  });
  it('추억: 최신순, 받은 선물 · 준 선물 · 편지로 나눠 본다', () => {
    const d = fresh();
    writeLetter(d, 2, T0, '2026-06-10');
    acceptReply(d, T0 + H, '2026-06-10');
    const g = giftsOf(d.care!);
    expect(memoriesOf(g).map((m) => m.id)).toEqual(['first-reply', 'first-letter']);
    expect(memoriesOf(g, 'got').map((m) => m.id)).toEqual(['first-reply']);
    expect(memoriesOf(g, 'gave').map((m) => m.id)).toEqual(['first-letter']);
    expect(memoriesOf(g, 'letter').map((m) => m.id)).toEqual(['first-letter']);
  });
  it('백업을 합쳐도 같은 선물이 두 번 생기지 않고, 받은 추억이 사라지지 않는다', () => {
    const a = fresh();
    writeLetter(a, 0, T0, '2026-06-10');
    const backup = JSON.parse(JSON.stringify(a.care));
    acceptReply(a, T0 + H, '2026-06-10');
    // 답례를 받기 전의 백업을 합친다: 받은 답례는 남고, 다시 받을 수 없다
    mergeCare(a, { ...backup, changedAt: T0 + 9 * H }, T0 + 10 * H);
    expect(giftsOf(a.care!).memories.map((m) => m.id).sort()).toEqual(['first-letter', 'first-reply']);
    expect(replyReady(a.care, T0 + 10 * H, '2026-06-11')).toBe(false);
    // 답례를 받은 뒤의 백업을 받기 전 기기에 합친다: 받은 것으로 된다
    const b = fresh();
    writeLetter(b, 0, T0, '2026-06-10');
    mergeCare(b, JSON.parse(JSON.stringify(a.care)), T0 + 10 * H);
    expect(giftsOf(b.care!).memories).toHaveLength(2);
    expect(acceptReply(b, T0 + 11 * H, '2026-06-11')).toBeUndefined();
  });
  it('불러온 값은 다듬는다: 모양이 다른 항목과 같은 ID는 버린다', () => {
    const ok = { id: 'x', at: '2026-06-10T00:00:00.000Z', day: '2026-06-10', from: 'me', kind: 'letter', item: 'letter', title: '손편지', text: '안녕' };
    const g = cleanGifts({ memories: [ok, { ...ok }, { ...ok, id: 'y', from: 'someone' }, { id: 'z' }, null], letterAt: 'soon' })!;
    expect(g.memories.map((m) => m.id)).toEqual(['x']);
    expect(g.letterAt).toBeUndefined();
    expect(cleanGifts(3)).toBeUndefined();
  });
  it('계절은 학습일로 정한다. 1~2월은 직전 12월의 겨울로 묶는다', () => {
    expect(seasonOf('2026-03-01')).toEqual({ season: 'spring', id: 'spring-2026' });
    expect(seasonOf('2026-08-31')).toEqual({ season: 'summer', id: 'summer-2026' });
    expect(seasonOf('2026-11-30')).toEqual({ season: 'autumn', id: 'autumn-2026' });
    expect(seasonOf('2026-12-24')).toEqual({ season: 'winter', id: 'winter-2026' });
    expect(seasonOf('2027-02-28')).toEqual({ season: 'winter', id: 'winter-2026' });
  });
  it('계절 선물은 그 계절에 한 번, 학습일당 하나만 준비하고, 받지 않으면 그대로 기다린다', () => {
    const d = fresh();
    expect(prepareOffers(d, T0, '2026-06-10', 1, '도토리')).toBe(true);
    const g = giftsOf(d.care!);
    expect(g.queue!.map((o) => o.id)).toEqual(['summer-2026']);
    expect(g.queue![0].text.startsWith('도토리, 귀에 대 봐.')).toBe(true);
    // 다시 들러도, 날이 바뀌어도 받기 전에는 새로 만들지 않는다
    prepareOffers(d, T0, '2026-06-10', 1);
    prepareOffers(d, T0, '2026-06-11', 1);
    expect(g.queue).toHaveLength(1);
    const m = acceptOffer(d, 'summer-2026', T0 + H, '2026-06-12')!;
    expect([m.from, m.kind, m.item, m.title, m.day]).toEqual(['ingsu', 'gift', 'shell', '복숭앗빛 조개', '2026-06-12']);
    expect(acceptOffer(d, 'summer-2026', T0 + H, '2026-06-12')).toBeUndefined();
    // 같은 여름에는 다시 주지 않고, 가을이 오면 새로 준다
    prepareOffers(d, T0, '2026-07-01', 1);
    expect(giftsOf(d.care!).queue).toEqual([]);
    prepareOffers(d, T0, '2026-09-01', 1);
    expect(giftsOf(d.care!).queue!.map((o) => o.id)).toEqual(['autumn-2026']);
  });
  it('친밀도 편지: 단계에 처음 닿을 때마다 한 통. 이미 올라 있던 사람에게는 지금 단계의 한 통만', () => {
    const a = fresh();
    prepareOffers(a, T0, '2026-06-10', 1);
    acceptOffer(a, 'summer-2026', T0, '2026-06-10');
    prepareOffers(a, T0, '2026-06-11', 2);
    prepareOffers(a, T0, '2026-06-11', 2);
    expect(giftsOf(a.care!).queue!.map((o) => o.id)).toEqual(['bond-2']);
    prepareOffers(a, T0, '2026-06-12', 4); // 두 단계를 한꺼번에 올라도 한 통씩 남는다
    expect(giftsOf(a.care!).queue!.map((o) => o.id)).toEqual(['bond-2', 'bond-3', 'bond-4']);
    const b = fresh();
    prepareOffers(b, T0, '2026-06-10', 4);
    expect(giftsOf(b.care!).queue!.map((o) => o.id)).toEqual(['bond-4', 'summer-2026']);
    // 기념 편지가 일반 선물보다 먼저 보인다
    expect(nextOffer(giftsOf(b.care!))!.id).toBe('bond-4');
    const m = acceptOffer(b, 'bond-4', T0, '2026-06-10')!;
    expect([m.kind, m.item, m.title]).toEqual(['letter', 'note', '잉수의 손편지']);
    expect(nextOffer(giftsOf(b.care!))!.id).toBe('summer-2026');
  });
  it('백업을 합치면 받은 선물은 기다리는 쪽에서 빠진다(수령이 대기보다 먼저)', () => {
    const a = fresh();
    prepareOffers(a, T0, '2026-06-10', 2);
    const waiting = JSON.parse(JSON.stringify(a.care));
    acceptOffer(a, 'bond-2', T0, '2026-06-10');
    mergeCare(a, { ...waiting, changedAt: T0 + 9 * H }, T0 + 10 * H);
    const g = giftsOf(a.care!);
    expect(g.queue!.map((o) => o.id)).toEqual(['summer-2026']);
    expect(g.memories.map((m) => m.id)).toEqual(['bond-2']);
    prepareOffers(a, T0 + 10 * H, '2026-06-11', 2);
    expect(giftsOf(a.care!).queue!.map((o) => o.id)).toEqual(['summer-2026']); // bond-2 를 다시 만들지 않는다
  });
  it('산책 보물: 바구니가 열린 수만큼 차례로, 하루에 하나, 다른 일반 선물이 기다리면 미루되 순번은 건너뛰지 않는다', () => {
    const d = fresh();
    // 첫 바구니가 열린 날: 계절 선물이 먼저라 보물은 미뤄진다
    prepareOffers(d, T0, '2026-06-10', 1, undefined, 1);
    expect(giftsOf(d.care!).queue!.map((o) => o.id)).toEqual(['summer-2026']);
    acceptOffer(d, 'summer-2026', T0, '2026-06-10');
    prepareOffers(d, T0, '2026-06-10', 1, undefined, 1); // 같은 학습일에는 일반 선물을 더 만들지 않는다
    expect(giftsOf(d.care!).queue).toEqual([]);
    prepareOffers(d, T0, '2026-06-11', 1, undefined, 1);
    expect(giftsOf(d.care!).queue!.map((o) => o.id + ':' + o.title)).toEqual(['walk-1:달빛 단추']);
    // 받지 않은 채 바구니가 더 열려도 하나만 기다리고, 받은 뒤 다음 날 이어서 나온다
    prepareOffers(d, T0, '2026-06-12', 1, undefined, 3);
    expect(giftsOf(d.care!).queue).toHaveLength(1);
    acceptOffer(d, 'walk-1', T0, '2026-06-12');
    prepareOffers(d, T0, '2026-06-13', 1, undefined, 3);
    expect(giftsOf(d.care!).queue!.map((o) => o.title)).toEqual(['꼬부랑 가지']);
    acceptOffer(d, 'walk-2', T0, '2026-06-13');
    prepareOffers(d, T0, '2026-06-14', 1, undefined, 3);
    expect(giftsOf(d.care!).queue!.map((o) => o.title)).toEqual(['파란 깃털']);
    acceptOffer(d, 'walk-3', T0, '2026-06-14');
    prepareOffers(d, T0, '2026-06-15', 1, undefined, 3); // 바구니 수만큼 다 만들었다
    expect(giftsOf(d.care!).queue).toEqual([]);
    // 여섯 번째는 다시 달빛 단추(다른 날의 추억으로 따로 남는다)
    giftsOf(d.care!).walkMade = 5;
    prepareOffers(d, T0, '2026-06-16', 1, undefined, 6);
    expect(giftsOf(d.care!).queue!.map((o) => o.id + ':' + o.title)).toEqual(['walk-6:달빛 단추']);
  });
});


it('친밀도 편지 2~6단계는 호칭 없이도 한 통씩 읽히고, 받은 문단과 당시 호칭이 보존된다', () => {
  const letters = new Set<string>();
  for (let level = 2; level <= 6; level++) {
    for (const nickname of [undefined, '  도토리  ']) {
      const a = fresh();
      prepareOffers(a, T0, '2026-06-10', level, nickname);
      const gift = nextOffer(giftsOf(a.care!))!;
      expect(gift.id).toBe('bond-' + level);
      if (!nickname) {
        expect(gift.text).not.toMatch(/^(,|도토리,|쮠)/);
        letters.add(gift.text);
      } else {
        expect(gift.text.startsWith('도토리, ')).toBe(true);
        expect(letters.has(gift.text.slice('도토리, '.length))).toBe(true);
      }
      acceptOffer(a, gift.id, T0, '2026-06-10');
      expect(cleanGifts(giftsOf(a.care!))!.memories[0].text).toBe(gift.text);
    }
  }
  expect(letters.size).toBe(5);
});

describe('가끔 오는 선물(복귀 · 차 · 들꽃)', () => {
  const ids = (d: AppData) => (giftsOf(d.care!).queue || []).map((o) => o.id);
  const clear = (d: AppData, day: string) => {
    for (const o of giftsOf(d.care!).queue || []) acceptOffer(d, o.id, T0, day);
  };
  /** 계절 선물을 먼저 받아 둔 여름의 사용자 */
  const summer = () => {
    const d = fresh();
    prepareOffers(d, T0, '2026-06-01', 1);
    clear(d, '2026-06-01');
    return d;
  };
  it('들꽃: 목표를 채운 날 후보가 되고 다음에 들를 때 준비된다. 같은 선물은 7일 간격', () => {
    const d = summer();
    noteCandidate(d, 'daisy', '2026-06-02', T0);
    prepareOffers(d, T0, '2026-06-02', 1);
    expect(ids(d)).toEqual(['daisy-2026-06-02']);
    expect(giftsOf(d.care!).queue![0].title).toBe('들꽃 한 송이');
    clear(d, '2026-06-02');
    noteCandidate(d, 'daisy', '2026-06-05', T0);
    prepareOffers(d, T0, '2026-06-05', 1);
    expect(ids(d)).toEqual([]); // 사흘 만이라 아직
    noteCandidate(d, 'daisy', '2026-06-09', T0);
    prepareOffers(d, T0, '2026-06-09', 1);
    expect(ids(d)).toEqual(['daisy-2026-06-09']);
  });
  it('후보는 다음 학습일이 끝나면 사라진다', () => {
    const d = summer();
    noteCandidate(d, 'back', '2026-06-02', T0);
    prepareOffers(d, T0, '2026-06-04', 1);
    expect(ids(d)).toEqual([]);
    expect(giftsOf(d.care!).cands!.back).toBeUndefined();
    noteCandidate(d, 'back', '2026-06-05', T0);
    prepareOffers(d, T0, '2026-06-06', 1); // 다음 날까지는 유효
    expect(ids(d)).toEqual(['pouch-2026-06-06']);
  });
  it('따뜻한 차: 저녁(18~24시)에 푼 날만 후보가 된다', () => {
    const d = summer();
    expect(noteCandidate(d, 'study', '2026-06-02', T0, 10)).toBe(false);
    expect(noteCandidate(d, 'study', '2026-06-02', T0, 18)).toBe(true);
    prepareOffers(d, T0, '2026-06-02', 1);
    expect(ids(d)).toEqual(['tea-2026-06-02']);
  });
  it('겨울 첫 학습일에는 낮에 풀어도 차 후보가 남고, 정해질 때까지 사라지지 않는다(그 겨울에 한 번)', () => {
    const d = fresh();
    prepareOffers(d, T0, '2026-12-01', 1); // 눈 결정이 먼저
    expect(noteCandidate(d, 'study', '2026-12-01', T0, 9)).toBe(true);
    clear(d, '2026-12-01');
    prepareOffers(d, T0, '2026-12-20', 1); // 한참 뒤에 들러도 남아 있다
    expect(ids(d)).toEqual(['tea-2026-12-20']);
    clear(d, '2026-12-20');
    expect(noteCandidate(d, 'study', '2027-01-10', T0, 9)).toBe(false); // 같은 겨울에는 다시 남기지 않는다
  });
  it('여러 후보가 겹치면 계절 → 복귀 → 산책 → 차 → 들꽃 순서로 하루에 하나씩', () => {
    const d = fresh();
    const order: string[] = [];
    for (let i = 1; i <= 6; i++) {
      const day = '2026-06-0' + i;
      // 후보가 사라지지 않게 날마다 다시 조건을 채운다
      noteCandidate(d, 'back', day, T0);
      noteCandidate(d, 'daisy', day, T0);
      noteCandidate(d, 'study', day, T0, 20);
      prepareOffers(d, T0, day, 1, undefined, 1);
      prepareOffers(d, T0, day, 1, undefined, 1);
      order.push(ids(d).join('+'));
      clear(d, day);
    }
    expect(order).toEqual(['summer-2026', 'pouch-2026-06-02', 'walk-1', 'tea-2026-06-04', 'daisy-2026-06-05', '']);
  });
});

describe('내가 건네는 선물', () => {
  const rich = (n: number): AppData => ({ ...fresh(), acorns: { total: n, bonuses: [] } }) as unknown as AppData;
  it('가격: 꽃다발 3 · 쿠키 5 · 그림책 12 · 담요 18 · 인형 24', () => {
    expect(PRESENTS.map((p) => p.id + ':' + p.cost + ':' + p.keep).join(' ')).toBe('flowers:3:false cookie:5:false book:12:true blanket:18:true plush:24:true');
  });
  it('모자라면 아무것도 바뀌지 않고 모자란 수를 알려 준다', () => {
    const d = rich(10);
    giftsOf(ensureCare(d, T0)); // 빈 선물 기록은 미리 만들어 둔다(비교에서 빼려고)
    const before = JSON.stringify(d);
    expect(buyPresent(d, 'plush', T0, '2026-06-10')).toEqual({ ok: false, reason: 'short', short: 14 });
    expect(buyPresent(d, 'pizza', T0, '2026-06-10')).toEqual({ ok: false, reason: 'unknown' });
    expect(JSON.stringify(d)).toBe(before);
  });
  it('꽃과 쿠키는 건넬 때마다 쓰고 추억을 따로 남긴다. 간식 수량과는 무관하다', () => {
    const d = rich(20);
    expect(buyPresent(d, 'flowers', T0, '2026-06-10').ok).toBe(true);
    expect(buyPresent(d, 'flowers', T0 + 1, '2026-06-10').ok).toBe(true);
    expect(buyPresent(d, 'cookie', T0 + 2, '2026-06-10').ok).toBe(true);
    expect(d.acorns.total).toBe(9);
    const g = giftsOf(d.care!);
    expect(g.memories.map((m) => m.item + ':' + m.from)).toEqual(['flowers:me', 'flowers:me', 'cookie:me']);
    expect(new Set(g.memories.map((m) => m.id)).size).toBe(3);
    expect(g.owned).toBeUndefined();
    expect(d.care!.pantry).toBeUndefined();
  });
  it('소장품은 한 번만 사고, 잠잘 때 곁에 두는 것은 가진 것 가운데 하나만', () => {
    const d = rich(60);
    expect(buyPresent(d, 'book', T0, '2026-06-10').ok).toBe(true);
    expect(buyPresent(d, 'book', T0 + 1, '2026-06-10')).toEqual({ ok: false, reason: 'owned' });
    expect(d.acorns.total).toBe(48);
    const g = giftsOf(d.care!);
    expect(g.memories.filter((m) => m.item === 'book')).toHaveLength(1);
    expect(ownsPresent(g, 'book')).toBe(true);
    expect(toggleBed(d, 'plush', T0)).toBeUndefined(); // 가지지 않은 것은 고를 수 없다
    expect(toggleBed(d, 'book', T0)).toBe('book');
    buyPresent(d, 'plush', T0 + 2, '2026-06-10');
    expect(toggleBed(d, 'plush', T0)).toBe('plush'); // 하나만
    expect(toggleBed(d, 'plush', T0)).toBeUndefined(); // 다시 고르면 해제
    expect(d.acorns.total).toBe(24);
  });
  it('손편지는 학습일마다 한 통. 첫 편지만 첫 답례로 이어진다', () => {
    const d = fresh();
    expect(writeLetter(d, 0, T0, '2026-06-10')!.id).toBe('first-letter');
    expect(writeLetter(d, 1, T0 + 5, '2026-06-10')).toBeUndefined();
    acceptReply(d, T0 + H, '2026-06-11');
    expect(writeLetter(d, 1, T0 + 25 * H, '2026-06-11')!.id).toBe('letter-2026-06-11');
    expect(writeLetter(d, 2, T0 + 26 * H, '2026-06-11')).toBeUndefined();
    expect(replyReady(d.care, T0 + 80 * H, '2026-06-13')).toBe(false); // 답례는 다시 생기지 않는다
    expect(giftsOf(d.care!).memories.filter((m) => m.kind === 'letter' && m.from === 'me')).toHaveLength(2);
  });
  it('백업을 합치면 소장품은 모으고(같은 물건은 하나), 추억은 두 번 생기지 않는다', () => {
    const a = rich(60);
    buyPresent(a, 'book', T0, '2026-06-10');
    const b = JSON.parse(JSON.stringify(a)) as AppData;
    buyPresent(b, 'blanket', T0 + 5, '2026-06-10');
    mergeCare(a, b.care, T0 + 10 * H);
    const g = giftsOf(a.care!);
    expect(g.owned!.slice().sort()).toEqual(['blanket', 'book']);
    expect(g.memories.map((m) => m.id).sort()).toEqual(['keep-blanket', 'keep-book']);
    expect(cleanGifts({ memories: [], owned: ['book', 'book', 'flowers', 'rocket'], bed: 'plush' })).toEqual({ memories: [], owned: ['book'] });
  });
});

