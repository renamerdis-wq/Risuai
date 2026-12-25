/**
 * 선물과 추억(2단계): 손편지 한 통 → 다음 방문의 첫 답례(하트 돌멩이) → 우리의 추억.
 * - 편지 문구는 준비된 것 가운데 고른다. 호칭은 설정에 직접 적은 것만 쓰고, 없으면 호칭 없이 말한다.
 * - 추억에는 날짜, 누가 누구에게, 무엇을, 그때의 문구를 그대로 남긴다. RP 원문·캐릭터 이름·채팅방 이름은 적지 않는다.
 * - 같은 선물은 ID 하나로 한 번만 받는다. 백업을 합쳐도 두 번 생기지 않는다.
 * 모두 순수 계산이다. 화폐·간식 수량과는 별개다.
 */
import { ensureCare, type CareState } from './care';
import { addDays, diffDays } from './dates';
import type { AppData } from './types';

export const LETTERS = ['오늘도 같이 있어 줘서 고마워.', '잉수야, 네가 웃으면 나도 웃게 돼.', '내일도 여기서 만나자!'];
/** 편지를 보낸 뒤 답례가 준비되기까지: 한 시간이 지났거나 학습일이 바뀌었을 때 */
export const REPLY_AFTER_MS = 60 * 60 * 1000;
export const FIRST_REPLY_ID = 'first-reply';
export const FIRST_LETTER_ID = 'first-letter';

export interface Memory {
  id: string;
  /** 주고받은 시각(ISO)과 학습일 */
  at: string;
  day: string;
  from: 'me' | 'ingsu';
  kind: 'letter' | 'gift';
  /** 그림 이름(letter, pebble …) */
  item: string;
  /** 선물 이름과 그때의 문구(나중에 호칭을 바꿔도 그대로 둔다) */
  title: string;
  text: string;
}

/** 잉수가 건네려고 준비한 선물(아직 받지 않음). 받으면 같은 ID의 추억이 된다 */
export interface Offer {
  id: string;
  /** 0 = 친밀도 기념(보장), 1 = 일반(학습일당 하나) */
  tier: 0 | 1;
  kind: 'letter' | 'gift';
  item: string;
  title: string;
  /** 만든 날의 호칭으로 적어 둔 문구 */
  text: string;
  day: string;
}

export interface Gifts {
  /** 첫 편지를 보낸 시각과 학습일 */
  letterAt?: number;
  letterDay?: string;
  memories: Memory[];
  /** 받기를 기다리는 선물들 */
  queue?: Offer[];
  /** 일반 선물을 마지막으로 만든 학습일(하루에 하나만 만든다) */
  generalDay?: string;
  /** 기념 편지를 챙긴 가장 높은 친밀도 단계 */
  bondSeen?: number;
  /** 지금까지 만든 산책 보물 수(산책 바구니가 열린 횟수를 따라간다) */
  walkMade?: number;
  /** 조건을 채워 후보가 된 날(다음에 들를 때 선물로 정한다). teaKeep 은 겨울 첫 학습일의 차 후보로, 정해질 때까지 남는다 */
  cands?: { back?: string; tea?: string; daisy?: string; teaKeep?: string };
  /** 종류별로 마지막에 만든 날(같은 선물은 7일 간격을 둔다) */
  lastMade?: { pouch?: string; tea?: string; daisy?: string };
  /** 겨울 첫 학습일의 차 후보를 이미 챙긴 겨울 */
  teaWinter?: string;
  /** 마지막으로 편지를 보낸 학습일 */
  lastLetterDay?: string;
  /** 도착 알림 창을 이미 한 번 띄운 선물 ID(같은 선물로 다시 자동으로 띄우지 않는다) */
  shown?: string[];
  /** 내가 선물해 잉수가 간직한 물건들과, 잠잘 때 곁에 두는 하나 */
  owned?: string[];
  bed?: string;
}

export const giftsOf = (c: CareState): Gifts => (c.gifts ||= { memories: [] });
const has = (g: Gifts, id: string) => g.memories.some((m) => m.id === id);

/** 첫 답례의 문구. 호칭이 있으면 앞에 부른다 */
export const firstReplyText = (nickname?: string): string => {
  const name = (nickname || '').trim();
  return (name ? name + ', ' : '') + '산책하다가 네 생각이 났어. 하트가 한쪽으로 조금 기울었지? 내 편지에 그린 거랑 똑같아!';
};

