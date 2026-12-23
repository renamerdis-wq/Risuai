import { cardKind } from '../../core/cards';
import { addDays, shortDate } from '../../core/dates';
import { vocabCounts } from '../../core/stats';
import type { Card } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h } from '../dom';
import { mascot } from '../mascot';
import { editCard } from './quiz';

function dueLabel(c: Card, today: string): [string, string] {
  if (c.known) return ['아는 표현', 'ok'];
  if (c.srs.stage < 0 || !c.srs.due) return ['새 카드', 'acorn'];
  if (c.srs.due <= today) return ['오늘 복습', 'pri'];
  if (c.srs.due === addDays(today, 1)) return ['내일 복습', ''];
  return [`${shortDate(c.srs.due)} 복습`, ''];
}

/** 단어장: 표현, 뜻, 출처 별칭, 다음 복습일 */
export function vocab(app: App): HTMLElement {
  const data = app.store.data;
  const today = app.store.today();
  const st: { f: 'all' | 'learning' | 'known'; q: string } = (app.scratch.vocab ??= { f: 'all', q: '' });
  const smap = app.store.sentenceMap();
  const counts = vocabCounts(data.cards, data.reviews);
  const rerender = () => void app.render();
  const q = st.q.trim().toLowerCase();
  const list = data.cards
    .filter((c) => (st.f === 'all' ? true : st.f === 'known' ? c.known : !c.known))
    .filter((c) => !q || c.answer.toLowerCase().includes(q) || c.meaningKo.includes(q))
    .sort((a, b) => (a.known !== b.known ? (a.known ? 1 : -1) : (a.srs.due || '9') < (b.srs.due || '9') ? -1 : 1));

  const detail = (c: Card) => {
    const s = smap.get(c.sentenceId);
    app.sheet((close) => [
      h('div.row', chip(cardKind(c) === 'vocab' ? '어휘' : '표현', 'pri'), chip(dueLabel(c, today)[0], dueLabel(c, today)[1]), s ? chip(s.work) : null),
      h('h3.en', { style: 'font-size:22px;margin-top:10px' }, c.answer),
      h('div.ko.lead', c.meaningKo),
      c.usageKo ? h('p.muted', c.usageKo) : null,
      s ? h('div.card.flat', h('div.tiny', '예문'), h('div.en', { style: 'font-size:16px' }, s.en.slice(0, c.start), h('mark', c.answer), s.en.slice(c.end)), s.ko && s.link === 'confirmed' ? h('div.ko', s.ko) : null) : null,
      s?.link === 'unconfirmed' ? h('div.banner.warn', '번역 연결을 확인하기 전이라 출제를 보류했어요.') : null,
      h(
        'div.stack',
        btn(
          c.known ? '복습 재개' : '이미 아는 표현이에요',
          async () => {
            c.known = !c.known;
            if (!c.known && c.srs.stage >= 0) c.srs.due = today; // 복귀하면 오늘부터 다시 본다
            await app.save('core');
            close();
            app.toast(c.known ? '자동 출제를 멈췄어요.' : '복습에 다시 넣었어요.');
            rerender();
          },
          'block' + (c.known ? ' pri' : ''),
        ),
        s ? btn('리수독해에서 보기', () => (close(), app.go('reading', { id: s.id })), 'block') : null,
        s ? btn('카드 수정', () => (close(), editCard(app, c, s, rerender)), 'block ghost') : null,
      ),
    ]);
  };

  const listEl = h(
    'div.list',
    list.map((c) => {
      const [label, cls] = dueLabel(c, today);
      return h('button.item', { type: 'button', onclick: () => detail(c) }, h('div.grow', h('div.t.en', { style: 'font-size:17px' }, c.answer), h('div.s', `${c.meaningKo} · ${smap.get(c.sentenceId)?.work || ''}`)), chip(label, cls));
    }),
  );

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('단어장'),
    h(
      'main.fade',
      h('div.stat3', h('div', h('b', String(counts.learnedWords)), h('span', '학습한 단어')), h('div', h('b', String(counts.masteredWords)), h('span', '숙달한 단어')), h('div', h('b', String(counts.expressions)), h('span', '수집한 표현'))),
      h('p.tiny', '단어 수는 종류 기준이에요. 숙달은 서로 다른 두 날에 힌트 없이 맞히고 그중 한 번이 첫 학습 7일 뒤일 때만 세요. 추정 어휘량은 제공하지 않아요.'),
      h(
        'div.seg',
        (['all', 'learning', 'known'] as const).map((f) => h('button' + (st.f === f ? '.on' : ''), { type: 'button', onclick: () => ((st.f = f), rerender()) }, { all: '전체', learning: '학습 중', known: '아는 표현' }[f])),
      ),
      data.cards.length > 8
        ? h('input.field', {
            type: 'search',
            style: 'margin-top:10px',
            placeholder: '표현·뜻 검색',
            value: st.q,
            onchange: (e: Event) => ((st.q = (e.target as HTMLInputElement).value), rerender()),
          })
        : null,
      list.length ? listEl : h('div.empty', mascot('hungry', 96), h('p', st.f === 'known' ? '아는 표현으로 옮긴 카드가 없어요.' : '아직 카드가 없어요.'), st.f === 'all' ? btn('오늘의 표현 찾기', () => app.go('find'), 'pri') : null),
    ),
  );
}
