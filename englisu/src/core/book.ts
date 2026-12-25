/**
 * 덕질 수첩(v0.5): 업적의 조건·진행도·해금.
 * - 조건은 이 파일의 표(ACHIEVEMENTS)에 있고, 판정은 저장된 학습 기록과 플러그인 안의 명시적인 사건만으로 한다.
 *   (완료, 저장, 구매 확정, 상점 진입, 원문 펼치기, 잉수 탭) 추가 AI 요청·서버·별도 추적 로그는 없다.
 * - 캐릭터 이름·대사·작품 이름은 쓰지 않는다. 출처는 문장에 남긴 불투명한 값으로만 구분한다.
 * - 자료가 부족해 판정할 수 없는 업적은 available=false 로 두어 수첩의 분모에서 뺀다.
 */
import { CONFIG } from './config';
import { addDays } from './dates';
import { grant, isRpSentence, winterYears, WINTER, type Unlock } from './rewards';
import { owns, type ShopCatalog } from './shop';
import { vocabCounts } from './stats';
import type { AppData, LocalDate, ReviewLog } from './types';

export type BookTab = 'rp' | 'study' | 'home' | 'secret' | 'season';
export const TAB_LABEL: Record<BookTab, string> = { rp: 'RP에 진심', study: '공부하는 다람쥐', home: '잉수와의 동거생활', secret: '비밀', season: '시즌' };

export interface BookState {
  /** 업적 ID → 해금한 날 */
  got: Record<string, LocalDate>;
  /** 업데이트 이후부터 세는 집계(과거 기록을 지어내지 않는다) */
  n: {
    /** 다른 화면에서 상점으로 들어온 횟수 */
    shop: number;
    shopDay?: { d: LocalDate; n: number };
    /** 하루 첫 카드 완료 전에 확정한 서로 다른 꾸미기 조합 */
    looks?: { d: LocalDate; set: string[] };
    /** 저장 문장별 펼침: 횟수와 마지막 날 */
    opens: Record<string, { n: number; d: LocalDate }>;
    /** RP 영문을 펼친 횟수(같은 문장은 하루 한 번) */
    rpOpens: number;
    /** 02:00~04:59 에 학습을 완료한 적이 있는지 */
    night?: boolean;
    /** 7일 이상 쉬고 돌아온 적이 있는지 */
    comeback?: boolean;
    /** 같은 화면에서 잉수를 20번 누른 적이 있는지 */
    poke?: boolean;
    /** 첫 카드 완료 전에 상점에 들른 적이 있는지 */
    shopFirst?: boolean;
    /** 상점 방문이 그날 완료 장수보다 많아진 적이 있는지 */
    sidetrack?: boolean;
  };
  /** 대표 칭호(업적 ID) */
  title?: string;
  /** 홈에 고정한 업적 */
  pin?: string;
}

export const emptyBook = (): BookState => ({ got: {}, n: { shop: 0, opens: {}, rpOpens: 0 } });

export interface Achievement {
  id: string;
  tab: BookTab;
  name: string;
  how: string;
  goal: number;
  hidden?: boolean;
  /** 해금 보상(도토리). 표의 보상과 같은 조건의 업적은 한 건으로 처리한다 */
  acorns?: number;
}

