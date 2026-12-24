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
import { CONFIG } from './config';
import type { ExtractedAnswer } from './extract';
import { normalizeAnswer, tokenize, wordCount } from './text';
import type { Card, Cefr, Sentence } from './types';
import { LEVELS } from './types';

export type LexToken = string | { oneOf: string[] } | { slot: 'poss' | 'obj' };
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
  /** 바로 뒤에 이 낱말이 오면 일치는 하되 뜻 확인으로 보낸다(뜻이 불확실할 때). */
  confirmIfNext?: string[];
}
export interface LexSense {
  id: string;
  ko: string;
  levelHint?: Cefr;
}
export interface LexEntry {
  id: string;
  revision: number;
  display: string;
  senses: LexSense[];
  patterns: LexPattern[];
  tags?: string[];
  source?: string;
  review?: string;
}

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
        } else if (!SLOTS[t.slot]) at(`패턴 ${i}: slot`);
      }
      if (!senses.has(p.sense)) at(`패턴 ${i}: 없는 뜻 ${p.sense}`);
      const [a, b] = p.span || [0, n - 1];
      if (!(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b < n && a <= b)) at(`패턴 ${i}: span`);
      for (const key of ['notNext', 'confirmIfNext'] as const) {
        const list = p[key];
        if (list !== undefined && !(Array.isArray(list) && list.length && list.every((w) => word.test(w) || !!CLASSES[w]))) at(`패턴 ${i}: ${key}`);
      }
      const m = p.mask || [];
      if (!m.length || !m.every((x, k) => Number.isInteger(x) && x >= a && x <= b && (k === 0 || x === m[k - 1] + 1))) at(`패턴 ${i}: mask 는 강조 범위 안의 연속된 번호여야 한다`);
    });
  }
  return errors;
}

/**
 * 형식은 맞지만 손봐야 할 곳을 알려 준다(색인에는 그대로 넣는다).
 * - notNext 는 대신 잡아 줄 일반 패턴(같은 표현의 auto:false 패턴)이 있을 때만 쓴다. 없으면 정상 문장을 통째로 잃는다.
 */
export function lintLexicon(entries: LexEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    (e.patterns || []).forEach((p, i) => {
      if (!p.notNext?.length) return;
      const fallback = e.patterns.some((q, j) => j !== i && q.auto === false && !q.notNext?.length && q.t.length < p.t.length);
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
  confirmIfNext?: Set<string>;
}
export interface LexIndex {
  byFirst: Map<string, Compiled[]>;
  entries: number;
  patterns: number;
}

/** 뒤따르는 낱말 조건에 쓰는 묶음 */
export const CLASSES: Record<string, string[]> = { '@det': ['the', 'a', 'an', 'this', 'that', 'these', 'those'], '@poss': SLOTS.poss, '@obj': SLOTS.obj };
const nextSet = (list?: string[]): Set<string> | undefined => (list?.length ? new Set(list.flatMap((w) => CLASSES[w] || [w])) : undefined);

const options = (t: LexToken): string[] => (typeof t === 'string' ? [t] : 'oneOf' in t ? t.oneOf : SLOTS[t.slot]);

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
      const c: Compiled = { entry, pattern, index, sets: pattern.t.map((t) => new Set(options(t))), notNext: nextSet(pattern.notNext), confirmIfNext: nextSet(pattern.confirmIfNext) };
      patterns++;
      for (const w of c.sets[0]) {
        const list = byFirst.get(w);
        if (list) list.push(c);
        else byFirst.set(w, [c]);
      }
    });
  }
  return { byFirst, entries: count, patterns };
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
}

const HSPACE = /^[ \t\u00A0]+$/;
// 일치 구간 바로 앞뒤가 낱말의 일부이면(하이픈·숫자·밑줄로 이어짐) 다른 낱말이다: go-kart, re-run, in one go2
const JOIN = /[-\u2010\u2011_0-9A-Za-z'\u2019]/;
const norm = (w: string) => w.toLowerCase().replace(/\u2019/g, "'");

/** 한 문장에서 사전 표현을 찾는다. 겹침을 정리한 결과를 문장 속 순서대로 돌려준다. */
export function matchSentence(en: string, index: LexIndex): LexMatch[] {
  const words = tokenize(en).filter((t) => t.word);
  const raw: LexMatch[] = [];
  for (let i = 0; i < words.length; i++) {
    const list = index.byFirst.get(norm(words[i].text));
    if (!list) continue;
    for (const c of list) {
      const n = c.sets.length;
      if (i + n > words.length) continue;
      let ok = true;
      for (let k = 1; k < n && ok; k++) ok = c.sets[k].has(norm(words[i + k].text)) && HSPACE.test(en.slice(words[i + k - 1].end, words[i + k].start));
      if (!ok) continue;
      const first = words[i];
      const last = words[i + n - 1];
      if ((first.start > 0 && JOIN.test(en[first.start - 1])) || (last.end < en.length && JOIN.test(en[last.end]))) continue;
      // 바로 뒤의 낱말(같은 문장 안, 가로 공백만 사이에 둔 것)
      const after = words[i + n];
      const next = after && HSPACE.test(en.slice(last.end, after.start)) ? norm(after.text) : undefined;
      if (next && c.notNext?.has(next)) continue;
      const doubt = !!next && !!c.confirmIfNext?.has(next);
      const p = c.pattern;
      const [a, b] = p.span || [0, n - 1];
      const sense = c.entry.senses.find((s) => s.id === p.sense)!;
      const mask = { start: words[i + p.mask[0]].start, end: words[i + p.mask[p.mask.length - 1]].end };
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
        start: words[i + a].start,
        end: words[i + b].end,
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

export interface Found {
  en: string;
  msgId: string;
  ko?: string;
  matches: LexMatch[];
}
export interface LexPick {
  en: string;
  msgId: string;
  ko?: string;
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
}

const keyOf = (m: LexMatch) => `${m.exprId}#${m.senseId}`;
const levelGap = (m: LexMatch, level: Cefr) => (m.levelHint ? Math.abs(LEVELS.indexOf(m.levelHint) - LEVELS.indexOf(level)) : 1);

/** 후보 문장들에서 추천을 고른다: 문장당 한 장, 같은 표현·뜻은 한 번, 학습자 수준에 가까운 것부터. */
function choose(found: Found[], opt: ScanOptions): Pick<ScanResult, 'picks' | 'confirm' | 'again'> {
  const max = opt.maxPicks ?? CONFIG.recommend.max;
  const known = opt.known || new Set<string>();
  const autos: LexPick[] = [];
  const confirm: LexPick[] = [];
  const again: LexPick[] = [];
  for (const f of found) {
    for (const m of f.matches) {
      const p = { en: f.en, msgId: f.msgId, ko: f.ko, match: m };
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
    const koOf = new Map<string, string>();
    for (const g of a.groups) if (g.kind === 'paired' && !g.loose) koOf.set(g.en[0], g.ko[0]);
    for (const s of a.enSentences) {
      if (!usable(s)) continue;
      const key = normalizeAnswer(s);
      if (seen.has(key)) continue;
      seen.add(key);
      all.push({ en: s, msgId: a.msgId, ko: koOf.get(s), matches: matchSentence(s, index) });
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
  const found = picked.map((c) => ({ en: c.en, msgId: c.msgId, ko: c.ko, matches: matchSentence(c.en, index) }));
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
