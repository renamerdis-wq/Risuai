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
import { winterVisit, snowProgress } from '../../core/rewards';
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
  const newStamp = stampGoalDay(data, day, goalMet || (studiedToday && !c.due && !c.fresh));
  if (newStamp || !hadDays) void app.save('core');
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
  if (resume) primary = btn(`이어 풀기 · ${resume.queue.length}장 남음`, () => app.go('quiz'), 'pri big');
  else if (c.due > 0) primary = btn(`복습 ${c.due}장 시작`, () => begin(), 'pri big');
  else if (c.fresh > 0 && c.learnedToday < c.goal) primary = btn(`새 표현 ${Math.min(c.fresh, c.goal - c.learnedToday)}장 풀기`, () => begin(), 'pri big');
  else {
    primary = btn('오늘의 표현 찾기', () => app.go('find'), 'pri big');
  }
  const findIsPrimary = primary.textContent === '오늘의 표현 찾기';

  const goalText = c.learnedToday >= c.goal ? `${c.goal}/${c.goal} 완료${c.extra ? ` · 추가 ${c.extra}개` : ''}` : `${c.learnedToday}/${c.goal}`;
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
      studyBanner(mood, data.shop.equipped, { label: `잉수의 서재 · ${said}` }),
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
            const state = stamped ? '목표 달성' : studied.has(d) ? '학습함' : '쉼';
            return h('div' + (stamped ? '.hit' : studied.has(d) ? '.part' : '') + (off === 0 ? '.now' : '') + (off === 0 && newStamp ? '.stamp' : ''), { role: 'listitem', 'aria-label': `${weekdayKo(d)}요일 ${state}` }, weekdayKo(d), h('b', stamped ? acornIcon() : ''));
          }),
        ),
        h('div.goal', h('div.row', h('b.grow', '오늘의 목표'), h('b', { style: 'color:var(--pri)' }, goalText)), h('div.bar', { style: 'margin-top:6px' }, h('i', { style: `width:${Math.min(100, (c.learnedToday / Math.max(1, c.goal)) * 100)}%` })), h('div.muted', { style: 'margin-top:6px' }, `복습 ${c.due}장 · 새 문장 ${c.fresh}개 · 미분석 ${c.unanalyzed}개`)),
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