const R = CONFIG.rewards;
export const ACHIEVEMENTS: Achievement[] = [
  { id: 'R01', tab: 'rp', name: '덕질도 공부다', how: 'RP 카드를 처음 완료해요.', goal: 1 },
  { id: 'R02', tab: 'rp', name: '원문으로 만나고 싶어서', how: '저장한 RP 영문을 직접 30번 펼쳐요. 같은 문장은 하루 한 번만 세요.', goal: 30 },
  { id: 'R03', tab: 'rp', name: '이 대사는 못 참지', how: '서로 다른 RP 문장 10개를 직접 담아요.', goal: 10 },
  { id: 'R04', tab: 'rp', name: '한 사람만 바라봅니다', how: '한 캐릭터의 대사와 장면으로 문장 100개를 공부해요.', goal: 100 },
  { id: 'R05', tab: 'rp', name: '문어발의 품격', how: '서로 다른 캐릭터 다섯의 문장을 하나씩 공부해요.', goal: 5 },
  { id: 'R06', tab: 'rp', name: '세계관 수집가', how: '서로 다른 채팅 열 곳의 문장을 하나씩 공부해요.', goal: 10 },
  { id: 'R07', tab: 'rp', name: '번역기가 필요 없는 그날까지', how: 'RP 카드를 도움 없이 첫 제출에 100장 맞혀요.', goal: 100 },
  { id: 'R08', tab: 'rp', name: '영어로 사랑을 배웠어요', how: '감정 표현 30개를 공부해요.', goal: 30 },
  { id: 'R09', tab: 'rp', name: '이게 다 너 때문이야', how: 'RP 카드를 500장 완료해요.', goal: 500 },
  { id: 'R10', tab: 'rp', name: 'RP에 진심인 사람', how: 'RP 카드를 1,000장 완료해요.', goal: 1000 },

  { id: 'L01', tab: 'study', name: '일단 시작은 했습니다', how: '첫 카드를 완료해요.', goal: 1 },
  { id: 'L02', tab: 'study', name: '작심삼일 돌파', how: '4일 연속으로 학습해요.', goal: 4 },
  { id: 'L03', tab: 'study', name: '제법 성실한데?', how: '7일 연속으로 학습해요.', goal: 7, acorns: R.streak7 },
  { id: 'L04', tab: 'study', name: '이제 습관이야', how: '30일 연속으로 학습해요.', goal: 30, acorns: R.streak30 },
  { id: 'L05', tab: 'study', name: '독기 가득', how: '100일 연속으로 학습해요.', goal: 100 },
  { id: 'L06', tab: 'study', name: '복수는 나의 것', how: '예전에 틀린 카드 30장을 다른 날 도움 없이 첫 제출에 맞혀요.', goal: 30 },
  { id: 'L07', tab: 'study', name: '오답과의 이별', how: '복습 카드 20장을 연달아 도움 없이 첫 제출에 맞혀요.', goal: 20 },
  { id: 'L08', tab: 'study', name: '찍은 거 아니죠?', how: '직접 입력 10장을 연달아 도움 없이 첫 제출에 맞혀요.', goal: 10 },
  { id: 'L09', tab: 'study', name: '인간 사전', how: '‘익숙함’ 판정 어휘 1,000개를 모아요.', goal: 1000 },
  { id: 'T01', tab: 'study', name: '도토리 탐정', how: '잉수 탐정단에서 사건 하나를 해결해요.', goal: 1 },

  { id: 'D01', tab: 'home', name: '내 집 마련', how: '서재를 처음으로 영구 구매해요.', goal: 1 },
  { id: 'D02', tab: 'home', name: '소확행', how: '소품을 처음 사요.', goal: 1 },
  { id: 'D03', tab: 'home', name: '오늘부터 가족', how: '꼬마 친구를 처음 불러요.', goal: 1 },
  { id: 'D04', tab: 'home', name: '북적북적', how: '꼬마 친구 넷을 맞이해요.', goal: 4 },
  { id: 'D05', tab: 'home', name: '도토리 플렉스', how: '도토리를 모두 합쳐 500알 써요.', goal: 500 },
  { id: 'D06', tab: 'home', name: '다람쥐 재벌', how: '도토리 1,000알을 한 번에 가지고 있어요.', goal: 1000 },
  { id: 'D07', tab: 'home', name: '사계절을 함께', how: '계절 서재 네 곳을 영구 소장해요.', goal: 4 },
  { id: 'D08', tab: 'home', name: '집 꾸미러 왔습니다', how: '서로 다른 소품 10종을 가져요.', goal: 10 },

  { id: 'H01', tab: 'secret', name: '영어 공부하러 왔는데요?', how: '첫 카드를 풀기도 전에 상점부터 들렀어요.', goal: 1, hidden: true },
  { id: 'H02', tab: 'secret', name: '공부 빼고 다 잘해', how: '그날 첫 카드를 풀기 전에 꾸미기 조합을 다섯 번 바꿨어요.', goal: 5, hidden: true },
  { id: 'H03', tab: 'secret', name: '너도 안 자니?', how: '새벽 2시에서 5시 사이에 학습을 마쳤어요.', goal: 1, hidden: true },
  { id: 'H04', tab: 'secret', name: '잉수야 미안해', how: '7일 넘게 쉬었다가 다시 돌아왔어요.', goal: 1, hidden: true },
  { id: 'H05', tab: 'secret', name: '무슨 뜻인지 알고 싶었어', how: '같은 문장을 다섯 번 펼쳐 봤어요.', goal: 5, hidden: true },
  { id: 'H06', tab: 'secret', name: '잉수 괴롭히지 마세요', how: '잉수를 스무 번 콕콕 눌렀어요.', goal: 1, hidden: true },
  { id: 'H07', tab: 'secret', name: '제작자의 의도', how: '공부한 날, 푼 카드보다 상점에 더 많이 들렀어요.', goal: 1, hidden: true },
  { id: 'H08', tab: 'secret', name: '본말전도', how: '카드 열 장을 풀기도 전에 상점에 서른 번 들렀어요.', goal: 30, hidden: true },
];
const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));
export const achievement = (id: string): Achievement | undefined => BY_ID.get(id);

