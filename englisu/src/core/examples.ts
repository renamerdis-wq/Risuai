/**
 * L29 · 내장 예문: 채팅이 없거나 카드가 모자랄 때 직접 담아 푸는 예문. 기록이 남지 않는 체험과 다르다:
 * 담으면 실제 카드가 되고 복습에 들어간다. 채팅을 읽지 않고 AI 요청도 없다.
 *
 * 자료 형식(src/data/examples.json, 배열):
 *   { "id": "ex.a2.0001",        // 고정 ID(바꾸지 않는다. 중복 방지와 다시 권하지 않기에 쓴다)
 *     "level": "A2",             // A1~C2. 학습자의 수준과 같은 것만 권한다(모자라도 수준을 낮추지 않는다)
 *     "en": "Please turn off the light.",
 *     "ko": "불 좀 꺼 줘.",
 *     "answer": "turn off",      // 정답 범위: en 안에 그대로 한 번만 나와야 한다(여러 번이면 "start"로 위치를 적는다)
 *     "start": 7,                // (선택) 정답이 시작하는 자리
 *     "meaningKo": "끄다" }
 * 진단 문항 · 독립 검수 자료는 여기에 넣지 않는다.
 */
import raw from '../data/examples.json';
import rawAlts from '../data/exampleAlts.json';
import { buildQuestion, makeManualCard } from './cards';
import { dayPlan, planSetting } from './plan';
import { LEVELS, type AppData, type Card, type Cefr, type LocalDate, type Sentence } from './types';

export interface Example {
  id: string;
  level: Cefr;
  en: string;
  ko: string;
  answer: string;
  start?: number;
  meaningKo: string;
  /** (L37) 한국어 번역에서 학습 표현에 대응하는 구간(UTF-16, 끝 제외). 사람이 지정한 값이다 */
  koStart?: number;
  koEnd?: number;
}
export const EXAMPLE_WORK = '내장 예문';
export const EXAMPLE_MAX = 10;

/** 정답 범위가 원문 안에 분명히 있는 예문만 쓴다. 돌려주는 start 는 정답이 시작하는 자리(없으면 -1) */
export function exampleStart(e: Example): number {
  if (!e || !e.id || !e.en || !e.answer || !e.meaningKo || !LEVELS.includes(e.level)) return -1;
  if (typeof e.start === 'number') return e.en.slice(e.start, e.start + e.answer.length) === e.answer ? e.start : -1;
  const at = e.en.indexOf(e.answer);
  return at >= 0 && e.en.indexOf(e.answer, at + 1) < 0 ? at : -1;
}

let list: Example[] = (raw as Example[]).filter((e) => exampleStart(e) >= 0);
/** 시험용: 예문 묶음을 바꾼다(앱의 자료는 examples.json 하나다) */
export function setExamples(next: Example[]): void {
  list = next.filter((e) => exampleStart(e) >= 0);
}
export const exampleCount = (): number => list.length;
/**
 * (L37) 내장 예문 카드의 한국어 강조 구간. 그 카드의 번역이 지금 예문의 번역과 글자 그대로 같을 때만 돌려준다.
 * 번역이 바뀌었거나(예전 번역 · 사용자가 고친 번역) 구간이 맞지 않으면 null: 강조를 생략한다(짐작해서 칠하지 않는다).
 * 예문 카드가 아니면 undefined.
 */
export function exampleKoSpan(card: Pick<Card, 'exampleId'>, sentence: Pick<Sentence, 'en' | 'ko'>): [number, number] | null | undefined {
  if (!card.exampleId) return undefined;
  const e = list.find((x) => x.id === card.exampleId);
  if (!e || typeof e.koStart !== 'number' || typeof e.koEnd !== 'number') return null;
  if (!sentence.ko || sentence.ko !== e.ko || sentence.en !== e.en) return null;
  if (!(e.koStart >= 0 && e.koStart < e.koEnd && e.koEnd <= e.ko.length)) return null;
  return [e.koStart, e.koEnd];
}
/** 이 수준에 준비된 예문 수(담은 것 포함) */
export const exampleTotal = (level: Cefr): number => list.filter((e) => e.level === level).length;
/** 지금 더 고를 수 있는 예문 수: 목표의 빈자리 · 남은 예문 · 10 가운데 가장 작은 수 */
export function exampleOffer(data: Pick<AppData, 'reviews' | 'cards' | 'sentences' | 'settings'>, today: LocalDate, level: Cefr): number {
  return Math.min(exampleRoom(data, today), exampleCandidates(data, level).length, EXAMPLE_MAX);
}

/** 첫인사 예시(Please turn off the light.)와 표현이 겹치는 예문: 그 수준의 맨 뒤에 권한다 */
const LATE = new Set(['l29-a2-002']);

