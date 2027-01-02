import { needsBlankPick, blankPart } from '../../core/blank';
import { CONFIG } from '../../core/config';
import { addDays } from '../../core/dates';
import { act } from '../../core/care';
import { noteCandidate } from '../../core/gifts';
import { food as foodOf, grantGoalSnack, snackLine, walkStamp, type FoodId } from '../../core/pantry';
import { noteCardDone, syncBook } from '../../core/book';
import { studyKey, studyKoFor } from '../../core/cards';
import { dailyGoalGift, welcomeGift, winterCardDone, type Unlock } from '../../core/rewards';
import { SHOP } from '../mascotAssets';
import { alternatesFor, buildQuestion, cardKind, gradeChoice, type Question } from '../../core/cards';
import { countKo, grade, hintStages, hintText } from '../../core/grade';
import { variantFor, type Variant, type VariantSet } from '../../core/variants';
import variantSets from '../../data/variants.json';
import { awardStudy, stampGoalDay } from '../../core/acorns';
import { todayCounts } from '../../core/store';
import { gradeCard } from '../../core/srs';
import { dayPlan } from '../../core/plan';
import { ALTERNATE_LINE, CHOICE_LINE, compareLine, praiseLine, REVEAL_LINE, reviewLine, wrongLine, type SolveCtx } from '../../core/feedback';
import { wordIndex } from '../../core/lexiconData';
import { deleteCard } from '../../core/store';
import type { Card, FirstResult, Sentence } from '../../core/types';
import { normalizeAnswer, tokenize } from '../../core/text';
import { compareAnswers, diffAnswer, type AnswerDiff } from '../../core/answerDiff';
import { makeTapper } from '../wordTap';
import { splitOf } from '../../core/splitExpr';
import { grammarView } from '../grammarView';
import { cardGrammar } from '../../core/cardBase';
import { scopeOfChat } from '../../core/lexUser';
import type { App } from '../app';
import { exampleKoSpan, exampleOffer } from '../../core/examples';
import { koMeaningSpan } from '../../core/koSpan';
import { learnerLevel } from '../flows';
import { exampleAltFor } from '../../core/examples';
import { cardEntry } from './book';
import { analysisReady, studyConsent } from '../flows';
import { btn, chip, h, icon } from '../dom';
import { acornIcon, mascot, type Mood } from '../mascot';

interface QState {
  cardId: string;
  q: Question;
  fresh: boolean;
  /** 0: 아직 도움 없음 · 1: 첫 글자와 길이를 보여줌 */
  hintStep: number;
  help: Set<'hint' | 'choice' | 'reveal' | 'alternate'>;
  first?: FirstResult;
  attempts: number;
  /** 직접 써서 낸 횟수(보기 선택은 세지 않는다) */
  typed: number;
  /** 이번 풀이에서 틀린 횟수 */
  wrongs: number;
  /** 풀이 뒤의 둘째 줄(지난번과의 비교 또는 원문 안내) */
  sub?: string;
  /** '한 번 더 연습'을 눌렀는지 */
  again?: boolean;
  value: string;
  /** 눌러서 뜻을 보고 있는 낱말(원문에서의 위치). 기록에 남지 않는다 */
  look?: { at: number; word: string };
  /** 지금 방의 개인 사전 구분값(내가 적은 뜻을 보여 줄 때만 쓴다) */
  scope?: string;
  /** 마지막으로 낸 오답(정답 보기에서 견주어 보여 준다) */
  lastWrong?: string;
  /** 정답을 볼 때 견줄 내 답: 쓰다 만 것이 있으면 그것, 없으면 마지막 오답 */
  mine?: string;
  /** (L30) 인정 답으로 받아 준 내 입력(비교 칸에 보여 준다) */
  altMine?: string;
  /** (L30) 뜻 구별 안내의 본문(다시 풀기 전까지) */
  contrast?: string;
  select?: [number, number];
  showOptions: boolean;
  picked?: string;
  wrongPicks: string[];
  /** 보기로 맞힌 뒤 직접 입력을 고를 수 있는 상태 */
  choiceSolved: boolean;
  finished: boolean;
  restored: boolean;
  /** try: 틀렸지만 다시 해 볼 수 있다(살구색). bad 는 저장 실패 같은 실제 오류에만 쓴다 */
  message?: { kind: 'ok' | 'bad' | 'info' | 'try'; text: string };
  /** 오답일 때의 비교 줄(어디가 다른지). 입력을 고치면 지운다 */
  diff?: AnswerDiff;
  /** AI 번역을 가져오지 못했을 때 번역 자리에 보여 줄 말 */
  trFail?: string;
  /** (L41 개정) 번역 자리에 무엇을 보일지: 학습용 번역(기본) · 기존 번역 */
  koView?: 'study' | 'orig';
  /** (L43) 단어별 칸에 적은 값(칸 수는 빈칸의 단어 수) */
  vals?: string[];
  /** (L43) 마지막으로 적던 칸 */
  slotAt?: number;
  /** (L42-3) 학습용 번역을 따로 받으려다 실패한 까닭(다시 보내지 않고 알리기만 한다) */
  studyFail?: string;
  /** 결과가 나온 뒤 해설로 한 번 내려갔는지 */
  scrolled?: boolean;
  full: boolean;
  /** 문단 전체 해석을 펼쳤는지(기본 접힘) */
  showPara?: boolean;
  mood: Mood;
  busy: boolean;
  /** 내 대사로 써보기(연습). 기록에 반영하지 않는다 */
  /** 결과 화면에서 '이미 알아요'를 눌렀는지. '다음 문제'를 누를 때 반영한다(그 전에는 되돌릴 수 있다) */
  known?: boolean;
  practice?: { v: Variant; value: string; done: boolean; message?: string; look?: { at: number; word: string } };
  /**
   * (L36-1) 결과가 확정된 순간에 이미 기록했는가. 기록한 뒤에는 결과 화면을 이 카드에 고정하고,
   * [다음 문제] · [마무리]는 이동만 한다(다시 채점 · 집계하지 않는다). snap 은 기록하기 직전의 값이다(결과 화면의 진도 · 복습 예고가 흔들리지 않게).
   */
  recorded?: boolean;
  snap?: { isRetry: boolean; prog: { text: string; pct: number; extra: boolean }; due?: string; requeue: boolean; kept: boolean; madeKnown?: boolean };
  /** 저장이 끝나기를 기다릴 때 쓴다(X · 연타) */
  saving?: Promise<boolean>;
  leaving?: boolean;
  /** 저장하지 못했다: 다시 저장을 권한다 */
  unsaved?: boolean;
}

const CHEER_LINE = '🐿️ 괜찮아! 마지막에 한 번 더 풀어 보자!';
const KO_LABEL = { existing: '기존 번역', ai: 'AI 해석', user: '내 번역' } as const;
const VARIANTS = variantSets as VariantSet[];

/**
 * 번역문에서 표현의 뜻에 해당하는 부분을 찾는다. 뜻풀이(예: '한숨을 내쉬다', '한 번에, 단번에')의 각 갈래에서
 * 괄호·물결표를 떼고, 끝의 '다'를 뗀 줄기가 번역문에 그대로 나올 때만 그 어절까지를 돌려준다.
 * 찾지 못하면 undefined (짐작해서 칠하지 않는다).
 */
export function locateMeaning(ko: string, meaning: string): [number, number] | undefined {
  const parts = meaning
    .replace(/\([^)]*\)/g, ' ')
    .split(/[,;\/·]/)
    .map((p) => p.replace(/[~…]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  let best: [number, number] | undefined;
  for (const part of parts) {
    for (const stem of [part, part.replace(/(하다|다)$/, '')]) {
      if (stem.length < 2) continue;
      const at = ko.indexOf(stem);
      if (at === -1) continue;
      let end = at + stem.length;
      while (end < ko.length && /[가-힣]/.test(ko[end])) end++; // 어미까지
      if (!best || end - at > best[1] - best[0]) best = [at, end];
      break;
    }
  }
  return best;
}

/** 기기에 영어 음성이 있을 때만 '다시 듣기'를 보여준다. 외부 음성 서비스로 보내지 않는다. */
/** (L36-2) 철자는 같고 뜻에 따라 발음이 달라지는 낱말: 단독 듣기 옆에 문장 듣기를 권한다 */
const HETERONYMS = new Set(['wound', 'lead', 'tear', 'tears', 'wind', 'winds', 'read', 'bow', 'bows', 'live', 'lives', 'minute', 'object', 'present', 'record', 'row', 'rows', 'close', 'use', 'dove', 'sow', 'bass']);
/** 이동 · 종료 때 나던 소리를 멈춘다 */
function hush(): void {
  try {
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  } catch {
    /* 음성을 쓸 수 없는 환경 */
  }
}

function localVoice(): SpeechSynthesisVoice | undefined {
  try {
    return typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('en') && v.localService);
  } catch {
    return undefined;
  }
}

/** 음성 목록이 이미 도착했는지(도착했는데 기기 음성이 없을 때만 '없어요'라고 알린다) */
function voicesKnown(): boolean {
  try {
    return typeof speechSynthesis !== 'undefined' && speechSynthesis.getVoices().length > 0;
  } catch {
    return false;
  }
}

/**
 * 브라우저(특히 안드로이드 크롬)는 음성 목록을 처음 물어본 뒤에야 불러오기 시작한다.
 * 문제를 여는 순간 미리 물어 두고, 목록이 늦게 도착하면 정답 화면에 버튼을 붙인다.
 */
let onVoices: (() => void) | undefined;
let voicesHooked = false;
function warmVoices(cb: () => void): void {
  onVoices = cb;
  try {
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.getVoices();
    if (!voicesHooked) {
      voicesHooked = true;
      speechSynthesis.addEventListener('voiceschanged', () => onVoices?.());
    }
  } catch {
    /* 음성 기능이 막힌 환경에서는 버튼을 보이지 않는다 */
  }
}

/** '이미 알아요'를 골랐을 때의 안내 */
export const KNOWN_LINE = '단어장에 남고 자동 복습만 멈춰요. 언제든 다시 시작할 수 있어요.';

