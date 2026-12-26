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

/** 카드와 그 문장으로 해설을 만든다. 보여 줄 것이 없으면 undefined */
export function cardGrammar(card: Pick<Card, 'start' | 'end' | 'answer' | 'exprId'>, sentence: Pick<Sentence, 'en'> | undefined): Grammar | undefined {
  if (!sentence?.en) return undefined;
  const b = cardBase(card, sentence.en);
  return analyzeGrammar({ en: sentence.en, start: card.start, end: card.end, base: b.base, verb: b.verb });
}
/** 원문에 쓰인 모양과 다른 기본형(목록 · 검색용). 같거나 모르면 undefined */
export function baseLabel(card: Pick<Card, 'start' | 'end' | 'answer' | 'exprId'>, sentence: Pick<Sentence, 'en'> | undefined): string | undefined {
  if (!sentence?.en) return undefined;
  const b = cardBase(card, sentence.en).base;
  return b && b.toLowerCase() !== card.answer.toLowerCase() ? b : undefined;
}