/** 첫 편지를 보낼 수 있는지(한 통만) */
/** 손편지를 보낼 수 있는지: 학습일마다 한 통(첫 편지만 첫 답례로 이어진다) */
export const canWrite = (g: Gifts, day?: string): boolean => !has(g, FIRST_LETTER_ID) || (!!day && g.lastLetterDay !== day && g.letterDay !== day);

/** 손편지를 보낸다. 이미 보냈거나 문구가 없으면 아무것도 하지 않는다 */
export function writeLetter(data: AppData, index: number, now: number, day: string): Memory | undefined {
  const text = LETTERS[index];
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  if (!text || !canWrite(g, day)) return undefined;
  const first = !has(g, FIRST_LETTER_ID);
  const id = first ? FIRST_LETTER_ID : `letter-${day}`;
  if (has(g, id)) return undefined;
  const m: Memory = { id, at: new Date(now).toISOString(), day, from: 'me', kind: 'letter', item: 'letter', title: '손편지', text };
  g.memories.push(m);
  if (first) {
    g.letterAt = now;
    g.letterDay = day;
  }
  // 첫 편지 뒤의 편지는 추억만 남긴다(같은 첫 답례를 다시 만들지 않는다).
  g.lastLetterDay = day;
  c.changedAt = now;
  return m;
}

/** 첫 답례가 기다리고 있는지: 편지를 보냈고, 아직 받지 않았고, 한 시간이 지났거나 날이 바뀌었다 */
export function replyReady(c: CareState | undefined, now: number, day: string): boolean {
  const g = c?.gifts;
  if (!g || !has(g, FIRST_LETTER_ID) || has(g, FIRST_REPLY_ID) || g.letterAt === undefined) return false;
  return now - g.letterAt >= REPLY_AFTER_MS || (!!g.letterDay && day !== g.letterDay);
}

/** 첫 답례를 받는다(한 번만). 그때의 호칭으로 문구를 남긴다 */
export function acceptReply(data: AppData, now: number, day: string, nickname?: string): Memory | undefined {
  const c = ensureCare(data, now);
  if (!replyReady(c, now, day)) return undefined;
  const m: Memory = { id: FIRST_REPLY_ID, at: new Date(now).toISOString(), day, from: 'ingsu', kind: 'gift', item: 'pebble', title: '하트 돌멩이', text: firstReplyText(nickname) };
  giftsOf(c).memories.push(m);
  c.changedAt = now;
  return m;
}

/* ───────── 계절 선물과 친밀도 편지(보상 기획 ①) ───────── */

export const SEASON_GIFTS = {
  spring: { item: 'petal', title: '벚꽃잎', text: '내 코에 사뿐히 내려앉았어. 재채기하기 전에 잡았다!' },
  summer: { item: 'shell', title: '복숭앗빛 조개', text: '귀에 대 봐. 파도 소리 나지? 아까 내 배 소리도 조금 들어갔어.' },
  autumn: { item: 'maple', title: '단풍잎', text: '내 꼬리보다 더 빨간 잎은 이거 하나였어.' },
  winter: { item: 'snow', title: '눈 결정', text: '녹기 전에 보여 주려고 숨도 꾹 참았어. 후아!' },
} as const;
export type Season = keyof typeof SEASON_GIFTS;

/** 학습일(YYYY-MM-DD)의 계절과 그 계절의 ID. 1~2월은 직전 12월의 겨울로 묶는다 */
export function seasonOf(day: string): { season: Season; id: string } {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const season: Season = m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
  return { season, id: `${season}-${season === 'winter' && m <= 2 ? y - 1 : y}` };
}

/** 친밀도 2~6단계에 처음 닿았을 때의 편지(단계마다 다른 문구) */
export const BOND_LETTERS: Record<number, string> = {
  2: '내 발도장 옆에 너도 찍어 줘. 그럼 우리 둘이 쓴 편지야.',
  3: '이제 네 발소리를 알아.\n책에서 눈도 안 떼고 맞힐 수 있어.\n\n근데 오늘은 한 줄을 세 번이나 읽었어. 반가워서 자꾸 문 쪽을 보느라.',
  4: '오늘은 도토리를 딱 한 알 주웠어. 둥글고 윤이 나는, 내가 제일 좋아하는 거.\n\n근데 이상하지? 주머니에 쏙 넣으면서 제일 먼저 든 생각이 ‘이거 너 줘야지!’였어.',
  5: '너한테만 알려 줄게. 가끔은 나도 책을 펴 놓고 딴생각만 해.\n\n그런 날에도 네 옆에 앉아 있으면 좋아. 네가 책장 넘기는 소리에 맞춰 꼬리를 살랑살랑 흔들거든.',
  6: '첫 편지엔 내 발도장 옆에 네 발도장 찍을 자리를 남겨 뒀어.\n\n이젠 서재 문이 열리면 나도 모르게 이런 말이 나와.\n\n“다녀왔어? 오늘도 네 자리 데워 뒀어.”\n\n네가 돌아오는 곳이 우리 집이라서 참 좋아.',
};

