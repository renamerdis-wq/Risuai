import { CONFIG } from './config';
import { addDays, localDate } from './dates';
import { nextBlankLevel, BLANK_VER } from './blank';
import type { Card, FirstResult, LocalDate, ReviewLog, Sentence } from './types';

export interface GradeInput {
  first: FirstResult;
  hint: boolean;
  mode: 'choice' | 'recall';
  today: LocalDate;
  at: string;
  /** v0.4: 이번에 낸 빈칸 단계와 전체 단계 수, 도움의 종류 */
  blankLevel?: number;
  blankLevels?: number;
  help?: ('hint' | 'choice' | 'reveal' | 'alternate')[];
  /** (L39) 배운 표현 떠올리기: 복습 단계와 예정일을 바꾸지 않고 오늘 푼 것으로만 남긴다(기한이 안 된 배운 카드) */
  keep?: boolean;
}

export interface GradeOutcome {
  card: Card;
  log?: ReviewLog;
  /** 이번 학습 끝에 한 번 더 볼지 */
  requeue: boolean;
}

/**
 * 첫 응답으로 복습 간격을 정한다.
 * - 새 카드 학습 완료 → 다음 날 원문 복원형
 * - 힌트 없이 첫 시도 정답 → 1 → 3 → 7 → 14 → 30일, 이후 30일 유지
 * - 힌트 사용 또는 오답 → 이번 학습 끝에 한 번 더, 다음 날 1일 단계부터
 * - 건너뜀 → 기록만 남기지 않고 그대로 둔다(완료 수에서 빠진다)
 * 같은 날 반복한 정답으로 간격을 여러 단계 올리지 않는다.
 */
export function gradeCard(card: Card, g: GradeInput): GradeOutcome {
  if (g.first === 'skipped') return { card, requeue: false };
  const fresh = card.srs.stage < 0;
  const clean = g.first === 'correct' && !g.hint;
  // (L30) 첫 시도에, 다른 도움(힌트 · 보기 · 정답 공개) 없이 쓴 인정 답: 틀린 것이 아니다.
  // 복습 카드는 지금 단계와 그 간격을 유지하고(승급은 하지 않는다) 당일 다시 내지 않는다. 새 카드는 첫 복습 일정으로 등록하고 다시 풀기를 강제하지 않는다.
  const accepted = g.first === 'alternate' && (g.help || []).every((x) => x === 'alternate');
  const srs = { ...card.srs };
  let requeue = false;
  if (srs.lastGradedOn === g.today && !fresh) {
    // 오늘 이미 채점한 카드: 단계는 그대로 둔다.
    return { card, requeue: false };
  }
  if (g.keep && !fresh) {
    // (L39) 배운 표현 떠올리기: 단계 · 예정일 · 빈칸 길이는 그대로 두고 풀이 기록만 남긴다(오늘의 목표 · 보상에는 다른 풀이처럼 한 번 센다).
    // 같은 날 다시 풀어도 위의 판정에 걸려 두 번 세지 않는다. 도움을 받았거나 틀렸으면 이번 묶음 끝에 한 번 더 낸다.
    srs.lastGradedOn = g.today;
    const log: ReviewLog = { cardId: card.id, at: g.at, date: g.today, mode: g.mode, first: g.first, hint: g.hint, stage: srs.stage, nextDue: srs.due, fresh: false, blankLevel: g.blankLevel, help: g.help && g.help.length ? g.help : undefined };
    return { card: { ...card, srs }, log, requeue: !clean && !accepted };
  }
  if (fresh) {
    srs.stage = 0;
    srs.learnedOn = g.today;
    srs.due = addDays(g.today, CONFIG.intervals[0]);
    requeue = !clean && !accepted;
  } else if (accepted) {
    srs.due = addDays(g.today, CONFIG.intervals[srs.stage]);
  } else if (clean) {
    srs.stage = Math.min(srs.stage + 1, CONFIG.intervals.length - 1);
    srs.due = addDays(g.today, CONFIG.intervals[srs.stage]);
  } else {
    srs.stage = 0;
    srs.due = addDays(g.today, CONFIG.intervals[0]);
    requeue = true;
  }
  srs.lastGradedOn = g.today;
  const next: Card = { ...card, srs };
  // 빈칸 길이: 도움 없이 첫 제출에 맞히면 다음 복습에서 한 단계 넓히고, 오답이면 좁히고, 도움을 받았으면 유지한다.
  // (L45) 이 카드의 단계는 새 방식으로 적힌다는 표시(불러올 때 예전 단계로 잘못 읽어 옮기지 않게).
  next.blankVer = BLANK_VER;
  if (g.blankLevel !== undefined && g.blankLevels) next.blankLevel = nextBlankLevel(g.blankLevel, g.blankLevels, clean ? 'clean' : g.first === 'wrong' ? 'wrong' : 'helped'); // 인정 답은 '도움받음'과 같이 빈칸 길이를 유지한다
  const log: ReviewLog = { cardId: card.id, at: g.at, date: g.today, mode: g.mode, first: g.first, hint: g.hint, stage: srs.stage, nextDue: srs.due, fresh, blankLevel: g.blankLevel, help: g.help && g.help.length ? g.help : undefined };
  return { card: next, log, requeue };
}

