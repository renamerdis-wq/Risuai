import { addDays, weekdayKo } from '../../core/dates';
import { effectiveLevel, levelSummary } from '../../core/level';
import { streak } from '../../core/srs';
import { resumableSession, startSession, todayCounts } from '../../core/store';
import type { CardKind } from '../../core/cards';
import { DOMAIN_LABEL } from '../../core/types';
import type { App } from '../app';
import { btn, h } from '../dom';
import { mascot } from '../mascot';

export function today(app: App): HTMLElement {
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
  let mood: 'hungry' | 'idle' | 'complete' = 'idle';
  if (resume) primary = btn(`이어 풀기 · ${resume.queue.length}장 남음`, () => app.go('quiz'), 'pri big');
  else if (c.due > 0) primary = btn(`복습 ${c.due}장 시작`, () => begin(), 'pri big');
  else if (c.fresh > 0 && c.learnedToday < c.goal) primary = btn(`새 표현 ${Math.min(c.fresh, c.goal - c.learnedToday)}장 풀기`, () => begin(), 'pri big');
  else {
    primary = btn('오늘의 표현 찾기', () => app.go('find'), 'pri big');
    mood = c.learnedToday >= c.goal ? 'complete' : 'hungry';
  }
  const findIsPrimary = primary.textContent === '오늘의 표현 찾기';

  const goalText = c.learnedToday >= c.goal ? `${c.goal}/${c.goal} 완료${c.extra ? ` · 추가 ${c.extra}개` : ''}` : `${c.learnedToday}/${c.goal}`;
  const kinds: [string, CardKind | undefined | null][] = [['전체', undefined], ['어휘', 'vocab'], ['표현', 'expression'], ['문법 · 준비 중', null], ['듣기 · 준비 중', null]];

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('잉글리수'),
    h(
      'main.fade',
      app.store.unsaved ? h('div.banner.bad', '아직 저장되지 않았어요. 선택은 그대로 두었어요. 설정에서 백업하고 정리해 주세요.') : null,
      app.store.choice === 'temp' && data.sentences.some((s) => !s.sample) ? h('div.banner.warn', '지금은 임시 보관 중이에요. 화면을 새로 열면 사라져요. 설정 → 저장 위치에서 정해 주세요.') : null,
      h(
        'div.card',
        h('div.hero', mascot(mood, 76), h('div.grow', h('div.tiny', '연속 학습'), h('div.num', `${st}일`), h('div.muted', st ? '오늘도 도토리 한 알!' : '첫 도토리를 모아 볼까요?'))),
        h(
          'div.week',
          [-6, -5, -4, -3, -2, -1, 0].map((off) => {
            const d = addDays(day, off);
            return h('div' + (studied.has(d) ? '.hit' : '') + (off === 0 ? '.now' : ''), weekdayKo(d), h('b', studied.has(d) ? '🌰' : ''));
          }),
        ),
      ),
      h(
        'div.card',
        h('div.row', h('h2.grow', { style: 'margin:0' }, '오늘의 목표'), h('b', { style: 'color:var(--pri)' }, goalText)),
        h('div.bar', { style: 'margin-top:10px' }, h('i', { style: `width:${Math.min(100, (c.learnedToday / Math.max(1, c.goal)) * 100)}%` })),
        h('div.muted', { style: 'margin-top:10px' }, `복습 ${c.due}장 · 새 문장 ${c.fresh}개 · 미분석 ${c.unanalyzed}개`),
        h(
          'button.tiny',
          { type: 'button', style: 'margin-top:8px;text-align:left;display:block', onclick: () => app.go('myLevel') },
          '오늘의 추천 난도  ',
          (['vocab', 'expression'] as const).map((d) => h('span.chip.pri', { style: 'margin-right:4px' }, `${DOMAIN_LABEL[d]} ${data.level[d].measured || data.level[d].manual ? levelSummary(data.level[d], diagOn) : effectiveLevel(data.level[d]) + ' · ' + (diagOn ? '진단 중' : '임시')}`)),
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
      h(
        'div.stack',
        { style: 'margin-top:16px' },
        primary,
        findIsPrimary ? null : btn('오늘의 표현 찾기', () => app.go('find'), 'block'),
        btn('한영 같이 보기', () => app.go('bilingual'), 'block'),
        c.fresh > 0 && c.learnedToday >= c.goal && !resume ? btn(`목표를 넘겨 ${Math.min(c.fresh, 3)}장 더 풀기`, () => begin(Math.min(c.fresh, 3)), 'block ghost') : null,
      ),
    ),
  );
}
