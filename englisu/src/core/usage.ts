/**
 * AI 사용량과 비용(v0.4). 잉글리수가 시작한 요청만 센다.
 *
 * RisuAI 의 runLLMModel 은 결과 글자만 돌려주고 토큰 수·청구액을 알려주지 않으며,
 * 플러그인이 쓸 수 있는 토큰 계산기도 없다(2026.6.214 기준, docs/USAGE.md 의 가능 여부 표 참고).
 * 그래서 확실히 아는 것(글자 수, 요청 수, 걸린 시간)만 기록하고,
 * 토큰과 금액은 사용자가 단가와 환산 기준을 직접 넣었을 때만 '추정'으로 계산한다.
 * 모르는 값은 0 으로 두지 않고 '확인 불가'로 남긴다.
 */
import { addDays } from './dates';
import type { ChatMessage } from './analysis';
import type { LocalDate } from './types';

export type ModelMode = 'main' | 'sub';
export type UsageStatus =
  /** 보냈고 아직 결과를 모른다(진행 중, 또는 보낸 뒤 취소·시간 초과) */
  | 'sent'
  | 'ok'
  | 'fail'
  /** 보낸 뒤 취소: 과금됐을 수 있다 */
  | 'cancelled'
  | 'timeout'
  /** 보내기 전에 그만둠·예산으로 막힘: 외부 호출 0회 */
  | 'cancelled_before'
  | 'blocked'
  /** 저장된 분석을 다시 씀: 외부 호출 0회 */
  | 'cache';

/** 메인·보조별 단가. 전부 사용자가 직접 넣는다. */
export interface PriceProfile {
  currency: string;
  /** 입력·출력 100만 토큰당 가격 */
  inPerM: number;
  outPerM: number;
  /** 단가를 확인한 날 */
  asOf: LocalDate;
  /** 토큰 환산 기준: 몇 글자를 1토큰으로 볼지(사용자 지정). 없으면 토큰을 추정하지 않는다 */
  charsPerToken?: number;
}

export interface Budget {
  /** alert: 알리기만 · block: 넘으면 전송을 막음 */
  mode: 'alert' | 'block';
  dayAmount?: number;
  monthAmount?: number;
  dayCalls?: number;
  monthCalls?: number;
}

export type TokenBasis = 'reported' | 'estimated' | 'none';
export type CostKind = 'reported' | 'estimated' | 'unknown';

export interface UsageEntry {
  /** 요청마다 붙이는 임의 ID. 시작·취소·완료를 한 건으로 합친다 */
  id: string;
  at: string;
  date: LocalDate;
  feature: 'recommend' | 'analyze' | 'translate' | 'sense' | 'study';
  mode: ModelMode;
  status: UsageStatus;
  /** 오류 분류 코드(원문 오류는 저장하지 않는다) */
  code?: string;
  ms?: number;
  /** (L35) '아직 기다리고 있어요' 안내를 보여 준 시점(요청 뒤 ms). 실제 완료 시간(ms)과 따로 적는다 */
  noticeMs?: number;
  sentences: number;
  inChars: number;
  outChars?: number;
  inTokens?: number;
  outTokens?: number;
  tokenBasis: TokenBasis;
  costKind: CostKind;
  cost?: number;
  currency?: string;
  /** 계산에 쓴 단가(당시 값). 나중에 단가를 바꿔도 과거 기록은 그대로다 */
  price?: { inPerM: number; outPerM: number; charsPerToken?: number; asOf: LocalDate };
  /** 사용자가 '확인했어요'로 정리한 미확인 건 */
  resolved?: boolean;
}

export interface MonthTotal {
  month: string;
  calls: number;
  ok: number;
  fail: number;
  cancelled: number;
  cache: number;
  inChars: number;
  outChars: number;
  inTokens: number;
  outTokens: number;
  cost: Record<string, number>;
  unknownCost: number;
}

export interface UsageState {
  entries: UsageEntry[];
  /** 30일이 지난 명세를 접어 둔 월별 집계(최근 12개월) */
  months: MonthTotal[];
  prices: Partial<Record<ModelMode, PriceProfile>>;
  budget: Budget;
  /** 상세 디버그 기록을 남길지(기본 꺼짐) */
  debug: boolean;
  debugLog: DebugRecord[];
}

