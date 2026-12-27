/**
 * 영어 문장의 낱말을 눌러 뜻 보기(L19 1단계 · 퀴즈).
 * 기기 안의 사전만 본다: 모델 호출 · 외부 요청 · 자동 저장이 없고, 힌트 · 시도 · 채점 · 복습 · 보상에 영향을 주지 않는다.
 * 화면을 다시 그리지 않고 강조와 풀이 칸만 바꾼다(입력 칸의 글 · 커서 · 키보드가 그대로다).
 * 풀이 칸과 읽기 이름에는 누른 낱말의 풀이만 담는다(가려 둔 정답을 알려 주지 않는다).
 */
import type { App } from './app';
import { h } from './dom';
import { lookupLocal, noteId, type LookupHit } from '../core/dictLookup';
import { lookupSource } from '../core/lexiconData';

export interface LookState {
  look?: { at: number; word: string };
}

const POS: Record<string, string> = { verb: '동사', noun: '명사', adj: '형용사', adjective: '형용사', adv: '부사', adverb: '부사', prep: '전치사', preposition: '전치사', conj: '접속사', conjunction: '접속사', pron: '대명사', pronoun: '대명사', det: '한정사', determiner: '한정사', interj: '감탄사', num: '수사', modal: '조동사', aux: '조동사' };
export const posKo = (p?: string) => (p ? POS[p] || '' : '');

const WORD = /[A-Za-z]+(?:['’][A-Za-z]+)*/g;

/** 낱말 하나를 기기 사전에서 찾는다(표현은 찾지 않는다). 축약형 · 소유격은 앞부분으로 한 번 더 찾는다 */
export function lookWord(app: App, word: string, scope: string): { hits: LookupHit[]; noted: string[] } {
  const src = { words: lookupSource().words, phrases: [] };
  const data = app.store.data;
  let r = lookupLocal(word, src, data, scope);
  if (!r.hits.length && /['’]/.test(word)) {
    const head = lookupLocal(word.split(/['’]/)[0], src, data, scope);
    if (head.hits.length) r = { ...head, noted: r.noted };
  }
  return { hits: r.hits, noted: r.noted };
}

export function makeTapper(app: App, state: LookState, scope: () => string, id: string) {
  const spans = new Map<number, HTMLElement>();
  const panel = h('div.q-look', { id, role: 'status', 'aria-live': 'polite', hidden: true });
  const tip = app.store.data.settings.wordTapSeen ? null : h('p.tiny.q-taptip', { id: id + '-tip' }, '영어 단어를 누르면 뜻이 보여요.');

  const body = (word: string) => {
    const r = lookWord(app, word, scope());
    const rows = r.hits.slice(0, 2).map((x) => {
      const base = [x.term.toLowerCase() !== word.toLowerCase() ? `기본형 ${x.term}` : '', posKo(x.pos)].filter(Boolean).join(' · ');
      return h(
        'div.look-hit',
        base ? h('div.tiny.look-base', base) : null,
        h('div.ko.look-ko', x.senses.slice(0, 4).join(' · ')),
        x.mine.length ? h('div.tiny.look-mine', '내가 적은 뜻: ' + x.mine.join(' · ')) : null,
      );
    });
    const none = !r.hits.length;
    return [
      h('div.look-head', h('b.en.look-word', { lang: 'en' }, word), h('span.tiny.look-src', none ? '' : '내장 사전'), h('span.grow'), h('button.linkbtn.look-close', { type: 'button', id: id + '-close', 'aria-label': '뜻 닫기', onclick: () => set(undefined) }, '닫기')),
      none ? [h('div.ko.look-none', '잉글리수 내장 사전에 등록된 뜻이 없어요.'), r.noted.length ? h('div.tiny.look-mine', '내가 적은 뜻: ' + r.noted.join(' · ')) : null] : rows,
    ];
  };
  const paint = () => {
    if (state.look && !spans.has(state.look.at)) state.look = undefined; // 지금 화면에 없는 낱말이면 접는다
    spans.forEach((el, at) => {
      const on = state.look?.at === at;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', String(on));
    });
    panel.hidden = !state.look;
    panel.replaceChildren();
    if (state.look) for (const c of body(state.look.word).flat(3)) if (c) panel.append(c as Node);
  };
  function set(next?: { at: number; word: string }) {
    state.look = next;
    paint();
    if (next && tip?.isConnected) {
      tip.remove();
      // 한 번 눌러 보면 안내를 다시 보여 주지 않는다(학습 기록이 아니라 화면 설정이다).
      if (!app.store.data.settings.wordTapSeen) {
        app.store.data.settings.wordTapSeen = true;
        void app.save('settings');
      }
    }
  }
  /** 글을 낱말(누를 수 있음)과 나머지(공백 · 구두점, 그대로)로 나눈다. base 는 원문에서의 시작 위치 */
  const words = (text: string, base: number): (string | HTMLElement)[] => {
    const out: (string | HTMLElement)[] = [];
    let last = 0;
    for (const m of text.matchAll(WORD)) {
      const at = base + m.index!;
      const word = m[0];
      if (m.index! > last) out.push(text.slice(last, m.index!));
      const toggle = () => set(state.look?.at === at ? undefined : { at, word });
      const el = h(
        'span.tw',
        {
          role: 'button',
          tabindex: '0',
          'data-at': String(at),
          'aria-pressed': 'false',
          onclick: toggle,
          onkeydown: (e: KeyboardEvent) => {
            if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), toggle());
          },
        },
        word,
      );
      spans.set(at, el);
      out.push(el);
      last = m.index! + word.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  };
  /** 문장 카드에 걸어 둔다: Escape 로 접는다(입력 칸에서 눌러도) */
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && state.look) (e.stopPropagation(), set(undefined));
  };
  return { words, panel, tip, paint, onKey, noteId };
}