/** 산책 보물: 산책 바구니가 열릴 때마다 차례로 하나씩(다섯 가지를 돌아가며) */
export const WALK_TREASURES = [
  { item: 'button', title: '달빛 단추', text: '달이 떨어진 줄 알았어! 근데 구멍이 네 개나 있더라.' },
  { item: 'twig', title: '꼬부랑 가지', text: '여기 갈라진 데 봐. 내 발가락이랑 똑같지?' },
  { item: 'feather', title: '파란 깃털', text: '바람이 자꾸 가져가려길래 꼭 쥐고 왔어.' },
  { item: 'tiny', title: '꼬마 도토리', text: '이건 안 먹고 너 주려고 참았어. …딱 한 번 냄새만 맡았어!' },
  { item: 'leaf', title: '하트 잎사귀', text: '살금살금 걸어왔어. 저 물방울도 같이 주고 싶어서!' },
] as const;

/** 가끔 오는 선물 세 가지(보상 기획 ③) */
export const SOMETIMES = {
  back: { made: 'pouch', item: 'pouch', title: '도토리 주머니', text: '책 뒤에 숨겨 뒀어. 어느 책인지 까먹어서 다 꺼내 봤지만…' },
  tea: { made: 'tea', item: 'tea', title: '따뜻한 차', text: '책은 내가 펼쳐 놓을게. 두 손으로 꼬옥 감싸 봐.' },
  daisy: { made: 'daisy', item: 'daisy', title: '들꽃 한 송이', text: '오늘 마지막 문제 풀 때, 나 이거 등 뒤에 숨기고 있었어!' },
} as const;
export type Sometimes = keyof typeof SOMETIMES;
/** 같은 선물 사이의 간격(날)과, 오래 비웠다고 보는 시간 */
export const SOMETIMES_GAP_DAYS = 7;
export const AWAY_MS = 48 * 60 * 60 * 1000;

/**
 * 조건을 채운 순간 후보로 적어 둔다(선물로 정하는 것은 다음에 서재에 들를 때다).
 * - back: 48시간 넘게 비웠다가 돌아왔다. tea: 저녁(18~24시)에 카드 한 장을 풀었다. daisy: 그날 목표를 처음 채웠다.
 * - 겨울의 첫 학습일에는 시각과 상관없이 차 후보를 하나 남긴다(저녁에 공부하지 않는 사람도 받을 수 있게). 이 후보는 정해질 때까지 남는다.
 */
export function noteCandidate(data: AppData, kind: Sometimes | 'study', day: string, now: number, hour?: number): boolean {
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  const cands = (g.cands ||= {});
  let changed = false;
  const set = (k: Sometimes) => {
    if (cands[k] !== day) {
      cands[k] = day;
      changed = true;
    }
  };
  if (kind === 'study') {
    if (hour !== undefined && hour >= 18 && hour < 24) set('tea');
    const s = seasonOf(day);
    if (s.season === 'winter' && g.teaWinter !== s.id) {
      g.teaWinter = s.id;
      cands.teaKeep = s.id;
      changed = true;
    }
  } else set(kind);
  return changed;
}

const known = (g: Gifts, id: string) => has(g, id) || (g.queue || []).some((o) => o.id === id);
const withName = (text: string, nickname?: string) => ((nickname || '').trim() ? (nickname || '').trim() + ', ' : '') + text;

/**
 * 서재에 들렀을 때 새로 준비할 선물을 챙긴다(순수 계산, 여러 번 불러도 같은 선물을 두 번 만들지 않는다).
 * - 친밀도 편지: 2~6단계에 처음 닿을 때마다 한 통. 이 기능이 생기기 전에 이미 올라 있었으면 지금 단계의 한 통만.
 * - 계절 선물: 그 계절에 한 번. 일반 선물이라 학습일당 하나만 만들고, 받지 않은 일반 선물이 있으면 새로 만들지 않는다.
 * - 산책 보물: 산책 바구니가 열린 횟수(baskets)를 따라 차례로 하나씩.
 * 바뀐 것이 있으면 true.
 */
