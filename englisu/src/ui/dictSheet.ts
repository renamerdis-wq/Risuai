/**
 * 사전에서 찾기(L19 1단계): 기기 안의 사전(내장 표현 · 낱말, 이 방의 개인 사전)만 본다.
 * 이 화면에서는 모델을 부르지 않고 외부로 아무것도 보내지 않는다. 찾는 것만으로는 학습 기록이 바뀌지 않는다.
 * '직접 뜻 적기'는 이 방의 개인 사전에만 적는다(학습 카드를 만들지 않는다).
 */
import type { App } from './app';
import { btn, h } from './dom';
import { isLookupQuery, lookupLocal, noteId } from '../core/dictLookup';
import { lookupSource } from '../core/lexiconData';
import { cleanMeaning, MEANING_MAX, rememberSense } from '../core/lexUser';
import { posKo } from './wordTap';

export function openDict(app: App, opt: { query?: string; scope: string; write?: boolean }): void {
  app.sheet((close) => {
    const input = h('input.field', { id: 'dict-q', type: 'search', lang: 'en', value: opt.query && isLookupQuery(opt.query) ? opt.query.trim() : '', placeholder: '영어 낱말이나 짧은 표현', maxlength: 40, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: false, 'aria-label': '사전에서 찾을 말' }) as HTMLInputElement;
    const out = h('div', { id: 'dict-out', role: 'status', 'aria-live': 'polite' });
    const paint = () => {
      const q = input.value;
      out.replaceChildren();
      if (!q.trim()) return void out.append(h('p.muted', { id: 'dict-empty' }, '낱말이나 짧은 표현을 적어 보세요.'));
      if (!isLookupQuery(q)) return void out.append(h('p.muted', { id: 'dict-bad' }, '영어 낱말 1~4개(40자까지)만 찾을 수 있어요.'));
      const r = lookupLocal(q, lookupSource(), app.store.data, opt.scope);
      for (const x of r.hits)
        out.append(
          h(
            'div.dict-hit',
            h('div.en.dict-term', { lang: 'en' }, x.term),
            h('div.tiny', [x.kind === 'phrase' ? '표현' : posKo(x.pos), x.level, '내장 사전'].filter(Boolean).join(' · ')),
            h('ol.dict-senses', x.senses.map((k, i) => h('li.ko', x.poses?.[i] ? h('span.tiny.dict-pos', posKo(x.poses[i]) + ' ') : null, k))),
            (x.notes || []).map((n) => h('div.tiny.dict-note', '참고 · ' + n)),
            x.mine.length ? h('div.tiny.dict-mine', '내가 적은 뜻: ' + x.mine.join(' · ')) : null,
            x.senses.length > 1 ? h('div.tiny', '뜻이 여러 개예요. 문장에 맞는 뜻은 문맥으로 골라 주세요.') : null,
          ),
        );
      if (!r.hits.length) {
        out.append(h('p', { id: 'dict-none' }, '아직 내장 사전에 없는 말이에요.'));
        if (r.noted.length) out.append(h('div.tiny.dict-mine', '내가 적은 뜻: ' + r.noted.join(' · ')));
        if (r.near.length)
          out.append(
            h(
              'div.row',
              { id: 'dict-near', style: 'flex-wrap:wrap;gap:6px;margin:6px 0' },
              h('span.tiny', '혹시 이 낱말인가요?'),
              r.near.map((w) => btn(w, () => ((input.value = w), paint()), 'sm ghost', { lang: 'en' })),
            ),
          );
      }
      // 직접 뜻 적기: 이 방의 개인 사전에만 남는다(카드가 되지 않는다).
      if (opt.write !== false && opt.scope) {
        const own = h('input.field', { id: 'dict-own', type: 'text', maxlength: MEANING_MAX, placeholder: `내 말로 뜻 적기 · ${MEANING_MAX}자까지`, autocomplete: 'off', 'aria-label': '직접 뜻 적기' }) as HTMLInputElement;
        const note = h('span.tiny', { id: 'dict-saved', role: 'status' });
        const save = btn(
          '내 사전에 적기',
          async () => {
            const ko = cleanMeaning(own.value);
            if (!ko) return;
            rememberSense(app.store.data, { exprId: r.hits[0]?.id || noteId(q), ko, scope: opt.scope }, app.store.now());
            const ok = await app.save('core');
            paint();
            const n = document.querySelector('#dict-saved');
            if (n) n.textContent = ok === false ? '저장하지 못했어요.' : '이 방의 내 사전에 적었어요.';
          },
          'sm',
          { id: 'dict-save', disabled: true },
        );
        own.addEventListener('input', () => (save.disabled = !cleanMeaning(own.value)));
        out.append(h('div', { style: 'margin-top:10px' }, h('label.lab', { for: 'dict-own' }, '직접 뜻 적기'), h('div.row', { style: 'gap:8px' }, h('div.grow', own), save), note, h('p.tiny', '이 방의 내 사전에만 남아요. 학습 카드나 복습 일정은 바뀌지 않아요.')));
      }
    };
    input.addEventListener('input', paint);
    paint();
    setTimeout(() => !input.value && input.focus(), 60);
    return [h('h3', { id: 'dict-title' }, '사전에서 찾기'), h('p.tiny', { id: 'dict-local' }, '기기 안의 사전만 찾아요. 찾는 말은 어디에도 보내지 않아요.'), input, out, btn('닫기', close, 'block', { id: 'dict-close', style: 'margin-top:12px' })];
  });
}