export function quiz(app: App): HTMLElement {
  const data = app.store.data;
  warmVoices(() => {
    const q = app.scratch.quiz as QState | undefined;
    // 정답 화면에서 버튼 없이 기다리던 경우에만 다시 그린다(입력 중인 화면은 건드리지 않는다).
    if (q?.finished && !q.practice && !document.getElementById('q-listen') && localVoice()) void app.render();
  });
  const session = data.session;
  const smap = app.store.sentenceMap();
  // 지워졌거나 출제할 수 없게 된 카드는 건너뛴다.
  while (session && session.queue.length) {
    const c = data.cards.find((x) => x.id === session.queue[0]);
    if (c && smap.get(c.sentenceId)?.en) break;
    session.queue.shift();
  }
  // (L36-1) 방금 기록한 카드의 결과 화면: 대기열에서 이미 빠졌어도 그 카드에 고정해 보여 준다.
  const pinnedSt = app.scratch.quiz as QState | undefined;
  const pinned = session && pinnedSt?.recorded ? data.cards.find((x) => x.id === pinnedSt.cardId && smap.get(x.sentenceId)?.en) : undefined;
  if (pinnedSt?.recorded && !pinned) delete app.scratch.quiz;
  if (!session || (!pinned && !session.queue.length)) return finish(app);

  const card = pinned || data.cards.find((x) => x.id === session.queue[0])!;
  const sentence = smap.get(card.sentenceId)!;
  let st: QState = app.scratch.quiz;
  if (!st || st.cardId !== card.id) {
    st = app.scratch.quiz = { cardId: card.id, q: buildQuestion(card, sentence, false, app.rng), fresh: card.srs.stage < 0, hintStep: 0, help: new Set<'hint' | 'choice' | 'reveal' | 'alternate'>(), attempts: 0, typed: 0, wrongs: 0, value: '', showOptions: false, wrongPicks: [], choiceSolved: false, finished: false, restored: false, full: false, mood: 'thinking' as Mood, busy: false };
  }
  const q = st.q;
  const total = session.done.length + session.queue.length;
  const mixLine = (() => {
    if (session.done.length || session.retry.length) return '';
    const cs = session.queue.map((id) => data.cards.find((x) => x.id === id)).filter(Boolean) as Card[];
    const fresh = cs.filter((x) => x.srs.stage < 0).length;
    const review = cs.length - fresh;
    return fresh && review ? `이번 묶음 · 복습 ${review}장 + 새 표현 ${fresh}장 (섞여서 나와요)` : '';
  })();
  const rerender = () => void app.render();
  const words = q.target.trim().split(/\s+/).length;
  // (L45) 구동사 카드는 지금 어느 부분을 묻는지 알린다: 동사 → 짝이 되는 말 → 표현 전체(부사 · 전치사를 학습자에게는 '짝이 되는 말'이라고 부른다).
  const part = blankPart(card, sentence, q.range);
  const partName = part ? { verb: '동사', particle: '짝이 되는 말', whole: '표현 전체' }[part] : undefined;

  /** 이번 묶음 끝에 다시 나온 재도전인지 */
  const isRetry = st.snap ? st.snap.isRetry : session.retry.includes(card.id);
  const prog = st.snap ? st.snap.prog : (() => {
    if (session.plan) {
      const p = dayPlan(data, app.store.today());
      if (isRetry || p.done >= p.size) return { text: '추가 연습', pct: 100, extra: true };
      return { text: `${p.done + 1} / ${p.size}`, pct: (p.done / Math.max(1, p.size)) * 100, extra: false };
    }
    return { text: `${session.done.length + 1}/${total}`, pct: (session.done.length / Math.max(1, total)) * 100, extra: false };
  })();
  /**
   * (1.97.0) 화면 위의 진행 표시: 오늘 목표와 추가 연습을 나눠 적는다(하루 계획 묶음 · 배운 표현 묶음).
   * - 채점한 직후부터 오늘 목표를 반영한다: 채웠으면 "오늘 목표 10/10장 ✓". 오늘 화면의 숫자와 같은 계산이다.
   * - 추가 연습(다시 나온 카드)을 푸는 동안에는 목표를 그대로 두고, 남은 연습 장수만 따로 적는다. 0장이면 적지 않는다.
   * - 자정을 넘긴 추가 연습은 그 묶음을 시작한 날의 목표로 적는다(새날 목표에 넣지 않는다).
   */
  const topOf = (): { text: string; pct: number; extra: boolean; left: number } => {
    const left = session.queue.filter((id) => session.retry.includes(id)).length;
    if (!session.plan && !session.recall) return { ...prog, left: 0 };
    const now = app.store.today();
    const day = isRetry && session.date < now ? session.date : now;
    const p = dayPlan(data, day);
    const label = day === now ? '오늘 목표' : '어제 목표';
    const goal = `${Math.min(p.goalDone, p.target)}/${p.target}장`;
    if (p.met && (st.recorded || isRetry)) return { text: `${label} ${goal} ✓`, pct: 100, extra: false, left };
    if (isRetry) return { text: `${label} ${goal}`, pct: (Math.min(p.goalDone, p.target) / Math.max(1, p.target)) * 100, extra: false, left };
    // 배운 표현 묶음도 오늘 목표로 센다(묶음 안의 순서가 아니다): 풀기 전에는 이번이 몇 번째인지, 채점한 뒤에는 마친 장수.
    if (session.recall) return { text: `${Math.min(p.goalDone + (st.recorded ? 0 : 1), p.target)} / ${p.target}`, pct: (Math.min(p.goalDone, p.target) / Math.max(1, p.target)) * 100, extra: false, left };
    return { ...prog, left };
  };
  const ctx = (): SolveCtx => ({ typed: st.typed, help: [...st.help].filter((x) => x !== 'choice' || !st.choiceSolved), afterChoice: st.choiceSolved, retry: isRetry });
  const gradeInput = () => ({ first: st.first || ('correct' as FirstResult), hint: st.help.size > 0, mode: 'recall' as const, today: app.store.today(), at: app.store.now(), blankLevel: q.level, blankLevels: q.levels, help: [...st.help], keep: !!session.recall });

  /* ----- 결과 처리: 한 카드에 하루 한 번만 진도·보상·간격을 갱신한다 ----- */
  /** (L36-1) 이 카드가 묶음 끝에 다시 나와야 하는지에 맞춰 대기열을 맞춘다(결과를 본 뒤 '이미 알아요' · '한 번 더 풀기'를 바꿔도 한 곳에서 정한다) */
  const syncQueue = () => {
    const snap = st.snap!;
    const want = !st.known && (snap.requeue || !!st.again) && !snap.isRetry;
    const inRetry = session.retry.includes(card.id);
    if (want) {
      if (!inRetry) session.retry.push(card.id);
      if (!session.queue.includes(card.id)) session.queue.push(card.id);
      session.done = session.done.filter((id) => id !== card.id);
    } else {
      // 이번 풀이로 붙인 재도전만 거둔다(앞서 이미 재도전이던 카드는 그대로 끝난다).
      if (inRetry && !snap.isRetry) {
        session.retry = session.retry.filter((id) => id !== card.id);
        session.queue = session.queue.filter((id) => id !== card.id);
      }
      if (!session.done.includes(card.id)) session.done.push(card.id);
    }
  };
  /**
   * (L36-1) 결과가 확정되는 순간(정답 · 인정 답 · 정답 공개)에 한 번만 기록한다: 복습 이력과 일정 · 진도 · 연속 학습 · 도토리 · 도장 · 대기열.
   * 그 뒤에 X로 나가도 기록이 남는다. [다음 문제] · [마무리]는 이동만 한다. 입력 중 · 힌트만 본 상태 · 다시 쓸 수 있는 오답은 여기 오지 않는다.
   */
  const record = () => {
    if (st.recorded) return;
    const wasRetry = session.retry.includes(card.id);
    const progNow = prog;
    // (1.97.0) 추가 연습(이 묶음에서 이미 채점했고 끝에 다시 나온 카드)은 연습일 뿐이다: 날짜가 바뀐 뒤에 풀어도
    // 풀이 기록 · 목표 · 연속 학습 · 도토리 · 도장에 넣지 않고, 복습 단계 · 예정일 · 마지막 채점일을 바꾸지 않는다.
    // (예전에는 '오늘 이미 채점했는지'만 보아서, 자정을 넘기면 새날의 정규 풀이로 기록됐다.)
    const out: ReturnType<typeof gradeCard> = wasRetry ? { card: { ...card }, requeue: false } : gradeCard(card, { first: st.first || 'correct', hint: st.help.size > 0, mode: 'recall', today: app.store.today(), at: app.store.now(), blankLevel: q.level, blankLevels: q.levels, help: [...st.help], keep: !!session.recall });
    // 이미 알아요: 이번 풀이는 한 번 기록하고, 자동 출제만 멈춘다(숙달·도토리를 더 주지 않는다).
    if (st.known) out.card.known = true;
    const idx = data.cards.findIndex((x) => x.id === card.id);
    if (idx !== -1) data.cards[idx] = out.card;
    if (out.log) {
      // 수첩: 기록을 넣기 전에 심야·복귀를 판정한다.
      noteCardDone(data, app.store.today(), app.store.clock());
      // 돌봄: 카드를 실제로 완료하면 교류로 친다(그날 그 카드의 첫 유효 완료에 한 번). 배고픔과 얼룩은 그대로 남는다.
      act(data, 'study', app.store.clock().getTime());
      data.reviews.push(out.log);
      // 오늘 처음 채점한 카드에만 도토리 한 알(같은 날 재시도는 더 주지 않는다).
      app.scratch.sessionAcorns = (app.scratch.sessionAcorns || 0) + awardStudy(data, app.store.today());
      // 산책 도장: 그 학습일의 첫 채점에 하나. 세 날마다 산책 간식이 하나 생긴다(저장고를 열면 알려 준다).
      // 가끔 오는 선물의 후보: 저녁에 푼 날(따뜻한 차). 겨울 첫 학습일에는 시각과 상관없이 하나 남긴다.
      if (CONFIG.features.ingsuGifts) noteCandidate(data, 'study', app.store.today(), app.store.clock().getTime(), app.store.clock().getHours());
      const pal = data.shop?.equipped?.friend;
      const walked = walkStamp(data, app.store.today(), app.store.clock().getTime(), pal && pal !== 'friend.none' ? pal : undefined);
      if (walked) app.scratch.sessionSnacks = [...(app.scratch.sessionSnacks || []), { ...walked, walk: true }];
      // 그날 처음 유효하게 완료한 카드에만 기념장을 판정한다(재시도·연습·정답 다시 보기는 여기 오지 않는다).
      // 열린 것은 학습을 마친 뒤 한 장에 모아 보여준다.
      const gift = welcomeGift(data, app.store.today());
      const unlocked = [...(gift ? [gift] : []), ...winterCardDone(data, SHOP, app.store.today(), sentence), ...syncBook(data, SHOP, app.store.today())];
      if (unlocked.length) app.scratch.unlocks = [...(app.scratch.unlocks || []), ...unlocked];
      // (1.95.0) 이 풀이로 오늘의 목표를 채웠으면 그 날짜의 도장과 목표 보상(+5)을 지금, 이 기록과 함께 남긴다(날짜마다 한 번).
      // 예전에는 오늘 화면을 그릴 때만 남겨서, 완료 화면에서 앱을 닫으면 그날 몫이 사라졌다. 오늘 화면은 결과를 보여 주기만 한다.
      const today = app.store.today();
      const stamped = stampGoalDay(data, today, todayCounts(data, today).plan.met);
      const daily = dailyGoalGift(data, today, stamped);
      if (stamped) app.scratch.stampFresh = today;
      if (daily) app.scratch.stampNote = { day: today, acorns: daily.acorns };
    }
    st.snap = { isRetry: wasRetry, prog: progNow, due: out.card.srs.due, requeue: out.requeue, kept: !st.fresh && st.first === 'alternate' && [...st.help].every((x) => x === 'alternate') && out.card.srs.stage === card.srs.stage, madeKnown: !!st.known && !card.known };
    // 대기열 맨 앞의 이 카드를 뺀다(재도전이 필요하면 끝에 다시 붙는다).
    if (session.queue[0] === card.id) session.queue.shift();
    st.recorded = true;
    syncQueue();
    st.saving = app.save('core', 'reviews', 'settings').then((ok) => {
      st.unsaved = !ok;
      if (!ok && app.scratch.quiz === st) rerender();
      return ok;
    });
  };
  /** 저장을 다시 시도한다(자료는 이미 메모리에 있다: 보상 · 기록을 다시 만들지 않는다) */
  const resave = async () => {
    st.saving = app.save('core', 'reviews', 'settings');
    st.unsaved = !(await st.saving);
    if (app.scratch.quiz === st) rerender();
  };
  /** [다음 문제] · [마무리]: 기록은 이미 끝났다. 저장이 끝나기를 기다렸다가 넘어간다(연타해도 한 번) */
  const complete = async () => {
    if (st.busy) return;
    st.busy = true;
    hush();
    if (!st.recorded) record();
    await st.saving;
    if (st.unsaved) {
      // 저장하지 못했으면 한 번 더 시도한다. 그래도 안 되면 넘어가되 기록은 메모리에 남아 다음 저장 때 함께 간다.
      st.saving = app.save('core', 'reviews', 'settings');
      st.unsaved = !(await st.saving);
    }
    delete app.scratch.quiz;
    rerender();
  };
  /** X: 기록한 결과는 남기고 나간다. 저장 중이면 끝날 때까지 기다린다 */
  const leave = async () => {
    if (st.leaving) return;
    st.leaving = true;
    hush();
    await st.saving;
    if (st.unsaved) {
      st.saving = app.save('core', 'reviews', 'settings');
      st.unsaved = !(await st.saving);
      if (st.unsaved && !(await app.confirm('아직 저장하지 못했어요', '나가면 방금 푼 기록이 이 기기에 남지 않을 수 있어요. 잠시 뒤 다시 시도할 수 있어요.', '그래도 나가기'))) {
        st.leaving = false;
        return rerender();
      }
    }
    // (L40-2) 채점 전에 나가면 이 문제의 상태가 남아 다시 들어왔을 때 이어진다: '나가는 중' 표시를 풀어 둔다.
    // (예전에는 표시가 남아, 다시 들어온 뒤에는 X를 눌러도 나가지지 않았다. 저장을 기다리는 동안의 이중 이탈 방지는 그대로다.)
    st.leaving = false;
    if (st.recorded) delete app.scratch.quiz;
    app.tab('today');
  };
  const skip = async () => {
    session.queue.shift();
    if (!session.skipped.includes(card.id)) session.skipped.push(card.id);
    delete app.scratch.quiz;
    await app.save('settings');
    rerender();
  };
  const reveal = () => {
    // 쓰다가 포기하고 정답을 볼 때: 지금 칸에 적혀 있는 것(없으면 마지막으로 낸 오답)을 정답과 나란히 보여 준다.
    st.mine = (st.value || '').trim() || st.lastWrong;
    st.first ??= 'revealed';
    st.help.add('reveal');
    st.finished = true;
    st.restored = false;
    st.mood = 'wrong';
    st.message = { kind: 'info', text: REVEAL_LINE };
    st.sub = undefined;
    rerender();
  };
  const submitTyped = (raw: string) => {
    st.value = raw;
    // (L30) 내장 예문에 사람이 확인해 둔 다른 답: 인정 대안은 기존 대안 경로로, 뜻이 다른 답은 설명 뒤 다시 풀기로.
    // 내가 직접 적어 둔 대안(card.alternates)이 먼저다. AI 요청은 없다.
    const ex = exampleAltFor(card, sentence, q.range, q.target);
    const mine = alternatesFor(card, q.range);
    const v = grade(raw, q.target, {
      alternates: ex?.kind === 'alternate' && !mine.some((x) => normalizeAnswer(x) === normalizeAnswer(ex.input)) ? [...mine, ex.input] : mine,
      feedback: ex?.kind === 'contrast' ? [...(card.feedback || []), { target: q.target, answer: ex.input, tipKo: CONTRAST_TITLE }] : card.feedback,
    });
    if (v.kind === 'empty') return;
    if (v.kind === 'incomplete') {
      // 덜 쓴 답은 채점 기록 없이 안내만 한다.
      st.message = { kind: 'info', text: v.messageKo };
      st.select = [raw.length, raw.length];
      return rerender();
    }
    st.attempts++;
    st.typed++;
    if (v.kind === 'correct') {
      st.first ??= 'correct';
      st.finished = st.restored = true;
      st.mood = 'correct';
      // 어떻게 맞혔는지 구체적으로 말한다. 첫 응답 기록(st.first)은 나중에 맞혀도 그대로다.
      st.diff = undefined;
      st.message = { kind: 'ok', text: praiseLine(ctx()) };
      st.sub = compareLine(data.reviews, card.id, app.store.today(), ctx());
    } else if (v.kind === 'alternate') {
      // 자연스러운 다른 표현: 틀렸다고 하지 않고 원문을 알려준다. 도움받은 복습으로 기록한다.
      st.first ??= 'alternate';
      st.help.add('alternate');
      st.finished = true;
      st.restored = false;
      st.mood = 'idle';
      st.message = { kind: 'ok', text: ALTERNATE_LINE };
      // 예문에 적어 둔 차이 설명이 있으면(그 대안을 썼을 때만) 함께 보여 준다.
      // 내가 쓴 답과 원문을 나란히 보여 준다. 예문에 적어 둔 차이 설명은 그 대안을 썼을 때만 붙인다.
      st.altMine = raw.trim();
      st.sub = ex?.kind === 'alternate' && normalizeAnswer(raw) === normalizeAnswer(ex.input) ? ex.tip : '둘 다 이 문장에서 자연스러워요.';
    } else {
      st.first ??= 'wrong';
      st.mood = 'wrong';
      st.wrongs++;
      // (L30) 뜻 구별: 자연스러운 영어지만 이 문제의 뜻까지는 담지 못한 답. 제목 아래에 차이를 짚어 준다(원문과 비교 칸은 보이지 않는다).
      st.contrast = ex?.kind === 'contrast' && normalizeAnswer(raw) === normalizeAnswer(ex.input) ? ex.tip : undefined;
      // 안내가 길어 위쪽이 잘리지 않게: 다시 그린 뒤 빈칸이 든 문장부터 안내까지를 화면 안으로 맞춘다.
      if (st.contrast) for (const ms of [40, 160]) setTimeout(fitContrast, ms);
      // 입력은 지우지 않고 고칠 곳을 골라 준다. 철자·형태 안내는 근거가 있을 때만 하고, 정답으로 치지 않는다.
      st.select = v.select;
      const words = wordIndex();
      // 어디가 다른지 기기에서 맞춰 본다(정답 글자는 드러내지 않고, 힌트로 세지 않는다). 말할 것이 없으면 기존 한마디를 쓴다.
      st.lastWrong = raw.trim();
      st.diff = v.tip ? undefined : diffAnswer(raw, q.target);
      st.message = { kind: v.tip ? 'info' : 'try', text: st.diff ? st.diff.line : wrongLine({ tip: v.tip ? v.messageKo : undefined, matched: v.matched, total: v.total, partial: v.total > 1 && v.matched > 0 ? v.messageKo : undefined, input: raw, target: q.target, wrongs: st.wrongs, isWord: (w) => words.byForm.has(w) }) };
    }
    rerender();
  };
  const submitChoice = () => {
    if (!st.picked) return;
    st.attempts++;
    if (gradeChoice(st.picked, q.target)) {
      st.first ??= 'correct';
      st.choiceSolved = true;
      st.showOptions = false;
      st.mood = 'correct';
      st.value = '';
      st.message = { kind: 'ok', text: CHOICE_LINE };
    } else {
      st.first ??= 'wrong';
      st.wrongPicks.push(st.picked);
      st.picked = undefined;
      st.mood = 'wrong';
      st.wrongs++;
      st.message = { kind: 'try', text: card.hintKo || `뜻을 떠올려 보세요: ${card.meaningKo}` };
    }
    rerender();
  };
  const stages = hintStages(q.target);
  const useHint = () => {
    // (L38) 첫 글자 → 앞 절반 → 정답 보기 순서로 간다. 새로 보여 줄 글자가 없는 단계는 없다(짧은 답은 곧바로 정답 보기).
    if (st.hintStep >= stages.length) return reveal();
    st.hintStep += 1;
    st.help.add('hint');
    rerender();
  };

  /* ----- 내 대사로 써보기(연습) ----- */
  // (L36-1) 결과가 확정됐으면 지금 기록한다(이 그리기에서 한 번). 연습(내 대사로 써보기)은 그 뒤의 일이라 기록에 들지 않는다.
  if (st.finished && !st.recorded) record();
  if (st.practice) return practiceView(app, st, card, complete);

  /* ----- 문장 ----- */
  let input: HTMLInputElement | null = null;
  let blank: HTMLElement;
  let getSlots: () => HTMLInputElement[] = () => [];
  /** 마지막 칸 옆에 붙여 보인 문장부호(뒤 글에서는 그만큼 건너뛴다) */
  let slotTail = '';
  // 틀린 뒤에는 '다시 제출'로 바꿔 지금이 재시도임을 알린다.
  const submitBtn = btn(st.wrongs > 0 ? '다시 제출' : '제출', () => submitTyped(getSlots().length ? getSlots().map((x) => x.value.trim()).filter(Boolean).join(' ') : st.value), 'pri', { id: 'q-submit', disabled: !st.value.trim() });
  if (st.finished) blank = h('span.blank.' + (st.restored ? 'ok' : 'shown'), q.target);
  else if (st.showOptions) blank = h('span.blank', st.picked || '\u00A0');
  else {
    // (L43) 단어별 입력: 빈칸의 단어 수만큼 칸을 나눈다. 칸 안에는 숫자도 안내 글자도 넣지 않는다(화면 읽기용 이름만 둔다).
    // 글자 수로 넘기지 않는다: 띄어쓰기나 키보드의 '다음'으로 옮기고, 빈 칸에서 백스페이스를 누르면 앞 칸 끝으로 간다.
    // 여러 단어를 붙여 넣으면 칸마다 나눠 담는다. 마지막 칸은 띄어쓰기를 그대로 받는다(단어 수가 다른 인정 답도 적을 수 있게: 넘치는 단어는 마지막 칸에 남는다).
    const targetWords = q.target.trim().split(/\s+/);
    const N = targetWords.length;
    // (2.4.2) 빈칸 바로 뒤의 문장부호(쉼표 · 마침표 · 닫는 따옴표 등)는 마지막 칸 옆에 붙여 둔다: 다음 줄 맨 앞에 혼자 떨어지지 않게.
    // 보여 주기만 한다(칸의 값이 아니다: 채점에는 들어가지 않는다).
    slotTail = (sentence.en.slice(q.range.end).match(/^[,.;:!?…'"’”)\]]+/) || [''])[0];
    const spread = (text: string, from = 0, into: string[] = Array.from({ length: N }, () => '')) => {
      const ws = text.trim().split(/\s+/).filter(Boolean);
      for (let k = from; k < N; k++) into[k] = k < N - 1 ? ws.shift() || '' : ws.join(' ');
      return into;
    };
    const joined = (v: string[]) => v.map((x) => x.trim()).filter(Boolean).join(' ');
    // 다른 곳에서 값을 지우거나 바꿨으면(다시 풀기 등) 칸을 그 값으로 다시 나눈다.
    if (!st.vals || st.vals.length !== N || joined(st.vals) !== st.value.trim().replace(/\s+/g, ' ')) st.vals = spread(st.value);
    const vals = st.vals;
    const slots: HTMLInputElement[] = [];
    const hintParts = st.hintStep > 0 ? (stages[Math.min(st.hintStep, stages.length) - 1] || hintText(q.target, 2)).split(/\s+/) : [];
    const sync = () => {
      slots.forEach((el, k) => (vals[k] = el.value));
      st.value = joined(vals);
      submitBtn.disabled = !st.value.trim(); // 공백뿐이면 제출할 수 없다
      // 고치기 시작하면 이전 오답 경고를 지운다.
      if (st.message) {
        st.message = undefined;
        st.diff = undefined;
        st.select = undefined;
        fbBox.replaceChildren();
        slots.forEach((el) => el.classList.remove('bad'));
      }
    };
    const go = (k: number, end = false) => {
      const el = slots[k];
      if (!el) return;
      el.focus({ preventScroll: true });
      try {
        if (end) el.setSelectionRange(el.value.length, el.value.length);
        else el.select();
      } catch {
        /* 일부 입력기에서는 선택을 지원하지 않는다 */
      }
    };
    const settle = () => {
      if (!slots.includes(document.activeElement as HTMLInputElement)) return;
      bar.scrollIntoView({ block: 'nearest' });
      // 화면이 좁아 단서가 위로 밀려났고 되돌릴 여유가 있으면 단서를 다시 보이게 한다.
      const top = main.getBoundingClientRect().top;
      const hidden = top - clue.getBoundingClientRect().top;
      // (2.4.2) [제출] 아래에 12px 은 남긴다: 단서를 되살리느라 단추를 화면 바닥에 붙이지 않는다.
      const spare = main.getBoundingClientRect().bottom - bar.getBoundingClientRect().bottom - 12;
      if (hidden > 0 && spare > 0) main.scrollTop -= Math.min(hidden + 8, spare);
    };
    targetWords.forEach((word, i) => {
      const last = i === N - 1;
      const el = h('input.' + (i === 0 ? 'blank.slot' : 'slot'), {
        type: 'text',
        value: vals[i],
        lang: 'en',
        inputMode: 'text',
        autocomplete: 'off',
        autocapitalize: 'off',
        autocorrect: 'off',
        spellcheck: false,
        enterkeyhint: last ? 'done' : 'next',
        'data-slot': String(i),
        'aria-label': N > 1 ? `빈칸 ${i + 1}번째 단어, 모두 ${countKo(N)}` : `빈칸 답, ${countKo(words)}`,
        'aria-describedby': 'q-feedback',
        style: `width:${Math.max(N > 1 ? 5 : 7, word.length + 3)}ch`,
        oninput: (e: Event) => {
          const ie = e as InputEvent;
          // 한글 등 조합 중에는 손대지 않는다(조합이 끝난 뒤의 입력에서 처리한다).
          if (ie.isComposing) return sync();
          if (last) {
            // 마지막 칸: 맨 앞 공백은 버린다(단어 사이의 공백은 둔다: 단어 수가 다른 인정 답을 적을 수 있게).
            if (/^\s/.test(el.value)) {
              const at = Math.max(0, (el.selectionStart ?? 0) - (el.value.length - el.value.replace(/^\s+/, '').length));
              el.value = el.value.replace(/^\s+/, '');
              try {
                el.setSelectionRange(at, at);
              } catch {
                /* 일부 입력기에서는 선택을 지원하지 않는다 */
              }
            }
            return sync();
          }
          if (/\s/.test(el.value)) {
            // 이 칸에 들어온 글에 공백이 있다(붙여넣기 · 키보드가 공백을 글자로 넣는 경우).
            // 실제로 들어온 단어만큼만 칸을 바꾼다: 첫 단어는 이 칸에, 다음 단어들은 뒤 칸에 차례로(넘치면 마지막 칸에 이어 적는다).
            // 단어 하나 뒤에 공백만 온 것이면 이 칸만 정리하고 다음 칸으로 갈 뿐이다(뒤 칸에 적어 둔 답은 그대로 둔다).
            const ws = el.value.trim().split(/\s+/).filter(Boolean);
            el.value = ws[0] || '';
            let to = i;
            const rest = ws.slice(1);
            for (let k = 0; k < rest.length; k++) {
              to = i + 1 + k;
              if (to < N - 1) slots[to].value = rest[k];
              else {
                // 마지막 칸에는 남은 단어를 모두 이어 적는다.
                to = N - 1;
                slots[to].value = rest.slice(k).join(' ');
                break;
              }
            }
            sync();
            if (ws.length > 1) go(to, true);
            else if (el.value) go(i + 1, true); // 단어 하나 뒤의 띄어쓰기: 다음 칸으로(그 칸의 글은 지우지 않는다)
            return;
          }
          sync();
        },
        onkeydown: (e: KeyboardEvent) => {
          if (e.isComposing || (e as any).keyCode === 229) return;
          if (e.key === ' ' && !last) {
            // 띄어쓰기: 다음 칸으로(빈 칸이면 머문다). 칸에는 공백을 넣지 않는다.
            e.preventDefault();
            if (el.value.trim()) go(i + 1, true);
          } else if (e.key === ' ' && last && !el.value.slice(0, el.selectionStart ?? 0).trim()) {
            // 마지막 칸의 맨 앞 공백은 받지 않는다(빈 칸에서 백스페이스 한 번으로 앞 칸에 돌아갈 수 있게).
            e.preventDefault();
          } else if (e.key === 'Backspace' && !el.value && i > 0) {
            // 빈 칸의 백스페이스: 앞 칸의 끝으로
            e.preventDefault();
            go(i - 1, true);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            // 꾹 누른 Enter 는 무시한다(한 번만 옮기고, 한 번만 채점한다).
            if (e.repeat) return;
            if (last) return submitTyped(joined(slots.map((x) => x.value)));
            // 중간 칸의 Enter(키보드의 '다음')는 옮기기만 한다: 뒤의 첫 빈 칸으로, 다 찼으면 바로 다음 칸으로. 채점은 마지막 칸의 Enter 와 [제출]만 한다.
            const next = slots.findIndex((x, k) => k > i && !x.value.trim());
            go(next >= 0 ? next : i + 1, true);
          }
        },
        onfocus: () => {
          st.slotAt = i; // 화면을 다시 그려도 적던 칸으로 돌아가게 기억한다
          main.classList.add('typing');
          // 키보드가 올라오면 버튼이 보일 만큼만 올린다. 문장을 화면 맨 위로 붙이면 한국어 단서가 가려진다.
          // 키보드가 올라오는 동안 한 번, 다 올라온 뒤 한 번 맞춘다.
          setTimeout(settle, 300);
          setTimeout(settle, 700);
        },
        // 칸 사이를 옮기는 동안에는 입력 중 상태를 풀지 않는다.
        onblur: () => setTimeout(() => !slots.includes(document.activeElement as HTMLInputElement) && main.classList.remove('typing'), 200),
      }) as HTMLInputElement;
      if (st.message?.kind === 'try') el.classList.add('bad');
      slots.push(el);
    });
    input = slots[0];
    // 힌트는 칸마다 그 단어의 것을 아래에 둔다(화면 읽기에는 아래의 한 줄 힌트가 읽힌다).
    blank = h('span.slots' + (N > 1 ? '.multi' : '') + (hintParts.length === N ? '.hinted' : ''), { id: 'q-slots', 'data-words': String(N) }, slots.flatMap((el, i) => [i ? ' ' : '', h('span.slot-cell', i === N - 1 && slotTail ? h('span.slot-in', el, h('span.slot-tail', { id: 'q-slot-tail' }, slotTail)) : el, hintParts.length === N ? h('span.slot-hint', { 'aria-hidden': 'true' }, hintParts[i]) : null)]));
    getSlots = () => slots;
  }
  /* ----- 문장: 학습 표현 전체(보라색 덩어리)와 실제로 입력할 빈칸을 구분해 보여준다 ----- */
  const hasKo = !!sentence.ko && sentence.link === 'confirmed';
  // (L40) 미확정 번역(길이로 맞춘 것): '참고 번역'으로 보여 주기만 한다. 뜻 강조 · 채점의 근거로 쓰지 않고, 확인을 요구하지 않는다.
  const refKo = !!sentence.ko && sentence.link === 'unconfirmed';
  const en = sentence.en;
  // 화면에 보이는 범위(긴 문장은 절만 먼저 보여준다)
  const vs = !st.full && q.clause ? q.range.start - q.clause.before.length : 0;
  const ve = !st.full && q.clause ? q.range.end + q.clause.after.length : en.length;
  const es = Math.max(vs, Math.min(card.start, q.range.start));
  const ee = Math.min(ve, Math.max(card.end, q.range.end));
  // 낱말을 누르면 뜻을 본다(기기 사전만). 풀이 중에는 빈칸의 낱말을 누를 수 없고, 채점이 끝나거나 정답을 본 뒤에는 누를 수 있다.
  if (st.scope === undefined) {
    st.scope = '';
    // 내장 예문 카드는 채팅과 무관하다: 지금 어느 채팅인지 묻지 않는다(내장 예문만 푸는 길에서는 호스트의 채팅 조회가 0회다).
    if (sentence.src !== 'example') void app.host.chatKey().then((k) => k && (st.scope = scopeOfChat(k)), () => undefined);
  }
  const tap = makeTapper(app, st, () => st.scope || '', 'q-look');
  if (st.finished && blank instanceof HTMLElement && blank.tagName === 'SPAN') blank.replaceChildren(...tap.words(q.target, q.range.start));
  // L21: 갈라진 표현(set the bag down)은 핵심(set · down)에만 따로 음영을 주고, 사이의 목적어는 일반 본문으로 둔다.
  // 빈칸이 핵심 하나와 정확히 겹치고 화면에 보이는 범위 안일 때만 나눈다. 아니면 예전처럼 한 덩어리로 그린다.
  const split = splitOf(card.exprId, en, card.start, card.end);
  const splitOk = !!split && es === card.start && ee === card.end && split.cores.some((c) => c.start === q.range.start && c.end === q.range.end);
  // (L43) 단어별 칸을 적는 동안에는 칸을 제 줄에 두고 표현의 음영을 잠시 걷는다(칸이 음영 덩어리를 여러 조각으로 가르지 않게). 채점 뒤에는 예전처럼 표현 전체를 칠한다.
  const exprCls = 'span.expr' + (st.finished ? '.done' : '');
  // 칸이 든 덩어리에만 표시를 붙인다: 그 덩어리는 칸을 제 줄에 두므로 바탕 음영 대신 낱말마다 음영을 준다(표현의 나머지 낱말 · 다른 핵심의 음영은 그대로다).
  const slotCls = getSlots().length ? '.has-slots' : '';
  const exprSpan: (HTMLElement | string)[] = splitOk
    ? [
        ...split!.cores.flatMap((c, i) => {
          const isBlank = c.start === q.range.start && c.end === q.range.end;
          const core = h(exprCls + '.core' + (isBlank ? slotCls : ''), { 'data-expr': card.answer, 'data-core': String(i) }, isBlank ? blank : tap.words(en.slice(c.start, c.end), c.start));
          // 핵심 사이(목적어와 양옆 공백)는 일반 본문이다. 풀이 중에도 눌러서 뜻을 볼 수 있다.
          const next = split!.cores[i + 1];
          return next ? [core, h('span.expr-gap', tap.words(en.slice(c.end, next.start), c.end))] : [core];
        }),
      ]
    : [h(exprCls + slotCls, { 'data-expr': card.answer }, tap.words(en.slice(es, q.range.start), es), blank, tap.words(en.slice(Math.min(ee, q.range.end + slotTail.length), ee), Math.min(ee, q.range.end + slotTail.length)))];
  // 번역은 영문 카드 아래에서 펼친다. 기본은 접힘이고, 펼쳐도 힌트나 오답으로 치지 않는다.
  // (L37) 내장 예문 카드는 사람이 지정한 구간만 쓴다(번역이 바뀌었으면 생략). 그 밖의 카드는 기존처럼 확실히 찾았을 때만 칠한다.
  const exSpan = hasKo ? exampleKoSpan(card, sentence) : undefined;
  // (1.92.0) 내장 예문은 지정 구간이 먼저다. 그 밖의 카드는 기기에서 대응 구간을 찾는다(활용형 대조 · 동음이의 근거 확인. 보내는 것 없음).
  // 낱말 카드(w.…)는 거기서 못 찾으면 칠하지 않는다. 표현 · AI 추천 · 직접 적은 뜻은 예전 방식으로 한 번 더 찾는다.
  const general = () => koMeaningSpan(card.meaningKo, sentence.ko!, card.exprId || '') || (card.exprId?.startsWith('w.') ? undefined : locateMeaning(sentence.ko!, card.meaningKo));
  const koMark = hasKo ? (exSpan === undefined ? general() : exSpan || undefined) : undefined;
  // (L41 개정 · L42-3) 학습용 번역과 기존 번역을 오가며 본다(기기에서 바꿀 뿐이다: 요청 · 비용 없음). 둘 다 있을 때만 단추가 보인다.
  const study = studyKoFor(card, sentence);
  const showStudy = !!study && st.koView !== 'orig';
  // (L42-3) 해석 없이 담은 카드(내장 사전 등): AI 를 쓸 수 있을 때만 [✦ 학습용 번역]을 보인다. 누르면 보낼 내용을 확인받고 한 번 보낸 뒤 이 카드에 저장한다.
  // 저장한 해석이 있으면(그리고 원문 · 뜻이 그대로면) 단추 대신 그 해석을 쓴다. 내장 예문 카드에는 두지 않는다(검수한 번역과 강조가 이미 있다).
  // (L43) 퀴즈의 번역 요청은 하나다: [✦ AI로 학습용 번역하기]. 문장 번역을 따로 받는 단추는 두지 않는다(학습용 번역이 그 문장의 번역이다).
  const canAskStudy = !study && sentence.src !== 'example' && data.settings.provider === 'risu' && analysisReady(app).ok;
  // 문장 번역은 없고 문단 번역만 있는 경우: '문단 번역'으로 처음부터 펼쳐 보인다(문단을 잘라 문장 번역으로 저장하지 않는다).
  const paraOnly = !hasKo && !refKo && !!sentence.koPara;
  const askStudy = () =>
    studyConsent(
      app,
      { en: sentence.en, term: card.answer, meaningKo: card.meaningKo },
      (got) => {
        // 답을 기다리는 동안 뜻이나 원문이 바뀌었으면 쓰지 않는다.
        const now = app.store.data.cards.find((c) => c.id === card.id);
        const sn = now && app.store.data.sentences.find((x) => x.id === now.sentenceId);
        if (!now || !sn || sn.en !== sentence.en || now.meaningKo !== card.meaningKo || now.answer !== card.answer) return;
        now.studyKo = { ...got, for: studyKey(sn.en, now.answer, now.meaningKo) };
        st.studyFail = undefined;
        st.koView = 'study';
        void app.save('core');
        rerender();
      },
      (why) => ((st.studyFail = why), rerender()),
    );
  const studyAsk = canAskStudy
    ? st.studyFail
      ? h('div.tr-fail', { id: 'q-study-fail', role: 'status' }, h('span', '학습용 번역을 받지 못했어요. ' + st.studyFail.replace(/\s*후보는 그대로 있어요\.?/, '').replace(/^모델에 연결하지 못했어요\.\s*/, '').trim()), btn('다시 시도', () => ((st.studyFail = undefined), askStudy()), 'sm', { id: 'q-study-retry' }))
      : h('button.ko-toggle', { type: 'button', id: 'q-study-ask', onclick: askStudy }, '✦ AI로 학습용 번역하기')
    : // 문장 번역이 없는데 AI 를 쓸 수 없을 때(문단 번역만 있어도): 왜 못 쓰는지와 켜는 곳을 알려 주는 단추(말없이 비어 있지 않게). 누르면 보내지 않는다.
      !study && !hasKo && !refKo && sentence.src !== 'example'
      ? h(
          'button.ko-toggle',
          {
            type: 'button',
            id: 'q-translate',
            'data-off': '1',
            onclick: () =>
              app.sheet((close) => [
                h('h3', { id: 'tr-off' }, 'AI 번역이 꺼져 있어요'),
                h('p.muted', { id: 'tr-off-body' }, app.host.provider ? '설정에서 AI를 켜면 이 문장의 학습용 번역을 받을 수 있어요.' : analysisReady(app).reason || ''),
                h('div.row', { style: 'margin-top:12px' }, btn('닫기', close, 'grow'), app.host.provider ? btn('AI 설정 열기', () => (close(), app.go('settings', { menu: 'ai' })), 'pri grow', { id: 'tr-off-open' }) : null),
              ]),
          },
          '🔒 AI 번역 켜기',
        )
      : null;
  const koSwitch = study && (hasKo || refKo || paraOnly) ? h('button.ko-toggle', { type: 'button', id: 'q-ko-switch', onclick: () => ((st.koView = showStudy ? 'orig' : 'study'), rerender()) }, showStudy ? '기존 번역 보기' : '학습용 번역 보기') : null;
  const sentenceBox = h(
    'div.card',
    { onkeydown: tap.onKey },
    h('div.en.q-line', vs > 0 ? '… ' : '', tap.words(en.slice(vs, es), vs), exprSpan, tap.words(en.slice(Math.max(ee, Math.min(ve, q.range.end + slotTail.length)), ve), Math.max(ee, Math.min(ve, q.range.end + slotTail.length))), ve < en.length ? ' …' : ''),
    tap.panel,
    tap.tip,
    q.clause
      ? h(
          'button.tiny',
          {
            type: 'button',
            style: 'margin-top:8px;color:var(--pri);font-weight:800;min-height:32px',
            onclick: () => {
              st.full = !st.full;
              rerender();
            },
          },
          st.full ? '짧게 보기' : '전체 문장 보기',
        )
      : null,
    showStudy
      ? [
          // (L41 개정) 학습용 번역: 이 카드의 원문 · 표현 · 뜻에 맞춰 받은 한 문장을 먼저 보인다. 대응 구절은 표식이 분명했을 때만 칠한다.
          h(
            'div.ko.q-context',
            { id: 'q-ko', 'data-kind': 'study' },
            study!.start !== undefined ? [study!.ko.slice(0, study!.start), h('mark.pairmark', { id: 'q-ko-mark' }, study!.ko.slice(study!.start, study!.end)), study!.ko.slice(study!.end!)] : study!.ko,
            ' ',
            h('span.tiny', { id: 'q-ko-src' }, '· 학습용 번역'),
          ),
          koSwitch,
        ]
      : hasKo || refKo
      ? [
          // 번역은 늘 보인다(접는 버튼은 없앴다). 대응하는 한국어 표현을 찾았을 때만 칠한다(못 찾으면 짐작해서 칠하지 않는다).
          h(
            'div.ko.q-context',
            { id: 'q-ko' },
            koMark ? [sentence.ko!.slice(0, koMark[0]), h('mark.pairmark', { id: 'q-ko-mark' }, sentence.ko!.slice(koMark[0], koMark[1])), sentence.ko!.slice(koMark[1])] : sentence.ko!,
            ' ',
            h('span.tiny', { id: 'q-ko-src', 'data-ref': refKo ? '1' : undefined }, `· ${refKo ? '참고 번역' : sentence.src === 'example' ? '예문 번역' : KO_LABEL[sentence.koSource || 'existing']}`),
            sentence.src === 'example' ? h('div.tiny', { id: 'q-src', style: 'margin-top:4px' }, '출처 · 내장 예문') : null,
          ),
          koSwitch,
          studyAsk,
        ]
      : paraOnly
      ? [
          // (L43) 문단 번역만 있을 때: '문단 번역'으로 처음부터 펼치고 접을 수 있다(이 문장만의 번역이 아니라는 것을 밝힌다).
          h('button.ko-toggle', { type: 'button', id: 'q-para-toggle', 'aria-expanded': String(st.showPara !== false), onclick: () => ((st.showPara = st.showPara === false), rerender()) }, st.showPara !== false ? '문단 번역 ▴' : '문단 번역 ▾'),
          st.showPara !== false ? h('div.ko.q-context', { id: 'q-para' }, sentence.koPara, h('div.tiny', { style: 'margin-top:4px' }, '이 문장만의 번역이 아니라, 이 문장이 든 문단 전체의 번역이에요.')) : null,
          koSwitch,
          studyAsk,
        ]
      : [
          // 볼 번역이 없을 때: 없다는 문구 없이 요청 단추만 둔다.
          studyAsk,
        ],
  );
  tap.paint();

  /* ----- 단서: 짧은 뜻 하나 ----- */
  // 뜻은 제목으로 크게, 단어 수는 다음 줄에 따로 적는다.
  const clue = h('div.q-clue', { style: 'margin:6px 2px 0' }, h('h2.q-mean', { id: 'q-mean' }, card.meaningKo), !st.finished ? h('div.q-count', { id: 'q-count' }, h('b.count-pill', `영어 ${words}단어`), partName ? h('span.q-part', { id: 'q-part', 'aria-label': partName }, ' · ', ...(part === 'particle' ? [h('span.wide', '짝이 되는 말'), h('span.narrow', '짝말')] : [partName])) : null, h('span', { id: 'q-slot-help' }, words > 1 ? ' 띄어쓰기로 다음 칸으로 이동해요.' : ' 빈칸에 영어 단어를 입력해요.')) : null);

  /* ----- 보기(요청했을 때만) ----- */
  const opts =
    st.showOptions && !st.finished && q.options
      ? h(
          'div.opts',
          q.options.map((o, i) => {
            const wrong = st.wrongPicks.includes(o);
            return h(
              'button.opt' + (st.picked === o ? '.on' : '') + (wrong ? '.dim' : ''),
              {
                type: 'button',
                disabled: wrong,
                onclick: () => {
                  st.picked = o;
                  st.message = undefined;
                  rerender();
                },
              },
              h('span.n', '①②③④⑤'[i] || String(i + 1)),
              o,
            );
          }),
        )
      : null;

  /** 저장 없이 미리 채점해 본다. 추가 연습은 일정을 바꾸지 않으므로 지금 카드 그대로다 */
  const preview = () => (isRetry ? { card, requeue: false } : gradeCard(card, gradeInput()));
  /** 이 카드가 이번 묶음 끝에 실제로 다시 나오는지(이미 알아요 · 추가 연습이면 아니다) */
  const willReturn = (): boolean => !st.known && !isRetry && ((st.snap ? st.snap.requeue : preview().requeue) || !!st.again);
  /** 복습 예고: gradeCard 를 저장·보상 없이 미리 돌려 본다(실제 반영은 '다음 문제'에서 한 번만). */
  const nextLine = (): string => {
    if (st.known) return KNOWN_LINE;
    // (L36-1) 이미 기록했으면 그때의 결과로 적는다(다시 채점해 보지 않는다).
    const out = st.snap ? { requeue: st.snap.requeue, card: { srs: { due: st.snap.due, stage: card.srs.stage } } } : preview();
    const again = !isRetry && (out.requeue || !!st.again);
    const line = reviewLine({ again, today: app.store.today(), due: out.card.srs.due }) || '오늘 기록은 이미 남겼어요.';
    // (L30) 복습 카드의 인정 답: 단계가 그대로라는 것을 밝힌다.
    const kept = st.snap ? st.snap.kept : !st.fresh && st.first === 'alternate' && [...st.help].every((x) => x === 'alternate') && out.card.srs.stage === card.srs.stage;
    return kept ? `복습 단계 유지 · ${line}` : line;
  };
  /** (L36-1) 결과를 본 뒤 '이미 알아요' · '한 번 더 풀기'를 바꾸면: 그 카드의 자동 출제 여부와 재도전만 고친다(진도 · 보상 · 복습 기록은 그대로) */
  const afterToggle = () => {
    if (!st.recorded) return;
    const cur = data.cards.find((x) => x.id === card.id);
    if (cur) {
      if (st.known) (cur.known || (st.snap!.madeKnown = true), (cur.known = true));
      else if (st.snap!.madeKnown) ((cur.known = false), (st.snap!.madeKnown = false));
    }
    syncQueue();
    st.saving = app.save('core', 'settings').then((ok) => ((st.unsaved = !ok), ok));
  };
  const canAgain = (): boolean => !st.known && !isRetry && !(st.snap ? st.snap.requeue : preview().requeue);

  // 결과 화면의 보조 동작은 관련 본문 옆에 둔다(아래에는 '다음 문제' 하나만 크게 고정한다).
  const variant = st.finished ? variantFor(card, VARIANTS) : undefined;
  const againBtn = () =>
    canAgain()
      ? btn(st.again ? '마지막에 다시 나와요 ✓' : '마지막에 한 번 더 풀기', () => ((st.again = true), afterToggle(), rerender()), 'sm', { id: 'q-again', disabled: st.again ? true : undefined, title: '이번 묶음의 마지막에 이 카드를 한 번 더 풀어요' })
      : null;
  const retryBtn = () =>
    st.restored
      ? null
      : btn(
          '다시 풀기',
          () => {
            st.finished = false;
            st.scrolled = false;
            st.diff = undefined;
            st.value = '';
            st.message = undefined;
            st.sub = undefined;
            st.altMine = undefined;
            st.hintStep = 0;
            st.showOptions = false;
            st.choiceSolved = false;
            rerender();
          },
          'sm ghost',
          { id: 'q-retry' },
        );
  const ownLineBtn = () => (variant ? btn('내 대사로 써보기', () => ((st.practice = { v: variant, value: '', done: false }), rerender()), 'sm', { id: 'q-own', style: 'margin-top:8px' }) : null);
  /* ----- 피드백(색과 문구를 함께 쓰고, 화면 낭독기에 알린다) ----- */
  const voice = st.finished ? localVoice() : undefined;
  const say = (text: string) => {
    if (!voice) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };
  const fbBox = h('div#q-feedback', { role: 'status', 'aria-live': 'polite' });
  if (st.message) {
    fbBox.appendChild(
      h(
        'div.fb.' + st.message.kind,
        // 오답 비교 줄: 맞는 단어는 그대로, 빠진 자리는 ＋, 필요 없는 단어는 취소선, 순서는 ↔, 철자는 물결 밑줄.
        !st.finished && st.diff && st.diff.tokens.length
          ? h('div.q-diff', { id: 'q-diff', 'aria-hidden': 'true' }, st.diff.tokens.map((t) => (t.kind === 'miss' ? h('span.d-miss', '＋') : t.kind === 'extra' ? h('s.d-extra', t.text!) : t.kind === 'swap' ? h('span.d-swap', '↔') : t.kind === 'spell' ? h('span.d-spell', t.text!) : h('span', t.text!))))
          : null,
        h('div.fb-head', { id: 'q-fb-head' }, st.message.kind === 'try' ? h('span.fb-ic', { 'aria-hidden': 'true' }, '✎ ') : null, st.message.text),
        !st.finished && st.contrast ? h('div.fb-sub', { id: 'q-contrast' }, st.contrast) : null,
        // (L30) 인정 답: [내가 쓴 답 / 원문 표현] 두 칸 → 차이 설명. 긴 답은 줄바꿈한다.
        st.finished && st.altMine && st.help.has('alternate') && !st.restored
          ? h('div.q-alt', { id: 'q-alt', role: 'group', 'aria-label': `내가 쓴 답 ${st.altMine}, 원문 표현 ${q.target}` }, h('div.alt-cell', h('div.tiny', '내가 쓴 답'), h('div.en.alt-text', { lang: 'en' }, st.altMine)), h('div.alt-cell.orig', h('div.tiny', '원문 표현'), h('div.en.alt-text', { lang: 'en' }, q.target)))
          : null,
        st.finished && st.sub ? h('div.fb-sub', { id: 'q-fb-sub' }, st.sub) : null,
        // 정답을 본 경우: 내가 쓴 답과 정답을 나란히, 다른 글자를 표시해 보여 준다(화면 읽기에는 한 문장으로 읽힌다).
        (() => {
          const cmp = st.finished && st.help.has('reveal') && st.mine ? compareAnswers(st.mine, q.target) : null;
          if (!cmp) return null;
          const line = (label: string, marks: { ch: string; off: boolean }[], cls: string) =>
            h('div.cmp-row', h('span.cmp-label', label), h('span.en.cmp-text.' + cls, { lang: 'en' }, marks.map((c) => (c.off ? h('mark', c.ch) : c.ch))));
          return h('div.q-compare', { id: 'q-compare', role: 'group', 'aria-label': `내가 쓴 답 ${st.mine}, 정답 ${q.target}` }, line('내가 쓴 답', cmp.mine, 'mine'), line('정답', cmp.target, 'right'));
        })(),
        st.finished
          ? [
              // 완성된 문장은 위의 풀이 카드에 그대로 있다. 여기에는 표현 해설과 응용 예문만 둔다.
              h(
                'div.explain',
                { id: 'q-explain' },
                // L21: 갈라진 표현은 "set … down / ~을 내려놓다"(표현 자체)와 이 문장에서의 쓰임을 나눠 보여 준다.
                h('div.ex-head', h('div.tiny', '학습 표현'), h('div.en.ex-term', { id: 'q-term' }, split ? split.label : card.answer)),
                h('div.ex-head', h('div.tiny', '뜻'), h('div.ko.ex-mean', card.meaningKo)),
                split
                  ? h(
                      'div.ex-body',
                      { id: 'q-split' },
                      h('div.tiny', '이 문장에서는'),
                      h('div.en', { lang: 'en', style: 'font-size:16px;margin:0' }, card.answer),
                      h('p.ko.gr-note', h('b.en', { lang: 'en' }, split.shape), ' · 목적어: ', h('b.en', { lang: 'en' }, split.objectText)),
                    )
                  : null,
                // L20: 기본형 · 동사 변화 · 시제(정답을 본 뒤에만. 풀이 중 · 오답 재시도 · 힌트에서는 그리지 않는다)
                grammarView(cardGrammar(card, sentence), card.answer),
                // L22: 쓰임과 이유. 출처(AI · 사전 · 직접 입력)를 밝힌다. 둘 다 있으면 이유는 접어 두고, 같은 문장이면 한 번만 보여 준다.
                (() => {
                  const src = card.source === 'ai' ? 'AI 해설' : card.source === 'dict' ? '사전' : card.source === 'manual' ? '직접 입력' : '';
                  const usage = card.usageKo?.trim();
                  const note = card.noteKo?.trim();
                  const same = !!usage && !!note && usage.replace(/\s+/g, ' ') === note.replace(/\s+/g, ' ');
                  if (!usage && !note) return null;
                  return h(
                    'div.ex-body',
                    { id: 'q-usage' },
                    h('div.tiny', '이럴 때 써요', src ? h('span.ex-src', { id: 'q-usage-src' }, src) : null),
                    h('div.ko', usage || note!),
                    usage && note && !same ? h('details.ex-more', { id: 'q-note' }, h('summary', '왜 이 말일까'), h('div.ko', note)) : null,
                  );
                })(),
                ownLineBtn(),
              ),
              // 예문은 접을 수 있다(기본은 펼침). AI가 지은 예문이면 그렇게 밝힌다.
              card.example ? h('details.ex', { id: 'q-example', open: true }, h('summary', h('span.tiny', '다른 상황에서는'), card.source === 'ai' ? h('span.tiny', { style: 'font-weight:800' }, '· AI 예문') : null), h('div.en', { style: 'font-size:15.5px' }, card.example.en), h('div.ko', card.example.ko)) : null,
              voice
                ? // (L36-2) 문장 듣기와 낱말 · 표현 듣기를 나눈다. 결과가 공개된 뒤에만 있다(정답이 소리로 새지 않는다). 기기 안의 영어 음성만 쓴다.
                  // 학습 항목은 원문 속 실제 활용형(전체 표현)을 읽는다: 짧은 빈칸만 읽지 않는다. 다른 듣기를 누르면 먼저 나던 소리를 멈춘다.
                  h(
                    'div',
                    h(
                      'div.q-listen-row',
                      btn('🔈 문장 듣기', () => say(sentence.en), 'sm ghost', { id: 'q-listen', 'aria-label': '문장 전체 듣기' }),
                      btn(/\s/.test(card.answer.trim()) ? '🔈 표현 듣기' : '🔈 단어 듣기', () => say(card.answer), 'sm ghost', { id: 'q-listen-term', 'aria-label': `${card.answer} 듣기` }),
                    ),
                    // 철자가 같아도 뜻에 따라 발음이 다른 낱말(wound: 상처 / 감았다): 낱말만 들으면 기기가 어느 쪽으로 읽을지 알 수 없다.
                    HETERONYMS.has(card.answer.trim().toLowerCase()) ? h('div.tiny', { id: 'q-listen-note', style: 'margin-top:4px' }, '뜻에 따라 발음이 달라지는 낱말이에요. 낱말만 들으면 다르게 읽을 수 있으니 문장 듣기로 확인해 보세요.') : null,
                  )
                : // 기기 안의 영어 음성만 쓴다. 없거나 기기 음성인지 알 수 없으면 듣기를 끄고 알린다(온라인 음성으로 바꾸지 않는다).
                  voicesKnown()
                  ? h('div.tiny', { id: 'q-novoice', style: 'margin-top:6px' }, '기기에서 쓸 수 있는 영어 음성이 없어요.')
                  : null,
            ]
          : null,
        // 복습 예고와 선택 버튼은 해설(표현 → 뜻 → 쓰임) 아래에 둔다. 예고는 실제 채점과 같은 계산을 저장 없이 미리 돌린다.
        // (L38) 정답을 보았고 이 카드가 실제로 이번 묶음 끝에 다시 나올 때만 한마디를 눈에 띄게 건넨다.
        // 추가 연습(다시 나온 카드)에서는 다시 약속하지 않는다. 다음 복습 날짜는 아래 줄에 그대로 적는다.
        st.finished && st.help.has('reveal') && willReturn() ? h('div.fb-cheer', { id: 'q-cheer', role: 'status' }, CHEER_LINE) : null,
        st.finished ? h('div.fb-next', { id: 'q-fb-next' }, nextLine()) : null,
        // 복습 예고 바로 아래: 마지막에 한 번 더 풀기 · 이미 알아요('다음 문제'를 누르기 전까지는 되돌릴 수 있다).
        st.finished
          ? h(
              'div.fb-acts',
              againBtn(),
              btn(st.known ? '이미 알아요 ✓ · 되돌리기' : '이미 알아요', () => ((st.known = !st.known), st.known && (st.again = false), afterToggle(), rerender()), 'sm', { id: 'q-known', 'aria-pressed': st.known ? 'true' : 'false' }),
            )
          : null,
      ),
    );
  }
  // 결과가 나오면 해설(칭찬 → 표현 → 뜻 → 쓰임)이 먼저 보이게 한 번만 내려간다. 그 뒤에는 사용자가 움직인 대로 둔다.
  if (st.finished && !st.scrolled) {
    st.scrolled = true;
    setTimeout(() => {
      const fb = document.getElementById('q-feedback');
      const scroller = fb?.closest('main');
      if (!fb || !scroller) return;
      // (1.81.0) 문장의 첫 줄과 정답 안내(첫 줄)를 함께 보이게 한다. 예전에는 안내를 맨 위로 올려 문장이 고정 줄 뒤로 가려졌다.
      const m = scroller.getBoundingClientRect();
      const top = m.top + 8;
      const bar = document.querySelector('.actionbar')?.getBoundingClientRect();
      const bottom = Math.min(m.bottom, bar && bar.top > m.top ? bar.top : m.bottom) - 8;
      const line = (document.querySelector('.q-line') as HTMLElement | null)?.getBoundingClientRect() || fb.getBoundingClientRect();
      const head = (document.getElementById('q-fb-head') || fb).getBoundingClientRect();
      if (line.top < top) scroller.scrollTop += line.top - top; // 문장이 위로 가려져 있으면 내린다
      else if (head.bottom > bottom) scroller.scrollTop += Math.min(head.bottom - bottom, line.top - top); // 안내가 아래로 넘치면 문장이 가려지지 않는 만큼만 올린다
    }, 140);
  }
  const hintLine = st.hintStep > 0 && !st.finished && !st.showOptions ? h('div.hint.hint-line', '힌트: ', h('span.sel-user', { id: 'q-hint-text', style: 'letter-spacing:.08em' }, stages[Math.min(st.hintStep, stages.length) - 1] || hintText(q.target, 2))) : null;

  /* ----- 아래 조작부 ----- */
  let bar: HTMLElement;
  if (st.finished) {
    // 아래에는 '다음 문제' 하나만 크게 둔다. 다시 풀기는 그 위의 작은 글자 버튼이다.
    bar = h('div.actionbar.result', retryBtn(), btn(session.queue.length > 1 || st.first !== 'correct' || st.help.size || st.again ? '다음 문제' : '마무리', () => complete(), 'pri big grow', { id: 'q-next' }));
  } else if (st.choiceSolved) {
    // 보기로 맞힌 뒤: 같은 자리를 직접 입력해 마치거나 다음으로 넘어간다. 직접 회상 성공과는 구별해 기록한다.
    bar = h('div.actionbar.inline', btn('다음 문제', () => complete()), submitBtn);
  } else if (st.showOptions) {
    bar = h(
      'div.actionbar',
      btn('직접 입력으로', () => {
        st.showOptions = false;
        st.message = undefined;
        rerender();
      }),
      btn('제출', submitChoice, 'pri', { disabled: !st.picked }),
    );
  } else {
    // '정답 보기'는 어느 상태에서도 하나뿐이다: 마지막 단계에서 힌트 버튼이 바뀐다.
    bar = h('div.actionbar.inline', btn(st.hintStep >= stages.length ? '정답 보기' : st.hintStep >= 1 ? '힌트 더 보기' : '힌트', useHint, '', { id: 'q-hint' }), submitBtn);
  }

  const pickBlank = () =>
    app.sheet((close) => {
      const toks = tokenize(sentence.en).filter((t) => t.word && t.start >= card.start && t.end <= card.end && !/[\uAC00-\uD7A3]/.test(t.text));
      let a: number | undefined;
      let b: number | undefined;
      const line = h('div.en', { style: 'font-size:20px;line-height:1.9' });
      const draw = () =>
        line.replaceChildren(
          ...toks.flatMap((t, i) => [
            h(
              'span.tok.w' + (a !== undefined && i >= Math.min(a, b ?? a) && i <= Math.max(a, b ?? a) ? '.sel' : ''),
              {
                role: 'button',
                tabindex: '0',
                onclick: () => {
                  if (a === undefined || b !== undefined) {
                    a = i;
                    b = undefined;
                  } else b = i;
                  draw();
                },
              },
              t.text,
            ),
            ' ',
          ]),
        );
      draw();
      return [
        h('h3', '빈칸 직접 고르기'),
        h('p.muted', '이 표현에서 가릴 단어를 눌러요. 끝 단어를 한 번 더 누르면 여러 단어를 고를 수 있어요. 원래 정답과 복습 기록은 그대로예요.'),
        line,
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn(
            '자동으로',
            async () => {
              card.blank = undefined;
              card.blankLevel = 0;
              delete app.scratch.quiz;
              await app.save('core');
              close();
              rerender();
            },
            'grow',
          ),
          btn(
            '이 범위로',
            async () => {
              if (a === undefined) return app.toast('단어를 눌러 주세요.');
              const lo = toks[Math.min(a, b ?? a)];
              const hi = toks[Math.max(a, b ?? a)];
              card.blank = { start: lo.start, end: hi.end };
              delete app.scratch.quiz;
              await app.save('core');
              close();
              rerender();
            },
            'grow pri',
          ),
        ),
      ];
    });

  const menu = () =>
    app.sheet((close) => [
      h('h3', '이 카드'),
      h(
        'div.list',
        q.options && !st.finished && !st.showOptions
          ? h(
              'button.item',
              {
                type: 'button',
                id: 'q-choice',
                onclick: () => {
                  close();
                  st.showOptions = true;
                  st.help.add('choice');
                  st.message = undefined;
                  rerender();
                },
              },
              icon('vocab'),
              h('div.grow', h('div.t', '보기로 풀기'), h('div.s', '도움받은 풀이로 기록해요')),
            )
          : null,
        h('button.item', { type: 'button', onclick: () => (close(), pickBlank()) }, icon('edit'), h('div.grow', h('div.t', '빈칸 직접 고르기'), h('div.s', needsBlankPick(card, sentence) ? '자동으로 고르기 어려운 표현이에요' : '가릴 단어를 내가 정해요'))),
        h('button.item', { type: 'button', onclick: () => (close(), editCard(app, card, sentence, rerender)) }, icon('edit'), h('div.grow', h('div.t', '카드 수정'), h('div.s', '뜻·힌트·보기를 고쳐요'))),
        h(
          'button.item',
          {
            type: 'button',
            onclick: async () => {
              close();
              card.known = true;
              await app.save('core');
              app.toast('아는 표현으로 옮겼어요. 단어장에서 되돌릴 수 있어요.');
              void skip();
            },
          },
          icon('check'),
          h('div.grow', h('div.t', '이미 아는 표현이에요'), h('div.s', '자동 출제를 멈춰요')),
        ),
        h('button.item', { type: 'button', onclick: () => (close(), void skip()) }, icon('more'), h('div.grow', h('div.t', '건너뛰기'), h('div.s', '완료 수에는 넣지 않아요'))),
      ),
    ]);

  const main = h(
    'main.fade',
    // (1.81.0) 복습과 새 표현이 섞인 묶음의 첫 문제: 실제 구성을 먼저 알린다(첫 문제가 복습이어도 새 표현이 빠진 것이 아니다).
    mixLine ? h('div.tiny.q-mix', { id: 'q-mix', role: 'note' }, mixLine) : null,
    h('div.row', chip(st.fresh ? '새 학습' : session.retry.includes(card.id) ? '한 번 더' : '복습', st.fresh ? 'acorn' : 'pri'), chip(cardKind(card) === 'vocab' ? '낱말' : '표현'), h('span.grow'), mascot(st.mood, 44)),
    clue,
    sentenceBox,
    opts,
    hintLine,
    fbBox,
    bar,
  );
  if (input) {
    const el = input;
    setTimeout(() => {
      // 틀린 뒤에는 입력값과 커서를 그대로 두고, 고칠 부분만 선택해 준다.
      if (st.message && st.select) {
        // 고칠 부분이 든 칸을 찾아 그 안에서 선택한다(칸들의 값을 한 칸 띄어 이은 글의 자리로 센다).
        const all = getSlots();
        let off = 0;
        let hit = all[0] || el;
        let from = st.select[0];
        let to = st.select[1];
        for (const x of all) {
          const len = x.value.trim().length;
          if (!len) continue;
          if (st.select[0] <= off + len) {
            hit = x;
            from = Math.max(0, st.select[0] - off);
            to = Math.min(len, st.select[1] - off);
            break;
          }
          off += len + 1;
        }
        hit.focus({ preventScroll: true });
        try {
          hit.setSelectionRange(from, Math.max(from, to));
        } catch {
          /* 일부 입력기에서는 선택을 지원하지 않는다 */
        }
      } else if ((!st.message && st.attempts === 0 && st.hintStep === 0 && !st.choiceSolved) || st.choiceSolved) {
        // 처음에는 첫 칸, 적는 도중에 화면이 다시 그려졌으면 적던 칸으로(글 끝에 커서를 둔다).
        const all = getSlots();
        // 이미 칸에 초점이 있으면(그 사이에 적기 시작했으면) 건드리지 않는다: 커서나 선택을 옮기지 않는다.
        if (all.includes(document.activeElement as HTMLInputElement)) return;
        const to = all[Math.min(st.slotAt ?? 0, all.length - 1)] || el;
        to.focus({ preventScroll: true });
        try {
          to.setSelectionRange(to.value.length, to.value.length);
        } catch {
          /* 일부 입력기에서는 선택을 지원하지 않는다 */
        }
      }
    }, 60);
  }
  // 기록(record)이 끝난 뒤의 값으로 그린다: 채점 직후부터 목표와 남은 연습이 맞는다.
  const top = topOf();
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h(
      'div.quiz-top',
      h('button.iconbtn', { type: 'button', id: 'q-exit', 'aria-label': '나가기', onclick: () => void leave() }, icon('close')),
      // 하루 계획으로 만든 묶음은 하루 계획 기준으로 센다(예: 7 / 10). 다시 나온 카드는 분모를 늘리지 않고 '추가 연습'이라고 한다.
      h('div.bar', h('i', { style: `width:${top.pct}%` })),
      h('span.tiny', { id: 'q-prog', class: top.extra ? 'q-extra' : '', style: 'font-weight:800;white-space:nowrap' }, top.text),
      h('button.iconbtn', { type: 'button', 'aria-label': '카드 메뉴', onclick: menu }, icon('more')),
    ),
    top.left > 0 && (st.recorded || isRetry) ? h('div.q-left', { id: 'q-left', role: 'status' }, `추가 연습 ${top.left}장 남았어요`) : null,
    // (L36-1) 기록을 저장하지 못했을 때: 미저장을 알리고 저장만 다시 시도한다(보상 · 기록을 다시 만들지 않는다).
    st.unsaved ? h('div.banner.warn', { id: 'q-unsaved', role: 'status', style: 'margin:8px 16px 0' }, '방금 푼 기록을 아직 저장하지 못했어요. ', btn('다시 저장', () => void resave(), 'sm', { id: 'q-resave' })) : null,
    main,
  );
}

/**
 * 내 대사로 써보기: 저장한 원문과 구분되는 연습용 예문 한 장.
 * 원문 성취도·도토리·연속일·복습일에 반영하지 않고, 입력한 답도 저장하지 않는다. 채팅에는 아무것도 쓰지 않는다.
 */
function practiceView(app: App, st: QState, card: Card, next: () => void): HTMLElement {
  const p = st.practice!;
  const v = p.v;
  const at = v.en.indexOf(v.blank);
  const rerender = () => void app.render();
  let input: HTMLInputElement | null = null;
  const check = (raw: string) => {
    p.value = raw;
    const r = grade(raw, v.blank);
    if (r.kind === 'empty') return;
    if (r.kind === 'correct') {
      p.done = true;
      p.message = v.tipKo;
    } else p.message = r.kind === 'incomplete' ? r.messageKo : '조금 달라요. 다시 써 볼까요?';
    rerender();
  };
  const submit = btn('확인', () => check(input?.value ?? p.value), 'pri', { disabled: !p.value.trim() });
  // 연습 예문에서도 낱말을 눌러 뜻을 볼 수 있다(빈칸은 다 푼 뒤에만).
  const ptap = makeTapper(app, p, () => st.scope || '', 'p-look');
  if (!p.done) {
    input = h('input.blank', {
      type: 'text',
      value: p.value,
      lang: 'en',
      autocomplete: 'off',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: false,
      enterkeyhint: 'done',
      'aria-label': '연습 빈칸',
      style: `width:${Math.max(6, v.blank.length + 3)}ch`,
      oninput: (e: Event) => {
        p.value = (e.target as HTMLInputElement).value;
        submit.disabled = !p.value.trim();
      },
      onkeydown: (e: KeyboardEvent) => {
        if (e.key !== 'Enter' || e.isComposing || e.repeat) return;
        e.preventDefault();
        check(input!.value);
      },
    }) as HTMLInputElement;
    const el = input;
    setTimeout(() => el.focus({ preventScroll: true }), 60);
  }
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h('div.quiz-top', h('button.iconbtn', { type: 'button', 'aria-label': '연습 그만하기', onclick: () => ((st.practice = undefined), rerender()) }, icon('back')), h('div.grow', { style: 'font-weight:800' }, '내 대사로 써보기')),
    h(
      'main.fade',
      h('div.row', chip('연습용 예문', 'acorn'), chip(`${v.change}을 바꿨어요`), h('span.grow'), mascot(p.done ? 'correct' : 'thinking', 44)),
      h('div.card.flat', h('div.tiny', '저장한 원문'), h('div.en', { style: 'font-size:15.5px' }, card.answer), h('div.ko', card.meaningKo)),
      h('div.ko.lead', { style: 'margin:8px 2px 0' }, v.ko),
      h('div.card', { onkeydown: ptap.onKey }, h('div.en.q-line', ptap.words(v.en.slice(0, at), 0), p.done ? h('span.blank.ok', ptap.words(v.blank, at)) : input, ptap.words(v.en.slice(at + v.blank.length), at + v.blank.length)), ptap.panel, ptap.tip),
      h('div', { role: 'status', 'aria-live': 'polite' }, p.message ? h('div.fb.' + (p.done ? 'ok' : 'info'), p.message) : null),
      h('p.tiny', '연습은 기록에 남지 않아요. 원문 복습, 도토리, 연속 학습일은 그대로예요.'),
      p.done ? h('div.actionbar', btn('다음 문제', () => next(), 'pri')) : h('div.actionbar.inline', btn('다음 문제', () => next()), submit),
    ),
  );
}

