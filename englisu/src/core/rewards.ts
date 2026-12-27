/**
 * 보상 지급 장부(v0.5). 한 번만 주는 보상은 키를 적어 두고, 같은 키는 다시 주지 않는다.
 * 키 예: `winter-2026:W01`, `daily:2026-12-24`, `once:L03`.
 * 장부는 기존 acorns.bonuses(문자열 목록)를 그대로 쓴다. 백업을 합칠 때 키는 합집합이고 금액은 다시 더하지 않는다.
 */
import { CONFIG } from './config';
import { freeToday, type ActiveSeason } from './season';
import { itemOf, owns, type ShopCatalog } from './shop';
import type { AppData, LocalDate, Sentence } from './types';

export const paid = (data: AppData, key: string): boolean => data.acorns.bonuses.includes(key);

/** 키가 처음일 때만 지급한다. 실제로 준 도토리 수를 돌려준다(이미 받았으면 undefined). */
export function grant(data: AppData, key: string, acorns: number, today?: LocalDate): number | undefined {
  if (paid(data, key)) return undefined;
  data.acorns.bonuses.push(key);
  if (acorns > 0) {
    data.acorns.total += acorns;
    if (today) data.acorns.lastOn = today;
  }
  return acorns;
}

/** 방금 열린 기념장·보상(화면에 한 번 보여줄 것) */
export interface Unlock {
  id: string;
  key: string;
  name: string;
  /** 무엇을 받았는지 한 줄 */
  gift: string;
  acorns: number;
}

export const WINTER: Record<string, { name: string; how: string }> = {
  W01: { name: '잉수의 크리스마스', how: '겨울 시즌에 잉글리수 홈 방문' },
  W02: { name: '산타도 영어 공부해', how: '12월 25일에 한 장 완료' },
  W03: { name: '화이트 크리스마스', how: '겨울 시즌에 크리스마스 서재를 쓰며 누적 10장 완료' },
  W04: { name: '올해도 덕질했습니다', how: '12월 31일에 RP 카드 한 장 완료' },
  W05: { name: '새해에도 잘 부탁해', how: '1월 1일에 한 장 완료' },
};

const isDay = (today: LocalDate, [m, d]: readonly [number, number]) => Number(today.slice(5, 7)) === m && Number(today.slice(8, 10)) === d;
const winterOf = (today: LocalDate): ActiveSeason | undefined => [...freeToday(today).values()].find((s) => s.id === 'winter');

/**
 * RP 에서 담은 문장인지. 채팅에서 담았다고 기록된 문장만 확실하다.
 * 출처 기록이 생기기 전(0.7.0 이전)에 담은 문장은 구분할 수 없어, 가상 예문이 아니면 RP 로 본다.
 */
export const isRpSentence = (s: Sentence | undefined): boolean => !!s && !s.sample && s.src !== 'paste' && s.src !== 'example';

/** 겨울 시즌의 홈 첫 방문: W01 과, 그 전에 겨울 서재를 영구 보유한 사람의 감사 선물. 겨울마다 한 번. */
export function winterVisit(data: AppData, catalog: ShopCatalog | null, today: LocalDate): Unlock[] {
  const w = winterOf(today);
  if (!w) return [];
  const out: Unlock[] = [];
  const key = `${w.key}:W01`;
  if (paid(data, key)) return out;
  // 선물은 '첫 방문 직전에 이미 영구 보유한 사람'에게만. 방문 뒤에 산 사람에게 소급하지 않도록 같은 순간에 판정한다.
  const item = catalog ? itemOf(catalog, w.item) : undefined;
  const owner = !!item && owns(data.shop, item);
  const a = grant(data, key, CONFIG.winter.visit, today)!;
  out.push({ id: 'W01', key, name: WINTER.W01.name, gift: `도토리 ${a}알`, acorns: a });
  if (owner) {
    const g = grant(data, `${w.key}:gift`, CONFIG.winter.ownerGift, today);
    if (g !== undefined) out.push({ id: 'gift', key: `${w.key}:gift`, name: '크리스마스 서재 주인께', gift: `감사 선물 도토리 ${g}알`, acorns: g });
  }
  return out;
}