export function prepareOffers(data: AppData, now: number, day: string, bondLevel: number, nickname?: string, baskets = 0): boolean {
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  const queue = (g.queue ||= []);
  let changed = false;
  const from = g.bondSeen === undefined ? Math.max(2, bondLevel) : g.bondSeen + 1;
  for (let lv = from; lv <= Math.min(6, bondLevel); lv++) {
    const id = `bond-${lv}`;
    if (!known(g, id)) {
      queue.push({ id, tier: 0, kind: 'letter', item: 'note', title: '잉수의 손편지', text: withName(BOND_LETTERS[lv], nickname), day });
      changed = true;
    }
  }
  if (g.bondSeen === undefined || bondLevel > g.bondSeen) {
    g.bondSeen = Math.max(g.bondSeen || 0, bondLevel);
    changed = true;
  }
  const s = seasonOf(day);
  if (g.generalDay !== day && !queue.some((o) => o.tier === 1) && !known(g, s.id)) {
    const def = SEASON_GIFTS[s.season];
    queue.push({ id: s.id, tier: 1, kind: 'gift', item: def.item, title: def.title, text: withName(def.text, nickname), day });
    g.generalDay = day;
    changed = true;
  }
  // 가끔 오는 선물: 후보는 다음 학습일이 끝나면 사라진다(겨울 첫 학습일의 차 후보만 남는다). 같은 선물은 7일 간격.
  const cands = g.cands || {};
  for (const k of ['back', 'tea', 'daisy'] as const)
    if (cands[k] && day > addDays(cands[k]!, 1)) {
      delete cands[k];
      changed = true;
    }
  const free = () => g.generalDay !== day && !queue.some((o) => o.tier === 1);
  const rested = (k: Sometimes) => {
    const last = g.lastMade?.[SOMETIMES[k].made];
    return !last || diffDays(last, day) >= SOMETIMES_GAP_DAYS;
  };
  const make = (k: Sometimes) => {
    const def = SOMETIMES[k];
    queue.push({ id: `${def.made}-${day}`, tier: 1, kind: 'gift', item: def.item, title: def.title, text: withName(def.text, nickname), day });
    (g.lastMade ||= {})[def.made] = day;
    g.generalDay = day;
    delete cands[k];
    if (k === 'tea') delete cands.teaKeep;
    changed = true;
  };
  // 계절 → 복귀 → 산책 → 차 → 들꽃 순서로, 하루에 하나만.
  if (free() && cands.back && rested('back')) make('back');
  // 산책 보물: 열린 산책 바구니 수만큼 차례로 남긴다. 일반 선물이라 학습일당 하나, 다른 일반 선물이 기다리면 다음으로 미룬다
  // (미뤄도 순번을 건너뛰지 않는다. 새 보물을 만들었을 때만 순번이 오른다). 계절 선물이 먼저다.
  const made = g.walkMade || 0;
  if (baskets > made && g.generalDay !== day && !queue.some((o) => o.tier === 1)) {
    const def = WALK_TREASURES[made % WALK_TREASURES.length];
    const id = `walk-${made + 1}`;
    if (!known(g, id)) queue.push({ id, tier: 1, kind: 'gift', item: def.item, title: def.title, text: withName(def.text, nickname), day });
    g.walkMade = made + 1;
    g.generalDay = day;
    changed = true;
  }
  if (free() && (cands.tea || cands.teaKeep) && rested('tea')) make('tea');
  if (free() && cands.daisy && rested('daisy')) make('daisy');
  if (changed) c.changedAt = now;
  return changed;
}

/** 지금 보여 줄 선물 하나: 기념 편지가 일반 선물보다 먼저, 같은 등급이면 준비된 순서대로(첫 답례는 따로 더 먼저 보여 준다) */
export function nextOffer(g: Gifts | undefined): Offer | undefined {
  return (g?.queue || []).slice().sort((a, b) => a.tier - b.tier)[0];
}

