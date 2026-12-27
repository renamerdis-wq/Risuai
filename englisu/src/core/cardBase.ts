/**
 * 카드의 기본형(사전에서 찾을 모양)과, 검수된 경우의 동사 원형을 구한다(L20). 읽을 때 계산하고 카드에 저장하지 않는다.
 * 원문과 카드의 범위가 맞지 않으면(편집 등) 아무것도 돌려주지 않는다.
 */
import type { Card, Sentence } from './types';
import { analyzeGrammar, formKind, IRREGULAR, type Grammar } from './grammar';
import { matchSentence, type LexEntry, type WordEntry } from './lexicon';
import { advIndex, commonIndex, rpEntry as lexEntry, rpIndex, wordIndex } from './lexiconData';

let words: Map<string, WordEntry> | undefined;
let lemmas: Map<string, WordEntry[]> | undefined;
function wordMaps() {
  if (!words) {
    words = new Map();
    lemmas = new Map();
    for (const ix of [wordIndex(), advIndex()])
      for (const list of ix.byForm.values())
        for (const e of list) {
          if (words.has(e.id)) continue;
          words.set(e.id, e);
          lemmas!.set(e.lemma, [...(lemmas!.get(e.lemma) || []), e]);
        }
  }
  return { words: words!, lemmas: lemmas! };
}
const isVerb = (lemma: string) => !!IRREGULAR[lemma] || (wordMaps().lemmas.get(lemma) || []).some((e) => e.pos === 'verb');

export function cardBase(card: Pick<Card, 'start' | 'end' | 'answer' | 'exprId'>, en: string): { base?: string; verb?: string } {
  if (en.slice(card.start, card.end).toLowerCase() !== card.answer.toLowerCase()) return {};
  const phrase = (display: string, entry?: LexEntry) => {
    // 표제어의 첫 낱말이 동사로 확인될 때만 동사로 다룬다(at last · for a moment 같은 표현은 기본형만).
    // 확인: 낱말 사전에 동사로 있거나, 불규칙 표에 있거나, 이 표현의 패턴에 그 낱말의 활용형 목록(-ing형 포함)이 있을 때.
    const first = display.split(' ')[0].toLowerCase();
    // (패턴의 첫 자리가 늘 동사인 것은 아니다. 어느 패턴 · 어느 자리든, 그 낱말과 그 -ing형이 함께 든 목록이 있는지를 본다.)
    const inflected = (entry?.patterns || []).some((pt) =>
      (pt.t as unknown[]).some((tok) => {
        const list = tok && typeof tok === 'object' && Array.isArray((tok as { oneOf?: string[] }).oneOf) ? (tok as { oneOf: string[] }).oneOf.map((x) => x.toLowerCase()) : [];
        return list.includes(first) && list.some((x) => formKind(x, first) === 'ing');
      }),
    );
    return { base: display, verb: isVerb(first) || inflected ? first : undefined };
  };
  const id = card.exprId;
  if (id?.startsWith('en.')) {
    const e = lexEntry(id);
    return e ? phrase(e.display, e) : {};
  }
  if (id?.startsWith('w.')) {
    const e = wordMaps().words.get(id);
    return e ? { base: e.lemma, verb: e.pos === 'verb' || IRREGULAR[e.lemma] ? e.lemma : undefined } : {};
  }
  // 사전 연결이 없는 카드(직접 만든 것 · AI): 한 낱말이고 사전 항목이 하나뿐일 때, 또는 같은 자리에서 사전의 표현이 그대로 잡힐 때만
  if (!/\s/.test(card.answer.trim())) {
    const hits = [...(wordIndex().byForm.get(card.answer.toLowerCase()) || []), ...(advIndex().byForm.get(card.answer.toLowerCase()) || [])];
    const uniq = [...new Map(hits.map((e) => [e.id, e])).values()];
    return uniq.length === 1 ? { base: uniq[0].lemma, verb: uniq[0].pos === 'verb' ? uniq[0].lemma : undefined } : {};
  }
  const m = [...matchSentence(en, rpIndex()), ...matchSentence(en, commonIndex())].find((x) => x.start === card.start && x.end === card.end);
  return m ? phrase(m.display, lexEntry(m.exprId)) : {};
}

