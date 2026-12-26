/**
 * 내장 표현 사전(RP 표현 300개). 앱에 넣는 사전은 이 파일 하나로만 들여온다.
 * 색인은 처음 쓸 때 한 번 만들어 메모리에 둔다(저장하지 않는다).
 * 사전의 뜻과 수준은 초안이다(review: draft). 카드에는 만들 당시의 뜻 사본과 개정 번호가 남는다.
 */
import raw from '../data/lexicon/lexicon-300.json';
import rawCommon from '../data/lexicon/phrases-common.json';
import rawWords from '../data/lexicon/words-1500.json';
import rawBasic from '../data/lexicon/words-basic.json';
import rawAdv from '../data/lexicon/words-adv.json';
import { buildIndex, buildWordIndex, type LexEntry, type LexIndex, type WordEntry, type WordIndex } from './lexicon';

let cached: LexIndex | undefined;

export function rpIndex(): LexIndex {
  return (cached ??= buildIndex(raw as LexEntry[]));
}
let cachedCommon: LexIndex | undefined;
/** 보충 표현(자주 쓰는 표현 53개, 전부 뜻 확인용). 기존 추천 뒤 남는 자리에만 쓴다. */
export function commonIndex(): LexIndex {
  return (cachedCommon ??= buildIndex(rawCommon as LexEntry[]));
}

export const RP_LEXICON = { name: '내장 사전', entries: (raw as LexEntry[]).length + (rawCommon as LexEntry[]).length };

let byId: Map<string, LexEntry> | undefined;
/** 표현 ID로 사전 항목을 찾는다(뜻 확인 화면에서 같은 표현의 다른 뜻을 보여 줄 때 쓴다). */
export function rpEntry(id: string): LexEntry | undefined {
  return (byId ??= new Map([...(raw as LexEntry[]), ...(rawCommon as LexEntry[])].map((e) => [e.id, e]))).get(id);
}

const mainWords = [...(rawWords as WordEntry[]), ...(rawBasic as WordEntry[])];
let cachedWords: WordIndex | undefined;
/** 내장 낱말 사전(일반 낱말 1,516개 + 초급 낱말 140개, 전부 뜻 확인용)의 색인 */
export function wordIndex(): WordIndex {
  return (cachedWords ??= buildWordIndex(mainWords));
}
let cachedAdv: WordIndex | undefined;
/** 고급 낱말 보충(21개: L13 12 + L16 9). 기존 낱말 추천 뒤 빈자리에만 쓴다. */
export function advIndex(): WordIndex {
  return (cachedAdv ??= buildWordIndex(rawAdv as WordEntry[]));
}
/** 새로 넣은 초급 동사: 구동사 · 화자 표시 같은 문맥 제외를 이 낱말들에만 적용한다 */
export const BASIC_VERBS: ReadonlySet<string> = new Set((rawBasic as WordEntry[]).filter((w) => w.pos === 'verb').map((w) => w.id));
let wordById: Map<string, WordEntry> | undefined;
export function wordEntry(id: string): WordEntry | undefined {
  return (wordById ??= new Map([...mainWords, ...(rawAdv as WordEntry[])].map((e) => [e.id, e]))).get(id);
}
export const WORD_LEXICON = { name: '내장 낱말', entries: mainWords.length + (rawAdv as WordEntry[]).length };

/** 기기 안에서 사전 찾기(L19)가 보는 자료: 낱말 색인 둘(기본 + 고급 보충)과 표현 항목 전체 */
export function lookupSource(): import('./dictLookup').LookupSource {
  return { words: [wordIndex(), advIndex()], phrases: [...(raw as LexEntry[]), ...(rawCommon as LexEntry[])] };
}

