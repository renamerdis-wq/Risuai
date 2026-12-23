import type { LocalDate } from './types';

/** 테스트에서 시계를 고정할 수 있도록 주입한다. */
export type Clock = () => Date;
export const systemClock: Clock = () => new Date();

const pad = (n: number) => String(n).padStart(2, '0');

/** 기기 현지 날짜 */
export function localDate(d: Date): LocalDate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parse(date: LocalDate): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = parse(date);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export function diffDays(from: LocalDate, to: LocalDate): number {
  return Math.round((parse(to).getTime() - parse(from).getTime()) / 86400000);
}

export function weekdayKo(date: LocalDate): string {
  return '일월화수목금토'[parse(date).getDay()];
}

export function shortDate(date: LocalDate): string {
  const [, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일`;
}

/** 0 이상 1 미만 난수. 테스트에서 보기 순서를 고정할 때 바꾼다. */
export type Rng = () => number;

export function seededRng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

let counter = 0;
export function newId(prefix: string, clock: Clock = systemClock, rng: Rng = Math.random): string {
  counter = (counter + 1) % 1296;
  return `${prefix}_${clock().getTime().toString(36)}${counter.toString(36)}${Math.floor(rng() * 46656).toString(36)}`;
}
