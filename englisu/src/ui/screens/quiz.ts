import { buildQuestion, cardKind, gradeChoice, gradeTyped, hintStep, type Question } from '../../core/cards';
import { awardStudy } from '../../core/acorns';
import { gradeCard, learnedToday } from '../../core/srs';
import { deleteCard } from '../../core/store';
import type { Card, FirstResult, Sentence } from '../../core/types';
import { normalizeAnswer } from '../../core/text';
import type { App } from '../app';
import { btn, chip, h, icon } from '../dom';
import { mascot, type Mood } from '../mascot';

interface QState {
  cardId: string;
  q: Question;
  fresh: boolean;
  hintStep: number;
  hintUsed: boolean;
  first?: FirstResult;
  attempts: number;
  value: string;
  picked?: string;
  wrongPicks: string[];
  finished: boolean;
  restored: boolean;
  message?: { kind: 'ok' | 'bad' | 'info'; text: string };
  full: boolean;
  mood: Mood;
}

const KO_LABEL = { existing: '기존 번역', ai: 'AI 해석', user: '내 번역' } as const;

export function quiz(app: App): HTMLElement {
  const data = app.store.data;
  const session = data.session;
  const smap = app.store.sentenceMap();
  // 지워졌거나 출제할 수 없게 된 카드는 건너뛴다.
  while (session && session.queue.length) {
    const c = data.cards.find((x) => x.id === session.queue[0]);
    if (c && smap.get(c.sentenceId)?.en) break;
    session.queue.shift();
  }
  if (!session || !session.queue.length) return finish(app);

  const card = data.cards.find((x) => x.id === session.queue[0])!;
  const sentence = smap.get(card.sentenceId)!;
  let st: QState = app.scratch.quiz;
  if (!st || st.cardId !== card.id) {
    const fresh = card.srs.stage < 0;
    st = app.scratch.quiz = { cardId: card.id, q: buildQuestion(card, sentence, fresh, app.rng), fresh, hintStep: 0, hintUsed: false, attempts: 0, value: '', wrongPicks: [], finished: false, restored: false, full: false, mood: 'thinking' as Mood };
  }
  const q = st.q;
  const total = session.done.length + session.queue.length;
  const rerender = () => void app.render();

  /* ----- 결과 처리 ----- */
  const complete = async () => {
    const out = gradeCard(card, { first: st.first || 'correct', hint: st.hintUsed, mode: q.mode, today: app.store.today(), at: app.store.now() });
    const idx = data.cards.findIndex((x) => x.id === card.id);
    if (idx !== -1) data.cards[idx] = out.card;
    if (out.log) {
      data.reviews.push(out.log);
      // 오늘 처음 채점한 카드에만 도토리 한 알(같은 날 재시도는 더 주지 않는다).
      app.scratch.sessionAcorns = (app.scratch.sessionAcorns || 0) + awardStudy(data, app.store.today());
    }
    session.queue.shift();
    if (out.requeue && !session.retry.includes(card.id)) {
      session.retry.push(card.id);
      session.queue.push(card.id); // 이번 학습 끝에 한 번 더
    } else if (!session.done.includes(card.id)) session.done.push(card.id);
    delete app.scratch.quiz;
    await app.save('core', 'reviews', 'settings');
    rerender();
  };
  const skip = async () => {
    session.queue.shift();
    if (!session.skipped.includes(card.id)) session.skipped.push(card.id);
    delete app.scratch.quiz;
    await app.save('settings');
    rerender();
  };
  const reveal = () => {
    st.first ??= 'revealed';
    st.finished = true;
    st.restored = false;
    st.mood = 'wrong';
    st.message = { kind: 'info', text: '정답을 확인했어요. 이번 학습 끝에 한 번 더 볼게요.' };
    rerender();
  };
  const submitTyped = (raw: string) => {
    st.value = raw;
    const v = gradeTyped(raw, q.target, card.alternates);
    if (v.kind === 'incomplete') {
      // 입력 중에는 채점하지 않는다.
      if (normalizeAnswer(raw)) app.toast('조금 더 입력해 볼까요?');
      return;
    }
    st.attempts++;
    if (v.kind === 'correct') {
      st.first ??= 'correct';
      st.finished = st.restored = true;
      st.mood = 'correct';
      st.message = { kind: 'ok', text: st.first === 'correct' && !st.hintUsed ? '정답! 원문 그대로예요.' : '맞았어요!' };
    } else {
      st.first ??= v.kind === 'alternate' ? 'alternate' : 'wrong';
      st.mood = 'wrong';
      st.message = { kind: v.kind === 'wrong' ? 'bad' : 'info', text: v.messageKo };
    }
    rerender();
  };
  const submitChoice = () => {
    if (!st.picked) return;
    st.attempts++;
    if (gradeChoice(st.picked, q.target)) {
      st.first ??= 'correct';
      st.finished = st.restored = true;
      st.mood = 'correct';
      st.message = { kind: 'ok', text: st.first === 'correct' ? '정답!' : '맞았어요!' };
    } else {
      st.first ??= 'wrong';
      st.wrongPicks.push(st.picked);
      st.picked = undefined;
      st.mood = 'wrong';
      st.message = { kind: 'bad', text: card.hintKo || `뜻을 떠올려 보세요: ${card.meaningKo}` };
    }
    rerender();
  };
  const useHint = () => {
    st.hintStep++;
    st.hintUsed = true;
    if (hintStep(q.target, st.hintStep).reveal) reveal();
    else rerender();
  };

  /* ----- 문장 ----- */
  const before = !st.full && q.clause ? q.clause.before : q.before;
  const after = !st.full && q.clause ? q.clause.after : q.after;
  let input: HTMLInputElement | null = null;
  let blank: HTMLElement;
  if (st.finished) blank = h('span.blank.' + (st.restored ? 'ok' : 'bad'), q.target);
  else if (q.mode === 'choice') blank = h('span.blank', st.picked || '\u00A0');
  else {
    input = h('input.blank', {
      type: 'text',
      value: st.value,
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: false,
      enterkeyhint: 'done',
      'aria-label': '빈칸 답',
      style: `width:${Math.max(7, q.target.length + 2)}ch`,
      oninput: (e: Event) => (st.value = (e.target as HTMLInputElement).value),
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitTyped(input!.value);
        }
      },
      onfocus: () => {
        main.classList.add('typing');
        setTimeout(() => sentenceBox.scrollIntoView({ block: 'start', behavior: 'smooth' }), 250);
      },
      onblur: () => setTimeout(() => main.classList.remove('typing'), 200),
    }) as HTMLInputElement;
    blank = input;
  }
  const sentenceBox = h(
    'div.card',
    h('div.en', (!st.full && q.clause && before !== q.before ? '… ' : '') + before, blank, after + (!st.full && q.clause && after !== q.after ? ' …' : '')),
    q.clause
      ? h(
          'button.tiny',
          {
            type: 'button',
            style: 'margin-top:8px;color:var(--pri);font-weight:800',
            onclick: () => {
              st.full = !st.full;
              rerender();
            },
          },
          st.full ? '짧게 보기' : '전체 문장 보기',
        )
      : null,
  );

  /* ----- 단서 ----- */
  const words = q.target.trim().split(/\s+/).length;
  const NUM = ['', '한', '두', '세', '네', '다섯', '여섯'];
  const showKo = sentence.ko && sentence.link === 'confirmed';
  const clue = h(
    'div.q-clue',
    { style: 'margin:6px 2px 0' },
    showKo ? h('div.ko.q-context', sentence.ko!, ' ', h('span.tiny', `· ${KO_LABEL[sentence.koSource || 'existing']}`)) : null,
    h('div.ko.lead', { style: 'margin-top:6px' }, h('mark', card.meaningKo), q.mode === 'recall' && !st.finished ? ` → 원문에 나온 ${NUM[words] || words} 단어를 입력해 보세요.` : ''),
  );

  /* ----- 보기 ----- */
  const opts =
    q.mode === 'choice' && !st.finished
      ? h(
          'div.opts',
          q.options!.map((o, i) => {
            const wrong = st.wrongPicks.includes(o);
            return h(
              'button.opt' + (st.picked === o ? '.on' : '') + (wrong ? '.dim' : ''),
              {
                type: 'button',
                disabled: wrong,
                onclick: () => {
                  st.picked = o;
                  st.message = undefined;
                  rerender();
                },
              },
              h('span.n', '①②③④⑤'[i] || String(i + 1)),
              o,
            );
          }),
        )
      : null;

  /* ----- 피드백 ----- */
  const fb = st.message
    ? h(
        'div.fb.' + st.message.kind,
        st.message.text,
        st.finished ? [h('div.en', sentence.en.slice(0, card.start), h('mark', card.answer), sentence.en.slice(card.end)), sentence.ko && sentence.link === 'confirmed' ? h('div.ko', sentence.ko) : null, card.usageKo ? h('div.ko', { style: 'margin-top:6px' }, card.usageKo) : null] : null,
      )
    : null;
  const hintLine = st.hintStep > 0 && !st.finished ? h('div.hint', '힌트: ' + hintStep(q.target, st.hintStep).text) : null;

  /* ----- 아래 고정 버튼 ----- */
  let bar: HTMLElement;
  if (st.finished) {
    bar = h(
      'div.actionbar',
      st.restored
        ? null
        : btn('다시 풀기', () => {
            st.finished = false;
            st.value = '';
            st.picked = undefined;
            st.wrongPicks = [];
            st.message = undefined;
            st.hintStep = 0;
            if (q.mode === 'choice') st.q = { ...buildQuestion(card, sentence, false, app.rng) };
            rerender();
          }),
      btn(session.queue.length > 1 || (st.first !== 'correct' || st.hintUsed) ? '다음 문제' : '마무리', () => complete(), 'pri'),
    );
  } else if (q.mode === 'choice') {
    bar = h('div.actionbar', btn('제출', submitChoice, 'pri', { disabled: !st.picked }));
  } else {
    bar = h('div.actionbar.inline', btn(st.hintStep >= 2 ? '정답 보기' : '힌트', useHint), st.attempts >= 2 ? btn('정답 보기', reveal) : null, btn('제출', () => submitTyped(input?.value ?? st.value), 'pri'));
  }

  const menu = () =>
    app.sheet((close) => [
      h('h3', '이 카드'),
      h(
        'div.list',
        h('button.item', { type: 'button', onclick: () => (close(), editCard(app, card, sentence, rerender)) }, icon('edit'), h('div.grow', h('div.t', '카드 수정'), h('div.s', '뜻·힌트·보기를 고쳐요'))),
        h(
          'button.item',
          {
            type: 'button',
            onclick: async () => {
              close();
              card.known = true;
              await app.save('core');
              app.toast('아는 표현으로 옮겼어요. 단어장에서 되돌릴 수 있어요.');
              void skip();
            },
          },
          icon('check'),
          h('div.grow', h('div.t', '이미 아는 표현이에요'), h('div.s', '자동 출제를 멈춰요')),
        ),
        h('button.item', { type: 'button', onclick: () => (close(), void skip()) }, icon('more'), h('div.grow', h('div.t', '건너뛰기'), h('div.s', '완료 수에는 넣지 않아요'))),
      ),
    ]);

  const main = h(
    'main.fade',
    h('div.row', chip(st.fresh ? '새 표현' : session.retry.includes(card.id) ? '한 번 더' : '복습', st.fresh ? 'acorn' : 'pri'), chip(cardKind(card) === 'vocab' ? '어휘' : '표현'), chip(q.mode === 'choice' ? '알아보기' : '직접 떠올리기'), h('span.grow'), mascot(st.mood, 44)),
    clue,
    sentenceBox,
    opts,
    hintLine,
    fb,
    bar,
  );
  if (input && !st.message && st.attempts === 0 && st.hintStep === 0) setTimeout(() => input?.focus({ preventScroll: true }), 60);
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h(
      'div.quiz-top',
      h('button.iconbtn', { type: 'button', 'aria-label': '나가기', onclick: () => app.tab('today') }, icon('close')),
      h('div.bar', h('i', { style: `width:${(session.done.length / Math.max(1, total)) * 100}%` })),
      h('span.tiny', { style: 'font-weight:800' }, `${session.done.length + 1}/${total}`),
      h('button.iconbtn', { type: 'button', 'aria-label': '카드 메뉴', onclick: menu }, icon('more')),
    ),
    main,
  );
}