/** 진단 정보에 담아도 되는 항목만 가진다(허용 목록). 원문·번역·프롬프트·응답·원시 오류·채팅 정보는 없다. */
export interface DebugRecord {
  at: string;
  requestId: string;
  feature: string;
  stage: 'call' | 'response' | 'validate' | 'save' | 'budget';
  code: string;
  ms?: number;
  sentences?: number;
  inChars?: number;
  outChars?: number;
  /** (L35) 검증을 통과한 후보 수 */
  valid?: number;
}

export const emptyUsage = (): UsageState => ({ entries: [], months: [], prices: {}, budget: { mode: 'alert' }, debug: false, debugLog: [] });

export const charsOf = (messages: ChatMessage[]): number => messages.reduce((a, m) => a + m.content.length, 0);

/** 한 건씩 반올림하지 않는다. */
export function costOf(inTokens: number, outTokens: number, p: Pick<PriceProfile, 'inPerM' | 'outPerM'>): number {
  return (inTokens * p.inPerM + outTokens * p.outPerM) / 1_000_000;
}

const toTokens = (chars: number, p?: PriceProfile): number | undefined => (p?.charsPerToken && p.charsPerToken > 0 ? Math.ceil(chars / p.charsPerToken) : undefined);

export interface Estimate {
  requests: number;
  sentences: number;
  inChars: number;
  inTokens?: number;
  /** 지난 요청의 실제 출력에서 얻은 범위. 기록이 없으면 제시하지 않는다 */
  outChars?: [number, number];
  outTokens?: [number, number];
  /** 계산할 수 있을 때만 */
  cost?: [number, number];
  currency?: string;
  /** 금액을 계산하지 못한 이유 */
  costUnknown?: string;
  /** 출력 범위의 근거가 된 지난 요청 수 */
  basedOn: number;
}

/**
 * 전송 전 예상치. 보낼 메시지 전체(지시문·형식 설명·선택 문장·포함한 번역)를 센다.
 * 리수가 덧붙이는 것은 없지만(runLLMModel 은 넘긴 메시지만 보낸다) 제공자 쪽의 숨은 처리는 알 수 없다.
 */
export function estimate(state: UsageState, feature: UsageEntry['feature'], mode: ModelMode, messages: ChatMessage[], sentences: number): Estimate {
  const p = state.prices[mode];
  const inChars = charsOf(messages);
  const est: Estimate = { requests: 1, sentences, inChars, basedOn: 0 };
  est.inTokens = toTokens(inChars, p);
  // 출력 범위: 같은 기능·같은 모델 구분의 지난 성공 요청(최근 10건)에서 문장당 출력 글자 수를 본다.
  const past = state.entries.filter((e) => e.feature === feature && e.mode === mode && e.status === 'ok' && e.outChars !== undefined && e.sentences > 0).slice(-10);
  if (past.length >= 2) {
    const per = past.map((e) => e.outChars! / (feature === 'analyze' ? e.sentences : 1));
    const scale = feature === 'analyze' ? sentences : 1;
    est.outChars = [Math.round(Math.min(...per) * scale), Math.round(Math.max(...per) * scale)];
    est.basedOn = past.length;
    const lo = toTokens(est.outChars[0], p);
    const hi = toTokens(est.outChars[1], p);
    if (lo !== undefined && hi !== undefined) est.outTokens = [lo, hi];
  }
  if (!p) est.costUnknown = '단가 미설정';
  else if (est.inTokens === undefined) est.costUnknown = '토큰 환산 기준 미설정';
  else if (!est.outTokens) est.costUnknown = '출력량을 가늠할 지난 요청이 부족함';
  else {
    est.cost = [costOf(est.inTokens, est.outTokens[0], p), costOf(est.inTokens, est.outTokens[1], p)];
    est.currency = p.currency;
  }
  return est;
}

/* ---------- 요청 한 건의 일생: 시작 → (취소 | 완료 | 실패 | 시간 초과) ---------- */