/**
 * 카드 한 장을 그날 처음 유효하게 완료했을 때 부른다(재시도·연습·정답 다시 보기는 부르지 않는다).
 * 겨울 기념장 W02~W05 를 판정한다.
 */
export function winterCardDone(data: AppData, catalog: ShopCatalog | null, today: LocalDate, sentence: Sentence | undefined): Unlock[] {
  const w = winterOf(today);
  if (!w) return [];
  const C = CONFIG.winter;
  const out: Unlock[] = [];
  const give = (id: string, acorns: number, gift: string) => {
    const key = `${w.key}:${id}`;
    const a = grant(data, key, acorns, today);
    if (a !== undefined) out.push({ id, key, name: WINTER[id].name, gift, acorns: a });
  };
  if (isDay(today, C.xmasDay.day)) give('W02', C.xmasDay.acorns, `도토리 ${C.xmasDay.acorns}알`);
  if (isDay(today, C.newYear.day)) give('W05', C.newYear.acorns, `도토리 ${C.newYear.acorns}알`);
  if (isDay(today, C.yearEnd.day) && isRpSentence(sentence)) give('W04', 0, `칭호 ‘${WINTER.W04.name}’`);
  // W03: 겨울 서재를 장착한 채 완료한 장수(이번 겨울)
  if (data.shop.equipped.theme === w.item && !paid(data, `${w.key}:W03`)) {
    const season = (data.shop.season ||= {});
    const counts = (season.counts ||= {});
    const ck = `${w.key}:W03`;
    counts[ck] = (counts[ck] || 0) + 1;
    if (counts[ck] >= C.snowCards) {
      give('W03', 0, '‘포근한 눈’ 효과 영구 해금');
      // 효과는 한 번만 생긴다. 다음 겨울에 다시 받으면 획득 연도만 늘어난다.
      if (!data.shop.owned.includes(C.snowItem)) data.shop.owned.push(C.snowItem);
    }
  }
  return out;
}

/** 이번 겨울의 W03 진행도 */
export function snowProgress(data: AppData, today: LocalDate): { done: number; goal: number; got: boolean } | undefined {
  const w = winterOf(today);
  if (!w) return undefined;
  return { done: Math.min(CONFIG.winter.snowCards, data.shop.season?.counts?.[`${w.key}:W03`] || 0), goal: CONFIG.winter.snowCards, got: paid(data, `${w.key}:W03`) };
}

/** 기념장별 획득 연도(장부의 키에서 읽는다) */
export function winterYears(data: AppData): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const k of data.acorns.bonuses) {
    const m = /^winter-(\d{4}):(W0\d)$/.exec(k);
    if (m) (out[m[2]] ||= []).push(Number(m[1]));
  }
  for (const v of Object.values(out)) v.sort();
  return out;
}

/* ---------- 추가 보상(v0.5 2장) ---------- */

/**
 * 첫 학습 완료 선물(전체 1회). 기존 학습자도 업데이트 뒤 첫 실제 카드 완료 때 환영 선물로 같은 값을 받는다.
 * 가상 예문만 푼 경우도 첫 카드 완료로 친다(진단은 카드가 아니다).
 */
export function welcomeGift(data: AppData, today: LocalDate): Unlock | undefined {
  const key = 'once:first-study';
  const a = grant(data, key, CONFIG.rewards.firstStudy, today);
  return a === undefined ? undefined : { id: 'first-study', key, name: '첫 학습 완료', gift: `환영 선물 도토리 ${a}알`, acorns: a };
}

/** 일일 목표 달성 보상: 그날 새로 찍힌 황금 도장에 한 번. 이미 기록된 날에는 주지 않는다. */
export function dailyGoalGift(data: AppData, today: LocalDate, newlyStamped: boolean): Unlock | undefined {
  if (!newlyStamped) return undefined;
  const key = `daily:${today}`;
  const a = grant(data, key, CONFIG.rewards.dailyGoal, today);
  return a === undefined ? undefined : { id: 'daily', key, name: '오늘의 목표 달성', gift: `도토리 ${a}알`, acorns: a };
}
