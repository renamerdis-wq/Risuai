/** L20 · 기본형과 문법 해설을 그린다(문제의 결과 화면과 단어장 상세가 함께 쓴다). 고정 문구와 기기 안의 자료뿐이다. */
import { h } from './dom';
import type { Grammar } from '../core/grammar';

export function grammarView(g: Grammar | undefined, answer: string, id = 'q-grammar'): HTMLElement | null {
  if (!g) return null;
  const showBase = !!g.base && g.base.toLowerCase() !== answer.toLowerCase();
  const v = g.verb;
  const table = v?.forms
    ? h(
        'div.gr-forms',
        { id: id + '-forms', role: 'group', 'aria-label': `${v.lemma}의 변화: 원형 ${v.forms[0]}, 과거형 ${v.forms[1]}, 과거분사 ${v.forms[2]}` + (v.tick ? `. 이 문장에서는 ${v.tick === 'pp' ? '과거분사' : '과거형'}` : '') },
        (['원형', '과거형', '과거분사'] as const).map((label, i) => {
          const on = (v.tick === 'past' && i === 1) || (v.tick === 'pp' && i === 2);
          return h('div.gr-cell' + (on ? '.on' : ''), { 'data-col': ['base', 'past', 'pp'][i], 'aria-hidden': 'true' }, h('span.tiny', label), h('b.en', { lang: 'en' }, v.forms![i], on ? ' ✓' : ''));
        }),
      )
    : null;
  if (!showBase && !table && !v?.note && !g.tense) return null;
  return h(
    'div.gr',
    { id },
    showBase ? h('div.ex-head', h('div.tiny', '기본형'), h('div.en.gr-base', { id: id + '-base', lang: 'en' }, g.base!)) : null,
    table,
    g.tense ? h('div.gr-tense', { id: id + '-tense' }, h('b.en', { lang: 'en' }, g.tense.span), ' ', h('span.gr-tag', g.tense.label)) : null,
    v?.note || g.tense ? h('p.ko.gr-note', { id: id + '-note' }, [v?.note, g.tense?.note].filter(Boolean).join(' ')) : null,
  );
}