export function begin(state: UsageState, e: Pick<UsageEntry, 'id' | 'at' | 'date' | 'feature' | 'mode' | 'sentences' | 'inChars'>): UsageEntry {
  const existing = state.entries.find((x) => x.id === e.id);
  if (existing) return existing; // 같은 요청 ID 는 한 건이다(더블 탭)
  const p = state.prices[e.mode];
  const entry: UsageEntry = { ...e, status: 'sent', tokenBasis: 'none', costKind: 'unknown' };
  const inTokens = toTokens(e.inChars, p);
  if (inTokens !== undefined) {
    entry.inTokens = inTokens;
    entry.tokenBasis = 'estimated';
  }
  if (p) entry.price = { inPerM: p.inPerM, outPerM: p.outPerM, charsPerToken: p.charsPerToken, asOf: p.asOf };
  state.entries.push(entry);
  return entry;
}

/** 외부 호출 없이 끝난 건(보내기 전 취소, 예산 차단, 캐시 재사용) */
export function recordLocal(state: UsageState, e: Pick<UsageEntry, 'id' | 'at' | 'date' | 'feature' | 'mode' | 'sentences'>, status: 'cancelled_before' | 'blocked' | 'cache'): UsageEntry {
  const entry: UsageEntry = { ...e, inChars: 0, status, tokenBasis: 'none', costKind: 'unknown' };
  state.entries.push(entry);
  return entry;
}

export interface Finish {
  status: Exclude<UsageStatus, 'sent' | 'cancelled_before' | 'blocked' | 'cache'>;
  ms?: number;
  code?: string;
  outChars?: number;
  /** 호스트가 알려준 실제 사용량이 있을 때만(지금의 RisuAI 는 주지 않는다) */
  reported?: { inTokens?: number; outTokens?: number; cost?: number; currency?: string };
}

/**
 * 같은 요청 ID 의 기록을 갱신한다. 취소·시간 초과 뒤에 늦게 응답이 와도 새 건을 만들지 않고 같은 건을 고친다.
 */
export function finish(state: UsageState, id: string, f: Finish): UsageEntry | undefined {
  const e = state.entries.find((x) => x.id === id);
  if (!e) return undefined;
  // 이미 취소·시간 초과로 닫은 건에 늦은 결과가 오면 상태는 그대로 두고(과금 가능성 표시 유지) 사용량만 채운다.
  const late = e.status === 'cancelled' || e.status === 'timeout';
  if (!late) e.status = f.status;
  if (f.code && !late) e.code = f.code;
  if (f.ms !== undefined) e.ms = f.ms;
  if (f.outChars !== undefined) e.outChars = f.outChars;
  if (f.reported && (f.reported.inTokens !== undefined || f.reported.outTokens !== undefined)) {
    e.inTokens = f.reported.inTokens ?? e.inTokens;
    e.outTokens = f.reported.outTokens ?? e.outTokens;
    e.tokenBasis = 'reported';
  } else if (e.price?.charsPerToken && e.outChars !== undefined) {
    e.outTokens = Math.ceil(e.outChars / e.price.charsPerToken);
    e.tokenBasis = 'estimated';
  }
  if (f.reported?.cost !== undefined) {
    e.cost = f.reported.cost;
    e.currency = f.reported.currency;
    e.costKind = 'reported';
  } else if (e.price && e.inTokens !== undefined && e.outTokens !== undefined) {
    e.cost = costOf(e.inTokens, e.outTokens, e.price);
    e.currency = state.prices[e.mode]?.currency || e.currency || 'USD';
    e.costKind = 'estimated';
  } else {
    e.costKind = 'unknown'; // 금액을 모르면 0 으로 두지 않는다
    e.cost = undefined;
  }
  return e;
}

/** 외부로 실제 나간 요청인지 */
export const wasSent = (e: UsageEntry) => !['cancelled_before', 'blocked', 'cache'].includes(e.status);
/** 과금 여부를 모르는 미확인 건 */
export const unresolved = (e: UsageEntry) => (e.status === 'sent' || e.status === 'cancelled' || e.status === 'timeout') && !e.resolved;