/** 준비된 선물을 받는다(한 번만). 받은 날짜로 추억에 남긴다 */
export function acceptOffer(data: AppData, id: string, now: number, day: string): Memory | undefined {
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  const o = (g.queue || []).find((x) => x.id === id);
  if (!o) return undefined;
  g.queue = (g.queue || []).filter((x) => x.id !== id);
  if (has(g, id)) return undefined;
  const m: Memory = { id: o.id, at: new Date(now).toISOString(), day, from: 'ingsu', kind: o.kind, item: o.item, title: o.title, text: o.text };
  g.memories.push(m);
  c.changedAt = now;
  return m;
}

/* ───────── 내가 건네는 선물(D6): 도토리로 사서 건넨다 ───────── */

export interface Present {
  id: string;
  name: string;
  cost: number;
  /** 한 번 사면 계속 간직하는 물건인지(아니면 건넬 때마다 쓰고 추억만 남는다) */
  keep: boolean;
  detail: string;
  /** 받은 잉수의 한마디 */
  reply: string;
}
export const PRESENTS: Present[] = [
  { id: 'flowers', name: '꽃다발', cost: 3, keep: false, detail: '한 번 건네면 추억에 남아요.', reply: '꽃향기가 책장까지 닿았어!' },
  { id: 'cookie', name: '도토리 쿠키', cost: 5, keep: false, detail: '한 번 건네면 추억에 남아요. 간식 수와 포만감은 그대로예요.', reply: '제일 예쁜 부분은 맨 나중에 먹을래.' },
  { id: 'book', name: '작은 그림책', cost: 12, keep: true, detail: '소장함에 두고 잠잘 때 곁에 둘 수 있어요.', reply: '첫 장은 내가 읽어 줄게!' },
  { id: 'blanket', name: '폭신한 담요', cost: 18, keep: true, detail: '소장함에 두고 잠잘 때 덮을 수 있어요.', reply: '발끝까지 따뜻해졌어.' },
  { id: 'plush', name: '애착인형', cost: 24, keep: true, detail: '소장함에 두고 잠잘 때 안을 수 있어요.', reply: '어? 얘도 나처럼 꼬리가 폭신해!' },
];
export const present = (id: string): Present | undefined => PRESENTS.find((p) => p.id === id);
export const ownsPresent = (g: Gifts | undefined, id: string): boolean => !!g?.owned?.includes(id);

export type BuyResult = { ok: true; memory: Memory } | { ok: false; reason: 'unknown' | 'owned' | 'short'; short?: number };
/**
 * 도토리로 선물을 사서 건넨다: 잔액 차감 · 소장 · 추억을 한 번에 바꾼다(저장은 부른 쪽이 하고, 실패하면 통째로 되돌린다).
 * 이미 간직한 물건은 다시 사지 않는다. 모자라면 아무것도 바꾸지 않는다. 친밀도·도토리·답례는 붙지 않는다.
 */
export function buyPresent(data: AppData, id: string, now: number, day: string): BuyResult {
  const p = present(id);
  if (!p) return { ok: false, reason: 'unknown' };
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  if (p.keep && ownsPresent(g, id)) return { ok: false, reason: 'owned' };
  if (data.acorns.total < p.cost) return { ok: false, reason: 'short', short: p.cost - data.acorns.total };
  data.acorns.total -= p.cost;
  if (p.keep) g.owned = [...(g.owned || []), id];
  // 소장품은 물건마다 한 번, 꽃과 쿠키는 건넬 때마다 따로 추억에 남는다.
  const memory: Memory = { id: p.keep ? `keep-${id}` : `${id}-${now}`, at: new Date(now).toISOString(), day, from: 'me', kind: 'gift', item: id, title: p.name, text: p.reply };
  g.memories.push(memory);
  c.changedAt = now;
  return { ok: true, memory };
}

/** 지금 잠잘 때 곁에 두고 있는 소장품(가진 것일 때만). 오늘 화면 · 잉수의 방 · 채팅의 작은 잉수가 같은 값을 본다 */
export const bedOf = (g: Gifts | undefined): string | undefined => (g?.bed && ownsPresent(g, g.bed) ? g.bed : undefined);

/** 잠잘 때 곁에 둘 소장품을 고른다(하나만). 같은 것을 다시 고르면 해제한다. 가진 것만 고를 수 있다 */
export function toggleBed(data: AppData, id: string, now: number): string | undefined {
  const c = ensureCare(data, now);
  const g = giftsOf(c);
  if (!ownsPresent(g, id)) return g.bed;
  if (g.bed === id) delete g.bed;
  else g.bed = id;
  c.changedAt = now;
  return g.bed;
}

