import { cleanPantry } from './pantry';
import { cleanGifts } from './gifts';
import { migrateBlankSteps } from './blank';
import { migrateAcorns } from './acorns';
import { CONFIG } from './config';
import { emptyShop, mergeShop, type ShopState, cleanOutfits } from './shop';
import { mergeBook } from './book';
import { mergeCare } from './care';
import { mergeLexUser, readLexUser } from './lexUser';
import { mergeDetective, readDetective } from './detective';
import { emptyUsage, prune, type UsageState } from './usage';
import { localDate, type Clock, systemClock } from './dates';
import { emptyDomainLevel, emptyLevelState } from './level';
import { cardKind, type CardKind } from './cards';
import { dueCards, isSchedulable, learnedToday, newCards, recallCards } from './srs';
import { dayPlan, mixCards, type DayPlan } from './plan';
import { DOMAINS, type AppData, type Card, type Sentence, type SessionState, type Settings, type StorageChoice } from './types';
import { normalizeAnswer } from './text';

/** 저장소 어댑터. 리수 저장소든 메모리든 같은 모양으로 갈아 끼운다. */
export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export class MemoryKV implements KV {
  map = new Map<string, string>();
  /** 테스트용: 저장 공간 부족 재현 */
  failWrites = false;
  async get(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  async set(key: string, value: string) {
    if (this.failWrites) throw new Error('QuotaExceededError');
    this.map.set(key, value);
  }
  async remove(key: string) {
    this.map.delete(key);
  }
}

export const PREFIX = 'englisu:v1:';
export const WHERE_KEY = 'englisu:where';
/** AI 사용량·예산·진단 기록. 항상 이 기기에만 두고 백업에 넣지 않는다. */
export const USAGE_KEY = 'englisu:usage';
/** 저장 위치를 정하기 전의 첫 설정 진행(L23). 이 기기에만 둔다 */
export const SETUP_KEY = 'englisu:setup';
const SETUP_FIELDS = ['onboarded', 'levelSet', 'methodSet', 'triedSample', 'provider', 'aiMode', 'modelMode', 'saverAsked'] as const;
const PARTS = ['core', 'reviews', 'level', 'settings', 'cache'] as const;
export type Part = (typeof PARTS)[number];

export function defaultSettings(): Settings {
  return {
    dailyNew: CONFIG.daily.defaultNew,
    provider: 'off',
    modelMode: 'sub',
    providerLabel: '',
    maskNames: [],
    sideBySide: false,
    biMode: 'stack',
    theme: 'auto',
    onboarded: false,
    savedNoticeShown: false,
    defaultWork: '',
    aiLean: false,
    transTags: ['GigaTrans'],
  };
}

export function emptyData(): AppData {
  return {
    formatVersion: CONFIG.formatVersion,
    sentences: [],
    cards: [],
    reviews: [],
    level: emptyLevelState(),
    diagHistory: [],
    baselines: [],
    settings: defaultSettings(),
    cache: [],
    acorns: { total: 0, bonuses: [] },
    shop: emptyShop(),
  };
}

function pack(data: AppData, part: Part): string {
  switch (part) {
    case 'core':
      return JSON.stringify({ formatVersion: data.formatVersion, sentences: data.sentences, cards: data.cards, baselines: data.baselines, acorns: data.acorns, shop: data.shop, book: data.book, care: data.care, lexUser: data.lexUser, detective: data.detective });
    case 'reviews':
      return JSON.stringify(data.reviews);
    case 'level':
      return JSON.stringify({ level: data.level, diag: data.diag, diagHistory: data.diagHistory });
    case 'settings':
      return JSON.stringify({ settings: data.settings, session: data.session });
    case 'cache':
      return JSON.stringify(data.cache.slice(-200));
  }
}

function unpack(data: AppData, part: Part, raw: string | null): void {
  if (!raw) return;
  const v = JSON.parse(raw);
  switch (part) {
    case 'core':
      data.sentences = v.sentences || [];
      data.cards = v.cards || [];
      data.baselines = v.baselines || [];
      if (v.acorns && typeof v.acorns.total === 'number') data.acorns = { total: v.acorns.total, bonuses: Array.isArray(v.acorns.bonuses) ? v.acorns.bonuses : [], lastOn: v.acorns.lastOn, migrated: !!v.acorns.migrated, goalDays: Array.isArray(v.acorns.goalDays) ? v.acorns.goalDays.filter((x: unknown) => typeof x === 'string') : undefined };
      // 상점이 생기기 전의 자료에는 shop 이 없다 → 기본 상태로 시작한다(화면이 카탈로그에 맞춰 다듬는다).
      if (v.care && typeof v.care === 'object' && v.care.schemaVersion === 1) data.care = v.care;
      data.lexUser = readLexUser(v.lexUser);
      data.detective = readDetective(v.detective);
      if (v.book && typeof v.book === 'object' && v.book.got && v.book.n) data.book = { ...v.book, n: { shop: 0, rpOpens: 0, ...v.book.n, opens: v.book.n.opens || {} } };
      if (v.shop && typeof v.shop === 'object') data.shop = { ...emptyShop(), ...v.shop, equipped: { ...emptyShop().equipped, ...(v.shop.equipped || {}) } } as ShopState;
      if (data.shop.outfits) data.shop.outfits = cleanOutfits(data.shop.outfits);
      break;
    case 'reviews':
      data.reviews = Array.isArray(v) ? v : [];
      break;
    case 'level':
      data.level = normalizeLevel(v.level);
      data.diag = v.diag;
      data.diagHistory = v.diagHistory || [];
      break;
    case 'settings':
      data.settings = { ...defaultSettings(), ...(v.settings || {}) };
      data.session = v.session;
      break;
    case 'cache':
      data.cache = Array.isArray(v) ? v : [];
      break;
  }
}

function normalizeLevel(raw: any): AppData['level'] {
  const out = emptyLevelState();
  if (raw && typeof raw === 'object') for (const d of DOMAINS) if (raw[d]) out[d] = { ...emptyDomainLevel(), ...raw[d] };
  return out;
}

export interface StoreAdapters {
  /** 이 기기에만 남는 저장소 */
  device: KV;
  /** 세이브 파일과 함께 저장되어 기기 사이에 동기화될 수 있는 저장소 */
  save: KV;
}

/**
 * 앱 상태와 저장. 저장 범위를 사용자가 정하기 전에는 메모리에서만 임시로 동작한다.
 */
export class Store {
  data: AppData = emptyData();
  choice: StorageChoice = 'temp';
  /** 마지막 저장이 실패했는지. 실패해도 화면의 선택은 유지한다. */
  unsaved = false;
  /** 이번 실행에서 소급 지급한 진단 보상(홈 화면에서 한 번 알린다) */
  retroBonus = 0;
  /** AI 사용량(기기 전용). 기기 저장소를 못 쓰면 이번 실행 동안만 메모리에 둔다 */
  usage: UsageState = emptyUsage();
  usageSessionOnly = false;
  private temp = new MemoryKV();

  constructor(private adapters: StoreAdapters, readonly clock: Clock = systemClock) {}

  private kv(choice: StorageChoice = this.choice): KV {
    return choice === 'device' ? this.adapters.device : choice === 'save' ? this.adapters.save : this.temp;
  }

  today() {
    return localDate(this.clock());
  }
  now() {
    return this.clock().toISOString();
  }

  async init(): Promise<void> {
    let where: string | null = null;
    try {
      where = await this.adapters.device.get(WHERE_KEY);
    } catch {
      /* 기기 저장소를 못 읽으면 임시로 시작 */
    }
    if (where !== 'device' && where !== 'save') {
      // 다른 기기에서 세이브 저장을 골랐다면 동기화된 자료가 있다.
      try {
        if (await this.adapters.save.get(PREFIX + 'settings')) where = 'save';
      } catch {
        /* ignore */
      }
    }
    this.choice = where === 'device' || where === 'save' ? where : 'temp';
    this.data = emptyData();
    try {
      const raw = await this.adapters.device.get(USAGE_KEY);
      this.usage = raw ? { ...emptyUsage(), ...JSON.parse(raw) } : emptyUsage();
      this.usageSessionOnly = false;
      prune(this.usage, this.today(), this.now());
    } catch {
      this.usage = emptyUsage();
      this.usageSessionOnly = true;
    }
    if (this.choice !== 'temp') {
      for (const p of PARTS) {
        try {
          unpack(this.data, p, await this.kv().get(PREFIX + p));
        } catch {
          /* 손상된 조각은 건너뛴다 */
        }
      }
      // (L45) 예전 데이터의 빈칸 단계를 새 단계로 옮긴다(구동사 카드의 '전체' 단계가 뒤로 물러나지 않게). 한 번만.
      if (migrateBlankSteps(this.data)) await this.commit('core');
      // 도토리 기능 이전에 쌓인 학습·진단 기록을 한 번만 옮긴다.
      if (!this.data.acorns.migrated) {
        this.retroBonus = migrateAcorns(this.data, this.today());
        await this.commit('core');
      }
    } else {
      this.data.acorns.migrated = true;
      // L23: 저장 위치를 아직 정하지 않았어도 첫 설정의 진행(수준 · 찾기 방식 · 체험 표시)은 이 기기에 남겨 다음 접속에 잇는다.
      try {
        const raw = await this.adapters.device.get(SETUP_KEY);
        const v = raw ? JSON.parse(raw) : null;
        if (v && typeof v === 'object') {
          for (const k of SETUP_FIELDS) if (v.settings && k in v.settings) (this.data.settings as any)[k] = v.settings[k];
          if (v.level) this.data.level = normalizeLevel(v.level);
          if (v.diag) this.data.diag = v.diag;
        }
      } catch {
        /* 읽지 못하면 처음부터 */
      }
    }
  }

  /** 저장 위치를 정하기 전: 첫 설정의 진행만 이 기기에 적어 둔다(학습 자료 · 이름 · 문장은 넣지 않는다). 실패해도 임시로 계속한다 */
  private async keepSetup(): Promise<void> {
    try {
      const st = this.data.settings as any;
      const settings: Record<string, unknown> = {};
      for (const k of SETUP_FIELDS) if (st[k] !== undefined) settings[k] = st[k];
      await this.adapters.device.set(SETUP_KEY, JSON.stringify({ settings, level: this.data.level, diag: this.data.diag }));
    } catch {
      /* ignore */
    }
  }

  /** 바뀐 조각만 저장한다. 실패하면 false 를 돌려주고 메모리의 상태는 유지한다. */
  async commit(...parts: Part[]): Promise<boolean> {
    try {
      for (const p of parts.length ? parts : PARTS) await this.kv().set(PREFIX + p, pack(this.data, p));
      if (this.choice === 'temp' && (!parts.length || parts.includes('settings') || parts.includes('level'))) await this.keepSetup();
      this.unsaved = false;
      return true;
    } catch {
      this.unsaved = true;
      return false;
    }
  }

  /** 사용량 기록을 이 기기에만 저장한다. 실패하면 이번 실행 동안만 유지된다. */
  async commitUsage(): Promise<boolean> {
    prune(this.usage, this.today(), this.now());
    try {
      await this.adapters.device.set(USAGE_KEY, JSON.stringify(this.usage));
      this.usageSessionOnly = false;
      return true;
    } catch {
      this.usageSessionOnly = true;
      return false;
    }
  }

  /** 저장 위치를 정하고 지금까지의 임시 자료를 옮긴다. */
  async chooseStorage(choice: StorageChoice): Promise<boolean> {
    const prev = this.choice;
    this.choice = choice;
    try {
      for (const p of PARTS) await this.kv().set(PREFIX + p, pack(this.data, p));
      if (choice !== 'temp') await this.adapters.device.set(WHERE_KEY, choice);
      // 이제 고른 저장소가 설정을 맡는다: 임시로 적어 둔 첫 설정 기록은 지운다.
      if (choice !== 'temp') await this.adapters.device.remove(SETUP_KEY).catch(() => undefined);
      if (prev !== 'temp' && prev !== choice) for (const p of PARTS) await this.kv(prev).remove(PREFIX + p);
      this.unsaved = false;
      return true;
    } catch {
      this.choice = prev;
      this.unsaved = true;
      return false;
    }
  }

  /** 전체 삭제: 잉글리수가 만든 키만 지운다. 원본 채팅은 건드리지 않는다. */
  async wipe(): Promise<void> {
    for (const kv of [this.adapters.device, this.adapters.save, this.temp]) {
      for (const p of PARTS) {
        try {
          await kv.remove(PREFIX + p);
        } catch {
          /* ignore */
        }
      }
    }
    try {
      await this.adapters.device.remove(WHERE_KEY);
      await this.adapters.device.remove(USAGE_KEY);
      await this.adapters.device.remove(SETUP_KEY);
    } catch {
      /* ignore */
    }
    this.usage = emptyUsage();
    this.data = emptyData();
    this.data.acorns.migrated = true;
    this.choice = 'temp';
    this.unsaved = false;
  }

  sentenceMap(): Map<string, Sentence> {
    return new Map(this.data.sentences.map((s) => [s.id, s]));
  }
}

/* ---------- 문장·카드 조작 (순수 함수) ---------- */

/** 같은 작품의 같은 문장은 기존 문장으로 연결한다. */
export function findSameSentence(data: AppData, en: string, work: string): Sentence | undefined {
  const key = normalizeAnswer(en);
  if (!key) return undefined;
  return data.sentences.find((s) => s.work === work && normalizeAnswer(s.en) === key);
}

export interface DeleteImpact {
  cards: number;
  reviews: number;
  baselines: number;
}

export function deleteImpact(data: AppData, sentenceIds: string[]): DeleteImpact {
  const ids = new Set(sentenceIds);
  const cardIds = new Set(data.cards.filter((c) => ids.has(c.sentenceId)).map((c) => c.id));
  return {
    cards: cardIds.size,
    reviews: data.reviews.filter((r) => cardIds.has(r.cardId)).length,
    baselines: data.baselines.filter((b) => b.sentenceIds.some((id) => ids.has(id))).length,
  };
}

/** 문장을 지우면 연결된 카드·기록·통계 기준도 함께 지운다. */
export function deleteSentences(data: AppData, sentenceIds: string[]): void {
  const ids = new Set(sentenceIds);
  const cardIds = new Set(data.cards.filter((c) => ids.has(c.sentenceId)).map((c) => c.id));
  data.sentences = data.sentences.filter((s) => !ids.has(s.id));
  data.cards = data.cards.filter((c) => !cardIds.has(c.id));
  data.reviews = data.reviews.filter((r) => !cardIds.has(r.cardId));
  data.baselines = data.baselines.filter((b) => !b.sentenceIds.some((id) => ids.has(id)));
  if (data.session) data.session = pruneSession(data.session, cardIds);
}

export function deleteCard(data: AppData, cardId: string): void {
  data.cards = data.cards.filter((c) => c.id !== cardId);
  data.reviews = data.reviews.filter((r) => r.cardId !== cardId);
  if (data.session) data.session = pruneSession(data.session, new Set([cardId]));
}

function pruneSession(s: SessionState, gone: Set<string>): SessionState {
  const f = (a: string[]) => a.filter((id) => !gone.has(id));
  return { ...s, queue: f(s.queue), done: f(s.done), retry: f(s.retry), skipped: f(s.skipped) };
}

export type SentenceStatus = 'bookmark' | 'unconfirmed' | 'unanalyzed' | 'learning' | 'known';

export function sentenceStatus(s: Sentence, cards: Card[]): SentenceStatus {
  if (!s.en) return 'bookmark';
  // (L40) 번역 연결이 미확정이어도 학습 상태는 그대로 적는다(번역 확인은 원하는 사람만 한다).
  const mine = cards.filter((c) => c.sentenceId === s.id);
  if (!mine.length) return 'unanalyzed';
  return mine.every((c) => c.known) ? 'known' : 'learning';
}

/* ---------- 오늘의 학습 ---------- */

export interface TodayCounts {
  due: number;
  fresh: number;
  unanalyzed: number;
  learnedToday: number;
  goal: number;
  extra: number;
  /** 하루 계획(총량 · 새 표현 몫 · 복습 몫) */
  plan: DayPlan;
}

export function todayCounts(data: AppData, today: string): TodayCounts {
  const map = new Map(data.sentences.map((s) => [s.id, s]));
  const learned = learnedToday(data.reviews, today);
  return {
    due: dueCards(data.cards, map, today).length,
    fresh: newCards(data.cards, map).length,
    unanalyzed: data.sentences.filter((s) => sentenceStatus(s, data.cards) === 'unanalyzed').length,
    learnedToday: learned,
    goal: data.settings.dailyNew,
    extra: Math.max(0, learned - data.settings.dailyNew),
    plan: dayPlan(data, today),
  };
}

/**
 * 학습 묶음을 만든다. 하루 계획에서 남은 만큼만 담는다: 가장 오래 밀린 복습과 새 표현을 섞어서.
 * 유형을 골라도, 같은 날 다시 들어와도 한도는 오늘 마친 장수를 뺀 그대로다.
 * extra 는 계획을 넘겨 새 표현을 더, moreReview 는 밀린 복습을 더 담는다(둘 다 직접 고를 때만).
 */
export function startSession(data: AppData, today: string, opt: { kind?: CardKind; extra?: number; moreReview?: number; only?: string[]; as?: SessionState['kind']; recall?: boolean } = {}): SessionState {
  const map = new Map(data.sentences.map((s) => [s.id, s]));
  // (L39) 배운 표현 떠올리기: 목표까지 남은 장수만큼만, 기한이 안 된 배운 카드로 짠다(새 카드를 만들지 않는다).
  if (opt.recall) return { date: today, queue: recallPicks(data, today).map((c) => c.id), done: [], retry: [], skipped: [], kind: 'review', recall: true };
  const match = (c: Card) => !opt.kind || cardKind(c) === opt.kind;
  if (opt.only) {
    return { date: today, queue: opt.only.slice(), done: [], retry: [], skipped: [], kind: opt.as || 'new' };
  }
  const plan = dayPlan(data, today);
  const more = !!(opt.extra || opt.moreReview);
  // (L27) 계획이 정한 남은 장수만큼만 담는다(목표까지 남은 장수 안에서).
  const due = dueCards(data.cards, map, today).filter(match).slice(0, plan.reviewLeft + (opt.moreReview || 0));
  const fresh = newCards(data.cards, map).filter(match).slice(0, plan.freshLeft + (opt.extra || 0));
  return {
    date: today,
    queue: mixCards(due, fresh).map((c) => c.id),
    done: [],
    retry: [],
    skipped: [],
    kind: due.length && fresh.length ? 'mixed' : due.length ? 'review' : 'new',
    plan: more ? undefined : true,
    extra: more ? (opt.moreReview ? 'review' : 'new') : undefined,
  };
}

/** (L39) 오늘 떠올려 볼 배운 카드: 목표까지 남은 장수 안에서. 평소 묶음(기한이 된 복습 · 새 카드)이 남아 있으면 그것이 먼저라 비운다 */
export function recallPicks(data: AppData, today: string): Card[] {
  const plan = dayPlan(data, today);
  if (plan.left > 0 || plan.goalLeft <= 0) return [];
  const map = new Map(data.sentences.map((s) => [s.id, s]));
  const done = new Set(data.reviews.filter((r) => r.date === today && r.first !== 'skipped').map((r) => r.cardId));
  return recallCards(data.cards, map, today, done).slice(0, plan.goalLeft);
}

/**
 * (L40-1) 풀던 묶음에 방금 담은 새 카드를 한 번 합친다. 지금 문항 · 채점 · 힌트 · 추가 연습과 복습 순서는 건드리지 않는다:
 * 새 카드는 아직 풀지 않은 정규 카드 뒤, 추가 연습(다시 나오는 카드) 앞에 넣는다.
 * 넣는 수는 '목표까지 남은 장수 − 이미 기다리는 정규 카드'까지다. 넘치는 것은 서재에 두고 그 수를 돌려준다.
 */
export function mergeIntoSession(data: AppData, today: string, ids: string[]): { added: number; kept: number } {
  const s = data.session;
  if (!s || s.date !== today) return { added: 0, kept: 0 };
  const map = new Map(data.sentences.map((x) => [x.id, x]));
  const have = new Set([...s.queue, ...s.done, ...s.skipped]);
  const fresh = ids.filter((id, i) => ids.indexOf(id) === i && !have.has(id)).filter((id) => { const c = data.cards.find((x) => x.id === id); return !!c && c.srs.stage < 0 && isSchedulable(c, map.get(c.sentenceId)); });
  const waiting = s.queue.filter((id) => !s.retry.includes(id)).length;
  const room = Math.max(0, dayPlan(data, today).goalLeft - waiting);
  const add = fresh.slice(0, room);
  if (add.length) {
    const at = s.queue.findIndex((id) => s.retry.includes(id));
    s.queue.splice(at < 0 ? s.queue.length : at, 0, ...add);
    if (s.kind === 'review') s.kind = 'mixed';
  }
  return { added: add.length, kept: fresh.length - add.length };
}

/** 이어 풀 수 있는 묶음이 남아 있는지(날짜가 바뀌면 버린다) */
export function resumableSession(data: AppData, today: string): SessionState | undefined {
  const s = data.session;
  if (!s || s.date !== today || s.queue.length === 0) return undefined;
  const ids = new Set(data.cards.map((c) => c.id));
  const queue = s.queue.filter((id) => ids.has(id));
  return queue.length ? { ...s, queue } : undefined;
}

/* ---------- 백업 ---------- */

export interface BackupFile {
  app: 'englisu';
  formatVersion: number;
  exportedAt: string;
  data: Pick<AppData, 'sentences' | 'cards' | 'reviews' | 'baselines'> & Partial<Pick<AppData, 'level' | 'diagHistory' | 'settings' | 'acorns' | 'shop' | 'book' | 'care' | 'lexUser' | 'detective'>>;
}

/** 백업에는 선택한 원문이 들어간다. 인증 정보와 분석 캐시, 진행 중인 묶음은 넣지 않는다. */
export function exportBackup(data: AppData, at: string): string {
  const { providerLabel: _label, ...settings } = data.settings;
  const file: BackupFile = {
    app: 'englisu',
    formatVersion: CONFIG.formatVersion,
    exportedAt: at,
    data: {
      sentences: data.sentences,
      cards: data.cards,
      reviews: data.reviews,
      baselines: data.baselines,
      level: data.level,
      diagHistory: data.diagHistory,
      settings: { ...settings, providerLabel: '' },
      acorns: data.acorns,
      shop: data.shop,
      book: data.book,
      care: data.care,
      lexUser: data.lexUser,
      detective: data.detective,
    },
  };
  return JSON.stringify(file, null, 1);
}

export interface BackupInspection {
  ok: boolean;
  error?: string;
  formatVersion?: number;
  counts?: { sentences: number; cards: number; reviews: number };
  duplicates?: { sentences: number; cards: number };
  hasLevel?: boolean;
  file?: BackupFile;
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function validSentence(s: any): boolean {
  return s && isStr(s.id) && isStr(s.en) && isStr(s.work) && isStr(s.savedAt);
}
function validCard(c: any, sentences: Map<string, any>): boolean {
  if (!c || !isStr(c.id) || !isStr(c.sentenceId) || !isNum(c.start) || !isNum(c.end) || !isStr(c.answer) || !isStr(c.meaningKo)) return false;
  const s = sentences.get(c.sentenceId);
  // 정답이 원문 범위와 맞지 않는 카드는 받아들이지 않는다.
  return !!s && s.en.slice(c.start, c.end) === c.answer && !!c.srs && isNum(c.srs.stage);
}

/** 복원 전에 형식과 버전을 검사하고 중복 건수를 센다. 기존 자료는 건드리지 않는다. */
export function inspectBackup(text: string, current: AppData): BackupInspection {
  let file: any;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, error: '파일을 읽을 수 없어요. JSON 형식이 아니에요.' };
  }
  if (!file || file.app !== 'englisu' || !file.data || typeof file.data !== 'object') return { ok: false, error: '잉글리수 백업 파일이 아니에요.' };
  const version = isNum(file.formatVersion) ? file.formatVersion : 0;
  if (version > CONFIG.formatVersion) return { ok: false, error: `더 새로운 버전(${version})의 백업이에요. 플러그인을 업데이트한 뒤 복원해 주세요.` };
  const d = file.data;
  if (!Array.isArray(d.sentences) || !Array.isArray(d.cards)) return { ok: false, error: '백업이 손상됐어요. 문장·카드 목록이 없어요.' };
  if (!d.sentences.every(validSentence)) return { ok: false, error: '백업이 손상됐어요. 문장 자료의 형식이 맞지 않아요.' };
  const smap = new Map<string, any>(d.sentences.map((s: any) => [s.id, s]));
  if (!d.cards.every((c: any) => validCard(c, smap))) return { ok: false, error: '백업이 손상됐어요. 원문과 맞지 않는 카드가 있어요.' };
  if (d.reviews !== undefined && !Array.isArray(d.reviews)) return { ok: false, error: '백업이 손상됐어요. 복습 기록의 형식이 맞지 않아요.' };
  // 이전 형식에는 진단·통계가 없을 수 있다. 없는 값은 만들지 않는다.
  const clean: BackupFile = {
    app: 'englisu',
    formatVersion: version,
    exportedAt: isStr(file.exportedAt) ? file.exportedAt : '',
    data: {
      sentences: d.sentences.map((s: any) => ({ link: s.ko ? 'confirmed' : 'none', ...s })),
      cards: d.cards.map((c: any) => ({ active: true, known: false, source: 'manual', createdAt: '', ...c })),
      reviews: d.reviews || [],
      baselines: Array.isArray(d.baselines) ? d.baselines : [],
      level: d.level ? normalizeLevel(d.level) : undefined,
      diagHistory: Array.isArray(d.diagHistory) ? d.diagHistory : undefined,
      settings: d.settings,
      acorns: d.acorns && isNum(d.acorns.total) && d.acorns.total >= 0 ? { total: Math.floor(d.acorns.total), bonuses: Array.isArray(d.acorns.bonuses) ? d.acorns.bonuses.filter(isStr) : [], lastOn: isStr(d.acorns.lastOn) ? d.acorns.lastOn : undefined, migrated: true, goalDays: Array.isArray(d.acorns.goalDays) ? d.acorns.goalDays.filter(isStr) : undefined } : undefined,
      shop: d.shop && typeof d.shop === 'object' && Array.isArray(d.shop.owned) ? { owned: d.shop.owned.filter(isStr), equipped: d.shop.equipped && typeof d.shop.equipped === 'object' ? d.shop.equipped : emptyShop().equipped, purchases: Array.isArray(d.shop.purchases) ? d.shop.purchases : [], outfits: cleanOutfits(d.shop.outfits), outfit: isStr(d.shop.outfit) ? d.shop.outfit : undefined } : undefined,
      book: d.book && typeof d.book === 'object' && d.book.got && typeof d.book.got === 'object' && d.book.n && typeof d.book.n === 'object' ? { got: d.book.got, n: { shop: 0, rpOpens: 0, ...d.book.n, opens: d.book.n.opens || {} }, title: isStr(d.book.title) ? d.book.title : undefined, pin: isStr(d.book.pin) ? d.book.pin : undefined } : undefined,
      care: d.care && typeof d.care === 'object' && d.care.schemaVersion === 1 && isNum(d.care.lastFedAt) && isNum(d.care.lastBathAt) && isNum(d.care.lastInteractionAt) ? { schemaVersion: 1, lastFedAt: d.care.lastFedAt, lastBathAt: d.care.lastBathAt, lastInteractionAt: d.care.lastInteractionAt, greetedForInteractionAt: isNum(d.care.greetedForInteractionAt) ? d.care.greetedForInteractionAt : undefined, manualSleep: d.care.manualSleep === true || d.care.asleep === true || undefined, pendingGift: d.care.pendingGift === true || undefined, changedAt: isNum(d.care.changedAt) ? d.care.changedAt : undefined, m: d.care.m && typeof d.care.m === 'object' ? d.care.m : undefined, bond: d.care.bond && isNum(d.care.bond.pts) ? { pts: d.care.bond.pts, ...(isStr(d.care.bond.day) ? { day: d.care.bond.day, n: d.care.bond.n && typeof d.care.bond.n === 'object' ? d.care.bond.n : {} } : {}) } : undefined, met: d.care.met === true || undefined, actedAt: isNum(d.care.actedAt) ? d.care.actedAt : undefined, pantry: cleanPantry(d.care.pantry), gifts: cleanGifts(d.care.gifts) } : undefined,
      lexUser: readLexUser(d.lexUser),
      detective: readDetective(d.detective),
    },
  };
  const curIds = new Set(current.sentences.map((s) => s.id));
  const curCardIds = new Set(current.cards.map((c) => c.id));
  const dupS = clean.data.sentences.filter((s) => curIds.has(s.id) || findSameSentence(current, s.en, s.work)).length;
  const dupC = clean.data.cards.filter((c) => curCardIds.has(c.id)).length;
  return {
    ok: true,
    formatVersion: version,
    counts: { sentences: clean.data.sentences.length, cards: clean.data.cards.length, reviews: clean.data.reviews.length },
    duplicates: { sentences: dupS, cards: dupC },
    hasLevel: !!clean.data.level,
    file: clean,
  };
}

