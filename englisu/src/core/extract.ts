import { CONFIG } from './config';
import type { Cefr } from './types';
import { langOf, normalizeAnswer, splitParagraphs, splitSentences, wordCount } from './text';

/** 리수 연동부가 넘겨주는 최소한의 채팅 모양. 학습 로직은 이 문자열만 본다. */
export interface RawMessage {
  role: 'user' | 'char';
  data: string;
  id?: string;
  disabled?: boolean;
  comment?: boolean;
}

export interface ChatSnapshot {
  /** 채팅을 구분하는 키. 도중에 다른 채팅으로 바뀌었는지 확인할 때 쓴다. */
  key: string;
  /** 캐릭터 이름. 작품 별칭의 기본값 제안에만 쓴다. */
  title: string;
  messages: RawMessage[];
  /** 마지막 답변을 아직 쓰는 중인지 */
  streaming: boolean;
  /** 기존 번역(메시지 원문 → 번역문). 확인된 경우에만 채운다. */
  translations?: Record<string, string>;
}

export type GroupKind = 'paired' | 'merged' | 'check' | 'enOnly' | 'koOnly';

export interface PairGroup {
  kind: GroupKind;
  en: string[];
  ko: string[];
}

export interface ExtractedAnswer {
  /** 채팅 안에서의 위치(뒤에서부터 0) */
  recency: number;
  msgId: string;
  groups: PairGroup[];
  enSentences: string[];
  koSentences: string[];
  /** 영어 원문이 없음 */
  noEnglish: boolean;
  /** 태그·블록 경계가 불명확 → 자동 선택 해제, 범위를 직접 고르게 한다 */
  ambiguous: boolean;
  /** 상태창·OOC 등 부가 구역을 뺐는지 */
  excluded: number;
  preview: string;
}

export interface ExtractOptions {
  transTags: string[];
}
export const DEFAULT_EXTRACT: ExtractOptions = { transTags: ['GigaTrans'] };

const HIDDEN_TAGS = ['think', 'thinking', 'thoughts', 'thought', 'details', 'style', 'script', 'status', 'statusbar', 'stat', 'info', 'ooc', 'memo', 'summary'];

interface Stripped {
  text: string;
  inner: string[];
  ambiguous: boolean;
  excluded: number;
}