function finish(app: App): HTMLElement {
  const data = app.store.data;
  const s = data.session;
  const done = s ? s.done.filter((id) => !s.skipped.includes(id)) : [];
  const byId = new Map(data.cards.map((c) => [c.id, c]));
  const again = done.filter((id) => s!.retry.includes(id));
  const got = done.filter((id) => !s!.retry.includes(id));
  const NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const row = (id: string) => {
    const c = byId.get(id);
    return c ? h('div.item', h('div.grow', h('div.t.en', { style: 'font-size:16px' }, c.answer), h('div.s', c.meaningKo))) : null;
  };
  const earned: number = app.scratch.sessionAcorns || 0;
  const unlocks: Unlock[] = app.scratch.unlocks || [];
  // 수첩을 열면 방금 받은 업적으로 바로 가게 기억해 둔다.
  if (unlocks.length) app.scratch.lastUnlock = unlocks[unlocks.length - 1].id;
  // 달성 기준은 오늘 화면과 같다(L25): 오늘 마친 서로 다른 카드가 설정한 총량에 닿았을 때.
  const planNow = dayPlan(data, app.store.today());
  const goalMet = planNow.met;
  // 오늘의 목표를 처음 채운 날의 간식(학습일마다 한 번). 산책 간식과 함께 한 줄로 알린다.
  if (goalMet && done.length && CONFIG.features.ingsuGifts) noteCandidate(data, 'daisy', app.store.today(), app.store.clock().getTime());
  if (goalMet && done.length) {
    const snack = grantGoalSnack(data, app.store.today(), app.store.clock().getTime());
    if (snack) {
      app.scratch.sessionSnacks = [{ ...snack, walk: false }, ...(app.scratch.sessionSnacks || [])];
      void app.save('core');
    }
  }
  const snacks: { id: FoodId; added: boolean; walk: boolean }[] = app.scratch.sessionSnacks || [];
  const snackText = snacks.map((x) => (x.added ? `${x.walk ? '산책길에서 ' : ''}${foodOf(x.id)!.name} 1개` : snackLine(x, ''))).join(' · ');
  const leave = async (toChat: boolean) => {
    delete app.scratch.sessionSnacks;
    delete app.scratch.unlocks;
    data.session = undefined;
    delete app.scratch.sessionAcorns;
    if (earned) app.scratch.justRewarded = true;
    delete app.scratch.quiz;
    await app.save('settings');
    delete app.scratch.finishTop;
    app.stack = [{ name: 'today' }];
    if (toChat) await app.closeToChat();
    void app.render();
  };
  // (1.78.0) 풀던 화면의 스크롤이 그대로 넘어오면 잉수의 발만 보인다: 완료 화면은 처음 한 번 맨 위에서 시작한다. 낮은 화면에서는 잉수와 간격을 줄여 [오늘 화면으로]까지 한 화면에 둔다.
  const short = window.innerHeight < 640;
  if (!app.scratch.finishTop) {
    app.scratch.finishTop = true;
    const top = () => { const m = document.querySelector('main'); if (m) m.scrollTop = 0; (document.activeElement as HTMLElement | null)?.blur?.(); };
    for (const ms of [0, 60, 200]) setTimeout(top, ms);
  }
  /**
   * (1.97.0) 완료 화면의 날짜 구분과 도토리.
   * - 묶음을 시작한 날과 마무리한 날이 다르면(자정을 넘김) 목표를 날짜별로 나눠 적고, 이틀에 걸쳐 풀었으면 날마다 푼 장수를 적는다.
   * - 도토리는 '이번 접속에서 받은 수'가 아니라 그 날짜의 실제 풀이 기록(카드당 한 번)과 목표 보상 지급 기록으로 적는다:
   *   도중에 닫았다 다시 열어도 같은 줄이 나온다. 선물 · 업적 같은 다른 보상은 여기 넣지 않는다. 다시 주는 것은 없다(표시만이다).
   */
  const today0 = app.store.today();
  const startDay = s && s.date < today0 ? s.date : today0;
  const crossed = startDay < today0;
  const dayName = (d: string) => (d === today0 ? '오늘' : d === addDays(today0, -1) ? '어제' : `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`);
  const doneOn = (d: string) => new Set(data.reviews.filter((r) => r.date === d && r.first !== 'skipped' && done.includes(r.cardId)).map((r) => r.cardId)).size;
  const paidOn = (d: string) => ({ study: data.reviews.filter((r) => r.date === d && r.first !== 'skipped').length * CONFIG.acorns.perCard, goal: data.acorns.bonuses.includes(`daily:${d}`) ? CONFIG.rewards.dailyGoal : 0 });
  const acornLine = (d: string) => { const a = paidOn(d); return a.study || a.goal ? [a.study ? `${dayName(d)} 학습 +${a.study}알` : '', a.goal ? '목표 달성 +' + a.goal + '알' : ''].filter(Boolean).join(' · ') : ''; };
  const goalLine = (d: string) => { const p = d === today0 ? planNow : dayPlan(data, d); return `${dayName(d)} 목표 ${Math.min(p.goalDone, p.target)}/${p.target}장${p.met ? ' 달성 ✓' : ''}`; };
  const split = crossed ? [doneOn(startDay), doneOn(today0)] : null;
  const more = !goalMet && done.length > 0 && planNow.left === 0;
  const exLeft = more ? exampleOffer(data, app.store.today(), learnerLevel(app)) : 0;
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    h('div.quiz-top', h('div.bar', h('i', { style: 'width:100%' }))),
    h(
      'main.fade.center',
      h('div', { id: 'finish-mascot', style: `margin-top:${short ? 8 : 20}px` }, mascot(!done.length ? 'sleep' : goalMet ? 'complete' : 'reward', short ? 96 : 132)),
      // 마무리 인사(내일 다시 만나요)는 목표를 채웠을 때만 쓴다. 못 채웠으면 이번 묶음의 장수만 말한다.
      h('h2', { id: 'finish-title', style: 'font-size:23px;margin:8px 0 2px' }, !done.length ? '오늘은 여기까지!' : goalMet && !crossed ? `${NUM[done.length] || done.length} 장 완료 · 내일 다시 만나요` : split && split[0] && split[1] ? `이번 묶음 ${done.length}장 · ${dayName(startDay)} ${split[0]}장, 오늘 ${split[1]}장` : `이번 묶음 ${done.length}장 완료`),
      done.length ? h('div.acorns', Array.from({ length: Math.min(10, Math.max(earned, 1)) }, (_, i) => h('span', { style: `animation-delay:${i * 0.12}s` }, acornIcon()))) : h('p.muted', '건너뛴 카드는 완료 수에 넣지 않았어요.'),
      // 하루 계획에서 어디까지 왔는지: 다 했으면 그렇게, 남았으면 남은 장수를 말한다(더 하기는 오늘 화면에서 직접 고른다).
      // 자정을 넘겨 마무리했으면 시작한 날과 오늘의 목표를 나눠 적는다(어제 채운 목표가 '0/10장'으로 보이지 않게).
      done.length ? h('p', { id: 'finish-plan', style: 'margin:4px 0 0;font-weight:700;color:var(--ink2)' }, crossed ? [h('span', { id: 'finish-plan-prev' }, goalLine(startDay)), h('br'), h('span', { id: 'finish-plan-today' }, goalLine(today0))] : goalMet ? `오늘 목표 ${planNow.target}장을 다 채웠어요.` : planNow.left > 0 ? `오늘 계획에서 ${planNow.left}장 남았어요. (${planNow.goalDone}/${planNow.target}장)` : `목표까지 ${planNow.goalLeft}장 남았어요 · ${planNow.goalDone}/${planNow.target}장`) : null,
      // 목표에 못 미쳤고 풀 카드가 더 없으면: 남은 장수 바로 아래에서 표현을 더 담으러 간다(배지 · 익힌 표현 목록보다 위. 작은 화면에서도 스크롤 없이 닿게).
      // (1.76.0) 이동 동작은 목표 바로 아래에 모은다(320px 에서도 스크롤 없이 닿게). 보상 상세는 그 아래다.
      // 목표에 빈자리가 있고 담지 않은 예문이 남아 있으면 [내장 예문 더 고르기]와 [채팅에서 표현 찾기]를 구분해 권한다(예문 쪽은 채팅을 읽지 않는다).
      done.length
        ? h(
            'div.finish-nav',
            { id: 'finish-nav' },
            // (L43) 채팅 우선: [채팅에서 표현 더 찾기]가 첫 보라색 단추, [내장 예문으로 채우기 · 최대 N장]은 그 아래의 보조 단추다(예문 쪽은 채팅을 읽지 않는다).
            more ? btn(exLeft > 0 ? '채팅에서 표현 더 찾기' : '표현 더 담기', async () => (await leave(false), delete app.scratch.find, app.go('find', exLeft > 0 ? { read: true } : undefined)), 'pri big block', { id: 'finish-more' }) : null,
            more && exLeft > 0 ? btn(`내장 예문으로 채우기 · 최대 ${exLeft}장`, async () => (await leave(false), delete app.scratch.examples, app.go('examples')), 'big block', { id: 'finish-examples' }) : null,
            btn('오늘 화면으로', () => leave(false), more ? 'big block' : 'pri big block', { id: 'finish-today' }),
          )
        : null,
      snackText ? h('p', { id: 'finish-snacks', style: 'margin:6px 0 0;font-weight:800' }, '🧺 ' + snackText) : null,
      done.length
        ? h(
            'p.muted',
            { id: 'finish-acorns', style: 'margin:0' },
            crossed && acornLine(startDay) ? [h('span', { id: 'finish-acorns-prev' }, acornLine(startDay)), h('br')] : null,
            h('span', { id: 'finish-acorns-today' }, acornLine(today0) || (crossed ? '오늘 학습 +0알' : '오늘 이미 받은 카드예요')),
            h('br'),
            h('span', { id: 'finish-acorns-total' }, `모은 도토리 ${data.acorns.total}알`),
          )
        : null,
      // 목표를 채운 마무리에서 자랑 카드로 바로 가기(편집기에 다녀와도 이 화면과 기록·보상은 그대로다).
      goalMet && done.length ? h('div', { style: 'margin-top:14px;text-align:left' }, cardEntry(app, 'card-from-finish', '오늘 채운 목표를 기념해요')) : null,
      unlocks.length
        ? h(
            'div.card.acorn.memento',
            { id: 'unlocks', style: 'text-align:left;margin-top:14px' },
            h('div.ko.lead', '잉수가 배지를 건넸어요'),
            unlocks.map((u) => h('div.kv', h('span', h('b', u.name)), h('span', u.acorns ? h('span.cost', acornIcon(), `+${u.acorns}`) : u.gift))),
          )
        : null,
      got.length ? [h('div.sec', { style: 'text-align:left' }, '오늘 익힌 표현'), h('div.list.finish-list', { style: 'text-align:left' }, got.map(row))] : null,
      again.length ? [h('div.sec', { style: 'text-align:left' }, '다시 볼 표현'), h('div.list.finish-list', { style: 'text-align:left' }, again.map(row))] : null,
      // 아직 잉수를 쓰다듬은 적이 없으면 방으로 가는 길을 하나 더 둔다(묶음의 기록과 보상은 이미 반영됐다. 따로 보상은 없다).
      h('div.stack', { style: 'margin-top:22px' },
        // 목표에 못 미쳤고 풀 카드가 더 없으면: 표현을 더 담으러 바로 간다(오늘 화면의 [채팅에서 표현 찾기]와 같은 동작이다).
        done.length ? null : btn('오늘 화면으로', () => leave(false), 'pri big', { id: 'finish-today' }), !data.care?.met ? btn('잉수 머리 쓰다듬으러 가기', async () => (await leave(false), app.go('care')), 'block', { id: 'finish-meet' }) : null, btn('채팅으로 돌아가기', () => leave(true), 'block ghost', { id: 'finish-chat' })),
    ),
  );
}

