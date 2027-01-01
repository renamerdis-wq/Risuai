/**
 * 내장 표현 사전(RP 표현 300개). 앱에 넣는 사전은 이 파일 하나로만 들여온다.
 * 색인은 처음 쓸 때 한 번 만들어 메모리에 둔다(저장하지 않는다).
 * 사전의 뜻과 수준은 초안이다(review: draft). 카드에는 만들 당시의 뜻 사본과 개정 번호가 남는다.
 */
import raw from '../data/lexicon/lexicon-300.json';
import rawCommonBase from '../data/lexicon/phrases-common.json';
import rawAdvanced from '../data/lexicon/phrases-advanced.json';
import rawWords from '../data/lexicon/words-1500.json';
import rawBasic from '../data/lexicon/words-basic.json';
import rawAdvBase from '../data/lexicon/words-adv.json';
import rawWordsL28 from '../data/lexicon/words-l28.json';
import { buildIndex, buildWordIndex, type LexEntry, type LexIndex, type WordEntry, type WordIndex } from './lexicon';

/** 보충 표현 = 자주 쓰는 표현 53개 + L28-2의 표현 77개(고급 52 + 현대 장르 25, AI가 쓴 추정 등급). 전부 뜻 확인용이다 */
const rawCommon: LexEntry[] = [...(rawCommonBase as LexEntry[]), ...(rawAdvanced as LexEntry[])];
/** 고급 표현의 id(검수 · 시험용) */
export const ADVANCED_PHRASES: ReadonlySet<string> = new Set((rawAdvanced as LexEntry[]).map((e) => e.id));

let cached: LexIndex | undefined;

export function rpIndex(): LexIndex {
  return (cached ??= buildIndex(raw as LexEntry[]));
}
let cachedCommon: LexIndex | undefined;
/** 보충 표현(자주 쓰는 표현 53개, 전부 뜻 확인용). 기존 추천 뒤 남는 자리에만 쓴다. */
export function commonIndex(): LexIndex {
  return (cachedCommon ??= buildIndex(rawCommon as LexEntry[]));
}

const lateRank = (e: LexEntry) => (e.late === true ? 1 : Number(e.late) || 0);
let cachedPre8: LexIndex | undefined;
/** (사전 8차) 8차의 구동사 100개를 뺀 보충 표현 사전: 기존 추천(보충 표현 · 낱말이 표현에 가려지는지)은 이것으로 예전과 똑같이 고른다 */
export function commonPre8Index(): LexIndex {
  return (cachedPre8 ||= buildIndex(rawCommon.filter((e) => lateRank(e) <= 1)));
}
let cachedLex8: LexIndex[] | undefined;
/** (사전 8차) 구동사 100개를 고르는 순서대로: 앞 40개, 뒤 60개 */
export function lex8Tiers(): LexIndex[] {
  return (cachedLex8 ||= [2, 3].map((r) => buildIndex(rawCommon.filter((e) => lateRank(e) === r).map((e) => ({ ...e, late: undefined })))));
}

let cachedCommonBase: LexIndex | undefined;
/** (사전 5~7차) 나중에 넣은 표현을 뺀 보충 표현 사전: 보충 표현을 고를 때 이것으로 먼저 고른다(기존 후보와 순서가 바뀌지 않게) */
export function commonBaseIndex(): LexIndex {
  return (cachedCommonBase ??= buildIndex((rawCommon as LexEntry[]).filter((e) => !e.late)));
}

/**
 * (2.6.3) 불규칙 동사의 활용형 → 기본형(직접 적은 표. 어미를 잘라 짐작하지 않는다).
 * 두 동사에 걸치는 형태(lay: lie 의 과거 · lay 의 기본형, bore, bound, fell, ground, left, rose 등)는 넣지 않는다: 어느 쪽인지 형태만으로는 알 수 없다.
 */
