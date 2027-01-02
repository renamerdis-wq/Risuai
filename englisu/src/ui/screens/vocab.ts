import { openDict } from '../dictSheet';
import { markExpr } from '../markExpr';
import { grammarView } from '../grammarView';
import { baseLabel, cardGrammar } from '../../core/cardBase';
import { scopeOfChat } from '../../core/lexUser';
import { alternatesFor, buildQuestion, cardKind, gradeTyped } from '../../core/cards';
import { addDays, shortDate } from '../../core/dates';
import { renameSource, sameSource, sourceLine, sourceMode, sourceSearchText, SRC_MAX, type SourceMode } from '../../core/source';
import { dueCards, newCards } from '../../core/srs';
import { vocabCounts } from '../../core/stats';
import { startSession } from '../../core/store';
import type { Card, Sentence } from '../../core/types';
import type { App } from '../app';
import { btn, chip, h } from '../dom';
import { setSourceMode } from '../flows';
import { mascot } from '../mascot';
import { editCard, KNOWN_LINE } from './quiz';

type Filter = 'all' | 'due' | 'new' | 'later' | 'known';

/** 카드 옆에 붙는 상태 칩. 출제할 수 없는 카드는 날짜 대신 보류 이유를 보여 준다 */
function dueLabel(c: Card, s: Sentence | undefined, today: string): [string, string] {
  if (c.known) return ['이미 알아요', 'ok'];
  if (!s || !s.en) return ['보류 · 문장 없음', 'warn'];
  if (!c.active) return ['보류 · 출제 꺼짐', 'warn'];
  if (c.srs.stage < 0 || !c.srs.due) return ['새 카드', 'acorn'];
  if (c.srs.due <= today) return ['오늘 복습', 'pri'];
  if (c.srs.due === addDays(today, 1)) return ['내일 복습', ''];
  return [`${shortDate(c.srs.due)} 복습`, ''];
}

/** 출처 별칭 붙이기·고치기. 같은 출처의 문장에도 함께 적용한다 */
export function editSource(app: App, s: Sentence, onDone: () => void): void {
  const data = app.store.data;
  const group = sameSource(data, s);
  const field = (id: string, value: string, placeholder: string) => h('input.field', { id, type: 'text', value, maxlength: SRC_MAX, placeholder, autocomplete: 'off' }) as HTMLInputElement;
  const name = field('src-name', s.srcName || '', '예: 미나');
  const room = field('src-room', s.srcRoom || '', '예: 비 오는 날의 약속');
  const others = Math.max(group.name.length, group.room.length) - 1;
  app.sheet((close) => [
    h('h3', '출처 별칭'),
    h('p.muted', '어디서 만난 표현인지 알아보기 쉽게 이름을 붙여요. 비워 두면 지워져요.'),
    h('label.tiny', { for: 'src-name' }, '캐릭터 별칭'),
    name,
    h('label.tiny', { for: 'src-room', style: 'display:block;margin-top:10px' }, '채팅 별칭'),
    room,
    others > 0 ? h('p.tiny', { id: 'src-others' }, `같은 출처에서 담은 다른 문장 ${others}개에도 함께 적용돼요.`) : null,
    h('p.tiny', '이름은 이 기기의 학습 자료와 백업 파일에만 들어가요. 자랑 카드와 AI 요청에는 넣지 않아요.'),
    h(
      'div.row',
      { style: 'margin-top:14px' },
      btn('취소', close, 'grow'),
      btn(
        '저장',
        async () => {
          renameSource(data, s, { name: name.value, room: room.value });
          await app.save('core');
          close();
          onDone();
        },
        'pri grow',
        { id: 'src-save' },
      ),
    ),
  ]);
}

