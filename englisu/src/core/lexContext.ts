/**
 * 보충 사전(자주 쓰는 표현 · 초급 낱말)에만 쓰는 문맥 제외와 고르는 순서.
 * 기존 추천(표현 306개의 자동 추천 · 뜻 확인, 기존 낱말)에는 적용하지 않는다.
 * 전부 기기 안에서만 돈다(외부 요청 없음).
 */
import { normalizeAnswer, wordCount } from './text';
import { LEVELS, type Cefr } from './types';
import type { ExtractedAnswer } from './extract';
import { chooseLowerWords, chooseWords, matchSentence, scanAll, type LexIndex, type LexPick, type WordIndex, type WordMatch, type WordPick, type WordPickOptions } from './lexicon';

/** 초급 낱말: see to(맡아 돌보다) · give way(무너지다) · turn out(드러나다) · go by(지나가다) · let go(놓다)는 대표 뜻과 다르다 */
export function blockedPair(lemma: string, right: string, left = ''): boolean {
  return (
    (lemma === 'see' && /^\s+to\b/i.test(right)) ||
    (lemma === 'give' && /^\s+way\b/i.test(right)) ||
    (lemma === 'turn' && /^\s+out\b/i.test(right)) ||
    (lemma === 'go' && (/^\s+by\b/i.test(right) || /\b(?:let|lets|letting)\s+$/i.test(left)))
  );
}

/** 보충 표현: hang on 뒤에 대명사 · 한정사가 오면 '~에 걸려 있다'일 수 있다. hang on a minute · hang on to …는 남긴다. */
export function blockedPhrase(id: string, right: string): boolean {
  // go back and forth 는 '돌아가다'가 아니다
  if (id === 'en.go_back' && /^\s+and\s+forth\b/i.test(right)) return true;
  // take one's hand + down/away/off/back/out/from … 은 '상대의 손을 잡다'가 아니라 손을 내리거나 떼는 동작이다
  if (id === 'en.take_poss_hand' && /^\s+(?:down|away|off|back|out|from)\b/i.test(right)) return true;
  // step out of + 신발 · 옷은 '걸어 나오다'가 아니라 벗는 동작이다
  if (id === 'en.step_out_of' && /^\s+(?:(?:his|her|their|my|your|our|its|the|those|these)\s+)?(?:\w+\s+)?(?:boots?|shoes?|slippers?|sandals?|sneakers?|heels|flats|clothes|clothing|dress|skirt|pants|trousers|jeans|shorts|underwear|robe|socks?|gown|suit|uniform)\b/i.test(right)) return true;
  return (
    id === 'en.hang_on' &&
    /^\s+(?:me|you|him|her|it|us|them|the|an?|this|that|these|those|my|your|his|its|our|their|some|any|every|each|another)\b/i.test(right) &&
    !/^\s+a\s+(?:minute|moment|second|sec|bit|while)\b/i.test(right)
  );
}

