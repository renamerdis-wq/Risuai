import { CONFIG } from './config';
import { shuffle, type Rng } from './dates';
import { DOMAINS, LEVELS, type BankItem, type Cefr, type CheckResponse, type DiagResponse, type DiagSession, type Domain, type DomainLevel, type LevelState, type ResponseKind } from './types';

export const levelIndex = (l: Cefr) => LEVELS.indexOf(l);
export const clampLevel = (i: number): Cefr => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))];
export const shiftLevel = (l: Cefr, by: number): Cefr => clampLevel(levelIndex(l) + by);

export function emptyDomainLevel(): DomainLevel {
  return { provisional: false, batch: [], usedItemIds: [], history: [] };
}
export function emptyLevelState(): LevelState {
  return { vocab: emptyDomainLevel(), grammar: emptyDomainLevel(), expression: emptyDomainLevel(), reading: emptyDomainLevel() };
}

/** 실제 출제에 쓰는 난도: 고정값 → 측정값 → 임시 A2 */
export function effectiveLevel(d: DomainLevel): Cefr {
  return d.manual ?? d.measured ?? CONFIG.defaultLevel;
}

export function levelSummary(d: DomainLevel, diagInProgress: boolean): string {
  if (d.manual) return `${d.manual} · 직접 고름`;
  if (!d.measured) return diagInProgress ? '진단 중' : '아직 측정하지 않았어요';
  const basis = d.basis ? ` · ${d.basis.kind === 'diagnostic' ? '진단' : '점검'} ${d.basis.count}문제 기준` : '';
  return `${d.measured}${basis}${d.provisional ? ' · 잠정' : ''}`;
}

/** 검수된 문항만 쓴다. */
export class Bank {
  readonly items: BankItem[];
  private byId = new Map<string, BankItem>();
  constructor(items: BankItem[], readonly version: string = CONFIG.bankVersion) {
    this.items = items.filter((i) => i.review === 'reviewed' && i.options.length === 4 && i.options.some((o) => o.id === i.answer));
    for (const i of this.items) this.byId.set(i.id, i);
  }
  get(id: string): BankItem | undefined {
    return this.byId.get(id);
  }
  /**
   * 해당 단계에서 아직 내지 않은 문항을 고른다. 없으면 가장 가까운 단계,
   * 같은 거리면 쉬운 쪽. 실제 출제한 난도는 문항의 level 이다.
   */
  pick(domain: Domain, level: Cefr, used: Set<string>, rng: Rng, exactOnly = false): BankItem | undefined {
    const pool = this.items.filter((i) => i.domain === domain && !used.has(i.id));
    const at = levelIndex(level);
    for (let dist = 0; dist < LEVELS.length; dist++) {
      for (const idx of dist === 0 ? [at] : [at - dist, at + dist]) {
        if (idx < 0 || idx >= LEVELS.length) continue;
        const c = pool.filter((i) => i.level === LEVELS[idx]);
        if (c.length) return c[Math.floor(rng() * c.length)];
      }
      if (exactOnly) return undefined;
    }
    return undefined;
  }
  remaining(domain: Domain, level: Cefr, used: Set<string>): number {
    return this.items.filter((i) => i.domain === domain && i.level === level && !used.has(i.id)).length;
  }
}

/* ---------- 첫 진단 ---------- */

export function newDiagSession(bank: Bank, at: string): DiagSession {
  return { bankVersion: bank.version, startedAt: at, responses: [], done: false, held: [] };
}

const countFor = (s: DiagSession, d: Domain) => s.responses.filter((r) => r.domain === d).length;

/** 다음에 풀 영역. 영역별로 독립 진행한다. */
export function currentDomain(s: DiagSession): Domain | undefined {
  return DOMAINS.find((d) => !s.held.includes(d) && countFor(s, d) < CONFIG.diagnostic[d]);
}

/** 각 영역은 A2에서 시작. 맞히면 한 단계 올리고, 오답·모르겠어요는 한 단계 내린다. 양 끝에서는 멈춘다. */
export function nextTargetLevel(s: DiagSession, d: Domain): Cefr {
  let lv: Cefr = CONFIG.defaultLevel;
  for (const r of s.responses) if (r.domain === d) lv = shiftLevel(r.level, r.kind === 'correct' ? 1 : -1);
  // 실제 출제 난도가 목표와 달랐더라도 다음 목표는 직전 '목표'가 아니라 직전에 낸 난도 기준으로 움직인다.
  return lv;
}