export interface Summary {
  ok: number;
  fail: number;
  cancelled: number;
  cache: number;
  calls: number;
  inTokens: number;
  outTokens: number;
  inChars: number;
  outChars: number;
  /** 토큰 합계에 추정이 섞였는지 */
  estimated: boolean;
  /** 토큰을 모르는 건수 */
  noTokens: number;
  /** 통화별 예상·보고 비용 합계(통화는 섞지 않는다) */
  cost: Record<string, number>;
  /** 금액을 계산하지 못한 전송 건수 */
  unknownCost: number;
  /** 금액이 있는 전송 가운데 직접 넣은 단가로 추정한 건수 · 제공자가 알려 준 건수 */
  estCost: number;
  repCost: number;
  unresolved: number;
}

export function summarize(entries: UsageEntry[]): Summary {
  const s: Summary = { ok: 0, fail: 0, cancelled: 0, cache: 0, calls: 0, inTokens: 0, outTokens: 0, inChars: 0, outChars: 0, estimated: false, noTokens: 0, cost: {}, unknownCost: 0, estCost: 0, repCost: 0, unresolved: 0 };
  for (const e of entries) {
    if (e.status === 'cache') {
      s.cache++;
      continue;
    }
    if (e.status === 'cancelled_before' || e.status === 'blocked') {
      s.cancelled++;
      continue;
    }
    s.calls++;
    if (e.status === 'ok') s.ok++;
    else if (e.status === 'fail') s.fail++;
    else s.cancelled++;
    s.inChars += e.inChars;
    s.outChars += e.outChars || 0;
    if (e.tokenBasis === 'none') s.noTokens++;
    else {
      s.inTokens += e.inTokens || 0;
      s.outTokens += e.outTokens || 0;
      if (e.tokenBasis === 'estimated') s.estimated = true;
    }
    if (e.costKind === 'unknown' || e.cost === undefined) s.unknownCost++;
    else {
      s.cost[e.currency || 'USD'] = (s.cost[e.currency || 'USD'] || 0) + e.cost;
      if (e.costKind === 'reported') s.repCost++;
      else s.estCost++;
    }
    if (unresolved(e)) s.unresolved++;
  }
  return s;
}

export type Period = 'today' | 'week' | 'month';
export function inPeriod(e: UsageEntry, period: Period, today: LocalDate): boolean {
  if (period === 'today') return e.date === today;
  if (period === 'week') return e.date > addDays(today, -7) && e.date <= today;
  return e.date.slice(0, 7) === today.slice(0, 7);
}

/* ---------- 예산 ---------- */

export interface BudgetCheck {
  /** 전송을 막아야 하면 그 이유 */
  block?: string;
  warnings: string[];
  /** 남은 한도 안내(설정한 것만) */
  remaining: string[];
}

/**
 * 전송 전 예산 확인. 누적액 + 진행 중인 요청의 예약분 + 이번 예상 상단을 한도와 견준다.
 * 이것은 플러그인 안에서 요청을 멈추는 장치일 뿐, 제공자의 청구 상한을 보장하지 않는다.
 */