function finish(app: App): HTMLElement {
  const data = app.store.data;
  const s = data.session;
  const done = s ? s.done.filter((id) => !s.skipped.includes(id)) : [];
  const byId = new Map(data.cards.map((c) => [c.id, c]));
  const again = done.filter((id) => s!.retry.includes(id));
  const got = done.filter((id) => !s!.retry.includes(id));
  const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const row = (id: string) => {
    const c = byId.get(id);
    return c ? h('div.item', h('div.grow', h('div.t.en', { style: 'font-size:16px' }, c.answer), h('div.s', c.meaningKo))) : null;
  };
  const earned: number = app.scratch.sessionAcorns || 0;
  const goalMet = learnedToday(data.reviews, app.store.today()) >= data.settings.dailyNew;
  const leave = async (toChat: boolean) => {
    data.session = undefined;
    delete app.scratch.sessionAcorns;
    if (earned) app.scratch.justRewarded = true;
    delete app.scratch.quiz;
    await app.save('settings');
    app.stack = [{ name: 'today' }];
    if (toChat) await app.closeToChat();
    void app.render();
  };
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h('div.quiz-top', h('div.bar', h('i', { style: 'width:100%' }))),
    h(
      'main.fade.center',
      h('div', { style: 'margin-top:20px' }, mascot(!done.length ? 'sleep' : goalMet ? 'complete' : 'reward', 132)),
      h('h2', { style: 'font-size:23px;margin:8px 0 2px' }, done.length ? `${NUM[done.length] || done.length} 장 완료 · 내일 다시 만나요` : '오늘은 여기까지!'),
      done.length ? h('div.acorns', Array.from({ length: Math.min(10, Math.max(earned, 1)) }, (_, i) => h('span', { style: `animation-delay:${i * 0.12}s` }, '🌰'))) : h('p.muted', '건너뛴 카드는 완료 수에 넣지 않았어요.'),
      done.length ? h('p.muted', { style: 'margin:0' }, earned ? `도토리 ${earned}알을 받았어요 · 모은 도토리 ${data.acorns.total}알` : `오늘 이미 받은 카드예요 · 모은 도토리 ${data.acorns.total}알`) : null,
      got.length ? [h('div.sec', { style: 'text-align:left' }, '오늘 익힌 표현'), h('div.list.finish-list', { style: 'text-align:left' }, got.map(row))] : null,
      again.length ? [h('div.sec', { style: 'text-align:left' }, '다시 볼 표현'), h('div.list.finish-list', { style: 'text-align:left' }, again.map(row))] : null,
      h('div.stack', { style: 'margin-top:22px' }, btn('채팅으로 돌아가기', () => leave(true), 'pri big'), btn('오늘 화면으로', () => leave(false), 'block ghost')),
    ),
  );
}