export interface Progress {
  a: Achievement;
  n: number;
  done: boolean;
  got?: LocalDate;
  /** 지금 판정할 수 있는 업적인지(자료가 없으면 수첩의 분모에서 뺀다) */
  available: boolean;
}

/** 연속 학습의 가장 긴 기록 */
function longestStreak(dates: string[]): number {
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of dates) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }
  return best;
}
const clean = (r: ReviewLog) => r.first === 'correct' && !r.hint;
const longestRun = (logs: ReviewLog[]) => {
  let best = 0;
  let run = 0;
  for (const r of logs) {
    run = clean(r) ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
};

/** 모든 업적의 진행도를 저장된 기록에서 계산한다. 아무것도 바꾸지 않는다. */
export function evaluate(data: AppData, catalog: ShopCatalog | null): Progress[] {
  const book = data.book || emptyBook();
  const sById = new Map(data.sentences.map((s) => [s.id, s]));
  const cById = new Map(data.cards.map((c) => [c.id, c]));
  const logs = data.reviews.filter((r) => r.first !== 'skipped');
  const sentenceOf = (r: ReviewLog) => sById.get(cById.get(r.cardId)?.sentenceId || '');
  const rpLogs = logs.filter((r) => isRpSentence(sentenceOf(r)));
  // 문장 수는 저장 문장 ID 로 중복을 없앤다(같은 문장의 카드가 여러 장이어도 한 문장).
  const byChar = new Map<string, Set<string>>();
  const chars = new Set<string>();
  const chats = new Set<string>();
  let sourced = false;
  for (const r of rpLogs) {
    const s = sentenceOf(r)!;
    if (s.src !== 'chat') continue; // 출처가 기록된 문장만. 표시명이나 본문으로 인물을 짐작하지 않는다
    if (s.srcChar) {
      sourced = true;
      chars.add(s.srcChar);
      (byChar.get(s.srcChar) || byChar.set(s.srcChar, new Set()).get(s.srcChar)!).add(s.id);
    }
    if (s.srcChat) chats.add(s.srcChat);
  }
  const hasSourced = sourced || data.sentences.some((s) => s.src === 'chat' && s.srcChar);
  const dates = [...new Set(logs.map((r) => r.date))].sort();
  // L06: 틀린 적이 있는 카드를 그 뒤 다른 날 깨끗하게 맞힘
  const wrongOn = new Map<string, string>();
  const avenged = new Set<string>();
  for (const r of logs) {
    if (r.first === 'wrong' || r.first === 'revealed') {
      if (!wrongOn.has(r.cardId)) wrongOn.set(r.cardId, r.date);
    } else if (clean(r) && wrongOn.has(r.cardId) && wrongOn.get(r.cardId)! < r.date) avenged.add(r.cardId);
  }
  const items = catalog?.items || [];
  const ownedOf = (kind: string) => items.filter((i) => i.category === kind && i.asset && owns(data.shop, i));
  const bought = new Set(data.shop.purchases.flatMap((p) => p.items));
  const props = items.filter((i) => i.category === 'prop' && i.asset && i.enabled);
  const seasonal = new Set<string>(CONFIG.seasons.map((s) => s.item));
  const maxOpen = Math.max(0, ...Object.values(book.n.opens).map((o) => o.n));

  const value: Record<string, number> = {
    T01: data.detective && Object.keys(data.detective.solved || {}).length ? 1 : 0,
    R01: rpLogs.length ? 1 : 0,
    R02: book.n.rpOpens,
    R03: data.sentences.filter((s) => s.en && isRpSentence(s)).length,
    R04: Math.max(0, ...[...byChar.values()].map((v) => v.size)),
    R05: chars.size,
    R06: chats.size,
    R07: rpLogs.filter(clean).length,
    R08: 0,
    R09: rpLogs.length,
    R10: rpLogs.length,
    L01: logs.length ? 1 : 0,
    L02: longestStreak(dates),
    L03: longestStreak(dates),
    L04: longestStreak(dates),
    L05: longestStreak(dates),
    L06: avenged.size,
    L07: longestRun(logs.filter((r) => !r.fresh)),
    L08: longestRun(logs.filter((r) => r.mode === 'recall')),
    L09: vocabCounts(data.cards, data.reviews).masteredWords,
    D01: [...bought].some((id) => id.startsWith('theme.')) ? 1 : 0,
    D02: [...bought].some((id) => id.startsWith('prop.')) ? 1 : 0,
    D03: data.shop.equipped.friend && data.shop.equipped.friend !== 'friend.none' ? 1 : 0,
    D04: ownedOf('friend').length,
    D05: data.shop.purchases.reduce((a, p) => a + p.cost, 0),
    D06: data.acorns.total,
    D07: items.filter((i) => seasonal.has(i.id) && data.shop.owned.includes(i.id)).length,
    D08: ownedOf('prop').length,
    H01: book.n.shopFirst ? 1 : 0,
    H02: book.n.looks?.set.length || 0,
    H03: book.n.night ? 1 : 0,
    H04: book.n.comeback ? 1 : 0,
    H05: maxOpen,
    H06: book.n.poke ? 1 : 0,
    H07: book.n.sidetrack ? 1 : 0,
    H08: logs.length < 10 ? book.n.shop : 0,
  };
  const unavailable: Record<string, boolean> = {
    // 출처 구분이 기록된 문장이 아직 없으면 세지 않는다(0.8.0 이전에 담은 문장에는 출처가 없다).
    R04: !hasSourced,
    R05: !hasSourced,
    R06: !hasSourced,
    // 감정 태그가 자료에 없다 → 보류
    R08: true,
    // 소품이 10종 나올 때까지 숨긴다
    D08: props.length < 10,
    // 상점 자료가 없는 빌드
    D01: !catalog, D02: !catalog, D03: !catalog, D04: !catalog, D05: !catalog, D07: !catalog,
  };
  return ACHIEVEMENTS.map((a) => {
    const got = book.got[a.id];
    const n = Math.min(a.goal, value[a.id] || 0);
    return { a, n: got ? a.goal : n, done: !!got || n >= a.goal, got, available: !!got || !unavailable[a.id] };
  });
}

/**
 * 새로 달성한 업적을 해금한다. 해금은 한 번뿐이고(다시 불러도 그대로), 보상이 있는 업적은 장부의 키로 한 번만 준다.
 * silent: 기존 기록으로 소급 해금할 때 쓴다(보상과 알림 없이 기록만).
 */
export function syncBook(data: AppData, catalog: ShopCatalog | null, today: LocalDate, opt: { silent?: boolean } = {}): Unlock[] {
  const book = (data.book ||= emptyBook());
  const out: Unlock[] = [];
  for (const p of evaluate(data, catalog)) {
    if (p.got || !p.done || !p.available) continue;
    book.got[p.a.id] = today;
    if (opt.silent) continue;
    const key = `once:${p.a.id}`;
    const paid = p.a.acorns ? grant(data, key, p.a.acorns, today) ?? 0 : 0;
    out.push({ id: p.a.id, key, name: p.a.name, gift: paid ? `도토리 ${paid}알` : p.a.hidden ? '비밀 업적' : '칭호', acorns: paid });
  }
  return out;
}

/** 수첩을 처음 만들 때: 기존 기록으로 확인되는 업적을 보상 없이 소급 해금한다. */
export function migrateBook(data: AppData, catalog: ShopCatalog | null, today: LocalDate): boolean {
  if (data.book) return false;
  data.book = emptyBook();
  syncBook(data, catalog, today, { silent: true });
  return true;
}

/* ---------- 사건 기록(업데이트 이후부터 센다) ---------- */

/** 다른 화면에서 상점으로 들어왔다(탭 전환·다시 그리기는 부르지 않는다). */
export function noteShopVisit(data: AppData, today: LocalDate): void {
  const n = (data.book ||= emptyBook()).n;
  n.shop++;
  n.shopDay = n.shopDay?.d === today ? { d: today, n: n.shopDay.n + 1 } : { d: today, n: 1 };
  const logs = data.reviews.filter((r) => r.first !== 'skipped');
  if (!logs.length) n.shopFirst = true;
  const doneToday = logs.filter((r) => r.date === today).length;
  if (doneToday >= 1 && n.shopDay.n > doneToday) n.sidetrack = true;
}

/** 꾸미기 조합을 확정했다. 그날 첫 카드를 풀기 전의 서로 다른 조합만 센다. */
export function noteLook(data: AppData, today: LocalDate, look: Record<string, string>): void {
  if (data.reviews.some((r) => r.date === today && r.first !== 'skipped')) return;
  const n = (data.book ||= emptyBook()).n;
  const key = Object.values(look).join('|');
  const cur = n.looks?.d === today ? n.looks : { d: today, set: [] as string[] };
  if (!cur.set.includes(key)) cur.set.push(key);
  n.looks = cur;
}

/** 저장한 문장의 영문을 펼쳤다(리수독해를 열었다). */
export function noteOpen(data: AppData, today: LocalDate, sentenceId: string): void {
  const s = data.sentences.find((x) => x.id === sentenceId);
  if (!s || !s.en) return;
  const n = (data.book ||= emptyBook()).n;
  const cur = n.opens[sentenceId];
  // RP 원문 펼침은 같은 문장을 하루 한 번만 센다.
  if (isRpSentence(s) && cur?.d !== today) n.rpOpens++;
  n.opens[sentenceId] = { n: (cur?.n || 0) + 1, d: today };
}

/** 카드 한 장을 그날 처음 유효하게 완료하기 직전에 부른다(기록을 넣기 전): 심야·복귀 판정 */
export function noteCardDone(data: AppData, today: LocalDate, at: Date): void {
  const n = (data.book ||= emptyBook()).n;
  const h = at.getHours();
  if (h >= 2 && h < 5) n.night = true;
  const last = data.reviews.filter((r) => r.first !== 'skipped' && r.date < today).reduce((m, r) => (r.date > m ? r.date : m), '');
  if (last && addDays(last, 7) < today) n.comeback = true;
}

export function notePoke(data: AppData): void {
  (data.book ||= emptyBook()).n.poke = true;
}

/* ---------- 수첩 화면용 ---------- */

export function tabCounts(list: Progress[], tab: BookTab): { got: number; total: number } {
  const mine = list.filter((p) => p.a.tab === tab && p.available);
  return { got: mine.filter((p) => p.got).length, total: mine.length };
}

/** 홈에 보여줄 업적: 고정한 것이 있으면 그것, 없으면 가장 가까운(남은 비율이 가장 작은) 공개 업적 */
export function spotlight(data: AppData, list: Progress[]): Progress | undefined {
  const open = list.filter((p) => p.available && !p.got && !p.a.hidden);
  const pinned = open.find((p) => p.a.id === data.book?.pin);
  if (pinned) return pinned;
  return open.filter((p) => p.n > 0).sort((x, y) => y.n / y.a.goal - x.n / x.a.goal)[0] || open[0];
}

/** 장착할 수 있는 칭호: 해금한 영구 업적과 겨울 한정 칭호 */
export function titles(data: AppData): { id: string; name: string }[] {
  const out = ACHIEVEMENTS.filter((a) => data.book?.got[a.id]).map((a) => ({ id: a.id, name: a.name }));
  if (winterYears(data).W04?.length) out.push({ id: 'W04', name: WINTER.W04.name });
  return out;
}

/** 내가 가진 배지: 해금한 영구 업적과, 한 번이라도 받은 겨울 기념장(여러 해 받아도 하나). 수첩에 보이는 순서. */
export function ownedBadges(data: AppData): { id: string; name: string }[] {
  const out = ACHIEVEMENTS.filter((a) => data.book?.got[a.id]).map((a) => ({ id: a.id, name: a.name }));
  const years = winterYears(data);
  for (const [id, w] of Object.entries(WINTER)) if (years[id]?.length) out.push({ id, name: w.name });
  return out;
}

export function mergeBook(current: AppData, incoming: BookState | undefined): void {
  if (!incoming || typeof incoming !== 'object') return;
  const b = (current.book ||= emptyBook());
  // 해금은 합집합(먼저 해금한 날을 남긴다). 집계는 큰 쪽.
  for (const [id, d] of Object.entries(incoming.got || {})) if (typeof d === 'string' && (!b.got[id] || d < b.got[id])) b.got[id] = d;
  const n = incoming.n || ({} as BookState['n']);
  b.n.shop = Math.max(b.n.shop, n.shop || 0);
  b.n.rpOpens = Math.max(b.n.rpOpens, n.rpOpens || 0);
  for (const [id, o] of Object.entries(n.opens || {})) if (!b.n.opens[id] || o.n > b.n.opens[id].n) b.n.opens[id] = o;
  for (const k of ['night', 'comeback', 'poke', 'shopFirst', 'sidetrack'] as const) if (n[k]) b.n[k] = true;
  b.title ||= incoming.title;
  b.pin ||= incoming.pin;
}
