/**
 * 덕질 수첩: 업적과 칭호. 판정은 core/book.ts 가 저장된 기록으로 한다(모델 요청 없음).
 * 화면과 알림에는 캐릭터 이름·대사·작품 이름을 쓰지 않는다.
 */
import { evaluate, tabCounts, TAB_LABEL, titles, type BookTab, type Progress } from '../../core/book';
import { paid, WINTER, winterYears, type Unlock } from '../../core/rewards';
import type { App } from '../app';
import { btn, chip, h } from '../dom';
import { acornIcon, mascot, badgeIcon } from '../mascot';
import { CARD_ART, SHOP } from '../mascotAssets';

const TABS: BookTab[] = ['rp', 'study', 'home', 'secret', 'season'];
const SHORT: Record<BookTab, string> = { rp: 'RP에 진심', study: '공부', home: '꾸미기', secret: '비밀', season: '시즌' };

/** 방금 열린 업적·보상을 한 장에 모아 보여준다(여러 개여도 창은 하나). */
/**
 * 자랑 카드 편집기를 연다(수첩 · 오늘 · 학습 마무리 어디서든 같은 편집기, 같은 기본 설정).
 * 열 때마다 수첩에서 새로 가져온다. 여는 것만으로 저장·게시·전송은 일어나지 않고, 학습 기록·보상도 바꾸지 않는다.
 * from: 돌아왔을 때 초점을 되돌릴 버튼의 id
 */
export function openCardEditor(app: App, from?: string): void {
  app.scratch.card = undefined;
  app.scratch.cardFrom = from;
  app.go('card');
}

/** 자랑 카드로 가는 한 줄 버튼(오늘의 진도 아래 · 학습 마무리). 그림과 화살표는 장식이다 */
export function cardEntry(app: App, id: string, sub: string): HTMLElement {
  const subId = id + '-sub';
  const el = h(
    'button.card-entry',
    { type: 'button', id, 'aria-label': '자랑 카드 만들기', 'aria-describedby': subId, onclick: () => openCardEditor(app, id) },
    CARD_ART.strawberry ? h('span.card-entry-art', { 'aria-hidden': 'true' }, h('img', { src: CARD_ART.strawberry, alt: '', draggable: 'false' })) : null,
    h('span.grow', h('b', '자랑 카드 만들기'), h('span.card-entry-sub', { id: subId }, sub)),
    h('span.card-entry-go', { 'aria-hidden': 'true' }, '›'),
  );
  // 편집기에서 돌아왔으면 눌렀던 버튼으로 초점을 되돌린다.
  if (app.scratch.cardFrom === id) {
    delete app.scratch.cardFrom;
    setTimeout(() => el.isConnected && el.focus(), 80);
  }
  return el;
}

export function showUnlocks(app: App, list: Unlock[], title = '잉수가 배지를 건넸어요'): void {
  if (!list.length) return;
  // 방금 받은 것을 기억해 둔다: 수첩을 어느 길로 열든 그 업적이 있는 갈래와 자리로 바로 간다(한 번).
  app.scratch.lastUnlock = list[list.length - 1].id;
  app.sheet((close) => [
    h('div.center', mascot('reward', 88)),
    h('h3.center', title),
    h('div.card.acorn.memento', { id: 'unlock-sheet' }, list.map((u) => h('div.kv', h('span.row', { style: 'gap:8px' }, badgeIcon(u.id, true), h('b', u.name)), u.acorns ? h('span.cost', acornIcon(), `+${u.acorns}`) : h('span.tiny', u.gift)))),
    h('div.row', btn('닫기', close, 'grow'), btn('수첩 보기', () => (close(), app.go('book')), 'grow pri')),
  ]);
}