/** 카드 수정: 뜻·힌트·보기. 복수 정답이 의심되면 보기를 고치거나 원문 복원형으로 바꾼다. */
export function editCard(app: App, card: Card, sentence: Sentence, after: () => void): void {
  app.sheet((close) => {
    const meaning = h('input.field', { value: card.meaningKo }) as HTMLInputElement;
    const hint = h('input.field', { value: card.hintKo || '', placeholder: '정답이 들어가지 않게 적어 주세요' }) as HTMLInputElement;
    const alts = h('input.field', { value: (card.alternates || []).join(', '), placeholder: '예: gave a sigh' }) as HTMLInputElement;
    const distract = h('input.field', { value: card.choice ? card.choice.options.filter((o) => o !== card.choice!.correct).join(', ') : '', placeholder: '쉼표로 나눠 2개 이상' }) as HTMLInputElement;
    return [
      h('h3', '카드 수정'),
      h('div.en', { style: 'font-size:16px' }, sentence.en.slice(0, card.start), h('mark', card.answer), sentence.en.slice(card.end)),
      h('label.lab', '뜻'),
      meaning,
      h('label.lab', '힌트'),
      hint,
      h('label.lab', '이렇게도 말할 수 있는 표현 (쉼표로 구분)'),
      alts,
      card.choice ? [h('label.lab', `보기형 오답 (정답: ${card.choice.correct}) · 비우면 원문 복원형으로만 내요`), distract] : null,
      h(
        'div.row',
        { style: 'margin-top:18px' },
        btn(
          '카드 삭제',
          async () => {
            close();
            if (!(await app.confirm('이 카드를 지울까요?', '복습 기록도 함께 지워져요. 문장은 서재에 남아요.', '삭제', true))) return;
            deleteCard(app.store.data, card.id);
            delete app.scratch.quiz;
            await app.save('core', 'reviews', 'settings');
            after();
          },
          'danger',
        ),
        btn(
          '저장',
          async () => {
            if (!meaning.value.trim()) return app.toast('뜻을 적어 주세요.');
            card.meaningKo = meaning.value.trim();
            card.hintKo = hint.value.trim() || undefined;
            const split = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
            card.alternates = split(alts.value).filter((a) => normalizeAnswer(a) !== normalizeAnswer(card.answer));
            if (card.choice) {
              const ds = [...new Set(split(distract.value).filter((d) => normalizeAnswer(d) !== normalizeAnswer(card.choice!.correct)))];
              if (ds.length >= 2) card.choice.options = [card.choice.correct, ...ds];
              else card.choice = undefined;
            }
            delete app.scratch.quiz;
            await app.save('core');
            close();
            after();
          },
          'pri grow',
        ),
      ),
    ];
  });
}
