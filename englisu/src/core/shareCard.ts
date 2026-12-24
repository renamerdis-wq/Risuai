/**
 * 자랑 카드: 무엇을 그릴지 정하는 부분(순수 계산). 그리기는 ui/cardRender.ts 가 한다.
 * 카드에는 숫자와, 허용된 그림·칭호·문구의 ID 만 들어간다.
 * RP 원문, 캐릭터·작품·방 이름, 학습 문장, 계정 정보는 받지도 그리지도 않는다.
 */
import { ownedBadges, titles } from './book';
import { streak } from './srs';
import { vocabCounts } from './stats';
import type { AppData, LocalDate } from './types';

export type CardStatId = 'streak' | 'solves' | 'cards' | 'words' | 'badges';
export interface CardStat {
  id: CardStatId;
  label: string;
  value: number;
  unit: string;
}

/**
 * 카드에 쓸 수 있는 숫자. 편집기를 열 때 한 번 계산하고, 미리보기와 저장본이 같은 값을 쓴다.
 * - 연속 학습: 홈과 같은 기준(오늘 기록이 없으면 어제부터 센다).
 * - 누적 풀이: 건너뛴 것을 뺀 풀이 기록 수. 같은 카드를 다른 날 다시 풀면 한 회 더 센다.
 * - 풀어 본 카드: 위 기록의 서로 다른 카드 수.
 * - 익숙해진 낱말: 단어장과 같은 계산.
 * - 획득 배지: 해금한 업적과 겨울 기념장(여러 해 받아도 하나).
 */
export function cardStats(data: AppData, today: LocalDate): CardStat[] {
  const solved = data.reviews.filter((r) => r.first !== 'skipped');
  return [
    { id: 'streak', label: '연속 학습', value: streak(data.reviews, today), unit: '일' },
    { id: 'solves', label: '누적 풀이', value: solved.length, unit: '회' },
    { id: 'cards', label: '풀어 본 카드', value: new Set(solved.map((r) => r.cardId)).size, unit: '장' },
    { id: 'words', label: '익숙해진 낱말', value: vocabCounts(data.cards, data.reviews).masteredWords, unit: '개' },
    { id: 'badges', label: '획득 배지', value: ownedBadges(data).length, unit: '개' },
  ];
}

export type CardTheme = 'strawberry' | 'cream';
export type CardRatio = 'square' | 'portrait';
export type CardMascot = 'strawberry' | 'idle' | 'reading' | 'none';

export const CARD_THEMES: Record<CardTheme, { name: string; mascot: CardMascot }> = {
  strawberry: { name: '딸기 소풍', mascot: 'strawberry' },
  cream: { name: '크림 서재', mascot: 'reading' },
};
export const CARD_MASCOTS: Record<CardMascot, string> = { strawberry: '딸기 잉수', idle: '기본 잉수', reading: '책 읽는 잉수', none: '숨김' };
export const CARD_SIZE: Record<CardRatio, { w: number; h: number; name: string }> = {
  square: { w: 1080, h: 1080, name: '정사각형' },
  portrait: { w: 1080, h: 1350, name: '세로형' },
};
/** 잉수의 한마디(미리 써 둔 문구만. 사용자가 적는 글은 받지 않는다) */
export const CARD_LINES: Record<string, string> = {
  step: '오늘도 한 장씩, 차곡차곡!',
  acorn: '도토리 한 알만큼 더 자랐어!',
  together: '같이 읽어서 더 즐거웠어.',
  first: '우리의 첫 페이지',
};
export const STATS_MAX = 4;

export interface CardSpec {
  theme: CardTheme;
  ratio: CardRatio;
  /** 보여 줄 기록(1~4개). 첫 번째가 가장 큰 숫자다 */
  stats: CardStatId[];
  /** 보여 줄 칭호(없으면 숨김) */
  titleId?: string;
  /** 칭호의 배지를 함께 보일지(칭호가 있을 때만 뜻이 있다) */
  badge: boolean;
  mascot: CardMascot;
  /** 테마를 바꿀 때 잉수를 테마에 맞출지(사용자가 직접 고른 뒤에는 그대로 둔다) */
  mascotAuto: boolean;
  /** 한마디 문구 ID(없으면 숨김) */
  line?: string;
}

/** 처음 열었을 때의 구성: 딸기 소풍 · 정사각형 · 연속 학습과 누적 풀이 · 수첩의 대표 칭호 */
export function defaultSpec(data: AppData): CardSpec {
  const mine = titles(data);
  const titleId = mine.some((t) => t.id === data.book?.title) ? data.book!.title : undefined;
  const any = data.reviews.some((r) => r.first !== 'skipped');
  return { theme: 'strawberry', ratio: 'square', stats: ['streak', 'solves'], titleId, badge: true, mascot: 'strawberry', mascotAuto: true, line: any ? 'step' : 'first' };
}

/** 값을 걸러 안전한 구성으로 만든다(알 수 없는 ID, 갖지 못한 칭호, 개수 초과를 버린다). */
export function cleanSpec(data: AppData, spec: CardSpec): CardSpec {
  const known: CardStatId[] = ['streak', 'solves', 'cards', 'words', 'badges'];
  const stats = [...new Set(spec.stats.filter((s) => known.includes(s)))].slice(0, STATS_MAX);
  const titleId = titles(data).some((t) => t.id === spec.titleId) ? spec.titleId : undefined;
  return {
    theme: spec.theme in CARD_THEMES ? spec.theme : 'strawberry',
    ratio: spec.ratio in CARD_SIZE ? spec.ratio : 'square',
    stats: stats.length ? stats : ['streak'],
    titleId,
    badge: !!spec.badge,
    mascot: spec.mascot in CARD_MASCOTS ? spec.mascot : 'none',
    mascotAuto: !!spec.mascotAuto,
    line: spec.line && spec.line in CARD_LINES ? spec.line : undefined,
  };
}

/** 테마를 바꾼다. 잉수를 직접 고른 적이 없으면 테마에 어울리는 잉수로 따라간다. */
export function withTheme(spec: CardSpec, theme: CardTheme): CardSpec {
  return { ...spec, theme, mascot: spec.mascotAuto ? CARD_THEMES[theme].mascot : spec.mascot };
}

/** 기록을 켜고 끈다. 하나는 남기고, 네 개를 넘기지 않는다. */
export function toggleStat(spec: CardSpec, id: CardStatId): CardSpec {
  const on = spec.stats.includes(id);
  if (on) return spec.stats.length > 1 ? { ...spec, stats: spec.stats.filter((s) => s !== id) } : spec;
  return spec.stats.length >= STATS_MAX ? spec : { ...spec, stats: [...spec.stats, id] };
}

/** 고른 기록을 대표(가장 큰 숫자)로 올린다. */
export function heroStat(spec: CardSpec, id: CardStatId): CardSpec {
  return spec.stats.includes(id) ? { ...spec, stats: [id, ...spec.stats.filter((s) => s !== id)] } : spec;
}