/** L22 · 검수한 "표현 속 동사": 표현 전체를 원형으로 바꾸지 않고, 그 안의 동사 하나의 형태만 알려 준다 */
const INNER_VERB: { re: RegExp; verb: string }[] = [{ re: /^who\s+(knew|knows)\s+how\s+long$/i, verb: 'know' }];
const PERFECT_HEAD = /^(had|has|have|hadn['’]t|hasn['’]t|haven['’]t)\s+(?:(?:not|never|already|just|ever|recently|finally|still)\s+)?/i;

/** 카드와 그 문장으로 해설을 만든다. 보여 줄 것이 없으면 undefined */
export function cardGrammar(card: Pick<Card, 'start' | 'end' | 'answer' | 'exprId'>, sentence: Pick<Sentence, 'en'> | undefined): Grammar | undefined {
  if (!sentence?.en) return undefined;
  const en = sentence.en;
  const b = cardBase(card, en);
  const g = analyzeGrammar({ en, start: card.start, end: card.end, base: b.base, verb: b.verb });
  // 기존 결과에 동사 정보가 있으면 그대로 둔다. 없을 때만 검수한 두 구조를 보충한다(읽기 전용: 카드 · 검색 · 채점은 그대로).
  if (g?.verb) return g;
  const text = en.slice(card.start, card.end);
  if (text.toLowerCase() !== card.answer.toLowerCase()) return g;
  // ① 카드가 had · have · has 로 시작하고(검수한 끼움말 하나까지), 그 뒤가 사전의 표현과 같은 자리일 때: 뒤쪽을 표현으로 보고 문장 전체로 판정한다.
  const head = text.match(PERFECT_HEAD);
  if (head) {
    const start = card.start + head[0].length;
    const inner = cardBase({ start, end: card.end, answer: en.slice(start, card.end), exprId: undefined }, en);
    if (inner.base && inner.verb) {
      const r = analyzeGrammar({ en, start, end: card.end, base: inner.base, verb: inner.verb });
      if (r?.verb) return r;
    }
  }
  // ② who knew how long: knew 만 know 의 과거형으로 알린다(표현을 who know how long 으로 바꾸지 않고, 뜻 · 시제는 단정하지 않는다).
  for (const iv of INNER_VERB) {
    const m = text.match(iv.re);
    if (!m) continue;
    const at = card.start + text.toLowerCase().indexOf(m[1].toLowerCase());
    const kind = formKind(m[1], iv.verb);
    if (!kind) continue;
    const forms = IRREGULAR[iv.verb];
    const past = kind === 'past';
    return { inner: true, verb: { lemma: iv.verb, surface: en.slice(at, at + m[1].length), kind, forms, tick: past ? 'past' : undefined, note: past ? `${m[1]}: ${iv.verb}의 과거형이에요.` : kind === 's' ? `${m[1]}: ${iv.verb}의 3인칭 단수 현재형이에요.` : undefined } };
  }
  // ③ (L26) 사전 연결이 없는 카드(AI가 찾은 표현 · 직접 만든 카드): 카드 안의 첫 동사를 내장 사전으로 확인할 수 있을 때만 원문으로 형태를 판정한다.
  //    확인되지 않는 낱말은 원형을 지어내지 않는다. 판정은 원문만 본다(AI의 예문 · 해설의 주어나 시제를 가져오지 않는다).
  if (!g) return sentenceGrammar(card, en);
  return g;
}

/** (L26) 검수한 '상태를 나타내는 말': 독립된 구동사로 가르치지 않고, 원문에서의 쓰임만 알린다 */
const STATE_WORDS: Record<string, { lemma: string; forms: [string, string, string]; note: string }> = {
  slitted: { lemma: 'slit', forms: ['slit', 'slit', 'slit'], note: '이 문장의 slitted: 가늘게 뜬 상태를 나타내는 말이에요(형용사처럼 쓰였어요). 동사 slit의 변화는 slit–slit–slit이에요.' },
};
/** 낱말 사전에 동사로 실리지 않았지만 장면 묘사에 자주 나오는 규칙 동사(검수한 것만. 여기에 없는 낱말은 원형을 추측하지 않는다) */
const EXTRA_VERBS = ['toss', 'tuck', 'drape', 'clutch', 'wrap', 'tilt', 'fold', 'press', 'pin', 'prop', 'curl', 'hook', 'loop', 'perch', 'rest', 'tangle', 'smear', 'scatter', 'pile', 'stack'];
function sentenceGrammar(card: Pick<Card, 'start' | 'end' | 'answer'>, en: string): Grammar | undefined {
  const toks = [...en.slice(card.start, card.end).matchAll(/[A-Za-z]+/g)].map((m) => ({ text: m[0], low: m[0].toLowerCase(), start: card.start + m.index! }));
  for (const t of toks) {
    // 조동사(have · be · do)는 '이 카드의 동사'로 보지 않는다: 그 뒤의 낱말을 본다.
    if (/^(have|has|had|having|am|is|are|was|were|be|been|being|do|does|did)$/.test(t.low)) continue;
    const st = STATE_WORDS[t.low];
    if (st) return { fromSentence: true, inner: true, verb: { lemma: st.lemma, surface: t.text, kind: 'pp', forms: st.forms, note: st.note } };
    // 내장 사전에서 동사로 확인되는 낱말(불규칙 표 포함)만 다룬다. 같은 철자가 여러 동사에 걸리면 판정하지 않는다.
    const lemmas = [...new Set([...(wordIndex().byForm.get(t.low) || []).filter((e) => e.pos === 'verb').map((e) => e.lemma), ...Object.keys(IRREGULAR).filter((l) => IRREGULAR[l].includes(t.low)), ...EXTRA_VERBS.filter((l) => formKind(t.low, l) !== undefined)])].filter((l) => formKind(t.low, l) !== undefined);
    if (lemmas.length !== 1) continue;
    const kind = formKind(t.low, lemmas[0])!;
    if (kind === 'base' || kind === 's') continue; // 원형 · 현재형은 따로 설명하지 않는다(단서가 될 뿐이다)
    const r = analyzeGrammar({ en, start: t.start, end: Math.max(card.end, t.start + t.text.length), base: card.answer, verb: lemmas[0] });
    if (!r?.verb) continue;
    return { ...r, base: undefined, inner: toks.length > 1, fromSentence: true };
  }
  return undefined;
}
/** 원문에 쓰인 모양과 다른 기본형(목록 · 검색용). 같거나 모르면 undefined */
export function baseLabel(card: Pick<Card, 'start' | 'end' | 'answer' | 'exprId'>, sentence: Pick<Sentence, 'en'> | undefined): string | undefined {
  if (!sentence?.en) return undefined;
  const b = cardBase(card, sentence.en).base;
  return b && b.toLowerCase() !== card.answer.toLowerCase() ? b : undefined;
}