/** 검사를 통과한 백업을 합친다. 겹치는 문장 · 카드의 내용은 지금 기기의 것을 남기고, 복습 기록은 빠진 것만 더하며, 일정은 더 최근에 채점한 쪽을 남긴다. */
export function mergeBackup(current: AppData, file: BackupFile): { sentences: number; cards: number; reviews: number; reviewsSkipped: number; schedules: number; maskNames: number } {
  const remap = new Map<string, string>();
  const curIds = new Set(current.sentences.map((s) => s.id));
  let ns = 0;
  for (const s of file.data.sentences) {
    const same = curIds.has(s.id) ? current.sentences.find((x) => x.id === s.id) : findSameSentence(current, s.en, s.work);
    if (same) {
      remap.set(s.id, same.id);
      continue;
    }
    current.sentences.push(s);
    curIds.add(s.id);
    ns++;
  }
  const cardIds = new Set(current.cards.map((c) => c.id));
  // 백업의 카드 ID → 지금 기기의 카드 ID(새로 더한 카드는 제 ID, 겹치는 카드는 지금 기기의 카드)
  const cardMap = new Map<string, string>();
  let nc = 0;
  let schedules = 0;
  /** 그 카드를 마지막으로 채점한 날(없으면 처음 배운 날). 어느 쪽 일정이 더 최근인지 가릴 때 쓴다 */
  const gradedOn = (c: Card) => c.srs?.lastGradedOn || c.srs?.learnedOn || '';
  for (const c of file.data.cards) {
    const sid = remap.get(c.sentenceId) || c.sentenceId;
    const same = cardIds.has(c.id) ? current.cards.find((x) => x.id === c.id) : current.cards.find((x) => x.sentenceId === sid && x.start === c.start && x.end === c.end);
    if (same) {
      cardMap.set(c.id, same.id);
      // (1.81.2) 겹치는 카드: 카드의 내용(뜻 · 힌트 등)은 지금 기기의 것을 남기고, 복습 일정은 더 최근에 채점한 쪽의 것을 남긴다.
      // 같은 날이면 지금 기기의 일정을 둔다. 예전에는 겹치는 카드의 백업 쪽 일정과 기록을 통째로 버렸다.
      if (c.srs && gradedOn(c) > gradedOn(same)) {
        same.srs = { ...c.srs };
        if (c.blankLevel !== undefined) same.blankLevel = c.blankLevel;
        schedules++;
      }
      continue;
    }
    current.cards.push({ ...c, sentenceId: sid });
    cardIds.add(c.id);
    cardMap.set(c.id, c.id);
    nc++;
  }
  // 복습 기록: 카드와 시각이 같은 기록은 한 번만 둔다(같은 파일을 다시 복원해도 늘지 않는다). 겹치는 카드의 기록도 빠진 것만 더한다.
  const seenLog = new Set(current.reviews.map((r) => r.cardId + '|' + r.at));
  let nr = 0;
  let skipped = 0;
  for (const r of file.data.reviews) {
    const id = cardMap.get(r.cardId);
    if (!id) {
      skipped++;
      continue;
    }
    const key = id + '|' + r.at;
    if (seenLog.has(key)) {
      skipped++;
      continue;
    }
    seenLog.add(key);
    current.reviews.push(id === r.cardId ? r : { ...r, cardId: id });
    nr++;
  }
  if (nr) current.reviews.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  const baseIds = new Set(current.baselines.map((b) => b.id));
  for (const b of file.data.baselines) if (!baseIds.has(b.id) && b.sentenceIds.every((id) => curIds.has(remap.get(id) || id))) current.baselines.push(b);
  // 진단 결과는 지금 기기에 측정값이 없을 때만 가져온다.
  if (file.data.level) {
    for (const d of DOMAINS) if (!current.level[d].measured && !current.level[d].manual && file.data.level[d]) current.level[d] = file.data.level[d];
  }
  if (file.data.diagHistory && !current.diagHistory.length) current.diagHistory = file.data.diagHistory;
  // 도토리: 같은 자료를 두 번 복원해도 늘지 않도록 큰 쪽을 남기고, 한 번만 주는 보상 기록은 합친다.
  if (file.data.acorns) {
    current.acorns.total = Math.max(current.acorns.total, file.data.acorns.total);
    current.acorns.bonuses = [...new Set([...current.acorns.bonuses, ...file.data.acorns.bonuses])];
    // 도장은 합집합(어느 쪽에서 찍은 도장도 사라지지 않는다).
    if (file.data.acorns.goalDays || current.acorns.goalDays) current.acorns.goalDays = [...new Set([...(current.acorns.goalDays || []), ...(file.data.acorns.goalDays || [])])].sort();
  } else {
    // 도토리가 없는 이전 형식: 가져온 학습 기록만큼 소급한다.
    current.acorns.migrated = false;
    migrateAcorns(current, '');
  }
  // (L45) 가져온 예전 카드의 빈칸 단계도 새 단계로 옮긴다.
  migrateBlankSteps(current);
  mergeShop(current.shop, file.data.shop);
  mergeBook(current, file.data.book);
  mergeLexUser(current, file.data.lexUser);
  mergeDetective(current, file.data.detective);
  mergeCare(current, file.data.care, Number.MAX_SAFE_INTEGER); // 미래 시각 보정은 쓸 때 앱의 시계로 한다
  // 호칭과 친구 이름: 지금 기기에 비어 있을 때만 백업의 것으로 채운다(지금 기기에서 정한 이름은 바꾸지 않는다). 다른 설정은 건드리지 않는다.
  const fs = file.data.settings as Partial<AppData['settings']> | undefined;
  let masks = 0;
  if (fs) {
    if (!current.settings.nickname?.trim() && typeof fs.nickname === 'string' && fs.nickname.trim()) current.settings.nickname = fs.nickname.trim().slice(0, 20);
    if (fs.friendNames && typeof fs.friendNames === 'object') {
      const mine: Record<string, string> = { ...(current.settings.friendNames || {}) };
      for (const [k, v] of Object.entries(fs.friendNames)) if (!mine[k]?.trim() && typeof v === 'string' && v.trim()) mine[k] = v.trim().slice(0, 20);
      if (Object.keys(mine).length) current.settings.friendNames = mine;
    }
    // (1.81.2) 가릴 이름: 지금 기기의 목록은 그대로 두고, 백업에만 있는 이름을 뒤에 더한다(대소문자만 다른 것은 하나로 본다).
    if (Array.isArray(fs.maskNames)) {
      const mine = current.settings.maskNames || [];
      const have = new Set(mine.map((x) => x.toLowerCase()));
      for (const raw of fs.maskNames) {
        const name = typeof raw === 'string' ? raw.trim().slice(0, 40) : '';
        if (!name || have.has(name.toLowerCase()) || mine.length + masks >= 50) continue;
        have.add(name.toLowerCase());
        current.settings.maskNames = [...(current.settings.maskNames || []), name];
        masks++;
      }
    }
  }
  return { sentences: ns, cards: nc, reviews: nr, reviewsSkipped: skipped, schedules, maskNames: masks };
}