const CONTRAST_TITLE = '이번엔 이 뜻까지 살려 볼까요?';
/** 뜻 구별 안내가 떴을 때: 문제(빈칸) 윗변이 화면 위쪽에, 안내의 아랫변이 아래 단추 위에 오도록 스크롤한다. 다 들어가지 않으면 안내의 제목을 우선한다 */
function fitContrast(): void {
  const main = document.querySelector('main');
  const fb = document.querySelector('#q-feedback') as HTMLElement | null;
  const line = document.querySelector('.q-line') as HTMLElement | null;
  if (!main || !fb) return;
  const m = main.getBoundingClientRect();
  const bar = document.querySelector('.actionbar')?.getBoundingClientRect();
  const bottom = Math.min(m.bottom, bar && bar.top > m.top ? bar.top : m.bottom) - 8;
  const top = m.top + 8;
  const f = fb.getBoundingClientRect();
  const l = (line || fb).getBoundingClientRect();
  if (f.bottom > bottom) main.scrollTop += Math.min(f.bottom - bottom, Math.max(0, l.top - top));
  const f2 = fb.getBoundingClientRect();
  if (f2.top < top) main.scrollTop += f2.top - top;
}

/** 카드 수정: 뜻·힌트·보기. 복수 정답이 의심되면 보기를 고치거나 원문 복원형으로 바꾼다. */
export function editCard(app: App, card: Card, sentence: Sentence, after: () => void): void {
  app.sheet((close) => {
    const meaning = h('input.field', { value: card.meaningKo }) as HTMLInputElement;
    const hint = h('input.field', { value: card.hintKo || '', placeholder: '정답이 들어가지 않게 적어 주세요' }) as HTMLInputElement;
    const alts = h('input.field', { value: (card.alternates || []).join(', '), placeholder: '예: gave a sigh' }) as HTMLInputElement;
    const distract = h('input.field', { value: card.choice ? card.choice.options.filter((o) => o !== card.choice!.correct).join(', ') : '', placeholder: '쉼표로 나눠 2개 이상' }) as HTMLInputElement;
    return [
      h('h3', '카드 수정'),
      h('div.en', { style: 'font-size:16px' }, sentence.en.slice(0, card.start), h('mark', card.answer), sentence.en.slice(card.end)),
      h('label.lab', '뜻'),
      meaning,
      h('label.lab', '힌트'),
      hint,
      h('label.lab', '이렇게도 말할 수 있는 표현 (쉼표로 구분)'),
      alts,
      card.choice ? [h('label.lab', `‘보기로 풀기’에 쓸 오답 (정답: ${card.choice.correct}) · 비우면 보기를 쓰지 않아요`), distract] : null,
      h(
        'div.row',
        { style: 'margin-top:18px' },
        btn(
          '카드 삭제',
          async () => {
            close();
            if (!(await app.confirm('이 카드를 지울까요?', '복습 기록도 함께 지워져요. 문장은 서재에 남아요.', '삭제', true))) return;
            deleteCard(app.store.data, card.id);
            delete app.scratch.quiz;
            await app.save('core', 'reviews', 'settings');
            after();
          },
          'danger',
        ),
        btn(
          '저장',
          async () => {
            if (!meaning.value.trim()) return app.toast('뜻을 적어 주세요.');
            card.meaningKo = meaning.value.trim();
            card.hintKo = hint.value.trim() || undefined;
            const split = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);
            card.alternates = split(alts.value).filter((a) => normalizeAnswer(a) !== normalizeAnswer(card.answer));
            if (card.choice) {
              const ds = [...new Set(split(distract.value).filter((d) => normalizeAnswer(d) !== normalizeAnswer(card.choice!.correct)))];
              if (ds.length >= 2) card.choice.options = [card.choice.correct, ...ds];
              else card.choice = undefined;
            }
            delete app.scratch.quiz;
            await app.save('core');
            close();
            after();
          },
          'pri grow',
        ),
      ),
    ];
  });
}
