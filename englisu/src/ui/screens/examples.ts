/**
 * L29 · 내장 예문으로 공부하기: 오늘 목표에서 아직 비어 있는 자리만큼, 내 수준의 예문을 직접 골라 담고 푼다.
 * 기록이 남지 않는 체험과 다르다는 것을 고르기 전에 밝힌다. 채팅을 읽지 않고 AI 요청도 없다.
 * 처음에는 아무것도 고르지 않은 상태다. [선택한 N장 담고 풀기]를 눌러야 저장한다.
 */
import type { App } from '../app';
import { btn, chip, h, ICON } from '../dom';
import { mascot } from '../mascot';
import { makeManualCard } from '../../core/cards';
import { EXAMPLE_WORK, exampleCandidates, exampleBlank, exampleRoom, exampleStart, exampleTotal, type Example } from '../../core/examples';
import { mergeIntoSession, resumableSession, startSession } from '../../core/store';
import { learnerLevel, saveSentences } from '../flows';

export function examples(app: App): HTMLElement {
  const data = app.store.data;
  const today = app.store.today();
  const level = learnerLevel(app);
  const st: { sel: Set<string>; busy?: boolean; note?: string; ids?: string[] } = (app.scratch.examples ??= { sel: new Set<string>() });
  const rerender = () => void app.render();
  const room = exampleRoom(data, today);
  // 이번에 보여 줄 예문은 들어올 때 한 번 정한다(고르는 동안 목록이 바뀌지 않게). 남은 자리보다 많이 권하지 않는다.
  const all = exampleCandidates(data, level);
  st.ids ??= all.slice(0, room).map((e) => e.id);
  const list = st.ids.map((id) => all.find((e) => e.id === id)).filter(Boolean) as Example[];
  const sel = st.sel;
  for (const id of [...sel]) if (!list.some((e) => e.id === id)) sel.delete(id);
  const n = sel.size;
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('내장 예문으로 공부하기', { back: true }), h('main.fade', { id: 'examples' }, ...kids));

  const save = async () => {
    if (st.busy || !n) return;
    st.busy = true;
    try {
      const picked = list.filter((e) => sel.has(e.id));
      const before = JSON.stringify({ c: data.cards.length, s: data.sentences.length });
      // 처음 담을 때는 저장 위치를 묻는다(saveSentences 가 묻는다). 임시로 계속해도 담기는 된다.
      const { saved, ok } = await saveSentences(app, picked.map((e) => ({ en: e.en, ko: e.ko, koSource: 'existing' as const, link: 'confirmed' as const, example: true })), EXAMPLE_WORK);
      const undo = (msg: string) => {
        const b = JSON.parse(before);
        data.cards.length = b.c;
        data.sentences.length = b.s;
        st.note = msg;
        rerender();
      };
      if (!ok) return undo('저장하지 못했어요. 고른 예문은 그대로 두었어요. 다시 눌러 주세요.');
      const made: string[] = [];
      picked.forEach((e, i) => {
        const sn = saved[i];
        // 같은 예문은 다시 만들지 않는다(연타 · 재진입).
        const existing = data.cards.find((c) => c.exampleId === e.id);
        if (existing) return void made.push(existing.id);
        const at = sn.en === e.en ? exampleStart(e) : -1;
        if (at < 0) return;
        const card = makeManualCard({ sentence: sn, start: at, end: at + e.answer.length, meaningKo: e.meaningKo }, app.store.clock);
        card.exampleId = e.id;
        card.estLevel = e.level;
        data.cards.push(card);
        made.push(card.id);
      });
      if (!made.length) return undo('카드를 만들지 못했어요.');
      // 풀던 묶음이 있으면 그대로 잇고, 없으면 오늘의 남은 계획을 시작한다(방금 담은 예문이 새 표현 자리에 들어간다).
      if (!resumableSession(data, today)) {
        const plan = startSession(data, today);
        data.session = plan.queue.some((id) => made.includes(id)) ? plan : startSession(data, today, { only: made });
      } else mergeIntoSession(data, today, made); // (L40-1) 풀던 묶음에 방금 담은 예문을 합친다
      if (!(await app.save('core', 'settings'))) return undo('저장하지 못했어요. 고른 예문은 그대로 두었어요. 다시 눌러 주세요.');
      delete app.scratch.examples;
      app.stack = [{ name: 'today' }];
      app.go('quiz');
    } finally {
      st.busy = false;
    }
  };

  const head = h(
    'div.uhead',
    { id: 'ex-head' },
    mascot('reading', 64),
    h(
      'div.grow',
      h('b', '잉수가 준비한 예문으로 공부해 볼까?'),
      h('div.tiny', { id: 'ex-how', style: 'margin-top:3px' }, '체험과 달라요: 담은 예문은 실제 카드로 저장되고 복습에도 나와요. 채팅을 읽지 않고 AI 요청도 없어요.'),
    ),
  );
  // 자료가 없는 것과 다 담은 것을 구분한다. 고를 것이 없을 때는 고르기 안내(위쪽 상자)를 보이지 않는다.
  const total = exampleTotal(level);
  const none = (id: string, title: string, sub: string) => frame(h('div.empty', { id: 'ex-none', 'data-why': id }, mascot(id === 'done' ? 'complete' : 'reading', 96), h('p', title), h('p.muted', sub)), h('div.stack', btn('오늘 화면으로', () => app.tab('today'), 'pri block')));
  if (!total) return none('unready', `아직 준비된 ${level} 예문이 없어요.`, '다른 수준의 예문으로 대신 채우지 않아요.');
  if (!all.length) return none('done', `${level} 예문 ${total}장을 모두 담았어요!`, '담은 예문은 리수서재에 있어요. 복습 때 다시 만나요.');
  if (!room) return none('full', '오늘은 예문으로 채울 자리가 없어요.', '오늘 목표만큼의 카드가 이미 준비돼 있거나, 새 표현을 넣지 않는 설정이에요.');
  const allOn = n === list.length;
  return frame(
    head,
    h('p.muted', { id: 'ex-room', style: 'margin:8px 2px 0' }, list.length < room ? `오늘 목표까지 ${room}장이 비어 있어요. ${level} 수준의 예문은 ${list.length}장 남았어요.` : `오늘 목표까지 비어 있는 ${room}장만큼 ${level} 수준의 예문을 골랐어요.`),
    st.note ? h('div.banner.warn', { id: 'ex-note', role: 'status' }, st.note) : null,
    h('div.row', { id: 'pick-row', style: 'margin:10px 0 4px;align-items:center' }, h('span.tiny.grow', { id: 'ex-count' }, allOn ? `${list.length}장 모두 선택` : `${list.length}장 중 ${n}장 선택`), btn(allOn ? '전체 해제' : '전체 선택', () => ((allOn ? sel.clear() : list.forEach((e) => sel.add(e.id))), rerender()), 'sm', { id: 'ex-all', 'aria-pressed': String(allOn) })),
    h(
      'div.ulist',
      list.map((e) => {
        const on = sel.has(e.id);
        const gap = exampleBlank(e) || { start: exampleStart(e), end: exampleStart(e) + e.answer.length };
        // 정답은 풀기 전에 보여 주지 않는다: 문장의 정답 자리는 빈칸으로 가린다.
        return h(
          'div.urow' + (on ? '.on' : ''),
          { 'data-ex': e.id },
          h('button.ucheck', { type: 'button', role: 'checkbox', 'aria-checked': String(on), 'aria-label': `${e.meaningKo} 예문 ${on ? '선택 해제' : '선택'}`, onclick: () => ((on ? sel.delete(e.id) : sel.add(e.id)), rerender()) }, h('span.check', { html: ICON.check })),
          h('div.grow.umain', { onclick: () => ((on ? sel.delete(e.id) : sel.add(e.id)), rerender()) }, h('div.en.uterm', { lang: 'en', style: 'font-weight:600' }, e.en.slice(0, gap.start), h('span.ex-gap', { 'aria-label': '빈칸' }, '＿＿'), e.en.slice(gap.end)), h('div.ko.uko', e.ko), h('div.row.wrap.utags', chip(EXAMPLE_WORK), chip(e.level), chip(e.meaningKo))),
        );
      }),
    ),
    h('div.actionbar', btn('돌아가기', () => app.back(), '', { id: 'ex-back' }), btn(n ? `선택한 ${n}장 담고 풀기` : '예문을 골라 주세요', save, 'pri', { id: 'ex-save', disabled: !n })),
  );
}