/**
 * 출제할 수 있는 카드인지: 활성, 아는 표현 아님, 원문 있음.
 * (L40) 번역 연결이 미확정(길이로 맞춘 번역)이어도 출제한다: 영어 원문 · 빈칸 · 뜻이 있으면 배울 수 있고, 그 번역은 '참고 번역'으로만 보인다.
 */
export function isSchedulable(card: Card, sentence: Sentence | undefined): boolean {
  return !!sentence && card.active && !card.known && !!sentence.en;
}

export function dueCards(cards: Card[], sentences: Map<string, Sentence>, today: LocalDate): Card[] {
  return cards
    .filter((c) => c.srs.stage >= 0 && c.srs.due !== undefined && c.srs.due <= today && isSchedulable(c, sentences.get(c.sentenceId)))
    .sort((a, b) => (a.srs.due! < b.srs.due! ? -1 : a.srs.due! > b.srs.due! ? 1 : a.createdAt < b.createdAt ? -1 : 1)); // 밀린 카드부터
}

/**
 * (L39) 떠올려 볼 수 있는 배운 카드: 이미 배웠고(단계 0 이상) 아직 복습 기한이 아니며 오늘 풀지 않은 카드.
 * 기한이 된 카드는 여기 넣지 않는다(그것은 평소 복습으로 푼다). 다음 복습이 가까운 것부터.
 */
export function recallCards(cards: Card[], sentences: Map<string, Sentence>, today: LocalDate, doneToday: ReadonlySet<string>): Card[] {
  return cards
    .filter((c) => c.srs.stage >= 0 && c.srs.due !== undefined && c.srs.due > today && c.srs.lastGradedOn !== today && !doneToday.has(c.id) && isSchedulable(c, sentences.get(c.sentenceId)))
    .sort((a, b) => (a.srs.due! < b.srs.due! ? -1 : a.srs.due! > b.srs.due! ? 1 : a.createdAt < b.createdAt ? -1 : 1));
}

export function newCards(cards: Card[], sentences: Map<string, Sentence>): Card[] {
  return cards.filter((c) => c.srs.stage < 0 && isSchedulable(c, sentences.get(c.sentenceId))).sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

/** 오늘 새로 학습을 끝낸 카드 수 */
export function learnedToday(reviews: ReviewLog[], today: LocalDate): number {
  return new Set(reviews.filter((r) => r.fresh && r.date === today).map((r) => r.cardId)).size;
}

/** 연속 학습일: 오늘(또는 어제)까지 끊기지 않고 푼 날 수 */
export function streak(reviews: ReviewLog[], today: LocalDate): number {
  // 하루에 실제 학습 카드 한 장만 풀어도 인정한다(새 카드 · 복습 모두). 건너뛴 것만 있는 날과 기록이 없는 체험은 세지 않는다.
  const days = new Set(reviews.filter((r) => r.first !== 'skipped').map((r) => r.date));
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** 첫 주에 판단할 세 가지: 문장을 담은 날, 다시 열어 푼 날, 다음 날 힌트 없이 맞힌 수/시도 수 */
export function firstWeekReport(sentences: Sentence[], reviews: ReviewLog[], today: LocalDate) {
  const from = addDays(today, -6);
  const inWeek = (d: string) => d >= from && d <= today;
  const savedDays = new Set(sentences.filter((s) => !s.sample).map((s) => localDate(new Date(s.savedAt))).filter(inWeek));
  const solvedDays = new Set(reviews.map((r) => r.date).filter(inWeek));
  const recalls = reviews.filter((r) => !r.fresh && r.mode === 'recall' && inWeek(r.date));
  return {
    savedDays: savedDays.size,
    solvedDays: solvedDays.size,
    recallCorrect: recalls.filter((r) => r.first === 'correct' && !r.hint).length,
    recallTotal: recalls.length,
  };
}
