import type { ExpressionCandidate } from '../../core/analysis';
import { findDuplicateCard, makeCardFromCandidate, makeManualCard } from '../../core/cards';
import { shortDate } from '../../core/dates';
import { startSession } from '../../core/store';
import type { Card, Sentence } from '../../core/types';
import { tokenize } from '../../core/text';
import { sourceLine, sourceMode } from '../../core/source';
import { noteOpen, syncBook } from '../../core/book';
import type { App } from '../app';
import { SHOP } from '../mascotAssets';
import { showUnlocks } from './book';
import { btn, chip, h } from '../dom';
import { analysisConsent, requestNumber } from '../flows';
import { confirmDeleteSentences } from './library';
import { editCard } from './quiz';

const KO_LABEL = { existing: '기존 번역', ai: 'AI 해석', user: '내 번역' } as const;

/** 리수독해: 원문, 접힌 번역, 표현 설명, 원문 속 위치 */
export function reading(app: App, params: Record<string, any>): HTMLElement {
  const data = app.store.data;
  const s = data.sentences.find((x) => x.id === params.id);
  const rerender = () => void app.render();
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('리수독해', { back: true }), h('main.fade', kids));
  if (!s) return frame(h('div.empty', h('p', '이 문장은 지워졌어요.')));
  // 수첩: 저장한 문장의 영문을 펼친 횟수. 화면에 들어올 때 한 번만 센다(다시 그리기는 세지 않는다).
  if (!params._opened) {
    params._opened = true;
    noteOpen(data, app.store.today(), s.id);
    const got = syncBook(data, SHOP, app.store.today());
    void app.save('core');
    if (got.length) setTimeout(() => showUnlocks(app, got), 400);
  }

  const st: { id: string; a?: number; b?: number; showKo: boolean } = app.scratch.read?.id === s.id ? app.scratch.read : (app.scratch.read = { id: s.id, showKo: false });
  const cards = data.cards.filter((c) => c.sentenceId === s.id);
  const pending: { ids: string[]; cands: ExpressionCandidate[] } | undefined = app.scratch.analysis;
  const myN = pending ? requestNumber(pending.ids.indexOf(s.id)) : '';
  const cands = pending && pending.ids.includes(s.id) ? pending.cands.filter((c) => c.sentenceN === myN) : [];
  const others = pending ? pending.ids.filter((id) => id !== s.id && pending.cands.some((c) => c.sentenceN === requestNumber(pending.ids.indexOf(id)))) : [];

  /* ----- 한글 책갈피: 영문이 연결될 때까지 출제 보류 ----- */
  if (!s.en) {
    const en = h('textarea.field', { placeholder: '이 대목의 영어 원문을 붙여넣어 주세요' }) as HTMLTextAreaElement;
    return frame(
      h('div.card', chip('한글 책갈피', 'warn'), h('div.ko.lead', { style: 'margin-top:8px' }, s.ko || ''), h('div.muted', { style: 'margin-top:6px' }, '영어 원문이 연결될 때까지 문제로 내지 않아요. 역번역을 원문으로 쓰지 않아요.')),
      h('label.lab', '영문 직접 추가'),
      en,
      h(
        'div.stack',
        { style: 'margin-top:12px' },
        btn(
          '영문 연결하기',
          async () => {
            if (!en.value.trim()) return app.toast('영문을 붙여넣어 주세요.');
            s.en = en.value.replace(/\s+/g, ' ').trim();
            s.koSource = 'user';
            s.link = 'confirmed';
            await app.save('core');
            rerender();
          },
          'pri block',
        ),
        btn('책갈피 삭제', async () => (await confirmDeleteSentences(app, [s.id])) && app.back(), 'block ghost danger'),
      ),
    );
  }

  /* ----- 원문: 단어를 눌러 범위 선택 ----- */
  const tokens = tokenize(s.en);
  const lo = st.a !== undefined ? Math.min(st.a, st.b ?? st.a) : -1;
  const hi = st.a !== undefined ? Math.max(st.a, st.b ?? st.a) : -1;
  const selStart = lo >= 0 ? tokens[lo].start : -1;
  const selEnd = hi >= 0 ? tokens[hi].end : -1;
  const inCard = (t: { start: number; end: number }) => cards.some((c) => t.start >= c.start && t.end <= c.end);
  const enBox = h(
    'div.en',
    { style: 'font-size:21px;line-height:1.75' },
    tokens.map((t, i) =>
      t.word
        ? h(
            'span.tok.w' + (i >= lo && i <= hi ? '.sel' : '') + (inCard(t) ? '.has' : ''),
            {
              role: 'button',
              tabindex: '0',
              onclick: () => {
                if (st.a === undefined || st.b !== undefined) {
                  st.a = i;
                  st.b = undefined;
                } else st.b = i;
                rerender();
              },
            },
            t.text,
          )
        : h('span.tok' + (i > lo && i < hi ? '.sel' : ''), t.text),
    ),
  );

  /* ----- 번역 ----- */
  const editKo = () =>
    app.sheet((close) => {
      const ta = h('textarea.field', { value: s.ko || '' }) as HTMLTextAreaElement;
      return [
        h('h3', '뜻 수정'),
        ta,
        h(
          'div.row',
          { style: 'margin-top:12px' },
          btn('취소', close, 'grow'),
          btn(
            '저장',
            async () => {
              s.ko = ta.value.trim() || undefined;
              s.koSource = s.ko ? 'user' : undefined;
              s.link = s.ko ? 'confirmed' : 'none';
              await app.save('core');
              close();
              rerender();
            },
            'grow pri',
          ),
        ),
      ];
    });
  const koBox =
    s.link === 'unconfirmed'
      ? h(
          'div.card.flat',
          { id: 'ref-ko' },
          h('b', '참고 번역'),
          h('div.tiny', { style: 'margin:6px 0' }, '길이로 맞춘 번역이라 이 문장의 뜻과 다를 수 있어요. 확인하지 않아도 학습할 수 있어요.'),
          h('div.ko', { style: 'color:inherit' }, s.ko || ''),
          h(
            'div.row.wrap',
            { style: 'margin-top:10px' },
            btn('번역이 맞아요', async () => ((s.link = 'confirmed'), await app.save('core'), rerender()), 'sm'),
            btn('번역 고치기', editKo, 'sm'),
            btn('번역 떼기', async () => ((s.ko = undefined), (s.koSource = undefined), (s.link = 'none'), await app.save('core'), rerender()), 'sm'),
          ),
        )
      : s.ko
        ? st.showKo
          ? h('div', { style: 'margin-top:12px' }, h('div.ko.lead', s.ko), h('div.row', { style: 'margin-top:4px' }, chip(KO_LABEL[s.koSource || 'existing']), btn('뜻 수정', editKo, 'sm ghost'), btn('접기', () => ((st.showKo = false), rerender()), 'sm ghost')))
          : btn('뜻 보기', () => ((st.showKo = true), rerender()), 'sm', { style: 'margin-top:12px' })
        : btn('뜻 직접 적기', editKo, 'sm ghost', { style: 'margin-top:8px' });

  /* ----- 선택한 범위로 카드 만들기 ----- */
  let maker: HTMLElement | null = null;
  if (selStart >= 0) {
    const picked = s.en.slice(selStart, selEnd);
    const dup = findDuplicateCard(cards, s.id, selStart, selEnd);
    const meaning = h('input.field', { placeholder: '뜻 (예: 한숨을 내쉬다)' }) as HTMLInputElement;
    const hint = h('input.field', { placeholder: '(선택) 힌트 — 정답이 들어가지 않게' }) as HTMLInputElement;
    maker = h(
      'div.card.soft',
      h('div.tiny', st.b === undefined ? '끝 단어를 한 번 더 누르면 여러 단어를 고를 수 있어요.' : '선택한 표현'),
      h('div.en', { style: 'font-weight:700' }, picked),
      dup
        ? h('p.muted', '이미 같은 범위의 카드가 있어요.')
        : [
            h('label.lab', '뜻 직접 적기'),
            meaning,
            h('div', { style: 'height:8px' }),
            hint,
            btn(
              '빈칸 카드 만들기',
              async () => {
                try {
                  await app.ensureStorage();
                  data.cards.push(makeManualCard({ sentence: s, start: selStart, end: selEnd, meaningKo: meaning.value, hintKo: hint.value }, app.store.clock));
                } catch (e) {
                  return app.toast((e as Error).message);
                }
                st.a = st.b = undefined;
                if (await app.save('core')) app.toast('카드를 만들었어요. 외부로 보낸 것은 없어요.');
                rerender();
              },
              'pri block',
              { style: 'margin-top:12px' },
            ),
          ],
    );
  }

  /* ----- AI 분석 후보 ----- */
  const addCand = async (c: ExpressionCandidate, start?: number) => {
    const card = makeCardFromCandidate(s, c, start, app.store.clock);
    if (!card) return app.toast('위치를 먼저 골라 주세요.');
    if (findDuplicateCard(cards, s.id, card.start, card.end)) return app.toast('이미 같은 카드가 있어요.');
    await app.ensureStorage();
    data.cards.push(card);
    pending!.cands = pending!.cands.filter((x) => x !== c);
    await app.save('core');
    rerender();
  };
  const candBox = cands.length
    ? [
        h('div.sec', 'AI 분석 · 카드로 만들 표현을 골라요'),
        cands.map((c) =>
          h(
            'div.card',
            h('div.row', h('div.en.grow', { style: 'font-weight:700;font-size:17px' }, c.quote), c.estLevel ? chip(`AI 추정 ${c.estLevel}`) : null),
            h('div.ko.lead', c.meaningKo),
            c.usageKo ? h('div.muted', c.usageKo) : null,
            c.register && c.register !== 'neutral' ? h('div.tiny', `쓰임새: ${c.register}`) : null,
            c.start === undefined
              ? h('div.banner.warn', '같은 구절이 여러 번 나와요. 위치를 골라 주세요.', h('div.row.wrap', { style: 'margin-top:8px' }, c.positions.map((p, i) => btn(`${i + 1}번째`, () => addCand(c, p), 'sm'))))
              : btn('카드 만들기', () => addCand(c), 'sm pri', { style: 'margin-top:10px' }),
          ),
        ),
      ]
    : null;

  /* ----- 이 문장의 카드 ----- */
  const cardRow = (c: Card) =>
    h(
      'button.item',
      { type: 'button', onclick: () => editCard(app, c, s as Sentence, rerender) },
      h('div.grow', h('div.t.en', { style: 'font-size:16px' }, c.answer), h('div.s', `${c.meaningKo}${c.usageKo ? ' · ' + c.usageKo : ''}`)),
      chip(c.known ? '아는 표현' : c.srs.stage < 0 ? '새 카드' : c.srs.due ? `${shortDate(c.srs.due)} 복습` : '', c.known ? 'ok' : c.srs.stage < 0 ? 'acorn' : 'pri'),
    );

  return frame(
    h('div.row', chip(s.work, 'pri'), s.sample ? chip('가상 예문') : null, h('span.grow'), btn('삭제', async () => (await confirmDeleteSentences(app, [s.id])) && app.back(), 'sm ghost danger')),
    sourceLine(s, sourceMode(data.settings)) ? h('div.tiny', { id: 'rd-src', style: 'margin:6px 2px 0;overflow-wrap:anywhere' }, '출처 · ' + sourceLine(s, sourceMode(data.settings))) : null,
    h('div.card', enBox, koBox),
    h('p.tiny', '단어를 눌러 표현을 고르세요. 밑줄은 이미 카드가 있는 부분이에요.'),
    maker,
    candBox,
    others.length ? btn(`분석한 다른 문장 보기 (${others.length})`, () => app.replace('reading', { id: others[0] }), 'block') : null,
    cards.length ? [h('div.sec', '이 문장의 표현'), h('div.list', cards.map(cardRow))] : null,
    h(
      'div.stack',
      { style: 'margin-top:16px' },
      cards.some((c) => !c.known)
        ? btn(
            '이 문장 지금 풀기',
            async () => {
              data.session = startSession(data, app.store.today(), { only: cards.filter((c) => !c.known).map((c) => c.id) });
              await app.save('settings');
              app.go('quiz');
            },
            'pri block',
          )
        : null,
      btn(
        'AI로 이 문장 분석',
        () =>
          analysisConsent(app, 'analyze', [{ n: requestNumber(0), en: s.en, ko: s.link === 'confirmed' ? s.ko : undefined }], (r) => {
            app.scratch.analysis = { ids: [s.id], cands: r.cands };
            if (!r.cands.length) app.toast('추천할 표현을 찾지 못했어요. 직접 골라 볼까요?');
            rerender();
          }),
        'block',
      ),
    ),
  );
}
