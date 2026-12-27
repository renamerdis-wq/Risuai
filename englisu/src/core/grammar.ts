/**
 * L20 · 정답 공개 뒤의 기본형과 문법 해설. 기기 안의 자료와 고정 문구만 쓴다(번역 · 모델 · 외부 요청 없음).
 * 원문에서의 위치(카드의 범위)로 판단한다: 화면에 잘린 절, 입력 빈칸의 범위, 문장에서 처음 나온 같은 철자를 근거로 쓰지 않는다.
 * 증거가 모자라면 덜 말한다: 시제를 모르면 형태만, 형태도 둘 다 가능하면 두 가능성만, 기본형도 모르면 아무것도 보여 주지 않는다.
 */

/** 불규칙 동사의 세 형태(원형 · 과거형 · 과거분사). 처음 셋(sit · go · shake)은 기획의 검수 대상, 나머지는 🐑가 넣은 것으로 🦔 검수 대기 */
export const IRREGULAR: Record<string, [string, string, string]> = Object.fromEntries(
  (
    [
      ['sit', 'sat', 'sat'], ['go', 'went', 'gone'], ['shake', 'shook', 'shaken'],
      ['take', 'took', 'taken'], ['give', 'gave', 'given'], ['come', 'came', 'come'], ['see', 'saw', 'seen'], ['know', 'knew', 'known'],
      ['make', 'made', 'made'], ['say', 'said', 'said'], ['tell', 'told', 'told'], ['think', 'thought', 'thought'], ['find', 'found', 'found'],
      ['leave', 'left', 'left'], ['feel', 'felt', 'felt'], ['keep', 'kept', 'kept'], ['hold', 'held', 'held'], ['stand', 'stood', 'stood'],
      ['run', 'ran', 'run'], ['fall', 'fell', 'fallen'], ['break', 'broke', 'broken'], ['speak', 'spoke', 'spoken'], ['write', 'wrote', 'written'],
      ['eat', 'ate', 'eaten'], ['drink', 'drank', 'drunk'], ['begin', 'began', 'begun'], ['bring', 'brought', 'brought'], ['buy', 'bought', 'bought'],
      ['catch', 'caught', 'caught'], ['choose', 'chose', 'chosen'], ['draw', 'drew', 'drawn'], ['drive', 'drove', 'driven'], ['fly', 'flew', 'flown'],
      ['grow', 'grew', 'grown'], ['hear', 'heard', 'heard'], ['lose', 'lost', 'lost'], ['meet', 'met', 'met'], ['pay', 'paid', 'paid'],
      ['ride', 'rode', 'ridden'], ['rise', 'rose', 'risen'], ['sell', 'sold', 'sold'], ['send', 'sent', 'sent'], ['sing', 'sang', 'sung'],
      ['sleep', 'slept', 'slept'], ['swim', 'swam', 'swum'], ['teach', 'taught', 'taught'], ['throw', 'threw', 'thrown'], ['understand', 'understood', 'understood'],
      ['wear', 'wore', 'worn'], ['win', 'won', 'won'], ['set', 'set', 'set'], ['put', 'put', 'put'], ['let', 'let', 'let'], ['turn', 'turned', 'turned'],
    ] as [string, string, string][]
  )
    .filter(([b]) => b !== 'turn') // 규칙 동사는 표에 두지 않는다
    .map((r) => [r[0], r]),
);

export type FormKind = 'base' | 's' | 'ing' | 'past' | 'pp' | 'pastpp' | 'all';
export type Tense = 'pastPerfect' | 'presentPerfect' | 'pastProgressive' | 'simplePast';
export const TENSE_KO: Record<Tense, string> = { pastPerfect: '과거완료', presentPerfect: '현재완료', pastProgressive: '과거진행형', simplePast: '단순과거' };
const TENSE_NOTE: Record<Tense, string> = {
  pastPerfect: '과거의 어느 시점보다 먼저 일어난 일이라는 뜻이에요.',
  presentPerfect: '과거의 경험이나 일이 지금과 이어져 있어요.',
  pastProgressive: '과거의 어느 때에 하고 있던 일이라는 뜻이에요.',
  simplePast: '과거에 일어난 일이에요.',
};