/** 도착 알림 창을 자동으로 띄울 선물인지: 아직 한 번도 띄우지 않은 선물일 때만 */
export const shouldAnnounce = (g: Gifts | undefined, id: string | undefined): boolean => !!id && !g?.shown?.includes(id);
/** 도착 알림 창을 띄웠다고 적는다(받은 것은 아니다) */
export function markAnnounced(data: AppData, id: string, now: number): boolean {
  const g = giftsOf(ensureCare(data, now));
  if (g.shown?.includes(id)) return false;
  g.shown = [...(g.shown || []), id].slice(-60);
  return true;
}

export type MemoryTab = 'all' | 'got' | 'gave' | 'letter';
export function memoriesOf(g: Gifts | undefined, tab: MemoryTab = 'all'): Memory[] {
  const list = (g?.memories || []).filter((m) => (tab === 'all' ? true : tab === 'got' ? m.from === 'ingsu' : tab === 'gave' ? m.from === 'me' : m.kind === 'letter'));
  return list.slice().sort((a, b) => (a.at < b.at ? 1 : -1));
}

const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' && v ? v.slice(0, max) : undefined);
/** 불러온 값을 다듬는다 */
export function cleanGifts(v: unknown): Gifts | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const raw = v as Partial<Gifts>;
  const memories: Memory[] = [];
  for (const x of Array.isArray(raw.memories) ? raw.memories.slice(0, 500) : []) {
    const m = x as Partial<Memory>;
    const id = str(m?.id, 60);
    const at = str(m?.at, 40);
    const text = str(m?.text, 300);
    if (!id || !at || !text || memories.some((y) => y.id === id)) continue;
    if ((m.from !== 'me' && m.from !== 'ingsu') || (m.kind !== 'letter' && m.kind !== 'gift')) continue;
    memories.push({ id, at, day: str(m.day, 12) || at.slice(0, 10), from: m.from, kind: m.kind, item: str(m.item, 30) || 'letter', title: str(m.title, 40) || '', text });
  }
  const out: Gifts = { memories };
  const queue: Offer[] = [];
  for (const x of Array.isArray(raw.queue) ? raw.queue.slice(0, 30) : []) {
    const o = x as Partial<Offer>;
    const id = str(o?.id, 60);
    const text = str(o?.text, 300);
    if (!id || !text || memories.some((m) => m.id === id) || queue.some((q) => q.id === id)) continue;
    queue.push({ id, tier: o.tier === 0 ? 0 : 1, kind: o.kind === 'letter' ? 'letter' : 'gift', item: str(o.item, 30) || 'gift', title: str(o.title, 40) || '', text, day: str(o.day, 12) || '' });
  }
  if (queue.length) out.queue = queue;
  if (typeof raw.generalDay === 'string') out.generalDay = raw.generalDay.slice(0, 12);
  if (typeof raw.bondSeen === 'number' && raw.bondSeen > 0) out.bondSeen = Math.min(6, Math.floor(raw.bondSeen));
  if (typeof raw.walkMade === 'number' && raw.walkMade > 0) out.walkMade = Math.floor(raw.walkMade);
  const dayStr = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const pick = <K extends string>(src: unknown, keys: K[], ok: (v: unknown) => string | undefined): Partial<Record<K, string>> | undefined => {
    if (!src || typeof src !== 'object') return undefined;
    const o: Partial<Record<K, string>> = {};
    for (const k of keys) {
      const v = ok((src as Record<string, unknown>)[k]);
      if (v) o[k] = v;
    }
    return Object.keys(o).length ? o : undefined;
  };
  const cands = pick(raw.cands, ['back', 'tea', 'daisy'], dayStr);
  const keep = str((raw.cands as { teaKeep?: unknown } | undefined)?.teaKeep, 20);
  if (cands || keep) out.cands = { ...(cands || {}), ...(keep ? { teaKeep: keep } : {}) };
  const last = pick(raw.lastMade, ['pouch', 'tea', 'daisy'], dayStr);
  if (last) out.lastMade = last;
  if (typeof raw.teaWinter === 'string') out.teaWinter = raw.teaWinter.slice(0, 20);
  if (typeof raw.lastLetterDay === 'string') out.lastLetterDay = raw.lastLetterDay.slice(0, 12);
  const shown = Array.isArray(raw.shown) ? [...new Set(raw.shown.filter((x): x is string => typeof x === 'string'))].slice(-60).map((x) => x.slice(0, 60)) : [];
  if (shown.length) out.shown = shown;
  const owned = Array.isArray(raw.owned) ? [...new Set(raw.owned.filter((x): x is string => typeof x === 'string' && !!present(x)?.keep))] : [];
  if (owned.length) out.owned = owned;
  if (typeof raw.bed === 'string' && owned.includes(raw.bed)) out.bed = raw.bed;
  if (typeof raw.letterAt === 'number' && Number.isFinite(raw.letterAt)) out.letterAt = raw.letterAt;
  if (typeof raw.letterDay === 'string') out.letterDay = raw.letterDay.slice(0, 12);
  return out;
}

