/**
 * (L34) 이미 담은 낱말을 '뜻 단위'로 본다.
 * - 같은 뜻(같은 낱말 ID + 뜻 ID + 선택지 ID)이면 활용형이 달라도 다시 권하지 않는다.
 * - 다른 뜻이 문맥(구문 근거 · 앞 낱말의 품사 근거 · 형태)으로 분명하면 '새로운 뜻'으로 권한다.
 * - 모호하면 다시 권하지 않는다(남은 뜻이 있다는 이유만으로 매번 권하지 않는다).
 * - 어느 뜻이었는지 가릴 수 없는 예전 카드(묶인 문구)가 있으면, 문맥이 분명할 때만 '비교'로 권하고 사용자가 정한다.
 * - 사전 연결이 없는 카드(AI · 직접 입력 · 붙여넣기)는 그 낱말의 형태이고 뜻 문구가 선택지와 똑같아 하나로 정해질 때만 같은 뜻으로 본다.
 * 자동으로 합치거나 기존 카드를 고치지 않는다. 기기 안에서만 돈다.
 */
import type { Card } from './types';
import type { WordEntry, WordMatch } from './lexicon';

export interface KnownWord {
  /** 이미 담은 선택지 ID(선택지가 없는 낱말은 '*') */
  opts: Set<string>;
  /** 어느 선택지인지 가릴 수 없는 카드가 있다(예전의 묶인 문구 · 직접 적은 뜻) */
  whole: boolean;
  /** 화면에 보여 줄 '이미 담은 뜻' */
  kos: string[];
}

export function knownWordSenses(cards: Card[], entryOf: (id: string) => WordEntry | undefined, entriesByForm?: (form: string) => WordEntry[]): Map<string, KnownWord> {
  const out = new Map<string, KnownWord>();
  const slot = (id: string) => out.get(id) || (out.set(id, { opts: new Set(), whole: false, kos: [] }), out.get(id)!);
  for (const c of cards) {
    if (!c.active) continue;
    if (c.exprId?.startsWith('w.')) {
      const e = entryOf(c.exprId);
      const k = slot(c.exprId);
      k.kos.push(c.meaningKo);
      const options = e?.senses.find((s) => s.id === c.senseId)?.options;
      if (!options) k.opts.add('*');
      else if (c.optId && options.some((o) => o.id === c.optId)) k.opts.add(c.optId);
      else {
        const same = options.filter((o) => o.ko === c.meaningKo);
        if (same.length === 1) k.opts.add(same[0].id);
        else if (options.length === 1) k.opts.add(options[0].id);
        else k.whole = true;
      }
    } else if (!c.exprId && entriesByForm && /^[A-Za-z]+$/.test(c.answer)) {
      // 사전 연결이 없는 카드: 그 낱말의 형태이고 뜻 문구가 한 선택지와 똑같을 때만 같은 뜻으로 본다(철자나 번역의 일부만 같다고 막지 않는다).
      const hits: [WordEntry, string][] = [];
      for (const e of entriesByForm(c.answer.toLowerCase())) for (const s of e.senses) for (const o of s.options || []) if (o.ko === c.meaningKo) hits.push([e, o.id]);
      if (hits.length === 1) {
        const k = slot(hits[0][0].id);
        k.opts.add(hits[0][1]);
        k.kos.push(c.meaningKo);
      }
    }
  }
  return out;
}

const owner = (m: WordMatch, o: NonNullable<WordMatch['opts']>[number]) => o.expr?.id || m.exprId;
const rawId = (o: NonNullable<WordMatch['opts']>[number]) => (o.expr ? o.id.slice(o.id.lastIndexOf(':') + 1) : o.id);

/** 이 문장의 이 낱말에서 그 선택지가 이미 담은 뜻인가 */
export function optionKnown(m: WordMatch, o: NonNullable<WordMatch['opts']>[number], known: Map<string, KnownWord>): boolean {
  return !!known.get(owner(m, o))?.opts.has(rawId(o));
}

/**
 * fresh: 처음 보는 낱말 / same: 이미 담은 뜻(또는 모호해서 다시 권하지 않음) / new: 문맥상 분명히 다른 뜻 /
 * compare: 문맥은 분명하지만 예전 카드가 어느 뜻인지 가릴 수 없어 사용자가 비교해 정한다
 */
export function judgeWord(m: WordMatch, known: Map<string, KnownWord>): 'fresh' | 'same' | 'new' | 'compare' {
  const opts = m.opts || [];
  const owners = new Set([m.exprId, ...opts.map((o) => owner(m, o))]);
  const touched = [...owners].filter((id) => known.has(id));
  if (!touched.length) return 'fresh';
  if (!opts.length) return 'same';
  const whole = touched.some((id) => known.get(id)!.whole);
  const lead = m.lead ? opts.filter((o) => m.lead!.includes(o.id)) : null;
  if (lead?.length) {
    if (lead.some((o) => optionKnown(m, o, known))) return 'same';
    return whole ? 'compare' : 'new';
  }
  // 문맥 근거가 없을 때: 이 형태에서 가능한 풀이 가운데 이미 담은 것이 하나도 없으면(형태가 갈라 준다) 새 뜻이다. 그 밖에는 모호하다.
  if (!whole && opts.every((o) => !optionKnown(m, o, known))) return 'new';
  return 'same';
}
