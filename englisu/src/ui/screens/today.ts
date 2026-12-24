import { CONFIG } from '../../core/config';
import { addDays, weekdayKo } from '../../core/dates';
import { effectiveLevel, levelSummary } from '../../core/level';
import { streak } from '../../core/srs';
import { resumableSession, startSession, todayCounts } from '../../core/store';
import type { CardKind } from '../../core/cards';
import { DOMAIN_LABEL } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h } from '../dom';
import { hasStamp, stampGoalDay } from '../../core/acorns';
import { evaluate, migrateBook, notePoke, noteShopVisit, spotlight, syncBook } from '../../core/book';
import { dailyGoalGift, winterVisit, snowProgress } from '../../core/rewards';
import { showUnlocks } from './book';
import { activeSeasons, dayLabel } from '../../core/season';
import { itemOf, owns } from '../../core/shop';
import { acornIcon, mascot, studyBanner, type Mood } from '../mascot';
import { SHOP } from '../mascotAssets';
import { syncShop } from './shop';

export function today(app: App): HTMLElement {
  syncShop(app);
  const data = app.store.data;
  const day = app.store.today();
  const c = todayCounts(data, day);
  const st = streak(data.reviews, day);
  const studied = new Set(data.reviews.map((r) => r.date));
  const filter: CardKind | undefined = app.scratch.kind;
  const resume = resumableSession(data, day);
  const diagOn = !!data.diag && !data.diag.done;

  const begin = async (extra = 0) => {
    data.session = startSession(data, day, { kind: filter, extra });
    if (!data.session.queue.length) return app.toast(filter ? '이 유형은 지금 풀 카드가 없어요.' : '지금 풀 카드가 없어요.');
    await app.save('settings');
    app.go('quiz');
  };

  let primary: HTMLElement;
  const studiedToday = studied.has(day);
  const goalMet = c.learnedToday >= c.goal;
  // 도장: 새 표현 목표를 채웠거나, 오늘 학습했고 남은 카드가 없으면 그날 몫을 다 한 것으로 본다(복습만 있는 날).
  // 처음 찍히는 순간에만 콩! 찍히는 효과를 보여준다. 도장은 보상을 주지 않는다.
  const hadDays = Array.isArray(data.acorns.goalDays);
  const allDone = studiedToday && !c.due && !c.fresh;
  const newStamp = stampGoalDay(data, day, goalMet || allDone);
  // 수첩: 처음이면 기존 기록으로 확인되는 업적을 보상 없이 옮기고, 그 뒤로는 새로 달성한 것만 해금한다.
  const firstBook = migrateBook(data, SHOP, day);
  // 일일 목표 보상(+5)은 그날 새로 찍힌 도장에 한 번만. 다시 열거나 목표를 바꿔도 다시 주지 않는다.
  const daily = dailyGoalGift(data, day, newStamp);
  const fresh7 = syncBook(data, SHOP, day);
  const homeUnlocks = [...(daily ? [daily] : []), ...fresh7];
  if (newStamp || !hadDays || firstBook || homeUnlocks.length) void app.save('core');
  // 도장 보상은 화면을 막지 않는 짧은 알림으로, 업적은 한 창에 모아서 보여준다.
  if (daily) setTimeout(() => app.toast(`오늘의 도장을 찍었어요! 도토리 +${daily.acorns}`, 3600), 600);
  // 업적 창은 홈에 머물러 있을 때만 띄운다. 그 사이 다른 화면으로 갔으면 다음에 홈에 왔을 때 보여준다.
  if (fresh7.length) app.scratch.pendingUnlocks = [...(app.scratch.pendingUnlocks || []), ...fresh7];
  if (app.scratch.pendingUnlocks?.length)
    setTimeout(() => {
      const waiting = app.scratch.pendingUnlocks;
      if (!waiting?.length || app.stack[app.stack.length - 1]?.name !== 'today' || document.querySelector('.overlay')) return;
      delete app.scratch.pendingUnlocks;
      showUnlocks(app, waiting);
    }, 700);
  const progress = evaluate(data, SHOP);
  const spot = spotlight(data, progress);
  const doneToday = data.reviews.filter((r) => r.date === day && r.first !== 'skipped');
  // 황금 도장이 7개 이어지면 일곱째 도장에 작은 왕관(장식일 뿐 보상과 무관)
  const runAt = (d: string) => { let n = 0; for (let x = d; hasStamp(data, x); x = addDays(x, -1)) n++; return n; };
  // 잉수 상태: 방금 도토리를 받았으면 기뻐하고, 오늘 받은 적이 있으면 빈 바구니를 내밀지 않는다.
  let mood: Mood = 'idle';
  if (app.scratch.justRewarded || app.store.retroBonus) mood = 'reward';
  else if (goalMet && !c.due && !c.fresh) mood = 'sleep';
  else if (goalMet) mood = 'complete';
  else if (!studiedToday && data.acorns.lastOn !== day) mood = 'hungry';
  const said =
    mood === 'reward' ? '도토리를 받았어요!' : mood === 'sleep' ? '오늘 몫은 다 했어요. 내일 만나요.' : mood === 'complete' ? '오늘 목표를 채웠어요!' : mood === 'hungry' ? '빈 바구니를 채워 볼까요?' : st ? '오늘도 도토리 한 알!' : '천천히 시작해 볼까요?';
  if (app.store.retroBonus) {
    const n = app.store.retroBonus;
    app.store.retroBonus = 0;
    setTimeout(() => app.toast(`지난 진단 완료 보상으로 도토리 ${n}알을 받았어요`, 4200), 400);
  }
  delete app.scratch.justRewarded;

  /* ----- 계절(v0.5): 무료 초대, 겨울 첫 방문 기념장, 종료 안내 ----- */
  const seasons = SHOP ? activeSeasons(day) : [];
  // 겨울 첫 홈 방문(겨울마다 한 번). 여러 번 열어도 다시 주지 않는다.
  const visit = winterVisit(data, SHOP, day);
  if (visit.length) {
    void app.save('core');
    setTimeout(
      () =>
        app.sheet((close) => [
          h('div.center', mascot('reward', 96)),
          h('h3.center', '잉수가 기념장을 건넸어요'),
          h('div.card.acorn', { id: 'winter-visit' }, visit.map((u) => h('div.kv', h('span', h('b', u.name)), h('span.cost', acornIcon(), `+${u.acorns}`)))),
          h('p.muted.center', '겨울마다 한 번씩 받을 수 있어요.'),
          btn('고마워!', close, 'pri block'),
        ]),
      350,
    );
  }
  // 무료 기간이 끝나 원래 서재로 돌아왔다는 안내(한 번만)
  const ended = data.shop.season?.endedNotice;
  if (ended) {
    delete data.shop.season!.endedNotice;
    void app.save('core');
    setTimeout(() => app.toast(`‘${ended.name}’ 무료 기간이 끝나서 ${ended.to || '원래 서재'}로 돌아왔어요. 소품과 친구는 그대로예요.`, 5200), 500);
  }
  // 초대장: 지금 무료인 계절 서재를 아직 가지지 않았고, 쓰고 있지도 않고, '나중에'로 닫지 않았을 때
  const invite = seasons.find((sn) => {
    const item = itemOf(SHOP!, sn.item);
    return item && (CONFIG.shopFlags[item.id] ?? item.enabled) && !owns(data.shop, item) && data.shop.equipped.theme !== sn.item && !data.shop.season?.dismissed?.includes(sn.key);
  });
  const openShopWith = (item: string) => {
    delete app.scratch.shop; // 지난 미리보기는 남기지 않는다
    noteShopVisit(data, day);
    app.scratch.shopPreselect = item;
    app.go('shop');
  };
  const inviteCard = invite
    ? h(
        'div.card.invite',
        { id: 'season-invite', 'data-season': invite.key },
        h('div.ko.lead', invite.id === 'winter' ? '잉수의 크리스마스에 초대해!' : `${invite.name}에 초대해!`),
        h('div.muted', invite.id === 'winter' ? `${dayLabel(invite.last)}까지 눈 내리는 서재를 무료로 쓸 수 있어.` : `${dayLabel(invite.last)}까지 ${invite.name}를 무료로 쓸 수 있어.`),
        h(
          'div.row',
          { style: 'margin-top:10px' },
          btn(
            '나중에',
            async () => {
              // 이번 계절의 자동 초대만 닫는다. 상점의 무료 표시는 그대로 남는다.
              const sn = (data.shop.season ||= {});
              sn.dismissed = [...new Set([...(sn.dismissed || []), invite.key])];
              await app.save('core');
              void app.render();
            },
            'sm',
          ),
          btn('무료로 꾸미기', () => openShopWith(invite.item), 'sm pri grow'),
        ),
      )
    : null;
  const snow = snowProgress(data, day);
  // 잉수를 같은 화면에서 스무 번 누르면 비밀 업적(권하지 않는다. 배너 권한 없이도 여기서 달성할 수 있다).
  const pokeable = (banner: HTMLElement) => {
    const who = banner.querySelector('.mascot') as HTMLElement | null;
    if (!who) return banner;
    let taps = 0;
    who.style.pointerEvents = 'auto';
    who.addEventListener('click', () => {
      if (++taps !== 20 || data.book?.got.H06) return;
      notePoke(data);
      const got = syncBook(data, SHOP, day);
      void app.save('core');
      showUnlocks(app, got);
    });
    return banner;
  };
  if (resume) primary = btn(`이어 풀기 · ${resume.queue.length}장 남음`, () => app.go('quiz'), 'pri big');
  else if (c.due > 0) primary = btn(`복습 ${c.due}장 시작`, () => begin(), 'pri big');
  else if (c.fresh > 0 && c.learnedToday < c.goal) primary = btn(`새 표현 ${Math.min(c.fresh, c.goal - c.learnedToday)}장 풀기`, () => begin(), 'pri big');
  else {
    primary = btn('오늘의 표현 찾기', () => app.go('find'), 'pri big');
  }
  const findIsPrimary = primary.textContent === '오늘의 표현 찾기';

  // 도장 옆에 0/3 을 보여주지 않는다: 복습만 한 날, 가능한 학습을 다 한 날은 그에 맞는 말로 바꾼다.
  const stampedToday = hasStamp(data, day);
  const freshDone = doneToday.filter((r) => r.fresh).length;
  const total = doneToday.length;
  let goalTitle = '오늘의 목표';
  let goalText = c.learnedToday >= c.goal ? `${c.goal}/${c.goal} 완료${c.extra ? ` · 추가 ${c.extra}개` : ''}` : `${c.learnedToday}/${c.goal}`;
  let goalPct = Math.min(100, (c.learnedToday / Math.max(1, c.goal)) * 100);
  if (stampedToday && c.learnedToday < c.goal) {
    goalTitle = freshDone ? '오늘 가능한 학습' : '오늘의 복습';
    goalText = `${total}/${total} 완료`;
    goalPct = 100;
  }
  // 아직 열지 않은 유형은 기능 플래그(CONFIG.features)가 켜질 때만 보인다.
  const kinds: [string, CardKind | undefined | null][] = [['전체', undefined], ['어휘', 'vocab'], ['표현', 'expression']];
  if (CONFIG.features.grammar) kinds.push(['문법', null]);
  if (CONFIG.features.listening) kinds.push(['듣기', null]);
  const levelSheet = () =>
    app.sheet((close) => [
      h('h3', '오늘의 추천 난도'),
      h('div.card.flat', (['vocab', 'expression'] as const).map((d) => h('div.kv', h('span', DOMAIN_LABEL[d]), h('b', levelSummary(data.level[d], diagOn) === '아직 측정하지 않았어요' ? `${effectiveLevel(data.level[d])} · 임시 (아직 측정 전)` : levelSummary(data.level[d], diagOn))))),
      h('p.muted', '문항 수가 적어 잠정 결과예요. 내 실력에서 짧은 점검으로 다듬거나 직접 고를 수 있어요.'),
      h('div.row', btn('닫기', close, 'grow'), btn('내 실력 열기', () => (close(), app.go('myLevel')), 'grow pri')),
    ]);

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('잉글리수', { acorns: true, shop: true, shopBadge: seasons.some((sn) => { const it = itemOf(SHOP!, sn.item); return !!it && !owns(data.shop, it); }) ? '무료' : undefined }),
    h(
      'main.fade',
      app.store.unsaved ? h('div.banner.bad', '아직 저장되지 않았어요. 선택은 그대로 두었어요. 설정에서 백업하고 정리해 주세요.') : null,
      app.store.choice === 'temp' && data.sentences.some((s) => !s.sample) ? h('div.banner.warn', '지금은 임시 보관 중이에요. 화면을 새로 열면 사라져요. 설정 → 저장 위치에서 정해 주세요.') : null,
      pokeable(studyBanner(mood, data.shop.equipped, { label: `잉수의 서재 · ${said}`, glow: data.shop.glow, decorOff: data.shop.decorOff })),
      inviteCard,
      // 겨울 서재를 쓰는 동안: '포근한 눈' 기념장까지 남은 장수
      snow && !snow.got && data.shop.equipped.theme === 'theme.xmas' ? h('div.tiny.center', { id: 'snow-progress', style: 'margin:-4px 0 8px' }, `❄ 화이트 크리스마스 · 겨울 서재에서 ${snow.done}/${snow.goal}장`) : null,
      // 연속 학습·주간 출석·오늘의 목표를 한 장에 모아, 작은 화면에서도 스크롤 없이 보이게 한다.
      h(
        'div.card.streak',
        h('div.row', h('div.grow', h('span.tiny', '연속 학습 '), h('span.num', `${st}일`)), h('div.said', said)),
        h(
          'div.week',
          { role: 'list', 'aria-label': '최근 7일 목표 달성' },
          [-6, -5, -4, -3, -2, -1, 0].map((off) => {
            const d = addDays(day, off);
            // 목표를 달성한 날에만 도토리 도장을 찍는다. 학습은 했지만 목표에 못 미친 날은 옅은 점으로 남긴다.
            const stamped = hasStamp(data, d);
            const state = stamped ? '목표 달성' : studied.has(d) ? '일부 학습' : '쉼';
            const crown = stamped && runAt(d) % 7 === 0;
            // 미학습은 빈 원, 일부 학습은 옅은 도토리, 달성은 황금 도토리. 색 말고도 날짜와 상태를 읽어 준다.
            return h(
              'div' + (stamped ? '.hit' : studied.has(d) ? '.part' : '') + (off === 0 ? '.now' : '') + (off === 0 && newStamp ? '.stamp' : ''),
              { role: 'listitem', 'aria-label': `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 ${weekdayKo(d)}요일 ${state}${crown ? ', 일주일 연속 달성' : ''}${off === 0 ? ', 오늘' : ''}` },
              weekdayKo(d),
              h('b', stamped ? acornIcon() : studied.has(d) ? acornIcon('pale') : '', crown ? h('i.crown-mini', { 'aria-hidden': 'true' }, '👑') : null),
            );
          }),
        ),
        h('div.goal', h('div.row', h('b.grow', { id: 'goal-title' }, goalTitle), h('b', { id: 'goal-text', style: 'color:var(--pri)' }, goalText)), h('div.bar', { style: 'margin-top:6px' }, h('i', { style: `width:${goalPct}%` })), h('div.muted', { style: 'margin-top:6px' }, `복습 ${c.due}장 · 새 문장 ${c.fresh}개 · 미분석 ${c.unanalyzed}개`)),
        // 내 업적: 가장 가까운(또는 고정한) 업적 하나를 보여주고, 누르면 수첩이 열린다.
        h(
          'button.spot',
          { type: 'button', id: 'open-book', onclick: () => app.go('book'), 'aria-label': '내 업적 열기' },
          h('span.tiny', { style: 'font-weight:800;color:var(--pri)' }, '내 업적'),
          spot ? [h('span.tiny', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:42%' }, spot.a.name), h('div.bar', h('i', { style: `width:${(spot.n / spot.a.goal) * 100}%` })), h('span.tiny', `${spot.n}/${spot.a.goal}`)] : h('span.tiny.grow', '수첩 열기'),
          h('span.tiny', '›'),
        ),
        h(
          'button.lvrow',
          { type: 'button', onclick: levelSheet, 'aria-label': '오늘의 추천 난도 자세히 보기' },
          h('span.tiny', '오늘의 추천 난도'),
          (['vocab', 'expression'] as const).map((d) => chip(`${DOMAIN_LABEL[d]} ${effectiveLevel(data.level[d])}`, 'pri')),
          h('span.tiny', '›'),
        ),
      ),
      h(
        'div.seg',
        kinds.map(([label, k]) =>
          h(
            'button' + (k !== null && filter === k ? '.on' : ''),
            {
              type: 'button',
              disabled: k === null,
              onclick: () => {
                app.scratch.kind = k;
                void app.render();
              },
            },
            label,
          ),
        ),
      ),
      c.fresh > 0 && c.learnedToday >= c.goal && !resume ? btn(`목표를 넘겨 ${Math.min(c.fresh, 3)}장 더 풀기`, () => begin(Math.min(c.fresh, 3)), 'block ghost', { style: 'margin-top:12px' }) : null,
      // 문장을 찾고 담는 두 입구와 학습 시작 버튼은 화면 아래에 늘 보이게 둔다(스크롤하지 않아도 닿는다).
      h(
        'div.actionbar.home',
        findIsPrimary ? null : primary,
        h('div.row', btn('한영 같이 보기', () => app.go('bilingual'), 'grow'), findIsPrimary ? h('div.grow2', primary) : btn('오늘의 표현 찾기', () => app.go('find'), 'grow')),
      ),
    ),
  );
}