/**
 * 이 예문을 담았을 때 처음 가려질 범위. 직접 만든 카드와 같은 규칙(buildQuestion)을 그대로 쓴다: 긴 표현은 핵심 낱말부터 가리고
 * 목적어 · 나머지는 보여 준다(pick you up → pick, take into account → take). 목록과 퀴즈가 같은 빈칸을 보여 주게 하려는 것이다.
 */
export function exampleBlank(e: Example): { start: number; end: number } | null {
  const at = exampleStart(e);
  if (at < 0) return null;
  const sentence = { id: 's', en: e.en, ko: e.ko, link: 'confirmed', savedAt: '' } as Sentence;
  const card = makeManualCard({ sentence, start: at, end: at + e.answer.length, meaningKo: e.meaningKo });
  return buildQuestion(card, sentence).range;
}

/**
 * 오늘 내장 예문으로 채울 수 있는 자리: 목표 − 오늘 마친 서로 다른 카드 − 지금 풀 수 있는 계획 카드(0 이상, 한 번에 최대 10장).
 * 새 표현을 넣지 않는 '복습만' 설정이면 0이다.
 */
export function exampleRoom(data: Pick<AppData, 'reviews' | 'cards' | 'sentences' | 'settings'>, today: LocalDate): number {
  if (planSetting(data.settings).fresh <= 0) return 0;
  const p = dayPlan(data, today);
  return Math.max(0, Math.min(EXAMPLE_MAX, p.target - p.goalDone - p.left));
}

/** 이 수준에서 아직 담지 않은 예문(담은 예문의 카드를 지우면 다시 후보가 된다). 수준을 낮춰 채우지 않는다 */
export function exampleCandidates(data: Pick<AppData, 'cards'>, level: Cefr): Example[] {
  const have = new Set(data.cards.map((c) => c.exampleId).filter(Boolean));
  const mine = list.filter((e) => e.level === level && !have.has(e.id));
  return [...mine.filter((e) => !LATE.has(e.id)), ...mine.filter((e) => LATE.has(e.id))];
}

/* ───────── L30 · 같은 문장에 다른 답을 썼을 때 ───────── */

/**
 * 내장 예문 한 장에 대해 사람이 확인한 다른 답. 문장마다 따로 적는다(동의어를 일괄로 바꾸거나 비슷한 정도를 추정하지 않는다).
 * - alternate: 이 문장에서 자연스러운 다른 답. 기존 '이렇게도 말할 수 있어요' 경로로 인정한다.
 * - contrast: 뜻이 조금 다른 답. 차이를 설명하고 다시 풀게 한다(정답으로 치지 않는다).
 * firstTarget/firstInput: 표현의 첫 낱말만 가린 빈칸일 때의 짝(regardless → irrespective). 전체 빈칸은 answer ↔ alternative.
 */
export interface ExampleAlt {
  id: string;
  en: string;
  answer: string;
  start: number;
  kind: 'alternate' | 'contrast';
  alternative: string;
  tip: string;
  firstTarget: string;
  firstInput: string;
}
let alts: ExampleAlt[] = rawAlts as ExampleAlt[];
/** 시험용 */
export function setExampleAlts(next: ExampleAlt[]): void {
  alts = next;
}

/**
 * 이 문제에 쓸 다른 답. 내장 예문에서 담은 그대로의 카드에만 적용한다:
 * 예문 ID · 원문 · 정답 표현 · 범위가 모두 규칙과 같아야 한다(사용자가 고친 카드, 예전 문장, 채팅 · 붙여넣기 문장에는 쓰지 않는다).
 * 빈칸이 표현 전체면 전체 대안을, 규칙이 적은 첫 낱말과 정확히 같으면 그 낱말의 대안을 돌려준다. 그 밖의 빈칸에는 없다.
 */
export function exampleAltFor(card: Pick<Card, 'exampleId' | 'start' | 'end' | 'answer'>, sentence: Pick<Sentence, 'en'>, range: { start: number; end: number }, target: string): { kind: ExampleAlt['kind']; input: string; tip: string } | null {
  if (!card.exampleId) return null;
  const r = alts.find((x) => x.id === card.exampleId);
  if (!r || sentence.en !== r.en || card.answer !== r.answer || card.start !== r.start || card.end !== r.start + r.answer.length) return null;
  if (range.start === card.start && range.end === card.end && target === r.answer) return { kind: r.kind, input: r.alternative, tip: r.tip };
  if (range.start === r.start && range.end === r.start + r.firstTarget.length && target === r.firstTarget) return { kind: r.kind, input: r.firstInput, tip: r.tip };
  return null;
}
