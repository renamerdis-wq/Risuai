/**
 * 기기 내 표현 찾기(v0.7.1 시험). 내장 사전의 패턴을 문장에서 찾는다. 모델·사전 서버·번역을 부르지 않는다.
 *
 * 이 모듈은 아직 앱 화면에 연결하지 않았다(배포 묶음에 들어가지 않는다). 시험과 평가에서만 쓴다.
 *
 * 계약(v0.7.1 데이터 계약):
 * - 번호는 모두 매칭된 t 의 처음부터 0으로 센다. span 은 양 끝 포함이며 생략하면 t 전체, mask 는 연속된 번호 목록이다.
 * - 위치는 문장 문자열의 UTF-16 기준(시작 포함·끝 제외)이고, 정답은 원문에서 다시 잘라 검증한다.
 * - 토큰 사이에는 가로 공백만 허용한다. 문장부호·따옴표·줄바꿈을 넘지 않으므로 문장·화자 경계를 넘지 않는다.
 * - 대소문자와 곡선 따옴표는 비교할 때만 맞춘다. 원문은 바꾸지 않는다.
 * - 같은 구간에서는 t 가 긴 것, 그다음 강조 범위가 긴 것이 이긴다. 진 후보는 버린다(수동 패턴이 이기면 짧은 자동 패턴으로 돌아가지 않는다).
 *   길이가 같고 뜻이 다르면 뜻 확인으로 보낸다.
 */
import { contextLead } from './wordContext';
import { CONFIG } from './config';
import { koBySentence, type ExtractedAnswer } from './extract';
import { normalizeAnswer, tokenize, wordCount } from './text';
import type { Card, Cefr, Sentence } from './types';
import { LEVELS } from './types';

export type LexToken = string | { oneOf: string[] } | { slot: 'poss' | 'obj' | 'np' };
export interface LexPattern {
  t: LexToken[];
  mask: number[];
  sense: string;
  /** 강조 범위 [처음, 끝] (양 끝 포함). 없으면 t 전체 */
  span?: [number, number];
  /** false 면 뜻을 확인하기 전에는 출제하지 않는다 */
  auto?: boolean;
  /**
   * 바로 뒤(같은 문장, 가로 공백만 사이에 둠)에 이 낱말이 오면 이 패턴은 일치하지 않은 것으로 본다.
   * 같은 표현의 더 일반적인 패턴이 있으면 그쪽이 대신 잡힌다(보통 뜻 확인으로 간다).
   * 낱말 또는 묶음 이름(@det · @poss · @obj)을 적는다.
   */
  notNext?: string[];
  /** 뜻 확인 전용. 바로 앞 낱말과 가로 공백으로 이어진 경우만 제외한다. */
  notPrev?: string[];
  /** 바로 뒤에 이 낱말이 오면 일치는 하되 뜻 확인으로 보낸다(뜻이 불확실할 때). */
  confirmIfNext?: string[];
  /** 뒤에 이어지는 말이 없으면 뜻 확인(예: 독립 감탄사 As if!). */
  confirmIfEnd?: boolean;
  /** 인용문 안의 문장 첫머리에서는 이 뜻으로 확인한다. */
  quotedStartSense?: string;
  /** 바로 뒤에 낱말이 이어지면 뜻 확인. */
  confirmIfContinued?: boolean;
  /** 같은 문장에 앞선 부정어가 있으면 뜻 확인. 쉼표는 통과한다. */
  confirmIfNegated?: boolean;
}
export interface LexSense {
  id: string;
  ko: string;
  levelHint?: Cefr;
}
export interface LexEntry {
  /** (사전 5~7차 · 8차) 나중에 넣은 보충 표현: 보충 표현을 고를 때 기존 표현 뒤의 남은 자리만 채운다. 수가 클수록 나중이다(1 = 5~7차, 2 · 3 = 8차의 앞 40 · 뒤 60) */
  late?: boolean | number;
  id: string;
  revision: number;
  display: string;
  senses: LexSense[];
  patterns: LexPattern[];
  tags?: string[];
  source?: string;
  review?: string;
}

/**
 * poss · obj 는 낱말 하나짜리 닫힌 목록이다.
 * np 는 구동사 사이에 끼는 짧은 명사 목적어다(set the folder down). 낱말 1~3개이며 다음 중 하나여야 한다.
 *   ① 관사·지시어·소유격 + 낱말 1~2개 (the folder, her paper boat)
 *   ② 지시어 하나 (those)   ③ 문장 중간의 대문자로 시작하는 이름 하나 (Tom)
 * np 가 든 패턴은 뜻 확인 전용이다(auto:false 필수). 패턴의 처음이나 끝에는 올 수 없고 한 패턴에 하나만 쓴다.
 */
export const SLOTS: Record<'poss' | 'obj', string[]> = {
  poss: ['my', 'your', 'his', 'her', 'its', 'our', 'their'],
  obj: ['me', 'you', 'him', 'her', 'it', 'us', 'them'],
};