/**
 * 다음 문항을 정해 pending 에 적는다. 이미 pending 이 있으면 그대로 돌려준다
 * (앱을 닫았다 열어도 같은 문항에서 이어간다). 닫기는 응답으로 세지 않는다.
 */
export function prepareNext(s: DiagSession, bank: Bank, rng: Rng): DiagSession {
  if (s.done || s.pending) return s;
  let next = { ...s, held: [...s.held] };
  for (;;) {
    const d = currentDomain(next);
    if (!d) return { ...next, done: true };
    const used = new Set(next.responses.map((r) => r.itemId));
    const item = bank.pick(d, nextTargetLevel(next, d), used, rng);
    if (item) {
      return { ...next, pending: { itemId: item.id, domain: d, level: item.level, order: shuffle(item.options.map((o) => o.id), rng) } };
    }
    // 문항 자체가 부족 → 이 영역 결과는 보류하고 수동 선택을 제공한다.
    next = { ...next, held: [...next.held, d] };
  }
}

/** optionId 가 null 이면 '모르겠어요' */
export function answerDiag(s: DiagSession, bank: Bank, optionId: string | null, at: string): DiagSession {
  if (!s.pending) return s;
  const item = bank.get(s.pending.itemId);
  const kind: ResponseKind = optionId === null ? 'unknown' : item && optionId === item.answer ? 'correct' : 'wrong';
  const resp: DiagResponse = { itemId: s.pending.itemId, domain: s.pending.domain, level: s.pending.level, kind, at };
  const next: DiagSession = { ...s, responses: [...s.responses, resp], pending: undefined };
  return currentDomain(next) ? next : { ...next, done: true };
}

/**
 * 영역 결과: 마지막 최대 3개 문항의 출제 난도를 정렬해 중앙값.
 * 셋 모두 정답이면 한 단계 올리고, 모두 오답·모르겠어요면 한 단계 내린다.
 */
export function domainResult(responses: DiagResponse[], d: Domain): Cefr | undefined {
  const rs = responses.filter((r) => r.domain === d);
  if (!rs.length) return undefined;
  const last = rs.slice(-3);
  const sorted = last.map((r) => levelIndex(r.level)).sort((a, b) => a - b);
  let idx = sorted[Math.floor((sorted.length - 1) / 2)];
  if (last.length === 3 && last.every((r) => r.kind === 'correct')) idx += 1;
  else if (last.length === 3 && last.every((r) => r.kind !== 'correct')) idx -= 1;
  return clampLevel(idx);
}

/**
 * 진단 결과를 실력 상태에 반영한다. 문항 수가 적으므로 전 영역 '잠정'.
 * 완료한 영역의 미완료 점검 묶음만 초기화한다. 수동 고정값과 서재·복습 기록은 건드리지 않는다.
 */
export function applyDiagnostic(state: LevelState, s: DiagSession, at: string): LevelState {
  const next = { ...state };
  for (const d of DOMAINS) {
    const n = countFor(s, d);
    if (s.held.includes(d) || n < CONFIG.diagnostic[d]) continue; // 미완료·보류 영역은 결과를 만들지 않는다.
    const res = domainResult(s.responses, d);
    if (!res) continue;
    const cur = state[d];
    next[d] = {
      ...cur,
      measured: res,
      provisional: true,
      basis: { kind: 'diagnostic', count: n },
      batch: [],
      usedItemIds: s.responses.filter((r) => r.domain === d).map((r) => r.itemId),
      history: [...cur.history, { at, kind: 'diagnostic', from: cur.measured, to: res }],
    };
  }
  return next;
}

/* ---------- 수동 선택 ---------- */

/** 직접 선택은 즉시 반영하며 측정 이력을 바꾸지 않는다. */
export function pinLevel(state: LevelState, d: Domain, level: Cefr | undefined, at: string): LevelState {
  const cur = state[d];
  return { ...state, [d]: { ...cur, manual: level, history: [...cur.history, { at, kind: level ? 'manual' : 'unpin', to: level }] } };
}

/* ---------- 짧은 점검 ---------- */

export interface CheckupPlan {
  level: Cefr;
  items: BankItem[];
  /** 비활성 사유 */
  disabled?: string;
}

