/**
 * 계절 무료 이용(v0.5). 해마다 같은 날짜에 계절 서재를 무료로 쓸 수 있다.
 * - 기기 현지 달력 기준이고 양 끝 날짜를 포함한다.
 * - 영구 보유(shop.owned) · 임시 이용 가능 여부(여기서 계산) · 실제 장착(shop.equipped)은 서로 다른 것이다.
 * - 날짜·가격·문구는 CONFIG.seasons 에 있고, 여기에는 판정만 있다. 추가 AI 요청이나 서버는 쓰지 않는다.
 */
import { CONFIG } from './config';
import type { LocalDate } from './types';

export interface SeasonDef {
  id: string;
  /** 무료로 열리는 상점 아이템 */
  item: string;
  /** [월, 일] 시작과 마지막 이용일(포함). 마지막 날이 시작보다 앞이면 다음 해로 넘어간다. */
  from: readonly [number, number];
  to: readonly [number, number];
  name: string;
}

export interface ActiveSeason {
  id: string;
  /** 지급·기록에 쓰는 키. 해를 넘겨도 시작 연도를 따른다(예: 2027-01-01 은 winter-2026). */
  key: string;
  item: string;
  name: string;
  first: LocalDate;
  /** 마지막 이용일(포함) */
  last: LocalDate;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, [m, d]: readonly [number, number]): LocalDate => `${y}-${pad(m)}-${pad(d)}`;

/** 이 날짜가 속한 계절 기간(없으면 undefined) */
export function seasonOn(def: SeasonDef, today: LocalDate): ActiveSeason | undefined {
  const year = Number(today.slice(0, 4));
  const wraps = ymd(2000, def.to) < ymd(2000, def.from);
  for (const start of wraps ? [year, year - 1] : [year]) {
    const first = ymd(start, def.from);
    const last = ymd(wraps ? start + 1 : start, def.to);
    if (today >= first && today <= last) return { id: def.id, key: `${def.id}-${start}`, item: def.item, name: def.name, first, last };
  }
  return undefined;
}

/** 시험·개발 화면에서 계절 달력을 바꿔 끼운다(null 이면 기본 달력). */
let override: readonly SeasonDef[] | null = null;
export function setSeasonCalendar(defs: readonly SeasonDef[] | null): void {
  override = defs;
}

export function activeSeasons(today: LocalDate, defs: readonly SeasonDef[] = override || CONFIG.seasons): ActiveSeason[] {
  return defs.map((d) => seasonOn(d, today)).filter((s): s is ActiveSeason => !!s);
}

/** 오늘 무료로 쓸 수 있는 아이템 ID → 그 계절 */
export function freeToday(today: LocalDate, defs: readonly SeasonDef[] = override || CONFIG.seasons): Map<string, ActiveSeason> {
  return new Map(activeSeasons(today, defs).map((s) => [s.item, s]));
}

/** '1월 1일' 같은 짧은 날짜 */
export const dayLabel = (d: LocalDate): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
export const dayShort = (d: LocalDate): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