/** 새로 넣은 초급 동사가 이 문장에서 대표 뜻으로 쓰였다고 볼 수 있는지. 다른 낱말은 늘 통과한다. */
export function safeBasic(en: string, m: WordMatch, verbs: ReadonlySet<string>): boolean {
  const left = en.slice(0, m.start);
  const right = en.slice(m.end);
  // 낱말 짝 제외는 기존 낱말(turn 등)에도 적용한다. 초급 학습자의 낱말 고르기에서만 쓰인다.
  if (blockedPair(m.lemma, right, left)) return false;
  if (!verbs.has(m.exprId)) return true;
  // 구동사일 수 있는 자리
  if (/^\s+(up|off|on|out|down|over)\b/i.test(right)) return false;
  // 닫는 따옴표 바로 뒤의 화자 표시(“…,” she said)
  if (/^said$/i.test(m.answer) && /["”’»']\s+(?:[\p{L}'’-]+\s+){0,3}$/u.test(left)) return false;
  if (m.lemma === 'know' && /\bbefore\s+\w+\s+$/i.test(left) && /^\s+it\b/i.test(right)) return false;
  if (/^telling$/i.test(m.answer) && /\bI(?:['’]m| am)\s+$/i.test(left) && /^\s+you\b/i.test(right)) return false;
  return true;
}

const beginner = (level: Cefr) => level === 'A1' || level === 'A2';
/** go · come 은 뜻이 넓어 자주 잡힌다. 초급 학습자에게는 한 번의 찾기에서 둘을 합쳐 하나만 권한다. */
const MOVE_GROUP = (m: WordMatch): string | undefined => (m.lemma === 'go' || m.lemma === 'come' ? 'move' : undefined);
/** 초급 학습자에게 권하는 문장의 길이 상한(낱말 수) */
export const BEGINNER_CAP = 20;

export interface WordPlan {
  /** 낱말 후보(최대 3개) */
  own: WordPick[];
  /** C2 학습자에게 후보가 세 개에 못 미칠 때, 누르면 빈자리에 보여 줄 C1 낱말 */
  lower: WordPick[];
}

/**
 * 낱말 후보를 고른다.
 * - A1 · A2: 자기 수준 두 칸을 먼저, 남는 자리는 한 단계 위, 그래도 남으면 자기 수준. 20단어 이내 문장만. 새 초급 동사는 문맥을 본다.
 * - 그 밖: 기존 순서 그대로 고른 뒤, 빈자리만 고급 낱말 보충에서 채운다(기존 추천을 밀어내지 않는다).
 */
export function planWords(answers: ExtractedAnswer[], phrases: LexIndex, main: WordIndex, adv: WordIndex, verbs: ReadonlySet<string>, opt: WordPickOptions): WordPlan {
  const max = opt.max ?? 3;
  const own = beginner(opt.level) ? chooseWords(answers, phrases, main, { ...opt, ownFirst: true, cap: BEGINNER_CAP, guard: (en, m) => safeBasic(en, m, verbs), group: MOVE_GROUP }) : chooseWords(answers, phrases, main, opt);
  const more = (have: WordPick[], pick: (o: WordPickOptions) => WordPick[]) =>
    have.length >= max ? [] : pick({ ...opt, max: max - have.length, known: new Set([...(opt.known || []), ...have.map((p) => p.match.exprId)]), saved: [...(opt.saved || []), ...have.map((p) => p.en)] });
  if (!beginner(opt.level)) own.push(...more(own, (o) => chooseWords(answers, phrases, adv, o)));
  // C2 학습자: 빈자리(3 - C2 낱말 수)만큼 C1 낱말을 따로 준비한다. 먼저 기존 낱말에서, 모자라면 고급 보충에서.
  const lower = chooseLowerWords(answers, phrases, main, opt, own);
  if (opt.level === 'C2' && own.length + lower.length < max) lower.push(...chooseLowerWords(answers, phrases, adv, opt, [...own, ...lower]));
  // 보충 표현(숙어) 안에 든 낱말은 단독 후보에서 뺀다: 그 표현이 수준 밖이라 권해지지 않을 때도 낱말만 따로 권하면 뜻이 어긋난다.
  const inPhrase = (p: WordPick) => !!opt.cover && matchSentence(p.en, opt.cover).some((m) => p.match.start < m.end && m.start < p.match.end);
  const kept = own.filter((p) => !inPhrase(p));
  // (사전 4차) 아주 자주 나오는 낱말(just · still · even · rather · quite)은 기존 후보를 순서대로 둔 뒤(표현 안의 낱말을 뺀 뒤) 남은 자리만 채운다.
  // 수준 · 이미 담은 뜻 · 같은 문장 제외는 위와 같은 조건이다(초급은 초급 조건 그대로). 기존 후보를 밀어내지 않는다.
  kept.push(...more(kept, (o) => chooseWords(answers, phrases, main, beginner(opt.level) ? { ...o, fill: true, ownFirst: true, cap: BEGINNER_CAP, guard: (en, m) => safeBasic(en, m, verbs), group: MOVE_GROUP } : { ...o, fill: true })).filter((p) => !inPhrase(p)));
  return { own: kept, lower: lower.filter((p) => !inPhrase(p) && !kept.some((k) => k.en === p.en)) };
}

export interface FillOptions {
  /** (사전 5~7차) 나중에 넣은 표현을 뺀 사전. 주면 이것으로 먼저 고른다 */
  base?: LexIndex;
  level: Cefr;
  /** 기존 후보 수(자동 추천 · 뜻 확인을 합친 문장 수). 열 자리에서 남는 만큼, 많아야 두 개를 보탠다 */
  have: number;
  /** 이미 다른 후보가 차지한 문장 */
  taken: Set<string>;
  saved?: string[];
  /** 이미 카드가 있는 표현: `${exprId}#${senseId}` */
  known?: Set<string>;
}

/**
 * (사전 8차) 구동사 100개는 기존 추천(보충 표현 · 낱말)을 다 고른 뒤에, 그것들이 쓰지 않은 문장에서만, 보충 표현 두 개 한도의 남은 자리에 붙인다.
 * 앞 40개 → 뒤 60개의 순서. 먼저 있던 후보를 빼거나 순서를 바꾸지 않는다(찌삐삐의 검수 방식 그대로).
 * used: 기존 후보가 쓴 문장들, fills: 이미 고른 보충 표현의 수.
 */
export function fillLater(answers: ExtractedAnswer[], tiers: LexIndex[], opt: FillOptions & { fills: number }): LexPick[] {
  const out: LexPick[] = [];
  for (const tier of tiers) {
    const left = 2 - opt.fills - out.length;
    if (left <= 0) break;
    out.push(...fillPhrases(answers, tier, { ...opt, base: tier, have: opt.have + opt.fills + out.length, taken: new Set([...opt.taken, ...out.map((x) => x.en)]), known: new Set([...(opt.known || []), ...out.map((x) => `${x.match.exprId}#${x.match.senseId}`)]) }).slice(0, left));
  }
  return out;
}

/**
 * 보충 표현을 고른다(전부 뜻 확인용). 낱말보다 먼저 고른다(표현이 잡힌 문장은 낱말에 주지 않는다). 기존 후보 뒤에 남는 자리에만, 학습자 수준과 같거나 한 단계 위인 것만, 많아야 두 개.
 * 이미 담은 표현 · 뜻과 문장, 다른 후보가 차지한 문장은 뺀다. 초급 학습자에게는 20단어 이내 문장만 권한다.
 */
export function fillPhrases(answers: ExtractedAnswer[], common: LexIndex, opt: FillOptions): LexPick[] {
  const room = Math.min(10 - opt.have, 2);
  if (room <= 0) return [];
  const me = LEVELS.indexOf(opt.level);
  const saved = new Set((opt.saved || []).map(normalizeAnswer));
  // (사전 5~7차) 기존 보충 표현으로 먼저 찾고(문장마다 하나를 고르는 단계부터 예전과 같게), 나중에 넣은 표현(late)은 그 뒤에 남은 자리만 채운다:
  // 새 표현이 같은 문장의 기존 표현을 가리거나 순서를 바꾸지 않는다.
  const scanOpt = { level: 'B1' as Cefr, maxCandidates: Infinity, saved: opt.saved, known: opt.known };
  const lateIds = common.late || new Set<string>();
  const found = [...scanAll(answers, opt.base || common, scanOpt).confirm.filter((x) => !lateIds.has(x.match.exprId)), ...(lateIds.size ? scanAll(answers, common, scanOpt).confirm.filter((x) => lateIds.has(x.match.exprId)) : [])];
  const out: LexPick[] = [];
  for (const p of found) {
    if (out.length >= room) break;
    const m = p.match;
    const up = m.levelHint ? LEVELS.indexOf(m.levelHint) - me : -1;
    if (up < 0 || up > 1) continue;
    if (beginner(opt.level) && wordCount(p.en) > BEGINNER_CAP) continue;
    if (opt.known?.has(`${m.exprId}#${m.senseId}`) || opt.taken.has(p.en) || saved.has(normalizeAnswer(p.en))) continue;
    if (out.some((q) => q.en === p.en || q.match.exprId === m.exprId)) continue;
    if (blockedPhrase(m.exprId, p.en.slice(m.end))) continue;
    out.push(p);
  }
  return out;
}