/** 지금 연습: 그 자리에서 한 번 써 본다. 기록·복습일·보상은 바뀌지 않는다 */
function practice(app: App, c: Card, s: Sentence): void {
  const q = buildQuestion(c, s);
  const input = h('input.blank', { id: 'vp-input', type: 'text', lang: 'en', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, enterkeyhint: 'done', 'aria-label': '연습 빈칸', style: `width:${Math.max(6, q.target.length + 3)}ch` }) as HTMLInputElement;
  const line = h('div.en.q-line', { id: 'vp-line' }, q.before, input, q.after);
  const msg = h('div.tiny', { id: 'vp-msg', role: 'status', 'aria-live': 'polite', style: 'min-height:20px;margin-top:8px' });
  const check = () => {
    const v = gradeTyped(input.value, q.target, alternatesFor(c, q.range), true);
    if (v.kind === 'incomplete') return;
    if (v.kind === 'correct') {
      line.replaceChildren(q.before, h('mark', q.target), q.after);
      msg.textContent = '맞았어요! 연습이라 기록은 그대로예요.';
      show.remove();
      ok.remove();
    } else msg.textContent = v.kind === 'alternate' ? v.messageKo || '' : '조금 달라요. 다시 써 볼까요?';
  };
  const ok = btn('확인', check, 'pri grow', { id: 'vp-check' });
  const show = btn(
    '정답 보기',
    () => {
      line.replaceChildren(q.before, h('mark', q.target), q.after);
      msg.textContent = '정답을 확인했어요. 연습이라 기록은 그대로예요.';
      show.remove();
      ok.remove();
    },
    'grow',
    { id: 'vp-show' },
  );
  input.addEventListener('keydown', (e) => e.key === 'Enter' && check());
  app.sheet((close) => [
    h('div', { id: 'vocab-practice' }, h('h3', '지금 연습'), h('p.muted', c.meaningKo), h('div.card.flat', line, s.ko && s.link === 'confirmed' ? h('div.ko', { style: 'margin-top:8px' }, s.ko) : null), msg, h('p.tiny', '연습은 복습 날짜와 도토리에 영향을 주지 않아요.'), h('div.row', { style: 'margin-top:10px' }, show, ok), btn('닫기', close, 'block ghost', { style: 'margin-top:8px' })),
  ]);
  setTimeout(() => input.focus(), 60);
}