/** 백업을 합친다: 추억은 ID로 모은다(같은 선물이 두 번 생기지 않는다). 편지 시각은 먼저 보낸 쪽 */
export function mergeGifts(mine: Gifts | undefined, theirs: Gifts | undefined): Gifts | undefined {
  if (!theirs) return mine;
  if (!mine) return theirs;
  const memories = mine.memories.slice();
  for (const m of theirs.memories) if (!memories.some((x) => x.id === m.id)) memories.push(m);
  const first = [mine, theirs].filter((g) => g.letterAt !== undefined).sort((a, b) => a.letterAt! - b.letterAt!)[0];
  // 기다리는 선물도 ID로 모은다. 이미 받은 것(추억에 있는 것)은 기다리는 쪽에서 뺀다 — 수령이 대기보다 먼저다.
  const queue = [...(mine.queue || [])];
  for (const o of theirs.queue || []) if (!queue.some((x) => x.id === o.id)) queue.push(o);
  const out: Gifts = { memories, letterAt: first?.letterAt, letterDay: first?.letterDay, queue: queue.filter((o) => !memories.some((m) => m.id === o.id)) };
  const gd = [mine.generalDay, theirs.generalDay].filter(Boolean).sort().pop();
  if (gd) out.generalDay = gd;
  const bs = Math.max(mine.bondSeen || 0, theirs.bondSeen || 0);
  if (bs) out.bondSeen = bs;
  // 만든 산책 보물 수는 ID(walk-N)에서 다시 센다: 두 기기의 수가 달라도 어긋나지 않는다.
  const wm = Math.max(mine.walkMade || 0, theirs.walkMade || 0, ...[...memories, ...(out.queue || [])].map((x) => (/^walk-(\d+)$/.exec(x.id) ? Number(RegExp.$1) : 0)));
  if (wm) out.walkMade = wm;
  // 간격을 재는 날짜는 더 늦은 쪽(선물을 더 자주 주지 않게), 후보는 양쪽 것을 모은다.
  const later = (a?: string, b?: string) => [a, b].filter(Boolean).sort().pop();
  const lm = { pouch: later(mine.lastMade?.pouch, theirs.lastMade?.pouch), tea: later(mine.lastMade?.tea, theirs.lastMade?.tea), daisy: later(mine.lastMade?.daisy, theirs.lastMade?.daisy) };
  if (lm.pouch || lm.tea || lm.daisy) out.lastMade = JSON.parse(JSON.stringify(lm));
  const cd = { back: later(mine.cands?.back, theirs.cands?.back), tea: later(mine.cands?.tea, theirs.cands?.tea), daisy: later(mine.cands?.daisy, theirs.cands?.daisy), teaKeep: later(mine.cands?.teaKeep, theirs.cands?.teaKeep) };
  if (cd.back || cd.tea || cd.daisy || cd.teaKeep) out.cands = JSON.parse(JSON.stringify(cd));
  const tw = later(mine.teaWinter, theirs.teaWinter);
  if (tw) out.teaWinter = tw;
  const shown = [...new Set([...(mine.shown || []), ...(theirs.shown || [])])].slice(-60);
  if (shown.length) out.shown = shown;
  const ll = later(mine.lastLetterDay, theirs.lastLetterDay);
  if (ll) out.lastLetterDay = ll;
  // 소장품은 양쪽 것을 모은다(같은 물건은 하나). 잠잘 때 쓰는 것은 내 쪽 선택을 먼저 따른다.
  const owned = [...new Set([...(mine.owned || []), ...(theirs.owned || [])])];
  if (owned.length) out.owned = owned;
  const bed = mine.bed || theirs.bed;
  if (bed && owned.includes(bed)) out.bed = bed;
  return out;
}