const IRREGULAR = new Map<string, string>(
  ('take:took,taken see:saw,seen find:found get:got,gotten wind:wound lay:laid buy:bought teach:taught drink:drank,drunk drive:drove,driven ' +
    'go:went,gone come:came give:gave,given make:made say:said tell:told think:thought know:knew,known feel:felt keep:kept hold:held stand:stood sit:sat run:ran ' +
    'break:broke,broken speak:spoke,spoken catch:caught bring:brought lose:lost meet:met pay:paid send:sent spend:spent build:built hear:heard lead:led ' +
    'write:wrote,written wear:wore,worn throw:threw,thrown grow:grew,grown draw:drew,drawn fly:flew,flown begin:began,begun sing:sang,sung swim:swam,swum ring:rang,rung ' +
    'shake:shook,shaken steal:stole,stolen choose:chose,chosen forget:forgot,forgotten hide:hid,hidden bite:bit,bitten eat:ate,eaten ride:rode,ridden wake:woke,woken ' +
    'tear:tore,torn swear:swore,sworn sleep:slept sweep:swept weep:wept creep:crept deal:dealt mean:meant lend:lent bend:bent sell:sold win:won hang:hung dig:dug ' +
    'stick:stuck strike:struck swing:swung shine:shone shoot:shot fight:fought seek:sought feed:fed bleed:bled flee:fled slide:slid spin:spun kneel:knelt ' +
    'become:became understand:understood forgive:forgave,forgiven withdraw:withdrew,withdrawn arise:arose,arisen blow:blew,blown freeze:froze,frozen sink:sank,sunk ' +
    'shrink:shrank,shrunk spring:sprang,sprung weave:wove,woven do:did,done have:had')
    .split(' ')
    .flatMap((pair) => { const [base, forms] = pair.split(':'); return forms.split(',').map((f) => [f, base] as [string, string]); }),
);

const IRREGULAR_BASES = new Set(IRREGULAR.values());

let formLemma: Map<string, string> | undefined;
/**
 * (2.6.2) 활용형 → 기본형. 낱말 사전의 형태 목록을 먼저 보고, 없으면 표현 사전에 적어 둔 활용형 목록(give · gives · gave · given · giving)을 쓴다.
 * 어미를 잘라 짐작하지 않는다: 사전에 사람이 적어 둔 목록만 쓴다. 표현 사전의 목록은 같은 낱말의 활용형으로 보이는 것만(기본형의 앞 두 글자로 시작) 쓴다:
 * his · her 처럼 서로 다른 낱말을 모아 둔 목록은 쓰지 않는다.
 */
export function lemmaOfForm(word: string): string {
  const w = word.toLowerCase();
  // 불규칙 활용형을 먼저 본다: found · saw · wound 처럼 그 자체로도 낱말인 형태가 있어도 같은 쪽으로 모은다.
  // 견주는 양쪽에 같은 함수를 쓰고 뜻까지 같아야 같은 것으로 보므로, 뜻이 다른 동형어(found: 설립하다)는 그대로 남는다.
  const irregular = IRREGULAR.get(w);
  if (irregular) return irregular;
  // 표의 기본형은 그대로 둔다(lay 는 낱말 사전에서 lie 의 형태로도 잡히지만, laid 와 견줄 수 있게 lay 로 둔다).
  if (IRREGULAR_BASES.has(w)) return w;
  const inWords = wordIndex().byForm.get(w)?.[0]?.lemma;
  if (inWords) return inWords;
  if (!formLemma) {
    formLemma = new Map();
    for (const e of [...(raw as LexEntry[]), ...rawCommon])
      for (const p of e.patterns || [])
        for (const t of (p as any).t || []) {
          const forms = t && typeof t === 'object' && Array.isArray(t.oneOf) ? (t.oneOf as string[]) : null;
          if (!forms || forms.length < 2) continue;
          const base = String(forms[0]).toLowerCase();
          if (base.length < 2 || !forms.every((f) => String(f).toLowerCase().startsWith(base.slice(0, 2)))) continue;
          for (const f of forms) if (!formLemma.has(String(f).toLowerCase())) formLemma.set(String(f).toLowerCase(), base);
        }
  }
  return formLemma.get(w) || w;
}

export const RP_LEXICON = { name: '내장 사전', entries: (raw as LexEntry[]).length + (rawCommon as LexEntry[]).length };

let byId: Map<string, LexEntry> | undefined;
/** 표현 ID로 사전 항목을 찾는다(뜻 확인 화면에서 같은 표현의 다른 뜻을 보여 줄 때 쓴다). */
export function rpEntry(id: string): LexEntry | undefined {
  return (byId ??= new Map([...(raw as LexEntry[]), ...(rawCommon as LexEntry[])].map((e) => [e.id, e]))).get(id);
}

/** 고급 낱말 보충: 기존 21개 뒤에 L28-3의 1차 · 2차를 차례로 잇는다(기존 낱말의 순서를 밀어내지 않는다. 남은 자리에만 쓴다) */
const rawAdv: WordEntry[] = [...(rawAdvBase as WordEntry[]), ...(rawWordsL28 as WordEntry[])];
const mainWords = [...(rawWords as WordEntry[]), ...(rawBasic as WordEntry[])];
let cachedWords: WordIndex | undefined;
/** 내장 낱말 사전(일반 낱말 1,534개 + 초급 낱말 140개, 전부 뜻 확인용)의 색인 */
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