/** 사전 자료의 형식 오류를 찾는다(빈 배열이면 통과). 잘못된 항목은 색인에 넣지 않는다. */
export function validateLexicon(entries: LexEntry[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const word = /^[a-z]+$/;
  for (const e of entries) {
    const at = (m: string) => errors.push(`${e?.id || '?'}: ${m}`);
    if (!e || typeof e.id !== 'string' || !e.id) {
      errors.push('id 없음');
      continue;
    }
    if (ids.has(e.id)) at('id 중복');
    ids.add(e.id);
    if (!Number.isInteger(e.revision) || e.revision < 1) at('revision');
    if (!e.display) at('display 없음');
    const senses = new Set((e.senses || []).map((s) => s.id));
    if (!senses.size || senses.size !== (e.senses || []).length) at('senses');
    for (const s of e.senses || []) {
      if (!s.ko?.trim()) at(`뜻 없음(${s.id})`);
      if (s.levelHint && !LEVELS.includes(s.levelHint)) at(`난도(${s.levelHint})`);
    }
    if (!e.patterns?.length) at('patterns 없음');
    (e.patterns || []).forEach((p, i) => {
      const n = p.t?.length || 0;
      if (n < 2) at(`패턴 ${i}: 토큰이 2개 미만`);
      for (const t of p.t || []) {
        if (typeof t === 'string') {
          if (!word.test(t)) at(`패턴 ${i}: 토큰 "${t}"`);
        } else if ('oneOf' in t) {
          if (!t.oneOf?.length || !t.oneOf.every((w) => word.test(w))) at(`패턴 ${i}: oneOf`);
        } else if (t.slot !== 'np' && !SLOTS[t.slot]) at(`패턴 ${i}: slot`);
      }
      const nps = (p.t || []).map((t, k) => (typeof t === 'object' && 'slot' in t && t.slot === 'np' ? k : -1)).filter((k) => k >= 0);
      if (nps.length > 1 || nps[0] === 0 || nps[0] === n - 1) at(`패턴 ${i}: np 는 패턴 가운데에 하나만 둘 수 있다`);
      if (nps.length && p.auto !== false) at(`패턴 ${i}: np 가 든 패턴은 auto:false 여야 한다`);
      if (nps.length && (p.mask || []).includes(nps[0])) at(`패턴 ${i}: np 자리는 빈칸으로 가릴 수 없다`);
      if (!senses.has(p.sense)) at(`패턴 ${i}: 없는 뜻 ${p.sense}`);
      if (p.quotedStartSense !== undefined && !senses.has(p.quotedStartSense)) at(`패턴 ${i}: 인용문 뜻 없음`);
      if (p.notPrev && p.auto !== false) at(`패턴 ${i}: notPrev는 뜻 확인 전용`);
      const [a, b] = p.span || [0, n - 1];
      if (!(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b < n && a <= b)) at(`패턴 ${i}: span`);
      for (const key of ['notNext', 'notPrev', 'confirmIfNext'] as const) {
        const list = p[key];
        if (list !== undefined && !(Array.isArray(list) && list.length && list.every((w) => word.test(w) || (key === 'notNext' && /^[a-z]+'s$/.test(w)) || !!CLASSES[w]))) at(`패턴 ${i}: ${key}`);
      }
      for (const key of ['confirmIfEnd', 'confirmIfContinued', 'confirmIfNegated'] as const) {
        if (p[key] !== undefined && typeof p[key] !== 'boolean') at(`패턴 ${i}: ${key}`);
      }
      const m = p.mask || [];
      if (!m.length || !m.every((x, k) => Number.isInteger(x) && x >= a && x <= b && (k === 0 || x === m[k - 1] + 1))) at(`패턴 ${i}: mask 는 강조 범위 안의 연속된 번호여야 한다`);
    });
  }
  return errors;
}

/**
 * 형식은 맞지만 손봐야 할 곳을 알려 준다(색인에는 그대로 넣는다).
 * - 자동 패턴의 notNext 는 대신 잡아 줄 일반 패턴(같은 표현의 auto:false 패턴)이 있을 때만 쓴다. 없으면 정상 문장을 통째로 잃는다.
 */
export function lintLexicon(entries: LexEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    (e.patterns || []).forEach((p, i) => {
      if (!p.notNext?.length || p.auto === false) return;
      // at once는 독립 부사구이므로 look up at의 대체 후보가 없어야 한다.
      if (e.id === "en.look_up_at" && p.notNext.length === 1 && p.notNext[0] === "once") return;
      const fallback = e.patterns.some((q, j) => j !== i && q.auto === false && !q.notNext?.length && !q.notPrev?.length && q.t.length < p.t.length);
      if (!fallback) out.push(`${e.id}: 패턴 ${i}: notNext 를 쓰는데 대신 잡아 줄 일반 패턴이 없다(confirmIfNext 를 권한다)`);
    });
  }
  return out;
}

interface Compiled {
  entry: LexEntry;
  pattern: LexPattern;
  index: number;
  /** 토큰 자리마다 허용하는 낱말 */
  sets: Set<string>[];
  notNext?: Set<string>;
  notPrev?: Set<string>;
  confirmIfNext?: Set<string>;
  /** np 자리의 번호(없으면 -1) */
  np: number;
}
export interface LexIndex {
  byFirst: Map<string, Compiled[]>;
  entries: number;
  patterns: number;
  /** (사전 5~7차) 나중에 넣은 표현의 ID(고를 때 기존 표현 뒤의 남은 자리만 채운다) */
  late?: Set<string>;
}

/** 뒤따르는 낱말 조건에 쓰는 묶음 */
export const CLASSES: Record<string, string[]> = { '@det': ['the', 'a', 'an', 'this', 'that', 'these', 'those'], '@poss': SLOTS.poss, '@obj': SLOTS.obj };
const nextSet = (list?: string[]): Set<string> | undefined => (list?.length ? new Set(list.flatMap((w) => CLASSES[w] || [w])) : undefined);

const isNp = (t: LexToken) => typeof t === 'object' && 'slot' in t && t.slot === 'np';
const options = (t: LexToken): string[] => (typeof t === 'string' ? [t] : 'oneOf' in t ? t.oneOf : t.slot === 'np' ? [] : SLOTS[t.slot]);

/** 첫 토큰으로 찾는 색인을 만든다. 저장하지 않고 메모리에서 다시 만든다. */
export function buildIndex(entries: LexEntry[]): LexIndex {
  const bad = new Set(validateLexicon(entries).map((e) => e.split(':')[0]));
  const byFirst = new Map<string, Compiled[]>();
  let patterns = 0;
  let count = 0;
  for (const entry of entries) {
    if (bad.has(entry.id)) continue;
    count++;
    entry.patterns.forEach((pattern, index) => {
      const c: Compiled = { entry, pattern, index, sets: pattern.t.map((t) => new Set(options(t))), notNext: nextSet(pattern.notNext), notPrev: nextSet(pattern.notPrev), confirmIfNext: nextSet(pattern.confirmIfNext), np: pattern.t.findIndex(isNp) };
      patterns++;
      for (const w of c.sets[0]) {
        const list = byFirst.get(w);
        if (list) list.push(c);
        else byFirst.set(w, [c]);
      }
    });
  }
  return { byFirst, entries: count, patterns, late: new Set(entries.filter((e) => e.late).map((e) => e.id)) };
}

export interface LexMatch {
  exprId: string;
  senseId: string;
  dictRev: number;
  display: string;
  ko: string;
  levelHint?: Cefr;
  /** 사전 패턴 번호 */
  pattern: number;
  /** 자동 후보인지. false 면 뜻 확인이 필요하다 */
  auto: boolean;
  /** 뜻 확인이 필요한 까닭 */
  why?: 'pattern' | 'tie' | 'context';
  /** 강조 범위(문장 안의 위치) */
  start: number;
  end: number;
  /** 첫 빈칸 */
  mask: { start: number; end: number };
  answer: string;
  /** 확인용 토큰까지 포함한 전체 일치 범위 */
  ctx: { start: number; end: number };
  tokens: number;
  spanTokens: number;
  /** 낱말 사전에서 온 후보(표현이 아니라 낱말 하나) */
  word?: boolean;
  /** 낱말 바로 뒤의 부사·전치사. 뜻 확인 화면의 주의 문구에 쓴다 */
  particle?: string;
  /** (L31) 낱말의 품사별 풀이(이 형태에서 가능한 것) · 형태 때문에 뺀 수 · 먼저 보일 풀이 · 참고 설명. matchWords 가 채운다 */
  opts?: WordOpt[];
  optsCut?: number;
  lead?: string[];
  note?: string;
  again?: 'new' | 'compare';
}

const HSPACE = /^[ \t\u00A0]+$/;
// 일치 구간 바로 앞뒤가 낱말의 일부이면(하이픈·숫자·밑줄로 이어짐) 다른 낱말이다: go-kart, re-run, in one go2
const JOIN = /[-\u2010\u2011_0-9A-Za-z'\u2019]/;
const norm = (w: string) => w.toLowerCase().replace(/\u2019/g, "'");

const DET = new Set([...CLASSES['@det'], ...SLOTS.poss]);
const DEMO = new Set(['this', 'that', 'these', 'those']);
type Word = { text: string; start: number; end: number };

/** i 번째 낱말에서 시작해 패턴을 맞춰 본다. 맞으면 자리별 낱말 범위를, 아니면 null 을 준다. */
function align(en: string, words: Word[], i: number, c: Compiled): [number, number][] | null {
  const n = c.sets.length;
  const gap = (a: number, b: number) => HSPACE.test(en.slice(words[a].end, words[b].start));
  const fixed = (from: number, k0: number, k1: number): [number, number][] | null => {
    const out: [number, number][] = [];
    for (let k = k0; k < k1; k++) {
      const w = from + (k - k0);
      if (w >= words.length || !c.sets[k].has(norm(words[w].text)) || (w > i && !gap(w - 1, w))) return null;
      out.push([w, w]);
    }
    return out;
  };
  if (c.np < 0) return fixed(i, 0, n);
  const head = fixed(i, 0, c.np);
  if (!head) return null;
  const from = i + c.np;
  // 짧은 것부터: 낱말 1~3개
  for (let len = 1; len <= 3; len++) {
    const to = from + len - 1;
    if (to + (n - c.np - 1) >= words.length) break;
    let ok = gap(from - 1, from);
    for (let w = from + 1; w <= to && ok; w++) ok = gap(w - 1, w);
    if (!ok) break;
    const w0 = norm(words[from].text);
    const good = len === 1 ? DEMO.has(w0) || /^[A-Z]/.test(words[from].text) : DET.has(w0) && !DET.has(norm(words[to].text));
    if (!good) continue;
    // 목적어 안에 패턴의 다음 낱말이 들어 있으면 그 자리는 목적어가 아니다
    let clean = true;
    for (let w = from + (len === 1 ? 0 : 1); w <= to && clean; w++) clean = !c.sets[c.np + 1].has(norm(words[w].text));
    if (!clean) continue;
    const tail = fixed(to + 1, c.np + 1, n);
    if (tail) return [...head, [from, to], ...tail];
  }
  return null;
}

// 추출기가 인용문 여러 문장을 묶어 줄 수 있다. 단어 안의 아포스트로피는 건너뛴다.
function quotedStart(prefix: string): boolean {
  if (!/["“‘'「『.!?…]\s*$/u.test(prefix)) return false;
  const clean = prefix.replace(/([a-z])['’](?=[a-z])/gi, '$1');
  return [['"', '"'], ["'", "'"], ['“', '”'], ['‘', '’'], ['「', '」'], ['『', '』']].some(([open, close]) =>
    open === close ? clean.split(open).length % 2 === 0 : clean.lastIndexOf(open) > clean.lastIndexOf(close)
  );
}

/** 한 문장에서 사전 표현을 찾는다. 겹침을 정리한 결과를 문장 속 순서대로 돌려준다. */
export function matchSentence(en: string, index: LexIndex): LexMatch[] {
  const words = tokenize(en).filter((t) => t.word);
  const raw: LexMatch[] = [];
  let negated = false;
  for (let i = 0; i < words.length; i++) {
    // 한 번만 순회한다. 쉼표로 구분된 독립 대답 "No,"는 뒤 문장을 부정하지 않는다.
    const word = norm(words[i].text);
    if (i && negated) {
      const gap = en.slice(words[i - 1].end, words[i].start);
      if (!/^[ \t\u00a0,]+$/.test(gap) || (gap.includes(',') && norm(words[i - 1].text) === 'no')) negated = false;
    }
    if (/^(?:not|never|no|nothing|nobody|cannot|[a-z]+n't)$/.test(word)) negated = true;
    const list = index.byFirst.get(word);
    if (!list) continue;
    for (const c of list) {
      const n = c.sets.length;
      // 패턴의 각 자리가 차지하는 낱말 범위 [처음, 끝]. np 자리만 낱말 여러 개를 차지할 수 있다.
      const at = align(en, words, i, c);
      if (!at) continue;
      const first = words[i];
      const last = words[at[n - 1][1]];
      // 낱말에 붙은 이음표 · 아포스트로피(don't, well-known)는 다른 낱말의 일부다. 다만 작은따옴표가 낱말과 이어지지 않으면(‘forlorn hope’ 뒤의 닫는 따옴표) 인용 부호로 본다.
      const joins = (at: number, far: number) => JOIN.test(en[at]) && (!/['\u2018\u2019]/.test(en[at]) || /[A-Za-z0-9]/.test(en[far] || ''));
      if ((first.start > 0 && joins(first.start - 1, first.start - 2)) || (last.end < en.length && joins(last.end, last.end + 1))) continue;
      // 바로 뒤의 낱말(같은 문장 안, 가로 공백만 사이에 둔 것)
      const after = words[at[n - 1][1] + 1];
      const next = after && HSPACE.test(en.slice(last.end, after.start)) ? norm(after.text) : undefined;
      if (next && c.notNext?.has(next)) continue;
      if (c.notPrev && i > 0) {
        const prev = words[i - 1];
        if (HSPACE.test(en.slice(prev.end, first.start)) && c.notPrev.has(norm(prev.text))) continue;
      }
      const p = c.pattern;
      const quoted = p.quotedStartSense && quotedStart(en.slice(0, first.start));
      const doubt = quoted || (p.confirmIfNegated && negated) ||
        (next ? p.confirmIfContinued || c.confirmIfNext?.has(next) : p.confirmIfEnd);
      const [a, b] = p.span || [0, n - 1];
      const sense = c.entry.senses.find((s) => s.id === (quoted ? p.quotedStartSense : p.sense))!;
      const mask = { start: words[at[p.mask[0]][0]].start, end: words[at[p.mask[p.mask.length - 1]][1]].end };
      raw.push({
        exprId: c.entry.id,
        senseId: sense.id,
        dictRev: c.entry.revision,
        display: c.entry.display,
        ko: sense.ko,
        levelHint: sense.levelHint,
        pattern: c.index,
        auto: p.auto !== false && !doubt,
        why: p.auto === false ? 'pattern' : doubt ? 'context' : undefined,
        start: words[at[a][0]].start,
        end: words[at[b][1]].end,
        mask,
        answer: en.slice(mask.start, mask.end),
        ctx: { start: first.start, end: last.end },
        tokens: n,
        spanTokens: b - a + 1,
      });
    }
  }
  // 긴 t → 긴 강조 범위 → 앞에 나온 것 순으로 확정한다. 확정된 것과 겹치면 버린다.
  raw.sort((x, y) => y.tokens - x.tokens || y.spanTokens - x.spanTokens || x.ctx.start - y.ctx.start);
  const kept: LexMatch[] = [];
  for (const m of raw) {
    const clash = kept.find((k) => m.ctx.start < k.ctx.end && k.ctx.start < m.ctx.end);
    if (!clash) {
      kept.push(m);
      continue;
    }
    // 같은 세기의 서로 다른 뜻은 뜻 확인으로 보낸다.
    if (clash.tokens === m.tokens && clash.spanTokens === m.spanTokens && (clash.exprId !== m.exprId || clash.senseId !== m.senseId)) {
      clash.auto = false;
      clash.why = 'tie';
    }
  }
  return kept.sort((x, y) => x.start - y.start);
}

/** 카드의 원문 위치가 실제로 맞는지 다시 잘라 확인한다. */
export function validMatch(en: string, m: LexMatch): boolean {
  return m.start >= 0 && m.end <= en.length && m.start <= m.mask.start && m.mask.end <= m.end && m.mask.start < m.mask.end && en.slice(m.mask.start, m.mask.end) === m.answer && !!m.answer.trim();
}

/** 문단 전체 해석을 붙일 수 있는 가장 긴 길이(글자). 이보다 길면 붙이지 않는다 */
export const PARA_MAX = 400;

/**
 * 문장 하나의 정확한 번역이 없을 때 쓸 '문단 전체 해석'.
 * 리수 번역이 문장을 합치거나 나눠 옮긴 문단(merged·느슨한 짝)에서, 그 문단의 한국어를 통째로 돌려준다.
 * 한 문장의 번역이 아니므로 카드의 뜻이나 강조에는 쓰지 않고, 접어 둔 참고로만 보여 준다.
 */
export function paraMap(groups: ExtractedAnswer['groups']): Map<string, string> {
  const out = new Map<string, string>();
  for (const g of groups) {
    if (!(g.kind === 'merged' || (g.kind === 'paired' && g.loose))) continue;
    const ko = g.ko.join(' ').trim();
    if (!ko || ko.length > PARA_MAX) continue;
    for (const en of g.en) if (!out.has(en)) out.set(en, ko);
  }
  return out;
}

export interface Found {
  en: string;
  msgId: string;
  ko?: string;
  approx?: boolean;
  /** 정확한 문장 번역이 없을 때의 문단 전체 해석 */
  koPara?: string;
  matches: LexMatch[];
}
export interface LexPick {
  en: string;
  msgId: string;
  ko?: string;
  /** 번역이 길이로 추정해 맞춘 짝이다(확정된 짝이 아니다) */
  approx?: boolean;
  /** 정확한 문장 번역이 없을 때의 문단 전체 해석 */
  koPara?: string;
  match: LexMatch;
}
export interface ScanResult {
  /** 탐색한 문장 수 */
  scanned: number;
  /** 후보로 남긴 문장(최대 10) */
  candidates: Found[];
  /** 바로 풀 수 있는 추천(최대 3장) */
  picks: LexPick[];
  /** 뜻 확인이 필요한 항목(후보 문장 안에서) */
  confirm: LexPick[];
  /** 이미 카드가 있는 표현을 다시 만난 것 */
  again: LexPick[];
}
export interface ScanOptions {
  level: Cefr;
  /** 이미 담은 문장(영어 원문) */
  saved?: string[];
  /** 이미 카드가 있는 표현: `${exprId}#${senseId}` */
  known?: Set<string>;
  maxCandidates?: number;
  maxPicks?: number;
  /** 이 자리에서는 권하지 않을 표현인지(표현 ID, 표현 바로 뒤의 글). 뒤따르는 말 때문에 뜻이 달라지는 경우를 거른다 */
  block?: (exprId: string, right: string) => boolean;
}

const keyOf = (m: LexMatch) => `${m.exprId}#${m.senseId}`;
const levelGap = (m: LexMatch, level: Cefr) => (m.levelHint ? Math.abs(LEVELS.indexOf(m.levelHint) - LEVELS.indexOf(level)) : 1);

/** 후보 문장들에서 추천을 고른다: 문장당 한 장, 같은 표현·뜻은 한 번, 학습자 수준에 가까운 것부터. */
function choose(found: Found[], opt: ScanOptions): Pick<ScanResult, 'picks' | 'confirm' | 'again'> {
  const max = opt.maxPicks ?? CONFIG.recommend.show; // 내장 사전의 바로 담기는 다섯 개 그대로다(AI에게 받는 수와 별개)
  const known = opt.known || new Set<string>();
  const autos: LexPick[] = [];
  const confirm: LexPick[] = [];
  const again: LexPick[] = [];
  for (const f of found) {
    for (const m of f.matches) {
      const p = { en: f.en, msgId: f.msgId, ko: f.ko, approx: f.approx, koPara: f.koPara, match: m };
      if (known.has(keyOf(m))) again.push(p);
      else if (m.auto) autos.push(p);
      else confirm.push(p);
    }
  }
  const order = autos.map((p, i) => ({ p, i })).sort((x, y) => levelGap(x.p.match, opt.level) - levelGap(y.p.match, opt.level) || x.i - y.i);
  const picks: LexPick[] = [];
  const usedSentence = new Set<string>();
  const usedKey = new Set<string>();
  for (const { p } of order) {
    if (picks.length >= max) break;
    if (usedSentence.has(p.en) || usedKey.has(keyOf(p.match))) continue;
    usedSentence.add(p.en);
    usedKey.add(keyOf(p.match));
    picks.push(p);
  }
  return { picks, confirm: confirm.filter((c) => !usedKey.has(keyOf(c.match))), again };
}

const usable = (s: string) => {
  const n = wordCount(s);
  return n >= 3 && n <= 32;
};

/**
 * 전체 탐색 후 선별(v0.7.1 제안): 허용된 답변의 유효 문장을 모두 찾은 뒤, 표현이 있는 문장을 앞세워 최대 10문장만 남긴다.
 * 읽는 답변과 권한은 기존과 같다. 경계가 모호한 답변과 이미 담은 문장은 뺀다.
 */
export function scanAll(answers: ExtractedAnswer[], index: LexIndex, opt: ScanOptions): ScanResult {
  const seen = new Set((opt.saved || []).map(normalizeAnswer));
  const all: Found[] = [];
  for (const a of answers) {
    if (a.ambiguous) continue;
    const koOf = koBySentence(a);
    const para = paraMap(a.groups);
    for (const s of a.enSentences) {
      if (!usable(s)) continue;
      const key = normalizeAnswer(s);
      if (seen.has(key)) continue;
      seen.add(key);
      all.push({ en: s, msgId: a.msgId, ko: koOf.get(s)?.ko, approx: koOf.get(s)?.approx || undefined, koPara: koOf.has(s) ? undefined : para.get(s), matches: matchSentence(s, index).filter((m) => !opt.block?.(m.exprId, s.slice(m.end))) });
    }
  }
  const known = opt.known || new Set<string>();
  const rank = (f: Found) => (f.matches.some((m) => m.auto && !known.has(keyOf(m))) ? 0 : f.matches.some((m) => !known.has(keyOf(m))) ? 1 : f.matches.length ? 2 : 3);
  const candidates = all
    .map((f, i) => ({ f, i, r: rank(f) }))
    .filter((x) => x.r < 3)
    .sort((x, y) => x.r - y.r || x.i - y.i)
    .slice(0, opt.maxCandidates ?? CONFIG.recent.total)
    .map((x) => x.f);
  return { scanned: all.length, candidates, ...choose(candidates, opt) };
}

/** 비교용: 기존 방식대로 먼저 고른 문장(최대 10)에서만 찾는다. */
export function scanPicked(picked: { en: string; msgId: string; ko?: string }[], index: LexIndex, opt: ScanOptions): ScanResult {
  const found = picked.map((c) => ({ en: c.en, msgId: c.msgId, ko: c.ko, koPara: (c as { koPara?: string }).koPara, matches: matchSentence(c.en, index).filter((m) => !opt.block?.(m.exprId, c.en.slice(m.end))) }));
  const candidates = found.filter((f) => f.matches.length);
  return { scanned: picked.length, candidates, ...choose(candidates, opt) };
}

/**
 * 사전 일치를 기존 카드 구조로 바꾼다. 표현 전체가 정답 범위(start·end), 첫 빈칸이 short 다.
 * 뜻은 출제 당시의 사본으로 카드에 남는다(사전이 바뀌어도 기존 카드의 뜻과 정답을 덮어쓰지 않는다).
 */
export function cardFromMatch(sentence: Sentence, m: LexMatch, opt: { id: string; at: string; meaningKo?: string }): Card | null {
  if (!validMatch(sentence.en, m)) return null;
  const whole = m.mask.start === m.start && m.mask.end === m.end;
  return {
    id: opt.id,
    sentenceId: sentence.id,
    start: m.start,
    end: m.end,
    answer: sentence.en.slice(m.start, m.end),
    meaningKo: (opt.meaningKo || m.ko).trim(),
    short: whole ? undefined : { start: m.mask.start, end: m.mask.end },
    source: 'dict',
    exprId: m.exprId,
    senseId: m.senseId,
    dictRev: m.dictRev,
    estLevel: m.levelHint,
    active: true,
    known: false,
    createdAt: opt.at,
    srs: { stage: -1 },
  };
}

/** 이미 카드가 있는 표현의 목록(표현·뜻 ID 만 쓴다. 다른 방의 원문·제목·인물은 쓰지 않는다). */
export function knownKeys(cards: Card[]): Set<string> {
  const out = new Set<string>();
  for (const c of cards) if (c.exprId && c.senseId && c.active) out.add(`${c.exprId}#${c.senseId}`);
  return out;
}


/* ───────── 일반 어휘(낱말 하나) · v0.7.1 시험 ───────── */

export interface WordEntry {
  id: string;
  revision: number;
  lemma: string;
  pos?: string;
  /** 구동사일 수 있는 동사 단독 추천을 줄인다. 기존 시험안은 생략한다. */
  skipBeforeParticle?: boolean;
  /** (사전 4차) 아주 자주 나오는 낱말: 사전 검색과 뜻 고르기에는 나오지만, 기본 추천에서는 다른 후보를 밀어내지 않고 빈자리만 채운다 */
  fillOnly?: boolean;
  level: Cefr;
  /** 글에 나올 수 있는 형태를 모두 적는다. 앱은 활용형을 추측하지 않는다 */
  forms: string[];
  /**
   * 동사로만 쓰이는 형태(예: place 의 placed · placing). pos 가 verb 인 항목에만 쓴다. forms 의 부분집합이어야 한다.
   * - 적지 않으면: 모든 형태에 구동사 주의 정보를 붙인다(이전과 같다).
   * - 적으면: 여기 든 형태에는 늘 붙이고, 나머지 형태(명사로도 쓰이는 place · places)는
   *   바로 앞 낱말이 관사·지시사·소유격·수량사일 때 명사로 보고 붙이지 않는다.
   */
  verbOnlyForms?: string[];
  /** near: 이 낱말 바로 앞(네 낱말 안)에 이 가운데 하나가 있으면 그 뜻을 먼저 권한다(예: The fog hung low → hang 의 날씨 뜻). 뜻 확인을 거치는 것은 같다 */
  /** nearAfter: 바로 뒤(두 낱말 안)에 이 가운데 하나가 있으면 그 뜻을 먼저 권한다(예: sullen orange → 빛 · 색의 뜻) */
  /**
   * (L31) options: 한 뜻 안의 하위 선택지(품사별 풀이). 뜻 ID와 문구(ko)는 그대로 두고, 문장 속 뜻을 고를 때 이 가운데 하나를 고른다.
   * - id 는 자료에 한 번 적은 뒤 바꾸지 않는다(배열 순서에 기대지 않는다). 카드에는 고른 풀이의 사본이 남는다.
   * - onlyForms: 이 형태일 때만 후보다(예: haul 의 명사 뜻은 haul · hauls 에서만). 문장 속 뜻 고르기에만 쓰고, 전체 사전 조회에서는 모두 보인다.
   * note: 학습자에게 보여 주는 참고 설명.
   */
  senses: { id: string; ko: string; near?: string[]; nearAfter?: string[]; options?: WordOption[]; note?: string }[];
  auto?: boolean;
  source?: string;
  review?: string;
}

export interface WordOption {
  id: string;
  pos: 'verb' | 'noun' | 'adj' | 'adv' | 'prep';
  ko: string;
  onlyForms?: string[];
  /** (L33) 문맥 규칙이 맞을 때만 먼저 보이는 풀이(품사만으로는 앞세우지 않는다) */
  ctx?: boolean;
}
export const POS_KO: Record<string, string> = { verb: '동사', noun: '명사', adj: '형용사', adv: '부사', prep: '전치사' };

export function validateWords(entries: WordEntry[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  const word = /^[a-z]+$/;
  for (const e of entries) {
    const at = (m: string) => errors.push(`${e?.id || '?'}: ${m}`);
    if (!e?.id) {
      errors.push('id 없음');
      continue;
    }
    if (ids.has(e.id)) at('id 중복');
    ids.add(e.id);
    if (!Number.isInteger(e.revision) || e.revision < 1) at('revision');
    if (e.skipBeforeParticle !== undefined && (typeof e.skipBeforeParticle !== 'boolean' || e.pos !== 'verb')) at('skipBeforeParticle');
    if (!LEVELS.includes(e.level)) at('level');
    if (e.verbOnlyForms !== undefined && (e.pos !== 'verb' || !Array.isArray(e.verbOnlyForms) || !e.verbOnlyForms.every((f) => e.forms?.includes(f)))) at('verbOnlyForms');
    if (!e.forms?.length || !e.forms.every((f) => word.test(f))) at('forms');
    else if (!e.forms.includes(e.lemma)) at('forms 에 기본형이 없다');
    if (new Set(e.forms).size !== (e.forms || []).length) at('forms 중복');
    if (!e.senses?.length || !e.senses.every((x) => x.id && x.ko?.trim())) at('senses');
    for (const x of e.senses || []) {
      if (x.options === undefined) continue;
      const oid = new Set(x.options.map((o) => o.id));
      if (!x.options.length || oid.size !== x.options.length || !x.options.every((o) => o.id && o.ko?.trim() && POS_KO[o.pos] && (o.onlyForms === undefined || (o.onlyForms.every((f) => e.forms?.includes(f)))))) at(`options(${x.id})`);
    }
  }
  return errors;
}

export interface WordIndex {
  byForm: Map<string, WordEntry[]>;
  /** 두 항목 이상에 속한 형태(뜻 확인으로 보낸다) */
  shared: string[];
  /** (사전 4차) 빈자리만 채우는 낱말의 ID */
  fillIds?: Set<string>;
}
export function buildWordIndex(entries: WordEntry[]): WordIndex {
  const bad = new Set(validateWords(entries).map((e) => e.split(':')[0]));
  const byForm = new Map<string, WordEntry[]>();
  for (const e of entries) {
    if (bad.has(e.id)) continue;
    for (const f of e.forms) byForm.set(f, [...(byForm.get(f) || []), e]);
  }
  return { byForm, shared: [...byForm].filter(([, v]) => v.length > 1).map(([k]) => k), fillIds: new Set(entries.filter((e) => e.fillOnly && !bad.has(e.id)).map((e) => e.id)) };
}

export interface WordMatch {
  exprId: string;
  senseId: string;
  dictRev: number;
  lemma: string;
  ko: string;
  level: Cefr;
  auto: boolean;
  why?: 'entry' | 'tie' | 'senses' | 'particle';
  /** 뒤에 이어진 부사·전치사. 뜻 확인 화면의 안내용이며 정답 범위에는 포함하지 않는다. */
  particle?: string;
  start: number;
  end: number;
  answer: string;
  /**
   * (L31) 이 문장 속 형태에서 고를 수 있는 풀이(품사별). 형태가 맞지 않는 것은 뺐다(optsCut 개). 비어 있으면 사전의 풀이로는 권하지 않는다(직접 적는다).
   * lead: 앞 낱말로 보아 먼저 보일 풀이의 id(근거가 분명할 때만. 나머지는 접어 두되 있다는 것을 알린다). 어느 것도 자동으로 고르지 않는다.
   */
  opts?: WordOpt[];
  optsCut?: number;
  lead?: string[];
  note?: string;
  /** (L34) 이미 담은 낱말의 다른 뜻으로 다시 권하는 후보: new(새로운 뜻) · compare(예전 카드와 비교해 정한다) */
  again?: 'new' | 'compare';
  /** (1.90.1) 여러 낱말의 풀이를 합친 후보: 추천 필터가 볼 난도들(문맥으로 먼저 보이는 풀이의 것, 없으면 가능한 풀이 전부의 것) */
  levels?: Cefr[];
}
/** (L33) expr: 같은 형태가 다른 낱말에도 속할 때 그쪽 풀이(고르면 그 낱말 ID · 뜻 ID로 카드가 남는다) */
export interface WordOpt {
  id: string;
  pos: string;
  ko: string;
  /** (1.90.1) 이 풀이가 속한 낱말의 난도: 고르면 카드에 이 난도를 남긴다 */
  level?: Cefr;
  expr?: { id: string; sense: string; rev: number; lemma: string; level?: Cefr };
}

/** (L31) 앞 낱말이 관사 · 지시사 · 소유격 · 수량사면 명사 · 형용사 풀이를 먼저 보인다. her 는 목적격일 수 있어 넣지 않는다 */
const NOMINAL_LEAD = /(?:^|[^A-Za-z'’])(?:the|a|an|this|these|those|my|your|his|its|our|their|no|some|any|every|each|another)[ \t\u00a0]+$/i;
/** (L31) 앞 낱말이 주격 대명사 · 조동사 · 부정어면 동사 풀이를 먼저 보인다. to 는 전치사일 수 있어 넣지 않는다 */
const VERBAL_LEAD = /(?:^|[^A-Za-z'’])(?:I|we|they|he|she|it|will|would|can|could|should|must|may|might|shall|cannot|(?:do|does|did|wo|would|ca|could|should|must)n['’]t|never)[ \t\u00a0]+$/i;

/**
 * 바로 앞 낱말이 이것이면 뒤의 낱말을 명사로 본다: 관사·지시사·소유격(my, 's)·수량사.
 * that 은 넣지 않는다. 관계대명사일 때가 많아(the plan that turns out…) 동사의 주의 정보까지 빠진다.
 */
const NOUN_LEAD = /(?:^|[^A-Za-z'’])(?:the|a|an|this|these|those|my|your|his|her|its|our|their|no|some|any|every|each|another|[A-Za-z]+['’]s)[ \t\u00a0]+$/i;

/**
 * 한 문장에서 사전 낱말을 찾는다.
 * - 이미 잡힌 표현의 일치 범위 안에 있는 낱말은 건너뛴다(표현이 먼저다).
 * - 아포스트로피가 든 토큰(she's, girl's, don't)은 건너뛴다. 소유격과 축약형을 구별할 수 없어서 's 를 떼지 않는다.
 * - 문장 첫머리가 아닌 자리의 대문자 낱말(이름일 수 있다)과 하이픈으로 이어진 낱말은 건너뛴다.
 * - 한 형태가 두 항목에 속하거나 뜻이 둘 이상이면 뜻 확인으로 보낸다.
 */
export function matchWords(en: string, index: WordIndex, taken: { start: number; end: number }[] = []): WordMatch[] {
  const out: WordMatch[] = [];
  let first = true;
  for (const t of tokenize(en)) {
    if (!t.word) continue;
    const isFirst = first;
    first = false;
    if (/['’]/.test(t.text)) continue;
    if (!isFirst && /^[A-Z]/.test(t.text)) {
      // 문장 가운데의 대문자 낱말은 이름일 수 있어 건너뛴다. 다만 한 덩어리로 남은 두 대사(“I will wait.” “Possibly until Friday?”)의
      // 둘째 첫머리에 온 Possibly 는 낱말로 본다: 문장 끝 부호(와 닫는 따옴표) 바로 뒤일 때만이고, 호칭 · 머리글자(Dr. · J.) 뒤는 이름으로 남긴다.
      // (사전 4차 후속) 다른 낱말에는 넓히지 않는다: 이름 제외 규칙은 그대로다.
      if (t.text !== 'Possibly') continue;
      const before = en.slice(0, t.start);
      if (!/[.!?]["”]?\s+["“]?\s*$/.test(before) || /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|[a-z])\.\s*$/i.test(before)) continue;
    }
    if ((t.start > 0 && /[-‐‑_0-9]/.test(en[t.start - 1])) || (t.end < en.length && /[-‐‑_0-9]/.test(en[t.end]))) continue;
    if (taken.some((r) => t.start < r.end && r.start < t.end)) continue;
    const list = index.byForm.get(t.text.toLowerCase());
    if (!list) continue;
    // 문장 부호, 줄바꿈, 다른 낱말의 일부(outside 등)는 경계로 구분한다.
    // (1.90.1) 같은 표기가 여러 낱말에 속할 때 사전에 적힌 순서에 기대지 않는다: 난도가 낮은 낱말 → ID 순으로 세운다.
    const ranked = list.length > 1 ? [...list].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) : list;
    const e = ranked[0];
    let particle = e.pos === 'verb'
      ? /^[ \t\u00a0]+(out|up|off|away|down|back|over|around)(?![a-z0-9_'’‐‑-])/i.exec(en.slice(t.end))?.[1].toLowerCase()
      : undefined;
    // 명사로도 쓰이는 형태(the place over, the sound away)는 앞 낱말로 가려낸다. verbOnlyForms 를 적은 항목만 해당한다.
    if (particle && e.verbOnlyForms && !e.verbOnlyForms.includes(t.text.toLowerCase()) && NOUN_LEAD.test(en.slice(0, t.start))) particle = undefined;
    // Words300의 이전 평가를 재현할 때만 제외 규칙을 쓴다.
    if (particle && list.every((entry) => entry.skipBeforeParticle)) continue;
    const tie = list.length > 1;
    const many = e.senses.length > 1;
    // 문맥 뜻: 주어 자리의 낱말로 가린다(fog · mist + hang). 해당 없으면 첫 뜻 그대로다.
    const before = many && e.senses.some((x) => x.near) ? tokenize(en.slice(0, t.start)).filter((x) => x.word).slice(-4).map((x) => x.text.toLowerCase()) : [];
    const after = many && e.senses.some((x) => x.nearAfter) ? tokenize(en.slice(t.end)).filter((x) => x.word).slice(0, 2).map((x) => x.text.toLowerCase()) : [];
    const sense = e.senses.find((x) => x.near?.some((w) => before.includes(w)) || x.nearAfter?.some((w) => after.includes(w))) || e.senses[0];
    // (L31) 품사별 풀이: 이 형태에서 가능한 것만 남기고, 앞 낱말로 품사가 분명할 때만 그쪽을 먼저 보인다. 어느 것도 대신 고르지 않는다.
    const form = t.text.toLowerCase();
    const fits = (o: WordOption) => !o.onlyForms || o.onlyForms.includes(form);
    // (L33) 같은 형태가 다른 낱말에도 속하면(strained = strain 의 과거형 · 형용사 strained) 양쪽 풀이를 한 자리에 모은다. 낱말 ID와 뜻 ID는 각자 것을 지킨다.
    const others = sense.options && tie && ranked.every((x) => x.senses[0].options) ? ranked.slice(1) : [];
    type Raw = { owner: WordEntry; o: WordOption };
    const raws: Raw[] | undefined = sense.options && [...sense.options.filter(fits).map((o) => ({ owner: e, o })), ...others.flatMap((x) => x.senses[0].options!.filter(fits).map((o) => ({ owner: x, o })))];
    const keyOf = (r: Raw) => r.owner.id + ':' + r.o.id;
    const total = (sense.options?.length || 0) + others.reduce((n, x) => n + x.senses[0].options!.length, 0);
    const split = total > 1;
    const merged = others.length > 0;
    let leadRaw: Raw[] | undefined;
    if (raws && raws.length > 1) {
      const pre = en.slice(0, t.start);
      const post = en.slice(t.end);
      // (L33) 구문 근거가 분명하면 그 풀이를 먼저(최대 두 개). 규칙이 '앞세우지 않는다'(null)고 하면 전부 펼친다.
      let ruled: string[] | null | undefined;
      for (const x of [e, ...others]) if ((ruled = contextLead(x.id, form, pre, post)) !== undefined) break;
      if (ruled) {
        const hit = ruled.map((k) => raws.find((r) => keyOf(r) === k)).filter(Boolean).slice(0, 2) as Raw[];
        if (hit.length && hit.length < raws.length) leadRaw = hit;
      } else if (ruled === undefined) {
        const want = NOMINAL_LEAD.test(pre) ? ['noun', 'adj'] : VERBAL_LEAD.test(pre) ? ['verb'] : null;
        // 문맥에서만 권하는 풀이는 품사만으로 앞세우지 않는다.
        const hit = want ? raws.filter((r) => want.includes(r.o.pos) && !r.o.ctx) : [];
        if (hit.length && hit.length < raws.length) leadRaw = hit;
      }
    }
    /**
     * (1.90.1) 대표 낱말: 문맥으로 먼저 보이는 풀이가 있으면 그 풀이의 낱말, 없으면 난도가 낮은 낱말.
     * 풀이마다 그 풀이가 속한 낱말의 난도를 붙이고, 추천 필터가 볼 난도(levels)는 먼저 보이는 풀이들의 것(없으면 가능한 풀이 전부의 것)이다.
     * 합친 후보의 난도를 '먼저 등록된 낱말'에서 가져오지 않는다. 어느 풀이도 대신 고르지 않는다.
     */
    const P = leadRaw?.length ? leadRaw[0].owner : e;
    const pSense = P === e ? sense : P.senses[0];
    const idOf = (r: Raw) => (r.owner === P ? r.o.id : keyOf(r));
    const ordered = raws && [...raws.filter((r) => r.owner === P), ...raws.filter((r) => r.owner !== P)];
    const opts: WordOpt[] | undefined = ordered?.map((r) => ({
      id: idOf(r), pos: r.o.pos as string, ko: r.o.ko, level: r.owner.level,
      ...(r.owner === P ? {} : { expr: { id: r.owner.id, sense: r.owner.senses[0].id, rev: r.owner.revision, lemma: r.owner.lemma, level: r.owner.level } }),
    }));
    const lead = leadRaw?.map(idOf);
    const levels = raws && merged ? [...new Set((leadRaw || raws).map((r) => r.owner.level))] : undefined;
    out.push({
      exprId: P.id, senseId: pSense.id, dictRev: P.revision, lemma: P.lemma, ko: opts?.length ? opts.map((o) => o.ko).join(' / ') : sense.ko, level: P.level, particle,
      auto: e.auto !== false && !tie && !many && !particle && !split,
      why: tie && !merged ? 'tie' : many || split ? 'senses' : particle ? 'particle' : e.auto === false ? 'entry' : undefined,
      start: t.start, end: t.end, answer: en.slice(t.start, t.end),
      ...(opts ? { opts, optsCut: total - opts.length, lead, note: pSense.note, levels } : {}),
    });
  }
  return out;
}

/* ───────── 낱말 추천(앱 연결용) ───────── */

export interface WordPick {
  en: string;
  msgId: string;
  ko?: string;
  approx?: boolean;
  koPara?: string;
  match: WordMatch;
}
export interface WordPickOptions {
  level: Cefr;
  /** (사전 4차) 빈자리 채우기: fillOnly 낱말만 고른다(기본 고르기에서는 그 낱말을 뺀다) */
  fill?: boolean;
  /** (L28-1) 표현이 잡힌 문장도 본다: 그 표현의 범위와 겹치지 않는 낱말만(같은 문장의 다른 후보를 찾을 때) */
  besidePhrases?: boolean;
  /** 보충 표현 사전: 여기 든 표현의 일치 범위 안에 있는 낱말은 단독으로 권하지 않는다(at the mercy of 의 mercy). 표현이 학습자 수준 밖이어도 같다 */
  cover?: LexIndex;
  /** 이미 카드가 있는 낱말의 ID(w.…) */
  known?: Set<string>;
  /** (L34) 이미 담은 낱말을 뜻 단위로 다시 본다: 'new' · 'compare' 면 문맥상 다른 뜻이라 다시 권한다. 없으면 낱말 전체를 뺀다(예전과 같다) */
  judge?: (m: WordMatch) => 'fresh' | 'same' | 'new' | 'compare';
  /** 이미 담은 문장(영어 원문) */
  saved?: string[];
  /** 이번에 다른 후보가 차지한 문장(표현 추천·뜻 확인 후보) */
  takenSentences?: Set<string>;
  /** 한 번에 보여 줄 낱말 수(기본 3) */
  max?: number;
  /** 자기 수준 두 칸을 먼저 채운다(초급). 기본은 한 단계 위가 먼저다 */
  ownFirst?: boolean;
  /** 이 낱말 수를 넘는 문장은 쓰지 않는다 */
  cap?: number;
  /** 거짓이면 그 후보를 건너뛴다(문맥 제외) */
  guard?: (en: string, m: WordMatch) => boolean;
  /** 같은 이름을 돌려주는 낱말들은 한 번에 하나만 권한다(예: go · come) */
  group?: (m: WordMatch) => string | undefined;
}

/**
 * 낱말 후보를 고른다(전부 뜻 확인용). 표현이 먼저다.
 * - 표현이 하나라도 잡힌 문장은 쓰지 않는다. 다른 후보가 차지한 문장과 이미 담은 문장도 뺀다.
 * - 학습자 수준과 같거나 한 단계 위인 낱말만. 한 단계 위를 먼저 고른다.
 * - 문장당 하나, 같은 낱말은 한 번, 이미 카드가 있는 낱말은 뺀다.
 */
export function chooseWords(answers: ExtractedAnswer[], phrases: LexIndex, words: WordIndex, opt: WordPickOptions): WordPick[] {
  const me = LEVELS.indexOf(opt.level);
  const max = opt.max ?? 3;
  const seen = new Set((opt.saved || []).map(normalizeAnswer));
  const pool: { p: WordPick; up: number; order: number }[] = [];
  let order = 0;
  for (const a of answers) {
    if (a.ambiguous) continue;
    const koOf = koBySentence(a);
    const para = paraMap(a.groups);
    for (const en of a.enSentences) {
      if (!usable(en)) continue;
      const key = normalizeAnswer(en);
      if (seen.has(key)) continue;
      seen.add(key);
      const inPhrase = matchSentence(en, phrases);
      if (opt.takenSentences?.has(en) || (inPhrase.length && !opt.besidePhrases)) continue;
      if (opt.cap && wordCount(en) > opt.cap) continue;
      for (const m of matchWords(en, words, inPhrase)) {
        // (사전 4차) 빈자리만 채우는 낱말은 기본 고르기에서 빼고, 빈자리 채우기(opt.fill)에서만 고른다.
        if (!!words.fillIds?.has(m.exprId) !== !!opt.fill) continue;
        // (1.90.1) 합친 후보는 '이 문장에서 유력한 풀이'의 난도로 거른다: 문맥이 분명하면 그 풀이의 난도, 모호하면 가능한 풀이 가운데
        // 내 수준(또는 한 단계 위)에 맞는 것이 하나라도 있으면 통과한다. 표시 난도도 그 난도로 적는다. 뜻은 사용자가 고른다.
        const ups = (m.levels?.length ? m.levels : [m.level]).map((l) => LEVELS.indexOf(l) - me).filter((u) => u >= 0 && u <= 1);
        if (!ups.length) continue;
        const own = LEVELS.indexOf(m.level) - me;
        const up = ups.includes(own) ? own : opt.ownFirst ? Math.min(...ups) : Math.max(...ups);
        if (up !== own) m.level = LEVELS[me + up];
        // (L34) 이미 담은 낱말: 같은 뜻이면 뺀다. 문맥상 분명히 다른 뜻이면 '새로운 뜻'으로 남긴다.
        const owners = [m.exprId, ...(m.opts || []).map((o) => o.expr?.id).filter(Boolean)] as string[];
        if (owners.some((id) => opt.known?.has(id))) {
          const j = opt.judge?.(m);
          if (j !== 'new' && j !== 'compare') continue;
          m.again = j;
        }
        if (opt.guard && !opt.guard(en, m)) continue;
        pool.push({ p: { en, msgId: a.msgId, ko: koOf.get(en)?.ko, approx: koOf.get(en)?.approx || undefined, koPara: koOf.has(en) ? undefined : para.get(en), match: m }, up, order: order++ });
      }
    }
  }
  const out: WordPick[] = [];
  const usedEn = new Set<string>();
  const usedId = new Set<string>();
  const usedGroup = new Set<string>();
  const take = (list: typeof pool, limit: number) => {
    for (const { p } of list) {
      if (out.length >= limit) break;
      const g = opt.group?.(p.match);
      if (usedEn.has(p.en) || usedId.has(p.match.exprId) || (g && usedGroup.has(g))) continue;
      usedEn.add(p.en);
      usedId.add(p.match.exprId);
      if (g) usedGroup.add(g);
      out.push(p);
    }
  };
  if (opt.ownFirst) {
    // 자기 수준 두 칸 → 남는 자리는 한 단계 위 → 그래도 남으면 자기 수준
    pool.sort((x, y) => x.order - y.order);
    take(pool.filter((x) => x.up === 0), Math.min(2, max));
    take(pool.filter((x) => x.up === 1), max);
    take(pool.filter((x) => x.up === 0), max);
  } else {
    pool.sort((x, y) => y.up - x.up || x.order - y.order);
    take(pool, max);
  }
  return out;
}

/**
 * C2 학습자에게 낱말 후보가 세 개에 못 미칠 때, 한 단계 아래(C1) 낱말을 빈자리만큼 따로 고른다(합쳐 최대 3개).
 * C2가 0개면 최대 3개, 1개면 최대 2개, 2개면 최대 1개. 이미 고른 C2 낱말과 그 문장은 쓰지 않는다.
 * 자동으로 섞지 않는다: 화면이 사용자가 직접 누르는 '[C1 낱말도 보기]'로만 쓴다. 학습 수준은 바꾸지 않는다.
 * 다른 수준이거나 빈자리가 없으면 빈 목록이다.
 */
export function chooseLowerWords(answers: ExtractedAnswer[], phrases: LexIndex, words: WordIndex, opt: WordPickOptions, own: WordPick[]): WordPick[] {
  const room = (opt.max ?? 3) - own.length;
  if (opt.level !== 'C2' || room <= 0) return [];
  const o: WordPickOptions = { ...opt, level: 'C1', max: Infinity, known: new Set([...(opt.known || []), ...own.map((p) => p.match.exprId)]), saved: [...(opt.saved || []), ...own.map((p) => p.en)] };
  return chooseWords(answers, phrases, words, o).filter((p) => p.match.level === 'C1').slice(0, room);
}

/** 낱말 일치를 기존 카드 구조로 바꾼다. 낱말 하나가 정답 범위이자 빈칸이다(기존 단어 카드와 같다). */
export function cardFromWord(sentence: Sentence, m: WordMatch, opt: { id: string; at: string; meaningKo?: string }): Card | null {
  if (!(m.start >= 0 && m.end <= sentence.en.length && m.start < m.end && sentence.en.slice(m.start, m.end) === m.answer)) return null;
  return { id: opt.id, sentenceId: sentence.id, start: m.start, end: m.end, answer: m.answer, meaningKo: (opt.meaningKo || m.ko).trim(), source: 'dict', exprId: m.exprId, senseId: m.senseId, dictRev: m.dictRev, estLevel: m.level, active: true, known: false, createdAt: opt.at, srs: { stage: -1 } };
}

/** 이미 카드가 있는 낱말의 ID 목록 */
export function knownWordIds(cards: Card[]): Set<string> {
  const out = new Set<string>();
  for (const c of cards) if (c.exprId?.startsWith('w.') && c.active) out.add(c.exprId);
  return out;
}

/** 낱말 후보를 표현 후보와 같은 모양으로 바꾼다(뜻 확인 화면과 카드 만들기를 함께 쓰기 위해). 늘 뜻 확인용이다. */
export function wordAsMatch(w: WordMatch): LexMatch {
  return { exprId: w.exprId, senseId: w.senseId, dictRev: w.dictRev, display: w.lemma, ko: w.ko, levelHint: w.level, pattern: -1, auto: false, why: 'pattern', start: w.start, end: w.end, mask: { start: w.start, end: w.end }, answer: w.answer, ctx: { start: w.start, end: w.end }, tokens: 1, spanTokens: 1, word: true, particle: w.particle, opts: w.opts, optsCut: w.optsCut, lead: w.lead, note: w.note, again: w.again };
}

