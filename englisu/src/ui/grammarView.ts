/**
 * L20 · L22: 기본형과 문법 해설을 그린다(문제의 결과 화면과 단어장 상세가 함께 쓴다). 고정 문구와 기기 안의 자료뿐이다.
 * 기기가 판정한 것임을 '기기 사전'으로 밝힌다(AI의 해설과 구분한다). 쓰인 형태는 ✓와 굵은 글자로 함께 알린다.
 */
import { h } from './dom';
import type { Grammar } from '../core/grammar';

export function grammarView(g: Grammar | undefined, answer: string, id = 'q-grammar'): HTMLElement | null {
  if (!g) return null;
  const showBase = !g.inner && !!g.base && g.base.toLowerCase() !== answer.toLowerCase();
  const v = g.verb;
  const table = v?.forms
    ? h(
        'div.gr-forms',
        { id: id + '-forms', role: 'group', 'aria-label': `${v.lemma}의 변화: 원형 ${v.forms[0]}, 과거형 ${v.forms[1]}, 과거분사 ${v.forms[2]}` + (v.tick ? `. 이 문장에서는 ${v.tick === 'pp' ? '과거분사' : '과거형'}` : '') },
        (['원형', '과거형', '과거분사'] as const).map((label, i) => {
          const on = (v.tick === 'past' && i === 1) || (v.tick === 'pp' && i === 2);
          return h('div.gr-cell' + (on ? '.on' : ''), { 'data-col': ['base', 'past', 'pp'][i], 'aria-hidden': 'true' }, h('span.tiny', label, on ? ' ✓' : ''), h('b.en', { lang: 'en' }, v.forms![i]));
        }),
      )
    : null;
  if (!showBase && !table && !v?.note && !g.tense) return null;
  return h(
    'div.gr',
    { id },
    h(
      'div.gr-head',
      showBase ? h('div.grow', h('span.tiny', '기본형 '), h('b.en.gr-base', { id: id + '-base', lang: 'en' }, g.base!)) : h('div.grow.tiny', { id: id + '-kind' }, g.inner ? '표현 속 동사' : '동사의 형태'),
      // (L26) 사전 연결 없이 원문으로 판정한 것은 그렇게 밝힌다(AI의 해설과 구분한다. 추가 요청은 없다).
      h('span.tiny.gr-src', { id: id + '-src' }, g.fromSentence ? '문장에서 판정' : '내장 사전'),
    ),
    table,
    g.tense ? h('div.gr-tense', { id: id + '-tense' }, h('b.en', { lang: 'en' }, g.tense.span), ' ', h('span.gr-tag', g.tense.label)) : null,
    v?.note || g.tense ? h('p.ko.gr-note', { id: id + '-note' }, [v?.note, g.tense?.note].filter(Boolean).join(' ')) : null,
  );
}
