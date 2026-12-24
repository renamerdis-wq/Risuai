/**
 * 내장 표현 사전(RP 표현 300개). 앱에 넣는 사전은 이 파일 하나로만 들여온다.
 * 색인은 처음 쓸 때 한 번 만들어 메모리에 둔다(저장하지 않는다).
 * 사전의 뜻과 수준은 초안이다(review: draft). 카드에는 만들 당시의 뜻 사본과 개정 번호가 남는다.
 */
import raw from '../data/lexicon/lexicon-300.json';
import rawWords from '../data/lexicon/words-1500.json';
import { buildIndex, buildWordIndex, type LexEntry, type LexIndex, type WordEntry, type WordIndex } from './lexicon';

let cached: LexIndex | undefined;

export function rpIndex(): LexIndex {
  return (cached ??= buildIndex(raw as LexEntry[]));
}

export const RP_LEXICON = { name: '내장 사전', entries: (raw as LexEntry[]).length };

let byId: Map<string, LexEntry> | undefined;
/** 표현 ID로 사전 항목을 찾는다(뜻 확인 화면에서 같은 표현의 다른 뜻을 보여 줄 때 쓴다). */
export function rpEntry(id: string): LexEntry | undefined {
  return (byId ??= new Map((raw as LexEntry[]).map((e) => [e.id, e]))).get(id);
}

let cachedWords: WordIndex | undefined;
/** 내장 낱말 사전(일반 낱말 1,500개, 전부 뜻 확인용)의 색인 */
export function wordIndex(): WordIndex {
  return (cachedWords ??= buildWordIndex(rawWords as WordEntry[]));
}
let wordById: Map<string, WordEntry> | undefined;
export function wordEntry(id: string): WordEntry | undefined {
  return (wordById ??= new Map((rawWords as WordEntry[]).map((e) => [e.id, e]))).get(id);
}
export const WORD_LEXICON = { name: '내장 낱말', entries: (rawWords as WordEntry[]).length };