export interface Grammar {
  /** 표현 전체의 기본형이 아니라 표현 속의 동사 하나만 알려 주는 경우(who knew how long 의 knew) */
  inner?: boolean;
  /** 사전에서 찾을 기본형(표현 또는 낱말). 원문에 쓰인 모양과 같으면 화면에서 생략한다 */
  base?: string;
  verb?: {
    lemma: string;
    /** 원문에 쓰인 모양 */
    surface: string;
    kind: FormKind;
    /** 불규칙 동사일 때의 세 형태 */
    forms?: [string, string, string];
    /** 표에서 체크할 열. 둘 다 가능하면 없다 */
    tick?: 'past' | 'pp';
    /** 형태에 대한 한 줄 */
    note?: string;
  };
  tense?: { id: Tense; label: string; span: string; note: string };
  /** (L26) 사전 연결 없이 원문만으로 판정한 것(AI가 찾은 표현 · 직접 만든 카드). 화면에서 '문장에서 판정'으로 밝힌다 */
  fromSentence?: boolean;
}

interface Tok {
  text: string;
  low: string;
  start: number;
  end: number;
}
const tokens = (en: string): Tok[] => [...en.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)].map((m) => ({ text: m[0], low: m[0].toLowerCase().replace(/’/g, "'"), start: m.index!, end: m.index! + m[0].length }));

/** 원문에 쓰인 모양이 그 동사의 어떤 형태인지. 그 동사의 형태가 아니면 undefined */
export function formKind(surface: string, lemma: string): FormKind | undefined {
  const s = surface.toLowerCase();
  const irr = IRREGULAR[lemma];
  const ing = [lemma + 'ing', lemma.replace(/e$/, '') + 'ing', lemma + lemma.slice(-1) + 'ing', lemma.replace(/ie$/, 'y') + 'ing'];
  const third = [lemma + 's', lemma + 'es', lemma.replace(/y$/, 'ies')];
  if (irr) {
    const [b, p, pp] = irr;
    if (s === b && s === p && s === pp) return 'all'; // set · put · let: 세 형태가 같다
    if (s === p && s === pp) return 'pastpp';
    if (s === pp && s === b) return s === p ? 'all' : 'base'; // come · run: 원형과 과거분사가 같다(문맥 없이는 원형으로만 본다)
    if (s === p) return 'past';
    if (s === pp) return 'pp';
    if (s === b) return 'base';
    if (ing.includes(s)) return 'ing';
    if (third.includes(s)) return 's';
    return undefined;
  }
  if (s === lemma) return 'base';
  if (ing.includes(s)) return 'ing';
  const ed = [lemma + 'ed', lemma + 'd', lemma.replace(/y$/, 'ied'), lemma + lemma.slice(-1) + 'ed'];
  if (ed.includes(s)) return 'pastpp';
  if (third.includes(s)) return 's';
  return undefined;
}

const MODAL = new Set(['would', 'could', 'should', 'might', 'must', 'may', 'will', 'shall', 'can', "would've", "could've", "should've", "might've", "must've", 'to']);
/** had · have · has 와 동사 사이, 조동사와 have 사이에 하나까지 건너뛰는 말(검수한 것만) */
const MID = new Set(['not', 'never', 'already', 'just', 'ever', 'recently', 'finally', 'still']);
const MODAL_NT = new Set(["wouldn't", "couldn't", "shouldn't", "mightn't", "mustn't", "won't", "can't", 'cannot']);
const PERFECT: Record<string, 'had' | 'have'> = { had: 'had', "hadn't": 'had', have: 'have', has: 'have', "haven't": 'have', "hasn't": 'have' };
const BE = new Set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', "isn't", "aren't", "wasn't", "weren't"]);
const SUBJECT = new Set(['i', 'you', 'he', 'she', 'it', 'we', 'they']);
/** (L26) 과거분사가 앞의 명사를 꾸밀 때 뒤에 흔히 오는 전치사(목적어가 바로 오면 과거형일 수 있어 판정하지 않는다) */
const AFTER_PP = new Set(['against', 'over', 'across', 'by', 'in', 'on', 'into', 'onto', 'with', 'at', 'from', 'around', 'behind', 'under', 'beneath', 'toward', 'towards', 'through', 'between', 'beside', 'above', 'below', 'along']);
/** 명사로 보지 않는 앞말: 접속사 · 관계사 · 부사 · 한정사 등(이 뒤의 -ed 는 과거형일 수 있다) */
const NOT_NOUN = new Set(['and', 'but', 'or', 'then', 'so', 'who', 'that', 'which', 'when', 'while', 'as', 'if', 'because', 'before', 'after', 'until', 'once', 'just', 'only', 'even', 'still', 'also', 'never', 'always', 'almost', 'nearly', 'finally', 'suddenly', 'slowly', 'quickly', 'a', 'an', 'the', 'this', 'these', 'those', 'not', 'to']);

