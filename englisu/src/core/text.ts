/** 문자열 처리: 정규화, 언어 판별, 문장 분리, 단어 분리. 외부 호출 없음. */

export function straightenQuotes(s: string): string {
  return s.replace(/[\u2018\u2019\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u201F\u2033]/g, '"');
}

/** 채점용 정규화: 대소문자, 양끝 공백, 연속 공백, 곡선형 따옴표 차이를 허용한다. */
export function normalizeAnswer(s: string): string {
  return straightenQuotes(s).replace(/\s+/g, ' ').trim().toLowerCase();
}

export type Lang = 'en' | 'ko' | 'mixed' | 'none';

export function langOf(s: string): Lang {
  const ko = (s.match(/[\uAC00-\uD7A3]/g) || []).length;
  const en = (s.match(/[A-Za-z]/g) || []).length;
  if (ko + en === 0) return 'none';
  // 한글 한 글자는 영문 약 2.5자에 해당한다고 본다.
  const koW = ko * 2.5;
  if (koW >= en * 4) return 'ko';
  if (en >= koW * 4) return 'en';
  return 'mixed';
}

const ABBR = new Set([
  'mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'e.g', 'i.e', 'no', 'mt', 'lt', 'col', 'gen', 'sgt', 'capt',
  'a.m', 'p.m', 'inc', 'ltd', 'co', 'fig', 'approx',
]);

const CLOSERS = '"\'\u201D\u2019)*_]';

/**
 * 영어·한국어 문장 분리. 약어와 대화 따옴표를 고려하지만 완벽하지 않으므로
 * 화면에서는 사용자가 범위를 다시 고를 수 있어야 한다.
 */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  const src = text.replace(/\r/g, '');
  let buf = '';
  const push = () => {
    const t = buf.replace(/\s+/g, ' ').trim();
    if (t) out.push(t);
    buf = '';
  };
  // 큰따옴표 안에서는 나누지 않는다: "Twice. I'd have to find it again." 는 한 문장으로 둔다.
  let inQuote = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '\n') {
      push();
      inQuote = false;
      continue;
    }
    buf += ch;
    if (ch === '"') inQuote = !inQuote;
    else if (ch === '\u201C') inQuote = true;
    else if (ch === '\u201D') inQuote = false;
    if (inQuote) continue;
    if (ch === '.' || ch === '!' || ch === '?' || ch === '\u2026') {
      // 연속 종결부호, 닫는 따옴표까지 붙인다.
      while (i + 1 < src.length && '.!?\u2026'.includes(src[i + 1])) buf += src[++i];
      let quoted = false;
      while (i + 1 < src.length && CLOSERS.includes(src[i + 1])) {
        buf += src[++i];
        if (src[i] === '"') {
          inQuote = !inQuote;
          quoted = true;
        } else if (src[i] === '\u201D') {
          inQuote = false;
          quoted = true;
        }
      }
      if (inQuote) continue;
      const next = src[i + 1];
      if (next !== undefined && !/\s/.test(next)) continue; // 3.5, a.m.처럼 붙어 있는 경우
      if (ch === '.') {
        const m = buf.match(/([A-Za-z.]+)\.["'\u201D\u2019)*_\]]*$/);
        const word = m ? m[1].toLowerCase() : '';
        if (word && (ABBR.has(word) || /^[a-z]$/.test(word))) continue; // 약어, 머리글자
      }
      // 다음 글자가 소문자로 시작하면 같은 문장이 이어지는 것으로 본다. ("What?" he asked.)
      let j = i + 1;
      while (j < src.length && src[j] === ' ') j++;
      if (j < src.length && /[a-z]/.test(src[j])) continue;
      // 한국어 대사 뒤에 붙는 말("…했어." 그녀가 말했다.)도 한 문장으로 둔다.
      if (quoted && j < src.length && /[\uAC00-\uD7A3]/.test(src[j])) continue;
      push();
    }
  }
  push();
  return out;
}

export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export interface Token {
  text: string;
  start: number;
  end: number;
  word: boolean;
}

const WORD_RE = /[A-Za-z]+(?:['\u2019][A-Za-z]+)*/g;

/** 화면에서 단어를 눌러 고를 수 있게 원문 위치와 함께 나눈다. */
export function tokenize(s: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of s.matchAll(WORD_RE)) {
    const start = m.index!;
    if (start > last) out.push({ text: s.slice(last, start), start: last, end: start, word: false });
    out.push({ text: m[0], start, end: start + m[0].length, word: true });
    last = start + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last), start: last, end: s.length, word: false });
  return out;
}

/** 통계용 단어: 소문자화, 곡선형 작은따옴표 통일. 활용형은 별개로 센다. */
export function statWords(s: string): string[] {
  const t = straightenQuotes(s).toLowerCase();
  return (t.match(/[a-z]+(?:'[a-z]+)*/g) || []).slice();
}

export function wordCount(s: string): number {
  return (s.match(WORD_RE) || []).length;
}

export function isSingleWord(s: string): boolean {
  const w = s.trim().match(WORD_RE);
  return !!w && w.length === 1 && w[0].length === s.trim().length;
}

/** 원문에서 정확히 일치하는 모든 위치 */
export function findAll(haystack: string, needle: string): number[] {
  const out: number[] = [];
  if (!needle) return out;
  let i = haystack.indexOf(needle);
  while (i !== -1) {
    out.push(i);
    i = haystack.indexOf(needle, i + 1);
  }
  return out;
}

export function hashString(s: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x1b873593;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 + c, 0x85ebca6b) ^ (h2 >>> 13);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

/** 받침에 맞는 조사를 붙인다: josa('밤', '을', '를') → '밤을', josa('호두', '이', '가') → '호두가' */
export function josa(word: string, withFinal: string, without: string): string {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  const hasFinal = code >= 0xac00 && code <= 0xd7a3 ? (code - 0xac00) % 28 !== 0 : false;
  return word + (hasFinal ? withFinal : without);
}