/** 단어장: 오늘 볼 카드부터 보여 주고, 표현 · 뜻 · 출처 · 다음 복습일을 함께 적는다 */
export function vocab(app: App): HTMLElement {
  const data = app.store.data;
  const today = app.store.today();
  const st: { f: Filter; q: string } = (app.scratch.vocab ??= { f: 'all', q: '' });
  if (!['all', 'due', 'new', 'later', 'known'].includes(st.f)) st.f = 'all';
  const smap = app.store.sentenceMap();
  const counts = vocabCounts(data.cards, data.reviews);
  const mode: SourceMode = sourceMode(data.settings);
  const rerender = () => void app.render();
  const due = dueCards(data.cards, smap, today);
  const fresh = newCards(data.cards, smap);
  const known = data.cards.filter((c) => c.known);
  // (2.10.1) 복습 예정: 한 번 이상 풀어서 다음 복습 날짜를 기다리는 카드(오늘 복습 · 새 카드 · 이미 알아요가 아닌 것).
  // 위의 칸들을 더하면 전체 카드 수가 된다(예전에는 이 카드들이 어느 칸에도 없어 합이 맞지 않았다).
  const pickedIds = new Set([...due.map((c) => c.id), ...fresh.map((c) => c.id)]);
  const later = data.cards.filter((c) => !c.known && !pickedIds.has(c.id));
  const laterIds = new Set(later.map((c) => c.id));
  const dueIds = new Set(due.map((c) => c.id));
  const freshIds = new Set(fresh.map((c) => c.id));
  const q = st.q.trim().toLowerCase();
  const baseMemo = new Map<string, string | undefined>();
  const baseOf = (c: Card) => (baseMemo.has(c.id) ? baseMemo.get(c.id) : (baseMemo.set(c.id, baseLabel(c, smap.get(c.sentenceId))), baseMemo.get(c.id)));
  const srcOf = (c: Card) => {
    const s = smap.get(c.sentenceId);
    return s ? sourceLine(s, mode) || s.work : '';
  };
  const list = data.cards
    .filter((c) => (st.f === 'all' ? true : st.f === 'known' ? c.known : st.f === 'later' ? laterIds.has(c.id) : st.f === 'due' ? dueIds.has(c.id) : freshIds.has(c.id)))
    // 기본형으로도 찾는다(L20): sit down 으로 sat down · sitting down 을 찾는다. 기록은 합치지 않는다.
    .filter((c) => !q || c.answer.toLowerCase().includes(q) || (baseOf(c) || '').toLowerCase().includes(q) || c.meaningKo.includes(q) || sourceSearchText(smap.get(c.sentenceId), mode).includes(q) || (smap.get(c.sentenceId)?.work || '').toLowerCase().includes(q))
    .sort((a, b) => (a.known !== b.known ? (a.known ? 1 : -1) : (a.srs.due || '9') < (b.srs.due || '9') ? -1 : 1));

  const detail = (c: Card) => {
    const s = smap.get(c.sentenceId);
    const logs = data.reviews.filter((r) => r.cardId === c.id && r.first !== 'skipped').sort((a, b) => (a.at < b.at ? -1 : 1));
    const last = logs[logs.length - 1];
    const cleanDays = new Set(logs.filter((r) => r.first === 'correct' && !r.hint).map((r) => r.date)).size;
    const [label, cls] = dueLabel(c, s, today);
    const src = s ? sourceLine(s, mode) : '';
    const usable = !!s && !!s.en;
    app.sheet((close) => [
      h('div.row', chip(cardKind(c) === 'vocab' ? '어휘' : '표현', 'pri'), chip(label, cls), s ? chip(s.work) : null),
      h('h3.en', { style: 'font-size:22px;margin-top:10px' }, c.answer),
      grammarView(cardGrammar(c, s), c.answer, 'v-grammar'),
      h('div.ko.lead', c.meaningKo),
      c.usageKo ? h('p.muted', c.usageKo) : null,
      s ? h('div.card.flat', h('div.tiny', '예문'), h('div.en', { id: 'v-example', style: 'font-size:16px' }, markExpr(s.en, c.start, c.end, c.exprId)), s.ko && s.link !== 'none' ? h('div.ko', s.ko, s.link === 'unconfirmed' ? h('span.tiny', { id: 'v-refko' }, ' · 참고 번역') : null) : null) : null,
      h(
        'div.card.flat',
        { id: 'v-facts' },
        s && mode !== 'hide'
          ? h('div.kv', h('span', '출처'), h('b', { id: 'v-src', style: 'text-align:right;overflow-wrap:anywhere' }, src || '이름 없음', ' ', h('button.linkbtn', { type: 'button', id: 'v-src-edit', onclick: () => (close(), editSource(app, s, () => (rerender(), detail(c)))) }, s.srcName || s.srcRoom ? '고치기' : '별칭 붙이기')))
          : null,
        h('div.kv', h('span', '지난 풀이'), h('b', { id: 'v-last' }, last ? shortDate(last.date) : '아직 풀지 않았어요')),
        h('div.kv', h('span', '힌트 없이 바로 맞힌 날'), h('b', { id: 'v-clean' }, `${cleanDays}일`)),
        h('div.kv', h('span', '다음 복습'), h('b', { id: 'v-next' }, c.known ? '자동 복습 멈춤' : label)),
      ),
      c.known ? h('p.tiny', KNOWN_LINE) : null,
      h(
        'div.stack',
        usable ? btn('지금 연습', () => (close(), practice(app, c, s!)), 'block', { id: 'v-practice' }) : null,
        btn(
          c.known ? '복습 재개' : '이미 알아요',
          async () => {
            c.known = !c.known;
            // 다시 시작하면: 풀어 본 카드는 오늘 복습으로, 한 번도 풀지 않은 카드는 새 카드로 돌아간다.
            if (!c.known && c.srs.stage >= 0) c.srs.due = today;
            await app.save('core');
            close();
            app.toast(c.known ? '자동 복습을 멈췄어요. 단어장에는 그대로 있어요.' : '복습에 다시 넣었어요.');
            rerender();
          },
          'block' + (c.known ? ' pri' : ''),
          { id: 'v-known-toggle' },
        ),
        s ? btn('리수독해에서 보기', () => (close(), app.go('reading', { id: s.id })), 'block') : null,
        s ? btn('카드 수정', () => (close(), editCard(app, c, s, rerender)), 'block ghost') : null,
      ),
    ]);
  };

  const listEl = h(
    'div.list',
    list.map((c) => {
      const s = smap.get(c.sentenceId);
      const [label, cls] = dueLabel(c, s, today);
      const src = srcOf(c);
      return h('button.item.vrow', { type: 'button', onclick: () => detail(c) }, h('div.grow', h('div.t.en', { style: 'font-size:17px' }, c.answer), baseOf(c) ? h('div.s.vbase', { lang: 'en' }, '기본형 ', h('b.en', baseOf(c)!)) : null, h('div.s', c.meaningKo), src ? h('div.s.vsrc', src) : null), chip(label, cls));
    }),
  );

  const tile = (f: Exclude<Filter, 'all'>, n: number, name: string) =>
    h('button.vtile' + (st.f === f ? '.on' : ''), { type: 'button', id: 'v-' + f, 'aria-pressed': st.f === f ? 'true' : 'false', onclick: () => ((st.f = st.f === f ? 'all' : f), rerender()) }, h('b', String(n)), h('span', name));

  // 출처 이름을 어떻게 할지 아직 정하지 않았고 채팅에서 담은 문장이 있으면 한 번 묻는다.
  const askSource =
    data.settings.sourceNames === undefined && data.sentences.some((s) => s.src === 'chat')
      ? h(
          'div.card.flat',
          { id: 'src-ask' },
          h('b', '표현 아래에 출처를 적어 둘까요?'),
          h('p.tiny', '“캐릭터 · 채팅방”처럼 어디서 만난 표현인지 보여 줘요. 이름을 읽어서 적으면 문장을 담을 때마다 그 채팅의 캐릭터 이름과 채팅방 이름을 함께 적어요. 이름은 이 기기의 학습 자료와 백업 파일에만 들어가고, 자랑 카드와 AI 요청에는 넣지 않아요. 설정에서 언제든 바꿀 수 있어요.'),
          h(
            'div.row.wrap',
            btn('이름 읽어서 적기', async () => (await setSourceMode(app, 'read'), rerender()), 'sm pri', { id: 'src-ask-read' }),
            btn('내가 별칭 붙이기', async () => (await setSourceMode(app, 'alias'), rerender()), 'sm', { id: 'src-ask-alias' }),
            btn('표시 안 함', async () => (await setSourceMode(app, 'hide'), rerender()), 'sm ghost', { id: 'src-ask-hide' }),
          ),
        )
      : null;

  const listTitle = { all: `전체 카드 ${data.cards.length}장`, due: `오늘 복습 ${due.length}장`, new: `새 카드 ${fresh.length}장`, later: `복습 예정 ${later.length}장`, known: `이미 알아요 ${known.length}장` }[st.f];
  const emptyText = { all: '아직 카드가 없어요.', due: '오늘 복습할 카드가 없어요.', new: '새 카드가 없어요.', later: '복습을 기다리는 카드가 없어요.', known: '‘이미 알아요’로 옮긴 카드가 없어요.' }[st.f];

  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('단어장'),
    h(
      'main.fade',
      // '이미 알아요'는 그런 카드가 있을 때만 넷째 칸으로 보인다(없으면 세 칸).
      h('div.vtiles' + (known.length ? '.four' : ''), { id: 'v-tiles' }, tile('due', due.length, '오늘 복습'), tile('new', fresh.length, '새 카드'), tile('later', later.length, '복습 예정'), known.length || st.f === 'known' ? tile('known', known.length, '이미 알아요') : null),
      due.length
        ? btn(
            `오늘 복습 시작 (${due.length}장)`,
            async () => {
              data.session = startSession(data, today, { only: due.map((c) => c.id), as: 'review' });
              await app.save('settings');
              app.go('quiz');
            },
            'pri block',
            { id: 'v-start', style: 'margin-top:10px' },
          )
        : null,
      askSource,
      h(
        'details.vstats',
        { id: 'v-stats' },
        h('summary', '학습 통계 · 전체 수집 카드 ', h('b', String(counts.expressions)), '장'),
        h('div.kv', h('span', '한 단어 카드'), h('b', { id: 'v-single' }, `${counts.single}장`)),
        h('div.kv', h('span', '여러 단어 표현'), h('b', { id: 'v-multi' }, `${counts.multi}장`)),
        h('div.kv', h('span', '학습한 낱말'), h('b', { id: 'v-learned' }, `${counts.learnedWords}종`)),
        h('div.kv', h('span', '숙달한 낱말'), h('b', { id: 'v-mastered' }, `${counts.masteredWords}종`)),
        h('p.tiny', '여러 단어 표현을 풀면 표현 기록에 남아요. 낱말 통계는 한 단어 카드로 집계해요. 숙달은 서로 다른 두 날에 힌트 없이 맞히고 그중 한 번이 첫 학습 7일 뒤일 때만 세요. ‘이미 알아요’ 표시만으로는 숙달이 늘지 않아요. 추정 어휘량은 제공하지 않아요.'),
      ),
      data.cards.length > 8
        ? h('input.field', {
            type: 'search',
            style: 'margin-top:10px',
            placeholder: mode === 'hide' ? '표현·뜻 검색' : '표현·뜻·출처 검색',
            value: st.q,
            onchange: (e: Event) => ((st.q = (e.target as HTMLInputElement).value), rerender()),
          })
        : null,
      // 사전에서 찾기(L19 1단계): 기기 안의 사전만 본다. 검색창에 적은 말이 영어 낱말 · 짧은 표현이면 그 말로 연다.
      h('div.row', { style: 'margin-top:10px' }, h('span.grow'), btn('🔎 사전에서 찾기', async () => openDict(app, { query: st.q, scope: scopeOfChat((await app.host.chatKey().catch(() => null)) || '') }), 'sm ghost', { id: 'v-dict' })),
      h('div.sec', { id: 'v-list-title' }, listTitle, st.f !== 'all' ? h('button.linkbtn', { type: 'button', id: 'v-all', style: 'margin-left:8px', onclick: () => ((st.f = 'all'), rerender()) }, '전체 보기') : null),
      list.length ? listEl : h('div.empty', mascot('hungry', 96), h('p', q ? '찾는 카드가 없어요.' : emptyText), st.f === 'all' && !q ? btn('오늘의 표현 담기', () => app.go('find'), 'pri') : null),
    ),
  );
}