export interface GrammarInput {
  en: string;
  /** 카드의 원문 범위 */
  start: number;
  end: number;
  /** 사전의 기본형(표현의 표제어 또는 낱말의 원형). 없으면 아무것도 보여 주지 않는다 */
  base?: string;
  /** 이 표현의 동사 원형(검수된 경우에만). 없으면 형태 · 시제를 말하지 않는다 */
  verb?: string;
}

export function analyzeGrammar(input: GrammarInput): Grammar | undefined {
  const { en, start, end, base, verb } = input;
  if (!base || start < 0 || end > en.length || start >= end) return undefined;
  const out: Grammar = { base };
  if (!verb) return out;
  const all = tokens(en);
  // 카드 범위 안에서 그 동사의 형태인 첫 낱말(문장에서 처음 나온 같은 철자가 아니라, 이 카드의 자리)
  const vi = all.findIndex((t) => t.start >= start && t.end <= end && formKind(t.low, verb) !== undefined);
  if (vi < 0) return out;
  const v = all[vi];
  const kind = formKind(v.low, verb)!;
  const forms = IRREGULAR[verb];
  // 바로 앞의 낱말(같은 절 안에서: 사이에 공백만 있을 때)
  const near = (i: number): Tok | undefined => (i >= 1 && /^\s+$/.test(en.slice(all[i - 1].end, all[i].start)) ? all[i - 1] : undefined);
  const prev = near(vi);
  const tail = en.slice(v.start, Math.max(v.end, end)).trim();
  const withAux = (aux: Tok) => en.slice(aux.start, Math.max(v.end, end)).trim();
  const verbOut: NonNullable<Grammar['verb']> = (out.verb = { lemma: verb, surface: v.text, kind, forms });
  const canPp = kind === 'pp' || kind === 'pastpp' || kind === 'all';
  const canPast = kind === 'past' || kind === 'pastpp' || kind === 'all';
  const both = `${v.text}: ${verb}의 과거형과 과거분사에 모두 쓰이는 모양이에요.`;
  const setTense = (id: Tense, span: string) => (out.tense = { id, label: TENSE_KO[id], span, note: TENSE_NOTE[id] });

  // 완료형: had · have · has 가 바로 앞에 있거나, 검수한 끼움말 하나(not · never · already …)를 사이에 두고 있을 때.
  // 그 앞(끼움말 하나까지 건너뛰어)에 조동사나 to 가 있으면(would never have gone · to have gone) 현재완료 · 과거완료라고 하지 않는다.
  const idx = (i: number) => (i >= 1 && /^\s+$/.test(en.slice(all[i - 1].end, all[i].start)) ? i - 1 : -1);
  // (L26) 조동사와 동사 사이의 -ly 부사 하나(had quietly folded)도 끼움말로 본다.
  const mid = (t: Tok) => MID.has(t.low) || (/ly$/.test(t.low) && t.low.length > 4);
  let ai = idx(vi);
  if (ai >= 0 && mid(all[ai])) ai = idx(ai);
  const aux = ai >= 0 && PERFECT[all[ai].low] ? all[ai] : undefined;
  let bi = aux ? idx(ai) : -1;
  if (bi >= 0 && MID.has(all[bi].low)) bi = idx(bi);
  const before = bi >= 0 ? all[bi].low : '';
  const modalBefore = MODAL.has(before) || MODAL_NT.has(before) || /['’](?:d|ll)$/.test(before) || before === 'have' || before === 'has' || before === 'had';
  // 원형과 과거분사의 모양이 같은 동사(come · run)는 완료 조동사가 확인될 때만 과거분사로 본다
  const ppLike = canPp || (kind === 'base' && !!forms && forms[2] === v.low);
  if (aux && ppLike) {
    verbOut.tick = 'pp';
    verbOut.note = `이 문장의 ${v.text}: ${verb}의 과거분사예요.`;
    if (!modalBefore) setTense(PERFECT[aux.low] === 'had' ? 'pastPerfect' : 'presentPerfect', withAux(aux));
    return out;
  }
  if (kind === 'ing') {
    verbOut.note = `${v.text}: ${verb}의 -ing형이에요.`;
    if (prev && (prev.low === 'was' || prev.low === 'were')) setTense('pastProgressive', withAux(prev));
    return out;
  }
  if (kind === 's') return void (verbOut.note = `${v.text}: ${verb}의 3인칭 단수 현재형이에요.`), out;
  if (kind === 'base') return out;
  // 수동태 · 축약형('d) · 그 밖의 조동사 뒤: 단정하지 않는다
  if (prev && (BE.has(prev.low) || MODAL.has(prev.low) || /['’](?:d|ve|s)$/.test(prev.low) || prev.low === 'having' || prev.low === 'got' || prev.low === 'get')) {
    if (kind === 'pp') verbOut.tick = 'pp';
    else if (kind !== 'past') verbOut.note = both;
    return out;
  }
  if (kind === 'pp') return (verbOut.tick = 'pp'), (verbOut.note = `${v.text}: ${verb}의 과거분사예요.`), out;
  if (kind === 'past') {
    verbOut.tick = 'past';
    verbOut.note = `${v.text}: ${verb}의 과거형이에요.`;
    setTense('simplePast', tail);
    return out;
  }
  // 과거형과 과거분사의 철자가 같은 경우: 주어가 바로 앞에 있을 때만 단순과거로 본다
  const subject = prev && (SUBJECT.has(prev.low) || (vi === 1 && /^[A-Z][a-z]+$/.test(prev.text)));
  if (subject && canPast && kind !== 'all') {
    verbOut.tick = 'past';
    verbOut.note = `이 문장의 ${v.text}: ${verb}의 과거형이에요.`;
    setTense('simplePast', tail);
    return out;
  }
  // (L26) 명사 바로 뒤에서 그 명사의 상태를 설명하는 과거분사(an apology tossed over her shoulder · eyes slitted against the light):
  // 앞말이 주어 대명사나 조동사가 아닌 낱말이고, 바로 뒤가 전치사이며, 문장에 주어가 딸린 다른 동사가 따로 있을 때만 그렇게 본다.
  // 하나라도 확인되지 않으면 단정하지 않는다(원문 없이 tossed over his shoulder 만 있으면 과거형과 구별할 수 없다).
  const next = vi + 1 < all.length && /^\s+$/.test(en.slice(v.end, all[vi + 1].start)) ? all[vi + 1] : undefined;
  const nounBefore = !!prev && !SUBJECT.has(prev.low) && !NOT_NOUN.has(prev.low) && !BE.has(prev.low) && !MODAL.has(prev.low) && !PERFECT[prev.low] && !/ly$/.test(prev.low) && !(vi === 1 && /^[A-Z]/.test(prev.text));
  const otherFinite = all.some((t, i) => i !== vi && i >= 1 && /^\s+$/.test(en.slice(all[i - 1].end, t.start)) && (SUBJECT.has(all[i - 1].low) || (i === 1 && /^[A-Z][a-z]+$/.test(all[0].text))) && !BE.has(t.low) && !MODAL.has(t.low) && !PERFECT[t.low]);
  if (canPp && kind !== 'all' && nounBefore && next && AFTER_PP.has(next.low) && otherFinite) {
    verbOut.tick = 'pp';
    verbOut.note = `이 문장의 ${v.text}: ${verb}의 과거분사예요. 앞의 ${prev!.text}의 상태를 설명해요(문장의 동사는 따로 있어요).`;
    return out;
  }
  verbOut.note = kind === 'all' ? `${verb}: 원형 · 과거형 · 과거분사의 모양이 같아요.` : both;
  return out;
}