export function checkBudget(state: UsageState, mode: ModelMode, est: Estimate, today: LocalDate): BudgetCheck {
  const b = state.budget;
  const out: BudgetCheck = { warnings: [], remaining: [] };
  const currency = state.prices[mode]?.currency;
  const sent = state.entries.filter(wasSent);
  const day = sent.filter((e) => inPeriod(e, 'today', today));
  const month = sent.filter((e) => inPeriod(e, 'month', today));
  const amount = (list: UsageEntry[]) => list.reduce((a, e) => a + (e.currency === currency && e.cost !== undefined ? e.cost : 0), 0);
  const upper = est.cost ? est.cost[1] : undefined;
  const block = b.mode === 'block';

  const checkCalls = (label: string, used: number, limit?: number) => {
    if (!limit) return;
    out.remaining.push(`${label} 요청 ${used}/${limit}회`);
    if (used + 1 > limit) (block ? (out.block ??= `${label} 요청 횟수 한도(${limit}회)에 닿았어요.`) : out.warnings.push(`${label} 요청 횟수 한도(${limit}회)를 넘어요.`));
    else if ((used + 1) / limit >= 0.8) out.warnings.push(`${label} 요청 횟수 한도의 80%에 가까워요.`);
  };
  const checkAmount = (label: string, used: number, limit?: number) => {
    if (!limit) return;
    out.remaining.push(`${label} 예상 비용 ${fmtMoney(used, currency)} / ${fmtMoney(limit, currency)}`);
    if (upper === undefined) {
      // 금액을 계산할 수 없으면 차단 모드에서는 보내지 않는다.
      if (block) out.block ??= `이번 요청의 금액을 계산할 수 없어 ${label} 금액 한도를 지킬 수 없어요. (${est.costUnknown || '확인 불가'})`;
      else out.warnings.push(`이번 요청의 금액을 계산할 수 없어요. (${est.costUnknown || '확인 불가'})`);
      return;
    }
    if (used + upper > limit) (block ? (out.block ??= `${label} 금액 한도(${fmtMoney(limit, currency)})를 넘을 수 있어요.`) : out.warnings.push(`${label} 금액 한도(${fmtMoney(limit, currency)})를 넘을 수 있어요.`));
    else if ((used + upper) / limit >= 0.8) out.warnings.push(`${label} 금액 한도의 80%에 가까워요.`);
  };
  checkCalls('오늘', day.length, b.dayCalls);
  checkCalls('이번 달', month.length, b.monthCalls);
  checkAmount('오늘', amount(day), b.dayAmount);
  checkAmount('이번 달', amount(month), b.monthAmount);
  // 차단 모드에서는 과금 여부를 모르는 전송 건이 남아 있으면 정리하기 전까지 더 보내지 않는다.
  const open = state.entries.filter(unresolved).length;
  if (open) (block && (b.dayAmount || b.monthAmount || b.dayCalls || b.monthCalls) ? (out.block ??= `결과를 확인하지 못한 전송이 ${open}건 있어요. AI 사용량에서 확인한 뒤 보낼 수 있어요.`) : out.warnings.push(`결과를 확인하지 못한 전송이 ${open}건 있어요.`));
  return out;
}

/** 소수 자리를 쓰지 않는 통화 */
const WHOLE = new Set(['KRW', 'JPY', 'VND', 'IDR', 'CLP', 'HUF']);
const SIGN: Record<string, string> = { USD: '$', KRW: '₩', JPY: '¥', EUR: '€', GBP: '£' };

/**
 * 금액 표기. 통화는 서로 바꾸거나 더하지 않는다(환율을 알 수 없다).
 * 원 · 엔처럼 소수를 쓰지 않는 통화는 정수로, 그 밖에는 소수 둘째 자리까지. 아주 작은 금액은 0으로 보이지 않게 자릿수를 늘린다.
 */
export function fmtMoney(v: number, currency = 'USD'): string {
  const c = (currency || 'USD').toUpperCase();
  const whole = WHOLE.has(c);
  const digits = whole ? (v !== 0 && Math.abs(v) < 1 ? 2 : 0) : v !== 0 && Math.abs(v) < 0.01 ? 4 : 2;
  // 자릿점은 정수 부분에만 찍는다.
  const [whole0, frac] = Math.abs(v).toFixed(digits).split('.');
  const n = whole0.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (frac ? '.' + frac : '');
  return `${v < 0 ? '-' : ''}${SIGN[c] ?? c + ' '}${n}`;
}

/* ---------- 보관 기한 ---------- */

/** 명세는 최근 30일, 그보다 오래된 것은 월별 집계(최근 12개월)로 접는다. 디버그 기록은 최근 50건·24시간. */
export function prune(state: UsageState, today: LocalDate, nowIso: string): void {
  const keepFrom = addDays(today, -30);
  const old = state.entries.filter((e) => e.date < keepFrom);
  for (const e of old) {
    const key = e.date.slice(0, 7);
    let m = state.months.find((x) => x.month === key);
    if (!m) state.months.push((m = { month: key, calls: 0, ok: 0, fail: 0, cancelled: 0, cache: 0, inChars: 0, outChars: 0, inTokens: 0, outTokens: 0, cost: {}, unknownCost: 0 }));
    const s = summarize([e]);
    m.calls += s.calls;
    m.ok += s.ok;
    m.fail += s.fail;
    m.cancelled += s.cancelled;
    m.cache += s.cache;
    m.inChars += s.inChars;
    m.outChars += s.outChars;
    m.inTokens += s.inTokens;
    m.outTokens += s.outTokens;
    m.unknownCost += s.unknownCost;
    for (const [c, v] of Object.entries(s.cost)) m.cost[c] = (m.cost[c] || 0) + v;
  }
  state.entries = state.entries.filter((e) => e.date >= keepFrom);
  state.months = state.months.sort((a, b) => (a.month < b.month ? -1 : 1)).slice(-12);
  const dayAgo = new Date(new Date(nowIso).getTime() - 86400000).toISOString();
  state.debugLog = state.debug ? state.debugLog.filter((d) => d.at >= dayAgo).slice(-50) : [];
}

