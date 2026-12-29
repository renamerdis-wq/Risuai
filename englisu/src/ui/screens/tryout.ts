/**
 * 채팅 없이 예문으로 체험하기: 지어낸 예문 한 문제로 풀이가 어떤 것인지 해 본다.
 * 처음부터 '연습'이라고 밝힌다. 채팅을 읽지 않고, 외부 요청이 없고, 저장 위치를 묻지 않으며,
 * 카드 · 복습 · 하루 목표 · 도토리 · 친밀도를 바꾸지 않는다(화면의 상태는 메모리에만 있다).
 */
import type { App } from '../app';
import { btn, chip, h } from '../dom';
import { mascot } from '../mascot';
import { levelDone } from '../setup';
import { normalizeAnswer } from '../../core/text';

const EN = 'Come sit down by the window.';
const ANSWER = 'down';
const PHRASE = 'sit down';
const MEANING = '자리에 앉다';
const KO = '창가에 와서 앉아.';

/** 체험 정답 직후: 정답 안내의 윗변은 화면 위쪽에 두면서, 바로 아래의 수준 단추들이 화면 안에 들어오게 한 번 스크롤한다 */
function showNext(): void {
  const main = document.querySelector('main');
  const done = document.getElementById('try-done');
  const next = document.getElementById('try-next');
  if (!main || !done || !next) return;
  const m = main.getBoundingClientRect();
  const over = next.getBoundingClientRect().bottom - (m.bottom - 8);
  if (over > 0) main.scrollTop += Math.min(over, Math.max(0, done.getBoundingClientRect().top - (m.top + 8)));
}

export function tryout(app: App): HTMLElement {
  const st: { value: string; wrongs: number; hint: boolean; done: boolean } = (app.scratch.tryout ??= { value: '', wrongs: 0, hint: false, done: false });
  const rerender = () => void app.render();
  const at = EN.indexOf(ANSWER);
  const back = () => {
    delete app.scratch.tryout;
    app.back();
  };
  const submit = () => {
    const v = normalizeAnswer(st.value);
    if (!v) return;
    if (v === ANSWER) {
      st.done = true;
      for (const ms of [80, 240]) setTimeout(showNext, ms);
      // 체험을 해 봤다는 표시만 남긴다(문제 · 정오답 · 학습 기록은 저장하지 않는다).
      if (!app.store.data.settings.triedSample) ((app.store.data.settings.triedSample = true), void app.save('settings'));
    }
    else st.wrongs++;
    rerender();
  };
  const input = h('input.blank', {
    id: 'try-input',
    type: 'text',
    value: st.value,
    lang: 'en',
    autocomplete: 'off',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: false,
    enterkeyhint: 'done',
    'aria-label': '연습 빈칸, 영어 한 단어',
    style: 'width:8ch',
    oninput: (e: Event) => {
      st.value = (e.target as HTMLInputElement).value;
      send.disabled = !st.value.trim();
    },
    onkeydown: (e: KeyboardEvent) => e.key === 'Enter' && submit(),
  }) as HTMLInputElement;
  const send = btn(st.wrongs ? '다시 제출' : '제출', submit, 'pri grow', { id: 'try-submit', disabled: !st.value.trim() }) as HTMLButtonElement;
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('예문으로 체험하기', { back: true }),
    h(
      'main.fade',
      h('div.row', chip('연습', 'acorn'), chip('지어낸 예문'), h('span.grow'), mascot(st.done ? 'correct' : 'thinking', 44)),
      h('h2', { id: 'try-mean', style: 'font-size:22px;margin:10px 0 2px' }, MEANING),
      st.done ? null : h('div.tiny', { id: 'try-ask' }, '영어 1단어로 완성해 주세요.'),
      h(
        'div.card',
        h('div.en.q-line', { id: 'try-line' }, EN.slice(0, EN.indexOf(PHRASE)), h('span.expr' + (st.done ? '.done' : ''), EN.slice(EN.indexOf(PHRASE), at), st.done ? h('span.blank.ok', ANSWER) : input), EN.slice(at + ANSWER.length)),
        h('div.ko.q-context', { id: 'try-ko' }, KO, ' ', h('span.tiny', '· 예문의 번역')),
      ),
      st.hint && !st.done ? h('div.hint', { id: 'try-hint' }, '힌트: ', h('span.sel-user', { style: 'letter-spacing:.08em' }, 'd___')) : null,
      h(
        'div',
        { role: 'status', 'aria-live': 'polite' },
        st.done
          ? h(
              'div.fb.ok',
              { id: 'try-done' },
              h('div.fb-head', st.wrongs || st.hint ? '맞혔어요!' : '한 번에 맞혔어요!'),
              h('div.explain', h('div.ex-head', h('div.tiny', '학습 표현'), h('div.en.ex-term', PHRASE)), h('div.ex-head', h('div.tiny', '뜻'), h('div.ko.ex-mean', MEANING))),
              h('p.ko', { style: 'margin:8px 0 0' }, '실제로는 내 채팅의 문장에서 이런 표현을 찾아 한 장씩 담고, 며칠에 걸쳐 다시 풀어요.'),
            )
          : st.wrongs
            ? h('div.fb.try', { id: 'try-wrong' }, h('span.fb-ic', { 'aria-hidden': 'true' }, '✎ '), '아쉬워요! 한 번 더 생각해 볼까요?')
            : null,
      ),
      st.done && !levelDone(app.store.data.settings)
        ? h(
            'div.card',
            { id: 'try-next', style: 'margin-top:10px' },
            h('b', '첫 문제를 풀었어요!'),
            h('p.muted', { style: 'margin:4px 0 10px' }, '이제 내 영어 수준에 맞는 표현을 찾아볼까요?'),
            h(
              'div.stack',
              btn('영어 수준 진단하기', () => (delete app.scratch.tryout, (app.stack = [{ name: 'today' }]), app.go('diag')), 'pri big', { id: 'try-diag' }),
              // 한 번 누르면 A1~C2 목록이 바로 열린다(수준 설정 화면에서 같은 단추를 다시 누르지 않게).
              btn('내 수준 직접 선택하기', () => (delete app.scratch.tryout, delete app.scratch.levelPickShown, (app.stack = [{ name: 'today' }]), app.go('welcome', { step: 'level', pick: true })), 'big', { id: 'try-pick' }),
              btn('나중에 할게요', () => (delete app.scratch.tryout, app.tab('today')), 'big ghost', { id: 'try-later' }),
            ),
          )
        : null,
      h('p.tiny', { id: 'try-note', style: 'margin-top:10px' }, '연습이에요. 체험에서는 채팅을 읽지 않아요. 풀이 결과는 학습 기록에 남지 않아요. 카드 · 복습 · 도토리 · 연속 학습일은 그대로예요.'),
      st.done && !levelDone(app.store.data.settings) ? null : st.done ? h('div.actionbar.inline', btn('한 번 더 해 보기', () => ((app.scratch.tryout = undefined), rerender()), '', { id: 'try-again' }), btn('내 채팅에서 시작하기', back, 'pri grow', { id: 'try-start' })) : h('div.actionbar.inline', btn(st.hint ? '힌트 봤어요' : '힌트', () => ((st.hint = true), rerender()), '', { id: 'try-hint-btn', disabled: st.hint ? true : undefined }), send),
    ),
  );
}