/** 현재 영역의 추천 난도에서 검수 문항을 한 번에 최대 5개. 평가 이력에서 본 문항은 다시 쓰지 않는다. */
export function planCheckup(state: LevelState, d: Domain, bank: Bank, rng: Rng): CheckupPlan {
  const cur = state[d];
  const level = cur.measured ?? CONFIG.defaultLevel;
  const used = new Set(cur.usedItemIds);
  const need = Math.min(CONFIG.checkup.perRound, CONFIG.checkup.batch - cur.batch.length);
  const items: BankItem[] = [];
  while (items.length < need) {
    const it = bank.pick(d, level, used, rng, true);
    if (!it) break;
    used.add(it.id);
    items.push(it);
  }
  if (!items.length) return { level, items, disabled: `${level} 단계의 검수 문항을 모두 풀었어요. 재진단하면 다시 점검할 수 있어요.` };
  return { level, items };
}

export type CheckKind = 'correct' | 'hinted' | 'wrong' | 'skipped';
const CHECK_SCORE: Record<Exclude<CheckKind, 'skipped'>, number> = { correct: 1, hinted: 0.5, wrong: 0 };

/**
 * 점검 응답 한 건을 반영한다. 검수된 문항의 첫 응답만 센다.
 * 같은 문항은 한 번만 집계하고, 건너뜀은 제외한다.
 * 같은 추천 난도에서 서로 다른 유효 문항 10개가 쌓이면 평균으로 조정한다.
 */
export function recordCheck(state: LevelState, d: Domain, item: BankItem, kind: CheckKind, at: string): { state: LevelState; decided?: 'up' | 'down' | 'keep'; avg?: number } {
  const cur = state[d];
  const level = cur.measured ?? CONFIG.defaultLevel;
  if (item.review !== 'reviewed' || item.domain !== d || item.level !== level) return { state };
  if (cur.usedItemIds.includes(item.id)) return { state }; // 재시도·중복은 집계하지 않는다.
  const used = [...cur.usedItemIds, item.id];
  if (kind === 'skipped') return { state: { ...state, [d]: { ...cur, usedItemIds: used } } };
  const resp: CheckResponse = { itemId: item.id, level, score: CHECK_SCORE[kind], at };
  const batch = [...cur.batch, resp];
  if (batch.length < CONFIG.checkup.batch) return { state: { ...state, [d]: { ...cur, batch, usedItemIds: used } } };
  const avg = Math.round((batch.reduce((a, b) => a + b.score, 0) / batch.length) * 1000) / 1000;
  const decided = avg >= CONFIG.checkup.up ? 'up' : avg < CONFIG.checkup.down ? 'down' : 'keep';
  const to = shiftLevel(level, decided === 'up' ? 1 : decided === 'down' ? -1 : 0);
  const next: DomainLevel = {
    ...cur,
    measured: to,
    provisional: false,
    basis: { kind: 'checkup', count: batch.length },
    batch: [], // 처리한 묶음은 다시 쓰지 않는다.
    usedItemIds: used,
    history: [...cur.history, { at, kind: 'checkup', from: level, to, note: `평균 ${avg.toFixed(2)}` }],
  };
  return { state: { ...state, [d]: next }, decided, avg };
}

/* ---------- 오늘의 세 장: 난도 배분 ---------- */

/**
 * 최근 새 문제 20장 기준으로 부족한 구간을 우선한다.
 * 목표: 한 단계 아래 4 · 현재 10 · 한 단계 위 5 · 두 단계 위 1. 경계 밖의 몫은 가장 가까운 단계로 합친다.
 * 초반(기록 없음)에는 현재 난도부터 시작한다. 매일 세 장에 비율을 강제하지 않는다.
 */
export function targetDistribution(current: Cefr): Record<Cefr, number> {
  const out = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 } as Record<Cefr, number>;
  for (const [off, n] of Object.entries(CONFIG.distribution.target)) out[shiftLevel(current, Number(off))] += n;
  return out;
}

export function rankByDistribution<T extends { estLevel?: Cefr }>(cands: T[], recentLevels: Cefr[], current: Cefr): T[] {
  const target = targetDistribution(current);
  const have = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 } as Record<Cefr, number>;
  for (const l of recentLevels.slice(-CONFIG.distribution.window)) have[l]++;
  const total = Math.max(1, recentLevels.slice(-CONFIG.distribution.window).length);
  const cur = levelIndex(current);
  const need = (l: Cefr) => target[l] / CONFIG.distribution.window - have[l] / total;
  const score = (c: T) => {
    const l = c.estLevel ?? current; // 난도를 모르면 현재 단계로 본다.
    const dist = Math.abs(levelIndex(l) - cur);
    if (target[l] === 0) return -10 - dist; // 목표 밖: 쉬운 쪽을 우선
    const base = recentLevels.length < 3 ? -dist : need(l) * 10;
    return base - dist * 0.01 - (levelIndex(l) > cur ? 0.001 : 0);
  };
  return cands.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.c);
}