function looksLikeProse(s: string): boolean {
  return s.length > 120 && langOf(s) !== 'none' && /[.!?\u2026]["'\u201D\u2019]?(\s|$)/.test(s) && !/^[^\n:]{1,24}:\s/m.test(s);
}

/** 부가 구역을 걷어내고 번역 태그 안팎을 나눈다. 첨부물 내용은 읽지 않는다. */
export function stripMessage(raw: string, opt: ExtractOptions = DEFAULT_EXTRACT): Stripped {
  let text = raw.replace(/\r/g, '');
  let ambiguous = false;
  let excluded = 0;
  const inner: string[] = [];
  const drop = (re: RegExp) => {
    text = text.replace(re, () => {
      excluded++;
      return '\n';
    });
  };

  drop(/\x3C!--[\s\S]*?-->/g); // \x3C: 번들이 HTML 안에 들어가므로 주석 여는 표기를 그대로 쓰지 않는다
  if (/\x3C!--/.test(text)) ambiguous = true;
  drop(/```[\s\S]*?```/g);
  if (text.includes('```')) ambiguous = true;
  drop(/!\[[^\]]*\]\([^)]*\)/g);
  drop(/<img\b[^>]*>/gi);
  drop(/\{\{[\s\S]*?\}\}/g);
  for (const tag of HIDDEN_TAGS) {
    drop(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}\\s*>`, 'gi'));
  }

  // 번역 태그: 이름만 보고 원문을 정하지 않는다. 안팎의 실제 언어는 뒤에서 판별한다.
  for (const tag of opt.transTags) {
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}\\s*>`, 'gi');
    text = text.replace(re, (_m, body: string) => {
      inner.push(body);
      return '\n';
    });
    if (new RegExp(`</?${tag}\\b`, 'i').test(text)) {
      // 짝이 맞지 않는 태그가 남음 → 경계 불명
      ambiguous = true;
      text = text.replace(new RegExp(`</?${tag}\\b[^>]*>`, 'gi'), '\n');
    }
  }

  // 그 밖의 태그 블록: 줄글이면 본문일 수 있으므로 남기고 확인을 요청한다.
  text = text.replace(/<([A-Za-z][\w-]*)\b[^>]*>([\s\S]*?)<\/\1\s*>/g, (_m, _t: string, body: string) => {
    if (looksLikeProse(body)) {
      ambiguous = true;
      return '\n' + body + '\n';
    }
    excluded++;
    return '\n';
  });
  if (/<[A-Za-z][\w-]*\b[^>]*>/.test(text) || /<\/[A-Za-z][\w-]*\s*>/.test(text)) {
    ambiguous = true;
    text = text.replace(/<\/?[A-Za-z][\w-]*\b[^>]*>/g, ' ');
  }

  // OOC, 괄호 메타 지시문
  drop(/\(\(([\s\S]*?)\)\)/g);
  drop(/[([]\s*OOC\b[\s\S]*?[)\]]/gi);

  const cleanLines = (t: string) =>
    t
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => {
        if (!l) return false;
        const meta =
          /^\|.*\|$/.test(l) || // 표
          /^[-=*_~\s]{3,}$/.test(l) || // 구분선
          (/^[[\u3010].*[\]\u3011]$/.test(l) && /[:|\uFF1A]/.test(l)) || // [HP: 10 | 장소: 숲]
          /^([^\s:|]{1,16}\s?[:\uFF1A]\s?[^|]{1,30}\|\s?){1,}/.test(l) || // 키: 값 | 키: 값
          /^(OOC|System|Note)\s*[:\uFF1A]/i.test(l);
        if (meta) excluded++;
        return !meta;
      })
      .map((l) =>
        l
          .replace(/^[>#]+\s*/, '')
          .replace(/(\*\*|__)(.+?)\1/g, '$2')
          .replace(/(^|[\s("\u201C])[*_]([^*_\n]+)[*_](?=$|[\s.,!?)"\u201D])/g, '$1$2')
          .replace(/[*_]{1,3}/g, '')
          .trim(),
      )
      .filter(Boolean)
      .join('\n');

  return { text: cleanLines(text), inner: inner.map(cleanLines).filter(Boolean), ambiguous, excluded };
}

function classify(paragraphs: string[], en: string[], ko: string[]) {
  for (const p of paragraphs) {
    const lang = langOf(p);
    if (lang === 'en') en.push(p);
    else if (lang === 'ko') ko.push(p);
    else if (lang === 'mixed') {
      // 한 문단에 두 언어가 섞임 → 문장 단위로 나눈다.
      const es: string[] = [];
      const ks: string[] = [];
      for (const s of splitSentences(p)) {
        const l = langOf(s);
        if (l === 'en') es.push(s);
        else if (l === 'ko') ks.push(s);
        else if (l === 'mixed') (/[\uAC00-\uD7A3]/.test(s.slice(0, 12)) ? ks : es).push(s);
      }
      if (es.length) en.push(es.join(' '));
      if (ks.length) ko.push(ks.join(' '));
    }
  }
}

function digits(s: string): string {
  return (s.match(/\d+/g) || []).sort().join(',');
}

/** 문장 쌍이 같은 내용을 가리킨다고 볼 최소한의 근거가 있는지 */
function plausiblePair(en: string, ko: string): boolean {
  const ratio = ko.length / Math.max(1, en.length);
  if (ratio < 0.15 || ratio > 1.8) return false;
  return digits(en) === digits(ko);
}

/**
 * 영어·한국어 문단을 묶는다. 구조가 맞을 때만 짝을 확정하고,
 * 그렇지 않으면 번호순으로 억지로 짝짓지 않고 '연결 확인 필요'로 남긴다.
 */
export function alignParagraphs(enParas: string[], koParas: string[]): PairGroup[] {
  const groups: PairGroup[] = [];
  if (!koParas.length) {
    for (const p of enParas) for (const s of splitSentences(p)) groups.push({ kind: 'enOnly', en: [s], ko: [] });
    return groups;
  }
  if (!enParas.length) {
    for (const p of koParas) for (const s of splitSentences(p)) groups.push({ kind: 'koOnly', en: [], ko: [s] });
    return groups;
  }
  if (enParas.length !== koParas.length) {
    return [{ kind: 'check', en: enParas.flatMap(splitSentences), ko: koParas.flatMap(splitSentences) }];
  }
  for (let i = 0; i < enParas.length; i++) {
    const es = splitSentences(enParas[i]);
    const ks = splitSentences(koParas[i]);
    if (es.length === ks.length && es.every((e, j) => plausiblePair(e, ks[j]))) {
      es.forEach((e, j) => groups.push({ kind: 'paired', en: [e], ko: [ks[j]] }));
    } else if (es.length > ks.length && plausiblePair(es.join(' '), ks.join(' '))) {
      groups.push({ kind: 'merged', en: es, ko: ks });
    } else {
      groups.push({ kind: 'check', en: es, ko: ks });
    }
  }
  return groups;
}

export function extractAnswer(raw: string, opt: ExtractOptions = DEFAULT_EXTRACT, translation?: string): Omit<ExtractedAnswer, 'recency' | 'msgId'> {
  const st = stripMessage(raw, opt);
  const en: string[] = [];
  const ko: string[] = [];
  classify(splitParagraphs(st.text), en, ko);
  for (const block of st.inner) classify(splitParagraphs(block), en, ko);
  let ambiguous = st.ambiguous;
  if (translation && !ko.length) {
    const tr = stripMessage(translation, opt);
    const tko: string[] = [];
    classify(splitParagraphs(tr.text), [], tko);
    ko.push(...tko);
    if (tr.ambiguous) ambiguous = true;
  }
  const groups = alignParagraphs(en, ko);
  const enSentences = en.flatMap(splitSentences);
  const koSentences = ko.flatMap(splitSentences);
  const first = koSentences[0] || enSentences[0] || '';
  return {
    groups,
    enSentences,
    koSentences,
    noEnglish: enSentences.length === 0,
    ambiguous,
    excluded: st.excluded,
    preview: first.length > 60 ? first.slice(0, 58) + '…' : first,
  };
}

export interface RecentResult {
  answers: ExtractedAnswer[];
  /** 마지막 답변을 아직 쓰는 중이라 건너뜀 */
  skippedStreaming: boolean;
  empty: boolean;
}

/** 현재 방의 최근 완료된 캐릭터 답변을 최신순으로 읽는다. 사용자 발화는 고르지 않는다. */
export function recentAnswers(chat: ChatSnapshot, max: number = CONFIG.recent.answers, opt: ExtractOptions = DEFAULT_EXTRACT, offset = 0): RecentResult {
  const out: ExtractedAnswer[] = [];
  let skippedStreaming = false;
  let seen = 0;
  for (let i = chat.messages.length - 1; i >= 0 && out.length < max; i--) {
    const m = chat.messages[i];
    if (m.role !== 'char' || m.disabled || m.comment || !m.data || !m.data.trim()) continue;
    if (chat.streaming && i === chat.messages.length - 1) {
      skippedStreaming = true;
      continue;
    }
    if (seen++ < offset) continue;
    out.push({
      ...extractAnswer(m.data, opt, chat.translations?.[m.data]),
      recency: chat.messages.length - 1 - i,
      msgId: m.id || `i${i}`,
    });
  }
  return { answers: out, skippedStreaming, empty: out.length === 0 };
}

export interface Candidate {
  /** 요청용 임시 번호 */
  n: string;
  en: string;
  ko?: string;
  msgId: string;
}

const IDEAL: Record<string, [number, number]> = { A: [4, 12], B: [7, 18], C: [9, 26] };

function candidateScore(s: string, level: Cefr): number {
  const n = wordCount(s);
  const [lo, hi] = IDEAL[level[0]];
  let score = 0;
  if (n < lo) score -= (lo - n) * 2;
  if (n > hi) score -= (n - hi) * (level[0] === 'A' ? 2 : 1);
  // 문맥 없이도 이해되는 문장을 앞에 둔다: 주어로 시작하고 지시어에 덜 기댄다.
  if (/^["\u201C']?(It|That|This|Those|These|And|But|So|Then|Because)\b/.test(s)) score -= level[0] === 'A' ? 2 : 0.5;
  if (!/[a-z]/.test(s)) score -= 10;
  if (/[A-Za-z]/.test(s) && (s.match(/[A-Za-z]/g) || []).length / s.length < 0.6) score -= 3;
  return score;
}

/**
 * 기기 안에서 임시 후보를 고른다: 답변마다 최대 2문장, 합계 10문장.
 * 동일 문장과 이미 담은 문장은 뺀다. 경계가 모호한 답변은 자동 후보에 넣지 않는다.
 */
export function pickCandidates(answers: ExtractedAnswer[], level: Cefr, alreadySaved: string[] = []): Candidate[] {
  const seen = new Set(alreadySaved.map(normalizeAnswer));
  const out: Candidate[] = [];
  for (const a of answers) {
    if (a.ambiguous) continue;
    const koOf = new Map<string, string>();
    for (const g of a.groups) if (g.kind === 'paired') koOf.set(g.en[0], g.ko[0]);
    const ranked = a.enSentences
      .filter((s) => {
        const n = wordCount(s);
        return n >= 3 && n <= 32;
      })
      .map((s, i) => ({ s, i, score: candidateScore(s, level) }))
      .sort((x, y) => y.score - x.score || x.i - y.i);
    let taken = 0;
    for (const r of ranked) {
      if (taken >= CONFIG.recent.perAnswer || out.length >= CONFIG.recent.total) break;
      const key = normalizeAnswer(r.s);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ n: `c${out.length + 1}`, en: r.s, ko: koOf.get(r.s), msgId: a.msgId });
      taken++;
    }
  }
  return out;
}
