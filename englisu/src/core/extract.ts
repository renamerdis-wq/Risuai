import { CONFIG } from './config';
import type { Cefr } from './types';
import { alignByLength } from './align';
import { langOf, normalizeAnswer, splitParagraphs, splitSentences, wordCount } from './text';

/** 리수 연동부가 넘겨주는 최소한의 채팅 모양. 학습 로직은 이 문자열만 본다. */
export interface RawMessage {
  role: 'user' | 'char';
  data: string;
  id?: string;
  disabled?: boolean;
  comment?: boolean;
  /** 이 메시지에 확실히 이어진 다른 번역 플러그인의 번역(L18). 호스트가 읽어 붙인다 */
  ext?: import('./extTrans').ExternalPair;
  /** 본문이 다른 플러그인의 번역문으로 바뀌어 있는데 원문을 확인하지 못했다(L18). 이 답변은 읽지 않고 건너뛴다 */
  noSource?: boolean;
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
  /** 문단 구조가 달라 길이로 순서를 맞춘 추정 결과 */
  approx?: boolean;
  /** 의역된 번역(리수 기본 번역)과 문단 단위로만 맞춘 결과. 문장 하나의 뜻으로 쓰지 않는다. */
  loose?: boolean;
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

/** 구분선(---)이 있던 자리. 한영 문단을 장면 단위로 맞출 때 쓴다. */
const SECTION = '\u0001';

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

/** 숨은 구역(추론 · 상태 · 스크립트 등)과 주석만 걷어낸다. HTML 을 글로 바꾸기 전에 쓴다(태그가 사라지면 내용을 구분할 수 없다). */
function dropHidden(raw: string): string {
  let text = raw.replace(/\x3C!--[\s\S]*?-->/g, '\n');
  for (const tag of HIDDEN_TAGS) text = text.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?(?:</${tag}\\s*>|$)`, 'gi'), '\n');
  return text;
}

/** 부가 구역을 걷어내고 번역 태그 안팎을 나눈다. 첨부물 내용은 읽지 않는다. */
export function stripMessage(raw: string, opt: ExtractOptions = DEFAULT_EXTRACT): Stripped {
  // 숨긴 요소의 글은 본문도 번역도 아니다(한영 보기 · 카드 · 뜻 추천 · AI 전송 후보에 넣지 않는다).
  let text = dropHiddenElements(raw.replace(/\r/g, ''));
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
  // 플러그인이 남기는 자료 구역과 내용 없는 표식 태그(<GT-SEP/>, <lb-lazy …/>)는 본문이 아니다.
  drop(/\[LBDATA START\][\s\S]*?\[LBDATA END\]/g);
  text = text.replace(/<[A-Za-z][\w-]*\b[^<>]*\/>/g, '\n');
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
      .map((l) => (/^[-=*_~\s]{3,}$/.test(l.trim()) && l.trim() ? SECTION : l.trim())) // 구분선은 장면 경계로 남긴다
      .filter((l) => {
        if (!l) return false;
        if (l === SECTION) return true;
        const meta =
          /^\|.*\|$/.test(l) || // 표
          /^#{1,6}\s*(Response|Approved)?\s*$/i.test(l) || // 모델·플러그인이 붙이는 머리말
          /^\[[^\]|:]{0,40}\]$/.test(l) || // [Page 32/200] 같은 표식
          (/^[[\u3010].*[\]\u3011]$/.test(l) && /[:|\uFF1A]/.test(l)) || // [HP: 10 | 장소: 숲]
          /^([^\s:|]{1,16}\s?[:\uFF1A]\s?[^|]{1,30}\|\s?){1,}/.test(l) || // 키: 값 | 키: 값
          /^(OOC|System|Note)\s*[:\uFF1A]/i.test(l);
        if (meta) excluded++;
        return !meta;
      })
      .map((l) =>
        l === SECTION
          ? l
          : l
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
        // 한글이 섞인 문장은 영어 학습 문장으로 쓰지 않는다.
        else if (l === 'mixed') ks.push(s);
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

const HIDDEN_ATTR = /^<[A-Za-z][\w-]*\b[^>]*?(?:\s(?:hidden|aria-hidden\s*=\s*["']?true)(?=[\s>/="'])|style\s*=\s*(?:"[^"]*|'[^']*)(?:display\s*:\s*none|visibility\s*:\s*hidden))/i;
/**
 * 화면에 보이지 않게 숨긴 요소(hidden 속성, display:none, visibility:hidden, aria-hidden)를 내용째 걷어낸다.
 * 숨긴 글이 번역이나 뜻 추천에 섞이지 않게 한다. 닫는 태그를 찾지 못하면 그 뒤를 모두 버린다(확신할 수 없으면 쓰지 않는다).
 */
export function dropHiddenElements(html: string): string {
  if (!/hidden|display\s*:\s*none/i.test(html)) return html;
  let out = '';
  let i = 0;
  const open = /<([A-Za-z][\w-]*)\b[^>]*>/g;
  for (;;) {
    open.lastIndex = i;
    const m = open.exec(html);
    if (!m) return out + html.slice(i);
    if (!HIDDEN_ATTR.test(m[0])) {
      out += html.slice(i, m.index + m[0].length);
      i = m.index + m[0].length;
      continue;
    }
    out += html.slice(i, m.index) + '\n';
    if (/\/>$/.test(m[0]) || /^(br|hr|img|input|meta|link)$/i.test(m[1])) {
      i = m.index + m[0].length;
      continue;
    }
    // 같은 이름의 태그가 겹쳐 있을 수 있으므로 깊이를 세어 짝이 맞는 닫는 태그를 찾는다.
    const tag = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, 'gi');
    tag.lastIndex = m.index + m[0].length;
    let depth = 1;
    let end = -1;
    for (let t = tag.exec(html); t; t = tag.exec(html)) {
      if (t[1]) depth--;
      else if (!/\/>$/.test(t[0])) depth++;
      if (!depth) {
        end = t.index + t[0].length;
        break;
      }
    }
    if (end < 0) return out;
    i = end;
  }
}

/** 화면용 HTML(리수 번역 캐시의 값)에서 글자만 꺼낸다. 숨긴 요소의 글은 꺼내지 않는다. */
export function htmlToText(html: string): string {
  html = dropHiddenElements(html);
  const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return html
    .replace(/<(style|script)\b[\s\S]*?<\/\1\s*>/gi, '\n')
    .replace(/<(br|hr)\b[^>]*>/gi, '\n')
    .replace(/<\/?(p|div|li|ul|ol|h[1-6]|tr|td|table|blockquote|section|article|header|footer|nav|aside|span|button|a)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENT[n.toLowerCase()] ?? m);
}

const dominant = (t: string): 'en' | 'ko' | 'none' => {
  const ko = (t.match(/[\uAC00-\uD7A3]/g) || []).length * 2.5;
  const en = (t.match(/[A-Za-z]/g) || []).length;
  return ko + en === 0 ? 'none' : ko > en ? 'ko' : 'en';
};

function sections(paras: string[]): string[][] {
  const out: string[][] = [[]];
  for (const p of paras) {
    if (p === SECTION) out.push([]);
    else out[out.length - 1].push(p);
  }
  return out.filter((s) => s.length);
}

/** 믿을 만한 정렬로 보는 한계(길이 비례에서 벗어난 정도) */
const TRUST = 2.2;

/** 대응하는 문단 한 쌍(또는 묶음)을 문장 단위로 나눈다. */
function alignParagraphPair(enP: string, koP: string, approx = false): PairGroup[] {
  const es = splitSentences(enP);
  const ks = splitSentences(koP);
  if (!es.length || !ks.length) return [];
  const r = koP.length / Math.max(1, enP.length);
  if (r < 0.1 || r > 3) return [{ kind: 'check', en: es, ko: ks }];
  if (es.length === 1 && ks.length === 1) return [{ kind: 'paired', en: es, ko: ks, approx: approx || undefined }];
  if (es.length === ks.length && !approx) return es.map((e, j) => ({ kind: 'paired' as const, en: [e], ko: [ks[j]] }));
  // 문장 수가 다르면 문장 길이로 순서를 맞춘다.
  const out: PairGroup[] = [];
  for (const bead of alignByLength(es, ks)) {
    const en = bead.a.map((i) => es[i]);
    const ko = bead.b.map((i) => ks[i]);
    if (!en.length) {
      // 영어 짝이 없는 한국어 문장은 앞 묶음에 붙여 함께 보여준다.
      if (out.length) out[out.length - 1] = { ...out[out.length - 1], kind: out[out.length - 1].kind === 'paired' ? 'merged' : out[out.length - 1].kind, ko: [...out[out.length - 1].ko, ...ko] };
      continue;
    }
    if (!ko.length) out.push({ kind: 'enOnly', en, ko: [] });
    else out.push({ kind: en.length === 1 && ko.length === 1 ? 'paired' : 'merged', en, ko, approx: true });
  }
  return out;
}

/**
 * 번역 태그로 나뉜 두 덩어리(원문·번역)를 맞춘다.
 * 장면(구분선)과 문단 수가 같으면 문단을 차례로 짝짓는다. 번역이 문단을 다르게 끊었다면
 * 길이로 순서를 맞추고(추정), 길이가 맞지 않는 곳은 '연결 확인 필요'로 남긴다.
 */
export function alignBlocks(enParas: string[], koParas: string[], byLengthOnly = false): PairGroup[] {
  const pairUp = (en: string[], ko: string[]): PairGroup[] => {
    if (en.length === ko.length && !byLengthOnly) return en.flatMap((e, i) => alignParagraphPair(e, ko[i]));
    const out: PairGroup[] = [];
    for (const bead of alignByLength(en, ko)) {
      const e = bead.a.map((i) => en[i]);
      const k = bead.b.map((i) => ko[i]);
      if (!e.length) out.push(...k.flatMap(splitSentences).map((x): PairGroup => ({ kind: 'koOnly', en: [], ko: [x] })));
      else if (!k.length) out.push(...e.flatMap(splitSentences).map((x): PairGroup => ({ kind: 'enOnly', en: [x], ko: [] })));
      else if (bead.delta > TRUST) out.push({ kind: 'check', en: e.flatMap(splitSentences), ko: k.flatMap(splitSentences) });
      else out.push(...alignParagraphPair(e.join(' '), k.join(' '), true));
    }
    return out;
  };
  const es = sections(enParas);
  const ks = sections(koParas);
  if (es.length === ks.length) return es.flatMap((sec, i) => pairUp(sec, ks[i]));
  return pairUp(es.flat(), ks.flat());
}

/**
 * 의역된 번역과 맞추기. 리수 기본 번역은 문장을 합치거나 줄여 옮기는 일이 많아
 * 문장끼리 일대일로 짝지으면 한두 문장씩 밀린다. 그래서 문단 묶음까지만 맞추고,
 * 양쪽이 한 문장씩이고 길이가 잘 맞을 때만 문장 쌍으로 본다.
 */
export function alignLoose(enParas: string[], koParas: string[]): PairGroup[] {
  const out: PairGroup[] = [];
  for (const bead of alignByLength(enParas, koParas)) {
    const en = bead.a.flatMap((i) => splitSentences(enParas[i]));
    const ko = bead.b.flatMap((i) => splitSentences(koParas[i]));
    if (!en.length) continue; // 영어 짝이 없는 번역 문단은 보여주지 않는다
    if (!ko.length) out.push(...en.map((e): PairGroup => ({ kind: 'enOnly', en: [e], ko: [] })));
    else if (bead.delta > TRUST) out.push({ kind: 'check', en, ko });
    else if (en.length === 1 && ko.length === 1 && bead.delta < 1.2) out.push({ kind: 'paired', en, ko, approx: true, loose: true });
    else out.push({ kind: 'merged', en, ko, approx: true, loose: true });
  }
  return out;
}

export function extractAnswer(raw: string, opt: ExtractOptions = DEFAULT_EXTRACT, translation?: string, ext?: import('./extTrans').ExternalPair): Omit<ExtractedAnswer, 'recency' | 'msgId'> {
  // 유미처럼 본문이 번역문으로 바뀐 경우에는 기록의 원문에서 영어를 읽는다.
  const st = stripMessage(ext?.en ?? raw, opt);
  let en: string[] = [];
  let ko: string[] = [];
  let ambiguous = st.ambiguous;
  const outer = splitParagraphs(st.text);
  const inner = st.inner.flatMap(splitParagraphs);
  const lo = dominant(st.text);
  const li = dominant(st.inner.join('\n'));
  let blockGroups: PairGroup[] | null = null;
  if (inner.length && lo !== 'none' && li !== 'none' && lo !== li) {
    // 태그 안팎이 서로 다른 언어 → 덩어리째 원문·번역으로 본다(태그 이름이 아니라 언어로 정한다).
    const enP = lo === 'en' ? outer : inner;
    const koP = lo === 'en' ? inner : outer;
    blockGroups = alignBlocks(enP, koP);
    en = enP.filter((p) => p !== SECTION);
    ko = koP.filter((p) => p !== SECTION);
  } else {
    classify(outer.filter((p) => p !== SECTION), en, ko);
    classify(inner.filter((p) => p !== SECTION), en, ko);
  }
  // 시각 표기(AM 22:19)처럼 소문자 낱말이 없는 줄은 영어 문장으로 보지 않는다.
  en = en.filter((p) => /[a-z]{2,}/.test(p));
  if (!inner.length && lo === 'en') {
    // 영어 본문 속 한국어 줄(작중 문자 메시지 등)은 번역이 아니라 원문의 일부다. 번역으로 짝짓지 않는다.
    ko = [];
  }
  let cacheGroups: PairGroup[] | null = null;
  // 다른 번역 플러그인의 번역(L18): 이 메시지에 확실히 이어진 기록이다. 본문에 이미 번역이 함께 있으면(번역 태그) 본문 것을 쓴다.
  // 번역 태그의 번역과 같은 방식으로 맞춘다(문단 수가 같으면 차례로, 문장 수가 같으면 문장끼리. 추정으로 맞춘 곳은 느슨한 짝이 되어 뜻 추천에 쓰이지 않는다).
  if (ext && en.length && (ext.en !== undefined || !ko.length)) {
    // 숨은 추론 · 명령은 태그가 살아 있을 때 먼저 걸러 낸다(HTML 을 글로 바꾸면 태그가 사라져 내용이 남는다). 그다음 HTML 을 글로 바꾼다.
    const tr = stripMessage(htmlToText(dropHidden(ext.ko)), opt);
    const original = new Set(splitParagraphs(st.text));
    const eko = [...splitParagraphs(tr.text), ...tr.inner.flatMap(splitParagraphs)].filter((p) => p === SECTION || (dominant(p) === 'ko' && !original.has(p)));
    if (eko.some((p) => p !== SECTION)) {
      const enP = outer.filter((p) => p === SECTION || en.includes(p));
      blockGroups = alignBlocks(enP, eko);
      ko = eko.filter((p) => p !== SECTION);
      translation = undefined;
    } else if (ext.en !== undefined) ko = [];
  }
  if (translation && !ko.length && en.length) {
    // 리수 기본 번역(캐시): 번역문은 화면용 HTML 이고 문단을 다르게 끊을 수 있으므로 길이로 순서를 맞춘다(추정).
    const tr = stripMessage(htmlToText(translation), opt);
    const original = new Set(splitParagraphs(st.text));
    const tko = splitParagraphs(tr.text).filter((p) => p !== SECTION && dominant(p) === 'ko' && !original.has(p));
    if (tko.length) {
      ko = tko;
      cacheGroups = alignLoose(en, ko);
    }
  }
  const groups = cacheGroups || blockGroups || alignParagraphs(en, ko);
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
  /** 번역기 표식은 있는데 대응하는 영어 원문을 찾지 못해 뺀 답변 수(빈 채팅과 구분해 안내한다) */
  noSource: number;
}

/** 현재 방의 최근 완료된 캐릭터 답변을 최신순으로 읽는다. 사용자 발화는 고르지 않는다. */
export function recentAnswers(chat: ChatSnapshot, max: number = CONFIG.recent.answers, opt: ExtractOptions = DEFAULT_EXTRACT, offset = 0): RecentResult {
  const out: ExtractedAnswer[] = [];
  let skippedStreaming = false;
  let seen = 0;
  const noSource = chat.messages.filter((m) => m.role === 'char' && !m.disabled && !m.comment && m.noSource).length;
  for (let i = chat.messages.length - 1; i >= 0 && out.length < max; i--) {
    const m = chat.messages[i];
    if (m.role !== 'char' || m.disabled || m.comment || m.noSource || !m.data || !m.data.trim()) continue;
    if (chat.streaming && i === chat.messages.length - 1) {
      skippedStreaming = true;
      continue;
    }
    if (seen++ < offset) continue;
    out.push({
      ...extractAnswer(m.data, opt, m.ext ? undefined : chat.translations?.[m.data], m.ext),
      recency: chat.messages.length - 1 - i,
      msgId: m.id || `i${i}`,
    });
  }
  return { answers: out, skippedStreaming, empty: out.length === 0, noSource };
}

/**
 * 한 답변에서 영어 문장 → 그 문장의 번역. 문장끼리 짝지어진 것만 넣는다(느슨한 짝 제외).
 * 같은 영어 문장이 한 답변에 여러 번 나오고 번역이 서로 다르면 어느 것인지 정할 수 없으므로 넣지 않는다(마지막 것으로 덮어쓰지 않는다).
 * approx 는 길이로 추정해 맞춘 짝이다: 보여 줄 수는 있지만 확정된 짝으로 저장하거나 뜻 추천에 쓰지 않는다.
 */
export function koBySentence(a: { groups: PairGroup[] }): Map<string, { ko: string; approx: boolean }> {
  const out = new Map<string, { ko: string; approx: boolean }>();
  const clash = new Set<string>();
  for (const g of a.groups) {
    if (g.kind !== 'paired' || g.loose) continue;
    const en = g.en[0];
    const had = out.get(en);
    if (had && had.ko !== g.ko[0]) clash.add(en);
    else out.set(en, { ko: g.ko[0], approx: !!g.approx || !!had?.approx });
  }
  for (const en of clash) out.delete(en);
  return out;
}

export interface Candidate {
  /** 요청용 임시 번호 */
  n: string;
  en: string;
  ko?: string;
  /** 번역이 길이로 추정해 맞춘 짝이다(확정된 짝이 아니다) */
  approx?: boolean;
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
    const koOf = koBySentence(a);
    // 의역 번역과 문단 단위로만 맞춘 결과는 후보 문장의 뜻으로 붙이지 않는다(한두 문장씩 밀릴 수 있다).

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
      out.push({ n: `c${out.length + 1}`, en: r.s, ko: koOf.get(r.s)?.ko, approx: koOf.get(r.s)?.approx || undefined, msgId: a.msgId });
      taken++;
    }
  }
  return out;
}