/** 복원 미리보기에 적을 것: 실제로 합쳤을 때 달라지는 수(사본에 합쳐 보고 센다. 지금 자료는 건드리지 않는다) */
export interface RestorePreview {
  /** 지금 기기에 카드 · 풀이 기록이 없으면 새 기기로 옮기는 것, 있으면 지금 자료에 합치는 것 */
  mode: 'move' | 'merge';
  sentences: number;
  cards: number;
  cardsSame: number;
  reviews: number;
  reviewsSkipped: number;
  /** 겹치는 카드 가운데 백업 쪽이 더 최근에 채점돼 백업의 일정으로 바뀌는 수 */
  schedules: number;
  acorns: [number, number];
  outfits: [number, number];
  friends: [number, number];
  snacks: [number, number];
  memories: [number, number];
  bond: [number, number];
  maskNames: number;
}
export function previewRestore(current: AppData, file: BackupFile): RestorePreview {
  const copy = JSON.parse(JSON.stringify(current)) as AppData;
  const r = mergeBackup(copy, JSON.parse(JSON.stringify(file)) as BackupFile);
  const snacks = (d: AppData) => Object.values(d.care?.pantry?.stock || {}).reduce((a: number, b) => a + (typeof b === 'number' ? b : 0), 0);
  const mem = (d: AppData) => (d.care?.gifts?.memories || []).length;
  const friends = (d: AppData) => d.shop.owned.filter((x) => x.startsWith('friend.')).length;
  return {
    mode: current.cards.length || current.reviews.length ? 'merge' : 'move',
    sentences: r.sentences,
    cards: r.cards,
    cardsSame: file.data.cards.length - r.cards,
    reviews: r.reviews,
    reviewsSkipped: r.reviewsSkipped,
    schedules: r.schedules,
    acorns: [current.acorns.total, copy.acorns.total],
    outfits: [(current.shop.outfits || []).length, (copy.shop.outfits || []).length],
    friends: [friends(current), friends(copy)],
    snacks: [snacks(current), snacks(copy)],
    memories: [mem(current), mem(copy)],
    bond: [current.care?.bond?.pts || 0, copy.care?.bond?.pts || 0],
    maskNames: r.maskNames,
  };
}
