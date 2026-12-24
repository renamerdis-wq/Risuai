/**
 * 내장 표현 사전(RP 표현 300개). 앱에 넣는 사전은 이 파일 하나로만 들여온다.
 * 색인은 처음 쓸 때 한 번 만들어 메모리에 둔다(저장하지 않는다).
 * 사전의 뜻과 수준은 초안이다(review: draft). 카드에는 만들 당시의 뜻 사본과 개정 번호가 남는다.
 */
import raw from '../data/lexicon/lexicon-300.json';
import { buildIndex, type LexEntry, type LexIndex } from './lexicon';

let cached: LexIndex | undefined;

export function rpIndex(): LexIndex {
  return (cached ??= buildIndex(raw as LexEntry[]));
}

export const RP_LEXICON = { name: '내장 사전', entries: (raw as LexEntry[]).length };