export function book(app: App): HTMLElement {
  const data = app.store.data;
  const list = evaluate(data, SHOP);
  // 방금 받은 업적이 있으면 그 갈래를 먼저 연다(한 번만. 그 뒤에는 마지막으로 본 갈래).
  const focusId: string | undefined = app.scratch.lastUnlock;
  const focus = focusId ? list.find((p) => p.a.id === focusId) : undefined;
  if (focusId) delete app.scratch.lastUnlock;
  if (focus) app.scratch.bookTab = focus.a.tab;
  const tab: BookTab = app.scratch.bookTab || 'rp';
  if (focus)
    setTimeout(() => {
      const el = document.querySelector(`.ach[data-ach="${focus.a.id}"]`) as HTMLElement | null;
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      el.classList.add('just-got');
    }, 60);
  const rerender = () => void app.render();
  const b = data.book!;
  const myTitles = titles(data);
  const title = myTitles.find((t) => t.id === b?.title);
  const years = winterYears(data);

  const row = (p: Progress) => {
    const secret = p.a.hidden && !p.got;
    const pinned = b?.pin === p.a.id;
    return h(
      'div.ach' + (p.got ? '.got' : ''),
      { 'data-ach': p.a.id },
      badgeIcon(p.a.id, !!p.got),
      h(
        'div.grow',
        h('div.t', secret ? '???' : p.a.name, p.got && b?.title === p.a.id ? chip('대표 칭호', 'pri') : null),
        // 비밀 업적은 달성 전 이름과 조건을 모두 숨긴다.
        h('div.s', secret ? '아직 비밀이에요.' : p.a.how),
        secret || p.got || p.a.goal <= 1 ? null : [h('div.bar', { style: 'margin-top:6px' }, h('i', { style: `width:${(p.n / p.a.goal) * 100}%` })), h('div.tiny', { style: 'margin-top:3px' }, `${p.n.toLocaleString()} / ${p.a.goal.toLocaleString()}`)],
        p.got ? h('div.tiny', { style: 'margin-top:3px' }, `${p.got} 달성`) : null,
      ),
      p.got
        ? btn(
            b?.title === p.a.id ? '해제' : '칭호로',
            async () => {
              b.title = b.title === p.a.id ? undefined : p.a.id;
              await app.save('core');
              rerender();
            },
            'sm',
          )
        : secret
          ? null
          : btn(
              pinned ? '고정 해제' : '홈에 고정',
              async () => {
                b.pin = pinned ? undefined : p.a.id;
                await app.save('core');
                rerender();
              },
              'sm ghost',
            ),
    );
  };

  const seasonRows = Object.entries(WINTER).map(([id, w]) => {
    const ys = years[id] || [];
    return h(
      'div.ach' + (ys.length ? '.got' : ''),
      { 'data-ach': id },
      badgeIcon(id, ys.length > 0),
      h('div.grow', h('div.t', w.name, id === 'W04' && b?.title === 'W04' ? chip('대표 칭호', 'pri') : null), h('div.s', w.how), ys.length ? h('div.tiny', { style: 'margin-top:3px' }, `획득: ${ys.map((y) => `${y}년 겨울`).join(' · ')}`) : null),
      id === 'W04' && ys.length
        ? btn(
            b?.title === 'W04' ? '해제' : '칭호로',
            async () => {
              b.title = b.title === 'W04' ? undefined : 'W04';
              await app.save('core');
              rerender();
            },
            'sm',
          )
        : null,
    );
  });
  const shown = list.filter((p) => p.a.tab === tab && p.available);
  const held = list.filter((p) => p.a.tab === tab && !p.available && !p.a.hidden);
  const count = (t: BookTab) => (t === 'season' ? { got: Object.keys(WINTER).filter((id) => years[id]?.length).length, total: Object.keys(WINTER).length } : tabCounts(list, t));

  // 수첩 첫머리: 대표 칭호와 그 칭호의 배지 하나(크게). 칭호를 바꾸면 배지도 따라 바뀐다.
  const big = title ? badgeIcon(title.id, true) : null;
  if (big) big.classList.add('big');
  const titleCard = h(
    'div.card.flat.book-head',
    { id: 'book-title' },
    h('div.row', { style: 'gap:12px;align-items:center' }, big, h('div.grow', h('div.tiny', '대표 칭호'), h('div.ko.lead', { id: 'book-title-name' }, title ? title.name : '좋아하는 업적을 칭호로 골라 봐요'))),
    h('div.tiny', { style: 'margin-top:8px' }, '수첩에만 보여요. 채팅에는 넣지 않아요.'),
    // 자랑 카드: 열 때마다 수첩에서 새로 가져온다.
    btn('자랑 카드 만들기', () => openCardEditor(app), 'pri', { id: 'card-make', style: 'margin-top:12px;width:100%' }),
  );

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('덕질 수첩', { back: true }),
    h(
      'main.fade',
      titleCard,
      h(
        'div.seg.shop-tabs',
        { role: 'tablist' },
        TABS.map((t) => {
          const c = count(t);
          return h('button' + (t === tab ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': String(t === tab), 'aria-label': `${TAB_LABEL[t]} ${c.got}/${c.total}`, onclick: () => ((app.scratch.bookTab = t), rerender()) }, `${SHORT[t]} ${c.got}/${c.total}`);
        }),
      ),
      tab === 'season' ? h('div.list.ach-list', seasonRows) : h('div.list.ach-list', shown.map(row)),
      tab === 'secret' ? h('p.tiny', '비밀 업적은 도토리를 주지 않아요. 일부러 찾지 않아도 돼요.') : null,
      tab === 'season' ? h('p.tiny', paid(data, 'once:first-study') ? '겨울 시즌 배지는 겨울마다 한 번씩 받을 수 있어요.' : '겨울 시즌 배지는 12월 18일부터 1월 1일 사이에 받을 수 있어요.') : null,
      held.length ? h('p.tiny', { id: 'book-held' }, `자료가 아직 없어 세지 않는 업적 ${held.length}개는 목록에서 뺐어요. (${held.map((p) => p.a.name).join(', ')})`) : null,
    ),
  );
}