/* ---------- 오류 분류와 진단 정보 ---------- */

export type ErrorCode = 'CALL_BLOCKED' | 'CALL_FAILED' | 'TIMEOUT' | 'INVALID_RESULT' | 'SAVE_FAILED' | 'BUDGET_BLOCKED' | 'UNKNOWN';

/** 원시 오류 문구는 분류에만 쓰고 저장하지 않는다. */
export function classifyError(stage: DebugRecord['stage'], raw?: string): ErrorCode {
  if (stage === 'validate') return 'INVALID_RESULT';
  if (stage === 'save') return 'SAVE_FAILED';
  if (stage === 'budget') return 'BUDGET_BLOCKED';
  if (stage === 'response') return 'TIMEOUT';
  if (raw && /blocked by the caller|플러그인 제공 모델 호출을 막/i.test(raw)) return 'CALL_BLOCKED';
  if (stage === 'call') return raw ? 'CALL_FAILED' : 'UNKNOWN';
  return 'UNKNOWN';
}

export const ERROR_GUIDE: Record<ErrorCode, { stage: string; messageKo: string }> = {
  CALL_BLOCKED: { stage: '호출', messageKo: '모델 호출이 차단됐어요. 후보를 보관하고 모델 설정을 확인해 주세요.' },
  CALL_FAILED: { stage: '호출', messageKo: '모델에 연결하지 못했어요. 후보는 그대로 있어요. 리수의 모델 설정과 연결 상태를 확인해 주세요.' },
  TIMEOUT: { stage: '응답', messageKo: '기다리는 시간이 길어졌어요. 이미 처리 중일 수 있어요.' },
  INVALID_RESULT: { stage: '검증', messageKo: '분석 결과에서 쓸 수 있는 표현을 찾지 못했어요. 직접 빈칸을 만들 수 있어요.' },
  SAVE_FAILED: { stage: '저장', messageKo: '결과를 저장하지 못했어요. 다시 저장해 주세요.' },
  BUDGET_BLOCKED: { stage: '예산', messageKo: '설정한 예산 때문에 보내지 않았어요.' },
  UNKNOWN: { stage: '알 수 없음', messageKo: '알 수 없는 문제가 생겼어요. 후보는 그대로 있어요.' },
};

/** 복사해도 되는 진단 정보(허용 목록만). 원문·번역·입력·프롬프트·응답·원시 오류·채팅 정보·키·주소는 넣지 않는다. */
export function diagnosticText(info: { pluginVersion: string; host?: string; record: DebugRecord; entry?: UsageEntry }): string {
  const { record: r, entry: e } = info;
  const lines = [
    `EngliSu ${info.pluginVersion}`,
    info.host ? `host: ${info.host}` : null,
    `feature: ${r.feature}`,
    `stage: ${r.stage}`,
    `code: ${r.code}`,
    `request: ${r.requestId}`,
    r.ms !== undefined ? `elapsedMs: ${Math.round(r.ms)}` : null,
    r.sentences !== undefined ? `sentences: ${r.sentences}` : null,
    e ? `chars: in ${e.inChars}${e.outChars !== undefined ? ` / out ${e.outChars}` : ''}` : r.inChars !== undefined ? `chars: in ${r.inChars}` : null,
    e && e.tokenBasis !== 'none' ? `tokens: in ${e.inTokens ?? '?'} / out ${e.outTokens ?? '?'} (${e.tokenBasis})` : 'tokens: unknown',
    `at: ${r.at}`,
  ];
  return lines.filter(Boolean).join('\n');
}
