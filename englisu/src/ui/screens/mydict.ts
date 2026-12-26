/**
 * 내 사전(L6): 뜻 확인에서 내가 고르거나 적은 뜻을 방(채팅)별로 보고, 고치고, 지운다.
 * - 방마다 따로 둔다. 한 방에서 고친 뜻은 다른 방에 옮겨지지 않는다.
 * - 예문은 여기에 따로 두지 않는다. 그 뜻으로 만든 카드의 문장(서재에 담은 것)을 다시 보여 줄 뿐이다.
 * - 내장 사전은 바뀌지 않는다. 채팅을 읽지 않고 AI도 부르지 않는다.
 */
import { MEANING_MAX, cardsOfSense, cleanMeaning, editSense, removeSense, sensesByScope, unmute, type UserSense } from '../../core/lexUser';
import { rpEntry, wordEntry } from '../../core/lexiconData';
import type { App } from '../app';
import { btn, h } from '../dom';

/** 표현의 표기: 내장 사전의 표기나 낱말 */
const shown = (exprId: string): string => rpEntry(exprId)?.display || wordEntry(exprId)?.lemma || exprId.replace(/^(en|w)\./, '').replace(/_/g, ' ');

export function mydict(app: App): HTMLElement {
  const data = app.store.data;
  const groups = sensesByScope(data);
  const rerender = () => void app.render();
  const total = groups.reduce((n, g) => n + g.senses.length, 0);
  const hide = data.settings.sourceNames === 'hide';
  /** 방의 이름: 그 방에서 담은 문장에 남아 있는 채팅방 · 출처 이름(숨김 설정이면 쓰지 않는다). 없으면 번호로 부른다 */
  const roomName = (scope: string, i: number): string => {
    const chat = scope.startsWith('c:') ? scope.slice(2) : '';
    const s = hide ? undefined : data.sentences.find((x) => x.srcChat === chat && (x.srcRoom || x.srcName));
    return s ? [s.srcName, s.srcRoom].filter(Boolean).join(' · ') : `채팅 ${i + 1}`;
  };
  const save = async (fn: () => void, done: string) => {
    const before = JSON.stringify({ lu: data.lexUser, c: data.cards.map((c) => c.meaningKo) });
    fn();
    if (!(await app.save('core'))) {
      const b = JSON.parse(before);
      data.lexUser = b.lu;
      data.cards.forEach((c, i) => (c.meaningKo = b.c[i]));
      app.toast('저장하지 못했어요. 다시 눌러 주세요.');
    } else app.toast(done);
    rerender();
  };

  const edit = (s: UserSense) => {
    const input = h('input.field', { id: 'md-input', value: s.ko, maxlength: MEANING_MAX, 'aria-label': '뜻' }) as HTMLInputElement;
    const n = cardsOfSense(data, s).filter((c) => c.meaningKo === s.ko).length;
    app.sheet((close) => [
      h('h3', { id: 'md-edit' }, `‘${shown(s.exprId)}’의 뜻 고치기`),
      input,
      h('p.muted', n ? `이 방에서 이 뜻으로 만든 카드 ${n}장도 함께 고쳐요. 다른 방과 내장 사전은 바뀌지 않아요.` : '다른 방과 내장 사전은 바뀌지 않아요.'),
      h(
        'div.row',
        { style: 'margin-top:12px' },
        btn('취소', close, 'grow', { id: 'md-cancel' }),
        btn(
          '저장',
          () => {
            const ko = cleanMeaning(input.value);
            if (!ko) return app.toast('뜻을 적어 주세요.');
            close();
            if (ko === s.ko) return;
            let changed = 0;
            void save(() => (changed = editSense(data, s, ko, app.store.now())), '뜻을 고쳤어요.').then(() => changed > 0 && app.toast(`뜻을 고쳤어요. 카드 ${changed}장도 함께 고쳤어요.`));
          },
          'grow pri',
          { id: 'md-save' },
        ),
      ),
    ]);
  };
  const remove = async (s: UserSense) => {
    const n = cardsOfSense(data, s).length;
    if (!(await app.confirm(`‘${shown(s.exprId)}’의 이 뜻을 지울까요?`, `${s.ko}\n\n${n ? `이 뜻으로 만든 카드 ${n}장과 문장은 그대로 남아요. ` : ''}다음에 같은 표현을 만나면 이 뜻을 먼저 권하지 않아요.`, '지우기', true))) return;
    void save(() => void removeSense(data, s), '뜻을 지웠어요.');
  };

  const row = (s: UserSense) => {
    const cards = cardsOfSense(data, s);
    const ex = cards.length ? data.sentences.find((x) => x.id === cards[0].sentenceId) : undefined;
    return h(
      'div.md-row',
      { 'data-expr': s.exprId, 'data-sense': s.senseId },
      h('div.grow', h('div.md-term', { lang: 'en' }, shown(s.exprId)), h('div.md-ko', s.ko), h('div.tiny', `${s.senseId.startsWith('u.') ? '내가 적은 뜻' : '사전에서 고른 뜻'} · 카드 ${cards.length}장`), ex ? h('div.md-ex', { lang: 'en' }, ex.en) : null),
      h('div.md-acts', btn('고치기', () => edit(s), 'sm', { 'data-edit': s.exprId }), btn('지우기', () => remove(s), 'sm ghost danger', { 'data-del': s.exprId })),
    );
  };

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('내 사전', { back: true }),
    h(
      'main.fade',
      h('p.muted', { id: 'md-info', style: 'margin:0 2px 10px' }, total ? `뜻 확인에서 고르거나 적은 뜻 ${total}개예요. 채팅마다 따로 보관하고, 같은 채팅에서 같은 표현을 만나면 먼저 권해요.` : '아직 남긴 뜻이 없어요. 표현을 찾다가 뜻을 고르거나 직접 적으면 여기에 모여요.'),
      groups.map((g, i) =>
        h(
          'section.card.md-group',
          { 'data-scope': g.scope },
          h('div.md-room', roomName(g.scope, i), h('span.tiny', ` · 뜻 ${g.senses.length}개`)),
          g.senses.map(row),
          g.muted.length
            ? h(
                'div.md-muted',
                h('div.tiny', '다시 묻지 않기로 한 표현'),
                g.muted.map((m) => h('div.md-mute', h('span.grow', { lang: 'en' }, shown(m.exprId)), btn('다시 묻기', () => save(() => void unmute(data, m.exprId, m.scope), '다음부터 다시 물어요.'), 'sm', { 'data-unmute': m.exprId }))),
              )
            : null,
        ),
      ),
      h('p.tiny', { style: 'margin-top:12px' }, '백업에는 내 사전이 함께 들어가요. 예문은 따로 저장하지 않고, 서재에 담은 문장을 보여 줘요.'),
    ),
  );
}
