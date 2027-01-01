import { ownedPhotos } from '../../core/detectivePhotos';
import { albumRow, openAlbum, openPhoto, photoArt } from '../detectiveAlbum';
import { helloPose, HELLO_END, HELLO_HOLD, HELLO_LINE } from '../helloMotion';
import { canFollow, followStep, followTarget, HUG_PRESS_MS, touchDraw, touchFrame, zoneOf, type TouchKind, type TouchSet, type TouchState } from '../touchMotion';
import { BATH_ART, CAST_ART, SNACK_ART } from '../mascotAssets';
import { DUET_FRIENDS, DUET_MS, DUET_STILL_MS, duetLayer, duetLines, type Box } from '../duet';
import { claimableOutfits, hasOutfit, wornOutfit } from '../../core/shop';
import { josa } from '../../core/text';
import { markAnnounced, shouldAnnounce, buyPresent, ownsPresent, present, PRESENTS, toggleBed, AWAY_MS, noteCandidate, acceptOffer, nextOffer, prepareOffers, acceptReply, canWrite, firstReplyText, giftsOf, LETTERS, memoriesOf, replyReady, writeLetter, type MemoryTab, bedOf } from '../../core/gifts';
import { basketsOf, walkSeen, snackLine, walkState, countOf, eatPouch, feedFood, food as foodOf, FOODS, grantGoalSnack, pantryOf, planFeed, returnPouch, stash, type FoodId } from '../../core/pantry';
import { CHEEK_QUIPS, acornSteps, cheeksIdleSteps, crackSteps, dustSteps, eatSteps, pouchSteps, surpriseSteps, takeOutSteps, writingSteps, hugSteps, bedSteps, dreamSteps, hasOutfitSleep, outfitSleepSteps, snackLayer, stepsMs, strainSteps, type SnackStep } from '../snack';
import { namedFriend } from '../../core/shop';
import { BED_ART, GIFT_ART, PANTRY_ART, REPLY_ART, WALK_ART } from '../mascotAssets';
import { CONFIG } from '../../core/config';
import { addDays, weekdayKo } from '../../core/dates';
import { effectiveLevel, levelSummary } from '../../core/level';
import { streak } from '../../core/srs';
import { resumableSession, startSession, todayCounts } from '../../core/store';
import { PLAN, planSetting } from '../../core/plan';
import type { CardKind } from '../../core/cards';
import { DOMAIN_LABEL } from '../../core/types';
import type { App } from '../app';
import { exampleOffer } from '../../core/examples';
import { learnerLevel } from '../flows';
import { levelDone, resumeSetup, setupDone } from '../setup';
import { btn, chip, h } from '../dom';
import { hasStamp, stampGoalDay } from '../../core/acorns';
import { act, bondLevel, cells, ensureCare, gainBond, HINT_LINE, neediest, GIFT_FRIEND, GIFT_LINE, giftEligible, greetOnce, lineOf, METER_NAME, METERS, metersOf, meterWord, needsOf, nextChangeIn, poseOf, shown, statusOf, type CareAction, type CareStatus, type MeterId, band } from '../../core/care';
import { evaluate, migrateBook, notePoke, noteShopVisit, spotlight, syncBook } from '../../core/book';
import { dailyGoalGift, winterVisit, snowProgress, WINTER } from '../../core/rewards';
import { showUnlocks, cardEntry } from './book';
import { activeSeasons, dayLabel } from '../../core/season';
import { itemOf, owns } from '../../core/shop';
import { acornIcon, dustReady, mascot, studyBanner, type Mood, badgeIcon } from '../mascot';
import { dustFed, dustHungry, dustLoop, dustPat, type DustRun } from '../dustMotion';
import { SHOP, SPRITES } from '../mascotAssets';
import { syncShop } from './shop';

/** '복습 더 하기' 한 번에 담는 장수 */
const MORE_REVIEW = 7;

/** 웃는 꼬질이 한 바퀴는 약 2.67초이고 처음 0.9초는 가만히 있는 구간이다: 쓰다듬었을 때는 그 구간을 0.1초만 남기고 나머지(웃고 돌아오기)를 다 보여 준다 */
/** 꼬질이 모습에 가려진 옷을 알리는 대사(옷마다 한 줄)와 이어지는 한 줄 */
/** (L32) 첫 학습 안내: 설정을 마치고 아직 한 장도 풀지 않은 사람에게 */
const FIRST_STUDY_LINE = '아래 버튼을 눌러서 같이 공부해 볼래?';
const FIRST_GLOW_MS = 2600;
const LAUNDRY_LINE: Record<string, string> = { strawberry: '딸기 옷은 지금 빨래 중이야!', bee: '꿀벌 옷에 꿀이 묻었어…', detective: '수사하다가 옷이 더러워졌어!' };
const LAUNDRY_NEXT = '씻고 나면 다시 입을래!';
const GRIN_SKIP_MS = 800;
// 한 바퀴는 80틱(2,667ms)이다: 건너뛴 0.8초와 합쳐 정확히 한 바퀴가 되게 해, 첫 자세로 돌아온 순간에 반응이 끝난다.
const GRIN_PAT_MS = 1867;

export function today(app: App, params: Record<string, any> = {}): HTMLElement {
  /** 잉수의 방(돌봄 전용 화면)으로 그릴지. 같은 상태와 연출을 쓰고 배치만 다르다 */
  const room = !!params.room;
  syncShop(app);
  const data = app.store.data;
  const day = app.store.today();
  const c = todayCounts(data, day);
  const st = streak(data.reviews, day);
  const studied = new Set(data.reviews.map((r) => r.date));
  const filter: CardKind | undefined = app.scratch.kind;
  /** 처음 쓰는 사람: 담은 문장 · 카드 · 풀이 기록 · 이어 풀 묶음이 하나도 없다 */
  const newcomer = !params.room && !data.cards.length && !data.sentences.length && !data.reviews.length && !data.session;
  const resume = resumableSession(data, day);
  const diagOn = !!data.diag && !data.diag.done;

  // 하루 총량을 아직 고르지 않았고 풀이 기록도 없으면(처음 쓰는 사람) 제안값(10장 · 새 3)으로 시작한다.
  if (data.settings.dailyTotal === undefined && !data.reviews.some((r) => r.first !== 'skipped')) data.settings.dailyTotal = PLAN.total;
  const p = c.plan;
  const begin = async (extra = 0, moreReview = 0) => {
    data.session = startSession(data, day, { kind: filter, extra, moreReview });
    if (!data.session.queue.length) return app.toast(filter ? '이 유형은 지금 풀 카드가 없어요.' : '지금 풀 카드가 없어요.');
    await app.save('settings');
    app.go('quiz');
  };

  // (1.95.0) 이어 풀 묶음의 장수: 아직 풀지 않은 카드와, 이미 풀었지만 묶음 끝에 한 번 더 나오는 추가 연습을 나눠 센다.
  // (추가 연습은 목표 장수에 들지 않는다. 문제 수와 순서는 그대로다)
  const resumeAgain = resume && !resume.extra ? resume.queue.filter((id) => resume.retry.includes(id)).length : 0;
  const resumeMain = resume ? resume.queue.length - resumeAgain : 0;
  let primary: HTMLElement;
  // 달성: 오늘 가능한 분량(하루 계획)을 다 풀었을 때. 아무것도 풀지 않은 날은 달성이 아니다. 도장 · 간식 · 들꽃 · 친밀도가 모두 이 기준을 쓴다.
  const goalMet = p.met;
  // 도장: 새 표현 목표를 채웠거나, 오늘 학습했고 남은 카드가 없으면 그날 몫을 다 한 것으로 본다(복습만 있는 날).
  // 처음 찍히는 순간에만 콩! 찍히는 효과를 보여준다. 도장은 보상을 주지 않는다.
  const hadDays = Array.isArray(data.acorns.goalDays);
  // (1.95.0) 도장과 +5는 목표를 채운 풀이를 저장할 때 이미 남는다(quiz.ts). 여기서는 그때 찍힌 도장의 효과를 한 번 보여 주고,
  // 풀이 없이 달성이 되는 경우(목표를 줄였을 때 등)에만 여기서 찍는다. 어느 쪽이든 날짜마다 한 번이다.
  const stampedInQuiz = app.scratch.stampFresh === day;
  if (app.scratch.stampFresh) delete app.scratch.stampFresh;
  const newStamp = stampGoalDay(data, day, goalMet) || stampedInQuiz;
  // 수첩: 처음이면 기존 기록으로 확인되는 업적을 보상 없이 옮기고, 그 뒤로는 새로 달성한 것만 해금한다.
  const firstBook = migrateBook(data, SHOP, day);
  // 일일 목표 보상(+5)은 그날 새로 찍힌 도장에 한 번만. 다시 열거나 목표를 바꿔도 다시 주지 않는다.
  const daily = dailyGoalGift(data, day, newStamp);
  const fresh7 = syncBook(data, SHOP, day);
  const homeUnlocks = [...(daily ? [daily] : []), ...fresh7];
  if (newStamp || !hadDays || firstBook || homeUnlocks.length) void app.save('core');
  // 도장 보상은 화면을 막지 않는 짧은 알림으로, 업적은 한 창에 모아서 보여준다.
  // (1.74.0) 떠 있는 알림은 작은 화면에서 친밀도 줄을 가린다 → 목표 카드 안에 한 줄로 적는다(이번 방문 동안).
  if (daily) app.scratch.stampNote = { day, acorns: daily.acorns };
  const stampNote = app.scratch.stampNote?.day === day ? app.scratch.stampNote : null;
  // 업적 창은 홈에 머물러 있을 때만 띄운다. 그 사이 다른 화면으로 갔으면 다음에 홈에 왔을 때 보여준다.
  if (fresh7.length) app.scratch.pendingUnlocks = [...(app.scratch.pendingUnlocks || []), ...fresh7];
  if (app.scratch.pendingUnlocks?.length)
    setTimeout(() => {
      const waiting = app.scratch.pendingUnlocks;
      if (!waiting?.length || app.stack[app.stack.length - 1]?.name !== 'today' || document.querySelector('.overlay')) return;
      delete app.scratch.pendingUnlocks;
      showUnlocks(app, waiting);
    }, 700);
  const progress = evaluate(data, SHOP);
  const spot = spotlight(data, progress);
  const doneToday = data.reviews.filter((r) => r.date === day && r.first !== 'skipped');
  // 황금 도장이 7개 이어지면 일곱째 도장에 작은 왕관(장식일 뿐 보상과 무관)
  const runAt = (d: string) => { let n = 0; for (let x = d; hasStamp(data, x); x = addDays(x, -1)) n++; return n; };
  /* ----- 돌봄(v0.6): 지난 시간으로 잉수의 모습을 정한다. 학습 버튼은 돌봄과 무관하게 늘 동작한다 ----- */
  const nowMs = () => app.store.clock().getTime();
  const hadCare = !!data.care;
  // 오래 비웠다가 돌아왔는지: 마지막으로 서재에 있던 시각을 고쳐 쓰기 전에 본다.
  const awayMs = data.care?.seenAt ? nowMs() - data.care.seenAt : 0;
  const care = ensureCare(data, nowMs());
  // 친밀도: 그날 처음 서재에 들르면 조금, 하루 목표를 채운 날에도 조금 오른다(하루 한 번씩). 내려가는 일은 없다.
  gainBond(care, 'visit', day);
  if (goalMet) gainBond(care, 'goal', day);
  // 오늘의 목표를 처음 채운 날 간식 하나(학습일마다 한 번). 저장고를 열면 알려 준다.
  const goalSnack = goalMet ? grantGoalSnack(data, day, nowMs()) : undefined;
  if (goalSnack) {
    app.scratch.newSnacks = [...(app.scratch.newSnacks || []), snackLine(goalSnack, '오늘의 목표 선물로')];
    void app.save('core');
  }
  if (!hadCare) void app.save('core'); // 첫 활성화: 세 시각을 지금으로
  // 설정의 "모습 미리 보기": 저장된 돌봄 시각은 그대로 두고 이 화면에서만 잠깐 다른 상태로 그린다. 돌봄을 하거나 시간이 지나면 끝난다.
  const pv = app.scratch.carePreview as { status: CareStatus; label: string; until: number; timer?: unknown } | undefined;
  const previewing = !!pv && pv.until > Date.now();
  if (pv && !previewing) delete app.scratch.carePreview;
  const cs = previewing ? pv!.status : statusOf(care, nowMs());
  const pose = poseOf(cs);
  const cst: { bath?: { n: number; taps?: number; prog?: number; squeezing?: boolean }; snack?: { steps: SnackStep[]; at: number; until: number; help?: boolean; duet?: number; dusty?: boolean }; peek?: MeterId; laundry?: { outfit: string; step: number }; delta?: { id: MeterId; from: number; to: number }[]; deltaAt?: number; open?: boolean; say?: { text: string; until: number }; anim?: { mood: Mood; until: number; at?: number }; dust?: { run: DustRun; want: 'idle' | 'sad'; room: boolean }; dustBox?: Element | null; offerAt?: number; busy?: boolean; failed?: CareAction; want?: number; peeked?: boolean; peekTimer?: boolean; greeted?: boolean; wakeAt?: number; poseMood?: Mood; poseAt?: number; offerUntil?: number; rollUntil?: number; giftShown?: boolean; touch?: TouchState; press?: { x0: number; y0: number; rx: number; ry: number; at?: number; timer?: ReturnType<typeof setTimeout>; drag?: boolean; done?: boolean } } = (app.scratch.care ??= {});
  const rerender = () => void app.render();
  // 오늘 화면이나 잉수의 방이 보이는 동안에만 연출이 끝났을 때 다시 그린다.
  const onHome = () => ['today', 'care'].includes(app.stack[app.stack.length - 1]?.name);
  const later = (ms: number) => setTimeout(() => onHome() && rerender(), ms);
  if (previewing && !pv!.timer) (pv as any).timer = later(pv!.until - Date.now() + 50);
  const say = (text: string, ms = 4200) => {
    if (!text) return;
    cst.say = { text, until: Date.now() + ms };
    later(ms + 60);
  };
  // 고슴도치 친구가 도토리를 놓는 순간: offer 시트의 releaseFrame 이 시작될 때
  const GIFT_RELEASE_MS = SPRITES.offer?.releaseFrame ? Math.round((SPRITES.offer.releaseFrame / SPRITES.offer.fps) * 1000) : 0;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hedge = data.shop.equipped.friend === GIFT_FRIEND;
  // 48시간 넘게 비웠다가 처음 들어온 홈: 한 번만 인사한다(인사만으로는 기운이 돌아오지 않는다).
  // 고슴도치 친구의 도토리도 같은 공백에 한 번만 자동으로 보여준다(같은 키).
  if (greetOnce(care, nowMs())) {
    cst.greeted = true;
    cst.say = { text: lineOf(cs, data.settings.nickname), until: Date.now() + 5200 };
    later(5300);
    if (giftEligible(care, nowMs(), data.shop.equipped.friend)) {
      // 선물은 눌러 먹일 수 있는지를 따로 적어 둔다. 보기만 해서는 잉수가 회복되지 않는다.
      care.pendingGift = true;
      care.changedAt = nowMs();
      // 잠깐 뒤 고슴도치 친구가 손을 내밀고 도토리가 방석 가장자리로 굴러온다. 동작 줄이기에서는 움직임 없이 바로 보여준다.
      const start = () => {
        const now = Date.now();
        cst.offerAt = now;
        cst.offerUntil = now + 2600; // 한 번 재생(약 1.4초)한 뒤 빈손인 마지막 컷으로 잠깐 머문다
        // 도토리는 고슴도치 친구가 손을 펴는 프레임이 시작될 때 굴러 나온다. 동작 줄이기에서는 바로 놓여 있다.
        cst.rollUntil = calm ? 0 : now + GIFT_RELEASE_MS + 1200;
        cst.giftShown = true;
        cst.say = { text: GIFT_LINE, until: now + 5600 };
        later(2700);
        later(5700);
      };
      if (calm) start();
      else {
        cst.giftShown = false;
        clearTimeout(app.scratch.giftTimer);
        app.scratch.giftTimer = setTimeout(() => {
          if (!onHome()) return; // 방을 떠났으면 연출하지 않는다(선물은 그대로 남아 있다)
          start();
          rerender();
        }, 1500);
      }
    }
    void app.save('core');
  }
  if (cst.say && cst.say.until < Date.now()) delete cst.say;
  if (cst.anim && cst.anim.until < Date.now()) {
    // (1.80.0) 꼬질할 때 쓰다듬기는 대기와 같은 그림(grin)을 쓴다: 반응이 끝나면 대기 재생을 첫 자세부터 다시 시작한다.
    // 예전에는 대기의 재생 시점이 반응 전부터 이어져, 복귀 직후 한 바퀴의 중간 칸(앞발을 든 자세)이 잠깐 보였다.
    if (cst.anim.mood === 'grin' && cst.poseMood === 'grin') cst.poseAt = Date.now();
    delete cst.anim;
  }
  if (cst.snack && cst.snack.until < Date.now()) {
    delete cst.snack;
    // 먹고 난 뒤에는 지금 상태의 꼬질이 동작을 처음부터 보여 준다(허기가 남으면 시무룩, 풀리면 대기).
    delete cst.dust;
  }
  // 화면을 보고 있는 동안 다음 임계점이 오면 한 번 다시 그린다(백그라운드에서 돌지 않는다).
  const nextIn = nextChangeIn(care, nowMs());
  if (nextIn !== undefined && nextIn < 6 * 3600000) {
    clearTimeout(app.scratch.careTimer);
    app.scratch.careTimer = later(nextIn + 500);
  }
  // 72시간: 꼬질한 채 웅크려 잔다(반복). 복귀 인사를 하는 진입에서만 약 1.5초 뒤 한 번 깨어나 반긴다(동작 줄이기에서는 바로).
  // 인사가 없는 진입에서는 억지로 깨우지 않는다.
  if (pose !== 'curled') {
    delete cst.peeked;
    delete cst.greeted;
  } else if (cst.greeted && !cst.peeked) {
    if (calm) {
      cst.peeked = true;
      cst.wakeAt = Date.now();
    } else if (!cst.peekTimer) {
      cst.peekTimer = true;
      setTimeout(() => {
        cst.peekTimer = false;
        if (app.scratch.care !== cst) return;
        cst.peeked = true;
        cst.wakeAt = Date.now();
        if (onHome()) rerender();
      }, 1500);
    }
  }
  // 도토리를 실제로 받았을 때만 짧게 기뻐하고 원래 모습으로 돌아온다. 돌봄 동작 중에는 끼어들지 않는다.
  if ((app.scratch.justRewarded || app.store.retroBonus) && !cst.bath && !cst.anim) {
    cst.anim = { mood: 'reward', until: Date.now() + 1700 };
    later(1760);
  }
  // (1.91.0) 꼬질이 세 동작: 꼬질하기만 하면 대기(눈을 깜빡이며 갸웃), 배고프고 꼬질하면 시무룩. 상태가 바뀌면 이어지는 동작을 한 번 거친다.
  // 화면을 새로 열었거나(앞서 그린 그림이 화면에 없다) 씻는 중이면 남은 재생을 버리고 지금 상태의 되풀이부터 보여 준다.
  if ((pose !== 'grin' && pose !== 'dirty') || !dustReady()) {
    delete cst.dust;
    delete cst.dustBox;
  } else {
    const want = pose === 'dirty' ? 'sad' : 'idle';
    // 오늘 화면과 잉수의 방을 오갈 때도 새로 연 것으로 본다.
    if (!cst.dust || !cst.dustBox?.isConnected || cst.dust.room !== room || cst.bath) cst.dust = { run: dustLoop(want, Date.now()), want, room };
    else if (cst.dust.want !== want) cst.dust = { run: want === 'sad' ? dustHungry(cst.dust.run, Date.now()) : dustFed(cst.dust.run, Date.now()), want, room };
  }
  // 몸동작 하나를 고른다(v0.6.1 연결표): 돌봄 동작 → 직접 재운 잠 → 72시간 → 48시간 → 꼬질하고 배고픔 → 배고픔 → 졸림 → 꼬질 → 평소.
  // 학습 전이라고 배고파하지 않고, 학습을 마쳤다고 잠들지 않는다.
  // 24시간 넘게 굶었으면 한 번 축 처진 뒤 그 모습으로 머문다(starving). 12시간에는 기존 빈 바구니.
  const POSE_MOOD: Record<string, Mood> = { asleep: 'sleep', curled: cst.peeked ? 'welcome' : 'deepSleep', tired: 'tired', dirty: 'dirty', hungry2: 'starving', hungry: 'hungry', drowsy: 'drowsy', grin: 'grin' };
  let mood: Mood = 'idle';
  if (cst.bath) mood = 'bath';
  else if (cst.anim) mood = cst.anim.mood;
  else if (POSE_MOOD[pose]) mood = POSE_MOOD[pose];
  // 한 번만 재생하는 자세(starving · welcome)가 화면을 다시 그릴 때마다 처음부터 되풀이되지 않게, 그 자세가 시작된 때를 기억한다.
  if (cst.poseMood !== mood) {
    cst.poseMood = mood;
    cst.poseAt = mood === 'welcome' && cst.wakeAt ? cst.wakeAt : Date.now();
  }
  // (1.81.0) 꼬질이 모습에는 옷이 그려지지 않는다(의상별 꼬질이 그림은 두지 않기로 했다). 입고 있던 옷이 잠시 가려지는 동안
  // 말풍선으로 한 번 알린다: 옷마다 한 줄 → "씻고 나면 다시 입을래!". 옷 선택은 그대로다(씻으면 다시 보인다).
  // 복귀 인사 · 배고픔 대사 · 쓰다듬기 같은 다른 말풍선과 동작이 먼저다: 비어 있을 때만 말하고, 꼬질한 동안 한 번만 한다.
  const hiddenOutfit = (pose === 'grin' || pose === 'dirty') && !previewing ? wornOutfit(data.shop) : undefined;
  if (!hiddenOutfit || !LAUNDRY_LINE[hiddenOutfit]) delete cst.laundry;
  else if (!cst.say && !cst.anim && !cst.bath && !cst.snack && !cs.asleep) {
    if (!cst.laundry || cst.laundry.outfit !== hiddenOutfit) {
      cst.laundry = { outfit: hiddenOutfit, step: 1 };
      say(LAUNDRY_LINE[hiddenOutfit], 3600);
    } else if (cst.laundry.step === 1) {
      cst.laundry.step = 2;
      say(LAUNDRY_NEXT, 3600);
    }
  }
  const needs = needsOf(cs);
  // 서재 그림의 설명에는 필요한 것을 모두 적고, 좁은 말풍선 칸에는 한 가지만 짧게 적는다(카드가 길어지지 않게).
  const saidFull = needs.join(' · ');
  const said = needs.length ? (needs.length === 1 ? needs[0] : `${needs[0]} 외 ${needs.length - 1}`) : mood === 'reward' ? '도토리를 받았어요!' : goalMet ? '오늘 목표를 채웠어요!' : p.goalDone ? `오늘 ${p.goalDone}장 풀었어요` : st ? '오늘도 한 장 풀어 볼까요?' : '천천히 시작해 볼까요?';
  /** 돌봄 행동을 확정한다. 도토리는 쓰지 않는다. 저장에 실패하면 원래 상태로 되돌리고 다시 시도할 수 있게 한다. */
  const doCare = async (action: CareAction, anim?: Mood, line?: string, animMs = 1700, custom?: { run: () => boolean; steps?: SnackStep[]; help?: boolean; duet?: number; dusty?: boolean }) => {
    if (cst.busy) return; // 연속 탭은 무시한다
    cst.busy = true;
    delete app.scratch.carePreview; // 미리 보기 중에 돌보면 동작만 보여 주고 미리 보기는 끝낸다
    const before = JSON.stringify(data.care);
    const was = metersOf(ensureCare(data, nowMs()), nowMs());
    // 저장고에서 고른 먹이는 수량과 회복을 한 번에 바꾼다(수량이 없으면 아무것도 하지 않는다).
    if (custom) {
      if (!custom.run()) {
        cst.busy = false;
        return;
      }
    } else act(data, action, nowMs(), day);
    // 무엇이 얼마나 달라졌는지 그 줄에 남긴다(말풍선이 사라져도 보인다).
    const now2 = metersOf(data.care!, nowMs());
    const changed = METERS.filter((id) => shown(was[id]) !== shown(now2[id])).map((id) => ({ id, from: shown(was[id]), to: shown(now2[id]) }));
    // 잇달아 한 행동은 한데 모아 보여 준다(같은 줄은 처음 값에서 지금 값으로). 조금 지나면 새로 시작한다.
    const keep = cst.delta && cst.deltaAt && Date.now() - cst.deltaAt < 6000 ? cst.delta : [];
    for (const d of changed) {
      const old = keep.find((x) => x.id === d.id);
      if (old) old.to = d.to;
      else keep.push(d);
    }
    cst.delta = keep;
    cst.deltaAt = Date.now();
    const ok = await app.save('core');
    cst.busy = false;
    if (!ok) {
      data.care = JSON.parse(before);
      cst.failed = action;
      return rerender();
    }
    delete cst.failed;
    delete cst.bath;
    // 확정한 뒤에는 연출 도중 화면을 닫아도 회복은 남는다.
    delete cst.snack;
    if (custom?.steps) {
      // 겹쳐 그리는 먹기 동작. 확정한 뒤에 보여 주므로 도중에 닫아도 회복은 남는다.
      const ms = stepsMs(custom.steps);
      cst.snack = { steps: custom.steps, at: Date.now(), until: Date.now() + ms, help: custom.help, duet: custom.duet, dusty: custom.dusty };
      delete cst.anim;
      later(ms + 60);
    } else if (anim) {
      // 꼬질할 때 쓰다듬기(웃는 꼬질이): 반응 시간이 짧으므로 첫 대기 구간을 거의 건너뛰고, 웃고 돌아오는 부분까지 보여 준다.
      cst.anim = { mood: anim, until: Date.now() + animMs, at: Date.now() - (anim === 'grin' ? GRIN_SKIP_MS : 0) };
      later(animMs + 60);
    }
    if (line) say(line, 3200);
    rerender();
  };
  // 먹기: 더러우면 bite, 깨끗하면 eat. 쓰다듬기: 더러우면 grin, 깨끗하면 pat. 끝나면 필요한 상태를 다시 판정한다.
  // (1.91.0) 배고프고 꼬질한 채 먹이면 먹는 그림을 끼우지 않고 시무룩에서 대기로 바로 이어진다(허기가 남으면 시무룩 그대로).
  // (1.93.0) 꼬질한 채 먹으면 먹는 그림 위에 볼 · 이마 얼룩을 얹는다(먹기 시작할 때의 상태로 끝까지). 깨끗하면 얹지 않는다.
  const dusted = (steps: SnackStep[]): SnackStep[] => (cs.dirt ? dustSteps(steps) : steps);
  const feed = () =>
    cs.dirt
      ? doCare('feed', undefined, cs.hunger ? '냠냠… 살 것 같아!' : '한 입만 맛볼게. 냠!', 0, { run: () => (act(data, 'feed', nowMs(), day), true), steps: dustSteps(acornSteps()) })
      : doCare('feed', 'eat', cs.hunger ? '냠냠… 살 것 같아!' : '한 입만 맛볼게. 냠!');
  // 비밀 업적의 횟수: 잉수를 직접 누른 것과 쓰다듬기를 함께 센다(기존 카운터와 스무 번 기준 그대로). 스무 번째면 true.
  const countPoke = (): boolean => {
    const n = (app.scratch.pokes = (app.scratch.pokes || 0) + 1);
    if (n !== 20 || data.book?.got.H06) return false;
    notePoke(data);
    const got = syncBook(data, SHOP, day);
    void app.save('core');
    showUnlocks(app, got);
    return true;
  };
  /** 교감 체험의 네 단계: 해 볼 동작, 안내 말, 동그라미를 둘 자리(그림 상자 안의 %) */
  const TOUR: { kind: TouchKind; say: string; x: number; y: number; big?: boolean }[] = [
    { kind: 'poke', say: '이번엔 볼을 콕 눌러 볼래?', x: 30, y: 45 },
    { kind: 'tail', say: '꼬리도 톡 건드려 봐!', x: 85, y: 50 },
    { kind: 'pat', say: '머리를 좌우로 쓱쓱 쓸어 줘!', x: 50, y: 26 },
    { kind: 'hug', say: '나를 꾸욱 길게 눌러 줘!', x: 50, y: 62, big: true },
  ];
  /* ----- 교감(기본 · 꿀벌 · 딸기 소풍): 볼 콕 · 꼬옥 안기 · 머리 쓱쓱 · 꼬리 톡. 방에서, 첫 교감 뒤, 깨어 있을 때만 ----- */
  // 어느 옷의 동작을 쓸지: 기본(옷 없음) · 꿀벌 · 딸기 소풍 · 꼬마 탐정. 교감 그림이 없는 옷은 예전 쓰다듬기 그대로다.
  const touchSet = (): TouchSet | undefined => { const o = wornOutfit(data.shop); return !o ? 'base' : o === 'bee' || o === 'strawberry' || o === 'detective' ? o : undefined; };
  const touchArt = (set: TouchSet, k: TouchKind) => CAST_ART[`touch.${set}.${k}`];
  const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 목욕 · 먹는 중 · 다른 동작 · 볼주머니 · 선물 미리보기 · 잠이 먼저다. 꼬질꼬질할 때는 예전처럼 꼬질한 채 웃는 그림을 쓴다(교감 그림은 깨끗한 모습뿐이다).
  const touchReady = () => { const set = touchSet(); return room && !!care.met && !!set && !!touchArt(set, 'pat') && !cs.asleep && !cs.dirt && !cst.bath && !cst.snack && !cst.anim && !previewing && !pantry.pouch; };
  const stageWho = () => document.querySelector('.study .stage .mascot') as HTMLElement | null;
  /** 동작을 시작한다. 쓰다듬기(톡 · 쓱쓱)만 기존 쓰다듬기 효과를 한 번 반영하고, 나머지는 점수가 없다. */
  const startTouch = (kind: TouchKind, extra: Partial<TouchState> = {}) => {
    if (cst.touch || cst.busy) return;
    cst.touch = { set: touchSet()!, kind, at: Date.now(), still: reducedMotion() || undefined, ...extra };
    if (cst.touch.still) delete cst.touch.follow;
    delete cst.say;
    countPoke();
    const who = stageWho();
    if (who) playTouch(who);
    // 쓰다듬기 효과(점수 · 저장 · 다시 그리기). 손을 따라가는 쓱쓱은 손을 뗀 뒤에 반영한다:
    // 누르고 있는 동안 화면을 다시 그리면, 터치 기기에서는 손을 뗀 신호가 사라진 옛 그림으로 가서 동작이 끝나지 않는다.
    if (kind === 'pat' && !cst.touch.follow) void doCare('pat');
  };
  /** 지금 동작을 잉수 그림 위에 겹쳐 재생한다(시간으로 칸을 구하므로, 화면이 다시 그려져도 이어진다). */
  const playTouch = (who: HTMLElement) => {
    const st = cst.touch;
    if (!st) return;
    who.querySelector('.touch-sprite')?.remove();
    who.querySelector('.touch-say')?.remove();
    document.querySelector('.study .care-say')?.remove();
    const img = h('i.touch-sprite', { 'aria-hidden': 'true', 'data-kind': st.kind, 'data-set': st.set, style: `background-image:url(${touchArt(st.set, st.kind)})` });
    const bubble = h('div.touch-say', { role: 'status', hidden: true });
    who.append(img, bubble);
    who.classList.add('touching');
    const end = () => {
      if (cst.touch === st) delete cst.touch;
      img.remove();
      bubble.remove();
      who.classList.remove('touching');
      // 교감 체험 중이면: 지금 단계의 동작을 해냈을 때 다음 단계로 넘어간다(다른 동작을 해도 되지만 단계는 그대로다).
      const step = data.settings.meetTour;
      if (step !== undefined && step < TOUR.length && TOUR[step].kind === st.kind) {
        data.settings.meetTour = step + 1;
        void app.store.commit('settings');
        if (step + 1 >= TOUR.length) say('이제 언제든 같이 놀자!', 3000);
        rerender();
      }
    };
    let waits = 0;
    const tick = () => {
      if (cst.touch !== st) return;
      // 화면에 붙기 전(다시 그리는 중)이면 조금 기다린다. 끝내 붙지 않으면(다시 그려져 버려졌으면) 새 그림이 이어받는다.
      if (!img.isConnected) return void (++waits < 40 && requestAnimationFrame(tick));
      const now = Date.now();
      // 안전장치: 손을 뗀 신호를 못 받은 채 멈춰 있지 않게 한다(쓱쓱은 4초 동안 움직임이 없으면, 안기는 15초가 지나면 놓은 것으로 본다).
      if (st.follow?.down && now - (st.follow.moveAt || st.at) > 4000) {
        st.follow.down = false;
        delete cst.press;
        void doCare('pat');
      }
      if (st.held && now - st.at > 15000) {
        st.held = false;
        st.releasedAt = now;
        delete cst.press;
      }
      followStep(st, now);
      const f = touchFrame(st, now);
      if (f.done) return end();
      const d = touchDraw(st.set, st.kind, f.frame);
      img.dataset.frame = String(f.frame);
      img.style.backgroundPosition = `${(f.frame / 8) * 100}% 0`;
      img.style.transform = d.scale === 1 && !d.dx && !d.dy ? 'none' : `translate(${(d.dx / 416) * 100}%,${(d.dy / 416) * 100}%) scale(${d.scale})`;
      if (f.line && st.said !== f.line) st.said = f.line;
      bubble.hidden = !st.said;
      if (st.said && bubble.textContent !== st.said) bubble.textContent = st.said;
      requestAnimationFrame(tick);
    };
    tick();
  };
  /** 손짓: 톡(자리에 따라 볼 · 꼬리 · 쓰다듬기), 머리에서 옆으로 쓸기(쓱쓱), 0.6초 길게(안기). 세로로 밀면 스크롤이므로 아무것도 하지 않는다. */
  const touchHands = (who: HTMLElement) => {
    who.dataset.touch = 'on';
    who.style.touchAction = 'pan-y';
    who.addEventListener('contextmenu', (e) => e.preventDefault());
    who.addEventListener('pointerdown', (e: PointerEvent) => {
      if (cst.press && Date.now() - (cst.press.at || 0) > 8000) delete cst.press;
      if (cst.touch || cst.busy || cst.press || (e.pointerType === 'mouse' && e.button !== 0) || (e.target as HTMLElement).closest('.gift, .friend')) return;
      const r = who.getBoundingClientRect();
      const press: { x0: number; y0: number; rx: number; ry: number; at: number; timer?: ReturnType<typeof setTimeout>; drag?: boolean } = { at: Date.now(), x0: e.clientX, y0: e.clientY, rx: (e.clientX - r.left) / r.width, ry: (e.clientY - r.top) / r.height };
      cst.press = press;
      const id = e.pointerId;
      try {
        (e.target as Element).releasePointerCapture?.(id);
        who.releasePointerCapture?.(id);
      } catch {
        /* 붙잡혀 있지 않았다 */
      }
      const stop = () => {
        clearTimeout(press.timer);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (cst.press === press) delete cst.press;
      };
      press.timer = setTimeout(() => {
        if (cst.press !== press || press.drag || !touchReady()) return;
        startTouch('hug', { held: true });
      }, HUG_PRESS_MS);
      const move = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        const dx = Math.abs(ev.clientX - press.x0);
        const dy = Math.abs(ev.clientY - press.y0);
        if (!press.drag && !cst.touch && dy > 16 && dy > dx) return stop(); // 세로 스크롤
        if (dx > 10 && !cst.touch) clearTimeout(press.timer);
        if (press.drag) {
          const box = stageWho()?.getBoundingClientRect();
          if (box && cst.touch?.follow) {
            cst.touch.follow.target = followTarget((ev.clientX - box.left) / box.width);
            cst.touch.follow.moveAt = Date.now();
          }
          return;
        }
        if (cst.touch || dx < 20 || !canFollow(press.rx, press.ry) || !touchReady()) return;
        press.drag = true;
        const box = who.getBoundingClientRect();
        startTouch('pat', { follow: { pos: 0, target: followTarget((ev.clientX - box.left) / box.width), stepAt: Date.now() + 115, down: true } });
        if ((cst.touch as TouchState | undefined)?.still) stop();
      };
      const up = (ev: PointerEvent) => {
        if (ev.pointerId !== id) return;
        const moved = Math.hypot(ev.clientX - press.x0, ev.clientY - press.y0);
        const t = cst.touch;
        stop();
        if (t?.kind === 'hug' && t.held) return void ((t.held = false), (t.releasedAt = Date.now()));
        if (t?.follow) {
          t.follow.down = false;
          return void doCare('pat');
        }
        if (t || ev.type !== 'pointerup' || moved > 19 || !touchReady()) return;
        startTouch(zoneOf(press.rx, press.ry));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  };
  /** 첫인사를 무대 위에 겹쳐 재생한다(시간으로 자리와 칸을 구한다). 동작 줄이기에서는 마지막 자세와 인사말을 바로 보여 준다. */
  const playHello = (stage: HTMLElement | null, who: HTMLElement, hs: { at: number; beat: number; done?: boolean }) => {
    if (!stage) return;
    const still = reducedMotion();
    const img = h('i.hello-sprite', { id: 'hello-sprite', 'aria-hidden': 'true', style: `background-image:url(${CAST_ART.hello})` });
    const say = h('b.hello-say', { id: 'hello-say', role: 'status' }, HELLO_LINE);
    stage.append(img, say);
    who.classList.add('greeting');
    let waits = 0;
    const tick = () => {
      if (hs.done) return;
      if (!img.isConnected) return void (++waits < 40 && requestAnimationFrame(tick));
      const now = Date.now();
      hs.beat = now;
      // 인사하는 동안에는 삽화 위의 친밀도 표시를 잠깐 숨긴다(말풍선과 겹치지 않게).
      stage.closest('.study-wrap')?.classList.add('greeting');
      const t = now - hs.at;
      const p = helloPose(still ? HELLO_END + 200 : t);
      img.dataset.frame = String(p.frame);
      img.style.left = p.left + '%';
      img.style.top = p.top + '%';
      img.style.backgroundPosition = `${p.frame * 12.5}% 0`;
      say.style.opacity = p.say ? '1' : '0';
      if (t > HELLO_END + HELLO_HOLD) {
        hs.done = true;
        img.remove();
        say.remove();
        who.classList.remove('greeting');
        stage.closest('.study-wrap')?.classList.remove('greeting');
        // (L32) 첫인사가 끝나면 첫 학습 안내(말풍선)가 이어진다.
        setTimeout(() => onHome() && rerender(), 40);
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  };
  const pat = () => {
    // 교감이 켜져 있으면 지금 옷의 쓰다듬기 동작을 쓴다(옷을 입고 있어도 기본 옷 그림으로 돌아가지 않는다).
    if (touchReady()) return startTouch('pat');
    if (!cst.busy) countPoke();
    // 첫 쓰다듬기(첫 만남): 하트 하나가 떠오른다(점수와는 별개의 연출이다. 실제 점수는 기존 규칙대로다).
    const first = !care.met && !cst.busy;
    if (first) {
      app.scratch.meetHeart = Date.now();
      // 이어서 네 가지 교감을 하나씩 해 보게 안내한다(볼 콕 → 꼬리 톡 → 머리 쓱쓱 → 꼬옥 안기).
      data.settings.meetTour = 0;
      void app.store.commit('settings');
    }
    // 깨끗하면 쓰다듬기 모션(컷별 시간 합계 약 1.9초), 더러우면 꼬질한 채 웃는 그림
    // (1.91.0) 꼬질할 때: 대기 중이면 웃음을 한 번만 보이고 대기로 돌아온다. 웃는 도중이나 시무룩일 때 다시 눌러도 동작은 겹치지 않는다(돌봄은 기존 규칙대로 센다).
    if (cst.dust) {
      if (!cst.busy) cst.dust.run = dustPat(cst.dust.run, Date.now());
      return doCare('pat', undefined, first ? '헤헤… 기분 좋아!' : cs.tired >= 2 ? '헤헤… 기다렸어.' : '헤헤, 좋아.');
    }
    return doCare('pat', cs.dirt ? 'grin' : 'pat', first ? '헤헤… 기분 좋아!' : cs.tired >= 2 ? '헤헤… 기다렸어.' : '헤헤, 좋아.', cs.dirt ? GRIN_PAT_MS : 1950);
  };
  // 놀아주기: 아직 놀이가 없어서 바로 놀아 준다(성공·실패가 없다).
  const play = () => doCare('play', 'correct', '같이 노니까 신나!', 1700);
  const tuck = () => doCare('sleep', undefined, '잘 자… 쿨쿨');
  const wake = () => doCare('wake', undefined, '으음… 잘 잤다!');
  /* 목욕 3단계: 샴푸 통을 눌러 짜기(두 번) → 샤워볼을 잡고 끌어 문지르기 → 샤워기를 누르고 있는 동안 헹구기. n 은 지금 단계(0 · 1 · 2). */
  const BATH_LINE = '헤헤… 좋은 냄새 나?';
  const finishBath = () => doCare('bathe', 'towel', BATH_LINE, 1900);
  /** 지금 단계를 마치고 다음 단계로(단추 한 번이 한 단계). 세 번째 단계를 마치면 목욕 끝. 그 전에 그만두면 아무것도 남지 않는다. */
  const scrub = () => {
    if (!cst.bath || cst.busy) return;
    cst.bath.n++;
    cst.bath.taps = 0;
    cst.bath.prog = 0;
    if (cst.bath.n >= 3) return void finishBath();
    rerender();
  };
  /** 샴푸 짜는 동작의 길이 · 샤워볼을 끄는 거리(960 기준) · 샤워기를 누르고 있어야 하는 시간 */
  const SQUEEZE_MS = 520;
  const RUB_UNITS = 880;
  const RINSE_MS = 1800;
  const bathLayer = () => document.querySelector('#bath-tools') as HTMLElement | null;
  const soapOf = () => (!cst.bath ? 0 : cst.bath.n === 0 ? Math.min(1, (cst.bath.taps || 0) * 0.45) : cst.bath.n === 1 ? 0.45 + 0.55 * (cst.bath.prog || 0) : 1 - (cst.bath.prog || 0));
  const paintBath = () => bathLayer()?.style.setProperty('--soap', String(soapOf()));
  /** 샴푸 통을 한 번 누른다: 통이 눌리며 거품 한 덩이가 머리로 떨어진다. 두 번 짜면 다음 단계로 간다. */
  const squeeze = () => {
    const b = cst.bath;
    if (!b || cst.busy || b.n !== 0 || b.squeezing) return;
    b.squeezing = true;
    b.taps = (b.taps || 0) + 1;
    const layer = bathLayer();
    const tool = layer?.querySelector('.bath-tool') as HTMLElement | null;
    if (layer && tool) {
      tool.classList.remove('squeeze');
      void tool.offsetWidth; // 같은 동작을 다시 재생한다
      tool.classList.add('squeeze');
      const blob = h('i.bath-squirt', { style: `background-image:url(${BATH_ART.foam || ''})` });
      layer.appendChild(blob);
      setTimeout(() => blob.remove(), SQUEEZE_MS + 80);
    }
    // 거품이 머리에 닿을 즈음 거품이 올라온다
    setTimeout(paintBath, SQUEEZE_MS * 0.6);
    setTimeout(() => {
      if (cst.bath !== b) return;
      b.squeezing = false;
      if ((b.taps || 0) >= 2) scrub();
      else rerender();
    }, SQUEEZE_MS);
  };
  /**
   * 목욕 손짓: 욕조와 도구 어디를 잡아도 같다.
   * - 샴푸: 누르면 짠다.
   * - 샤워볼: 잡으면 손가락을 따라오고, 끈 만큼 채워진다.
   * - 샤워기: 누르고 있는 동안만 물이 나오고(움직여도 된다), 손을 떼면 멈춘다. 누르고 있던 시간만큼 채워진다.
   */
  const bathHands = (el: HTMLElement) => {
    const sw = (app.scratch.swipe ??= { x: null as number | null, y: 0 });
    let spray = 0;
    let last = 0;
    /** 손가락에서 도구 가운데까지의 거리(도구 층의 %). 잡는 순간에 정한다 */
    const grab = { x: 0, y: 0 };
    const stopSpray = () => {
      if (spray) cancelAnimationFrame(spray);
      spray = 0;
      bathLayer()?.classList.remove('spraying');
    };
    const follow = (e: PointerEvent) => {
      const layer = bathLayer();
      const tool = layer?.querySelector('.bath-tool') as HTMLElement | null;
      if (!layer || !tool || !cst.bath) return;
      const b = layer.getBoundingClientRect();
      tool.classList.add('held');
      // 도구가 손가락을 따라온다(잉수 둘레를 벗어나지 않게). 잡은 자리를 지킨다: 도구를 직접 잡으면 그 자리 그대로 따라오고,
      // 욕조를 누르면 손가락 밑으로 온다(샤워기는 손가락보다 조금 위: 물이 손가락 쪽으로 떨어진다).
      tool.style.left = `${Math.max(6, Math.min(94, ((e.clientX - b.left) / b.width) * 100 + grab.x))}%`;
      tool.style.top = `${Math.max(4, Math.min(cst.bath.n === 1 ? 84 : 40, ((e.clientY - b.top) / b.height) * 100 + grab.y))}%`;
    };
    el.addEventListener('pointerdown', (e) => {
      // 글자 선택이나 끌어다 놓기가 시작되면 브라우저가 손짓을 끊어 버린다(특히 마우스에서).
      e.preventDefault();
      e.stopPropagation();
      getSelection()?.removeAllRanges();
      if (!cst.bath || cst.busy) return;
      if (cst.bath.n === 0) return squeeze();
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* 잡지 못해도 그 위에서의 움직임은 받는다 */
      }
      sw.x = e.clientX;
      sw.y = e.clientY;
      {
        const layer = bathLayer();
        const tool = layer?.querySelector('.bath-tool') as HTMLElement | null;
        const onTool = !!tool && tool.contains(e.target as Node);
        if (layer && tool && onTool) {
          const lb = layer.getBoundingClientRect();
          const tb = tool.getBoundingClientRect();
          grab.x = ((tb.left + tb.width / 2 - e.clientX) / lb.width) * 100;
          grab.y = ((tb.top + tb.height / 2 - e.clientY) / lb.height) * 100;
        } else {
          grab.x = 0;
          grab.y = cst.bath.n === 2 ? -26 : 0;
        }
      }
      follow(e);
      if (cst.bath.n === 2) {
        bathLayer()?.classList.add('spraying');
        last = performance.now();
        const run = (now: number) => {
          const b = cst.bath;
          if (!b || b.n !== 2 || sw.x === null) return stopSpray();
          b.prog = Math.min(1, (b.prog || 0) + (now - last) / RINSE_MS);
          last = now;
          paintBath();
          if (b.prog >= 1) {
            sw.x = null;
            stopSpray();
            return scrub();
          }
          spray = requestAnimationFrame(run);
        };
        spray = requestAnimationFrame(run);
      }
    });
    el.addEventListener('pointermove', (e) => {
      if (sw.x === null || !cst.bath || cst.busy || cst.bath.n === 0) return;
      follow(e);
      if (cst.bath.n === 1) {
        const k = 960 / Math.max(1, (document.querySelector('.study .stage') as HTMLElement).getBoundingClientRect().width);
        const d = Math.hypot(e.clientX - sw.x, e.clientY - sw.y) * k;
        cst.bath.prog = Math.min(1, (cst.bath.prog || 0) + d / RUB_UNITS);
        paintBath();
        if (cst.bath.prog >= 1) {
          sw.x = null;
          return scrub();
        }
      }
      sw.x = e.clientX;
      sw.y = e.clientY;
    });
    el.addEventListener('dragstart', (e) => e.preventDefault());
    const end = () => {
      sw.x = null;
      stopSpray();
      bathLayer()?.querySelector('.bath-tool')?.classList.remove('held');
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  };
  const meters = metersOf(care, nowMs());
  const bond = bondLevel(care.bond?.pts || 0, data.settings.nickname);
  /* ----- 작은 저장고: 먹이를 고르고, 배부르면 볼에 넣어 둔다 ----- */
  const pantry = pantryOf(care);
  const foodPic = (id: FoodId) => (id === 'acorn' ? SHOP?.ui?.acorn : PANTRY_ART[id]);
  /** 먹이마다의 동작: 도토리는 기존 먹기 그림, 호두는 낑낑(도와주기 가능), 나머지는 겹쳐 그린다 */
  /** 볼에 넣기 · 꺼내 먹기 · 돌려놓기를 시작하기 전: 잉수 얼굴이 스크롤에 가려져 있을 때만 방 그림을 먼저 보이게 한다(보이면 스크롤은 그대로 둔다) */
  const showStage = () => {
    const m = document.querySelector('main');
    const who = document.querySelector('.study .mascot');
    if (!m || !who) return;
    const top = m.getBoundingClientRect().top;
    const r = who.getBoundingClientRect();
    if (r.top + r.height * 0.35 >= top) return;
    (m as HTMLElement).style.scrollBehavior = 'auto';
    m.scrollTop = 0;
    app.scratch.toTop = true;
  };
  const eatWith = (id: FoodId, run: () => boolean, pre: SnackStep[] = []) => {
    const f = foodOf(id)!;
    // 도토리는 기존 먹기 그림을 쓴다. 볼에서 꺼낼 때는 꺼내는 동작만 겹쳐 보여 준다.
    if (id === 'acorn') return pre.length ? doCare('feed', undefined, f.line, 0, { run, steps: pre }) : cs.dirt ? doCare('feed', undefined, f.line, 0, { run, steps: dustSteps(acornSteps()) }) : doCare('feed', 'eat', f.line, 1700, { run });
    if (id === 'walnut') return doCare('feed', undefined, '으으으… 딱딱해!', 0, { run, steps: [...pre, ...dusted([...strainSteps(), ...crackSteps()])], help: true });
    return doCare('feed', undefined, pre.length ? '여기 숨겨 뒀지! ' + f.line : f.line, 0, { run, steps: [...pre, ...dusted(eatSteps(id))] });
  };
  const feedNow = (id: FoodId) => eatWith(id, () => feedFood(data, id, nowMs(), day));
  /* 딸기 한 알, 두 입: 친구와 나눠 먹는다. 간식 하나와 회복은 혼자 먹을 때와 똑같이 한 번만 처리하고, 연출만 다르다. */
  const palIndex = DUET_FRIENDS.indexOf(data.shop.equipped.friend);
  /** 같이 먹기를 권할 수 있는지: 친구가 있고, 고슴도치가 건넨 도토리가 놓여 있지 않을 때(받고 나면 다시 나온다) */
  // (도토리는 고슴도치가 곁에 있을 때만 방석 옆에 보인다. 친구를 바꿔 그림이 숨어 있는 동안에는 막지 않는다)
  const canShare = (id: FoodId) => id === 'strawberry' && palIndex >= 0 && !(care.pendingGift && hedge) && !cs.asleep;
  const shareNow = async () => {
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = still ? DUET_STILL_MS : DUET_MS;
    const lines = duetLines(palIndex);
    await doCare('feed', undefined, lines[0][1], 0, { run: () => feedFood(data, 'strawberry', nowMs(), day), steps: [{ ms, layers: [] }], duet: palIndex, dusty: !!cs.dirt });
    const mine = cst.snack;
    if (!mine || mine.duet === undefined || still) return;
    // 대사는 장면에 맞춰 바꾼다. 도중에 다른 돌봄을 하거나 화면을 떠나면 그만둔다.
    for (const [at, text] of lines.slice(1)) setTimeout(() => cst.snack === mine && app.scratch.care === cst && say(text, at > 6 ? 2400 : 1500), at * 1000);
  };
  const stashNow = async (id: FoodId) => {
    if (cst.busy) return;
    cst.busy = true;
    const before = JSON.stringify(data.care);
    showStage();
    const ok = stash(data, id, nowMs()) && (await app.save('core'));
    cst.busy = false;
    if (!ok) {
      data.care = JSON.parse(before);
      return rerender();
    }
    // 꼬질할 때는 옷을 입고 있어도 기본 볼 그림 위에 얼룩을 얹는다(옷 시트에는 얼룩이 맞지 않는다).
    const steps = cs.dirt ? dustSteps(pouchSteps()) : pouchSteps(wornOutfit(data.shop));
    cst.snack = { steps, at: Date.now(), until: Date.now() + stepsMs(steps) };
    delete cst.anim;
    later(stepsMs(steps) + 60);
    say('이따 먹을 거야! 내 거야!', 3200);
    rerender();
  };
  const pouchEat = () => {
    const id = pantry.pouch;
    if (!id) return;
    showStage();
    return eatWith(id, () => eatPouch(data, nowMs(), day) === id, cs.dirt ? dustSteps(takeOutSteps()) : takeOutSteps(wornOutfit(data.shop)));
  };
  const pouchBack = async () => {
    const id = returnPouch(data, nowMs());
    if (!id) return;
    showStage();
    await app.save('core');
    // 볼에서 꺼내는 모습을 한 번 보여 준다(수량은 이미 돌려놓았다).
    const steps = cs.dirt ? dustSteps(takeOutSteps()) : takeOutSteps(wornOutfit(data.shop));
    cst.snack = { steps, at: Date.now(), until: Date.now() + stepsMs(steps) };
    later(stepsMs(steps) + 60);
    say('다시 넣어 둘게!', 2400);
    app.toast(foodOf(id)!.free ? '볼에서 꺼냈어요.' : `${josa(foodOf(id)!.name, '을', '를')} 저장고에 돌려놓았어요.`);
    rerender();
  };
  /** 도와주기: 낑낑대는 동안 누르면 바로 쩍. 수량과 회복은 먹이를 줄 때 이미 한 번 반영했으므로 여기서는 그림만 바꾼다 */
  const helpCrack = () => {
    if (!cst.snack?.help) return;
    // 꼬질한 채 먹기 시작했으면 쪼갠 뒤에도 얼룩을 그대로 얹는다.
    const wasDusty = cst.snack.steps.some((x) => x.layers.some((l) => l[0] === 'walnutMask'));
    const steps = wasDusty ? dustSteps(crackSteps()) : crackSteps();
    cst.snack = { steps, at: Date.now(), until: Date.now() + stepsMs(steps) };
    later(stepsMs(steps) + 60);
    say('쩍! 고마워!', 2600);
    rerender();
  };
  const pickFood = (id: FoodId, close: () => void) => {
    const f = foodOf(id)!;
    if (countOf(pantry, id) < 1) return app.toast(`${josa(f.name, '은', '는')} 아직 없어요. ${f.how || ''}`.trim());
    const plan = planFeed(data, id, nowMs());
    close();
    // 친구가 있을 때의 딸기: 친구랑 같이 먹을지 혼자 먹을지 고른다. 취소하면 아무것도 쓰지 않는다.
    const askShare = () =>
      void app.sheet((c2) => [
        h('h3', { id: 'share-ask' }, '딸기를 어떻게 먹을까요?'),
        h('p.muted', '같이 먹어도 딸기는 한 알만 쓰고, 채워지는 만큼도 같아요.'),
        h('div.stack', btn('친구랑 같이 먹기', () => (c2(), void shareNow()), 'block pri', { id: 'share-yes' }), btn('혼자 먹기', () => (c2(), void feedNow(id)), 'block', { id: 'share-solo' }), btn('취소', c2, 'block ghost', { id: 'share-cancel' })),
      ]);
    if (plan === 'eat' && canShare(id)) return askShare();
    if (plan === 'eat') return void feedNow(id);
    // 배부를 때: 유한 간식을 바로 쓰지 않고 묻는다. 가득 찼으면 볼에 넣는 것만 권한다.
    app.sheet((c2) => [
      h('h3', plan === 'stash-only' ? '배가 가득 찼어요' : '지금은 배가 불러요'),
      h('p.muted', pantry.pouch ? `볼에 이미 ${josa(foodOf(pantry.pouch)!.name, '이', '가')} 들어 있어요. 꺼내 먹거나 돌려놓은 뒤에 넣을 수 있어요.` : `${josa(f.name, '을', '를')} 볼에 넣어 두면 배고플 때 꺼내 먹어요. 넣어 둔 간식은 상하지 않아요.`),
      h(
        'div.stack',
        { id: 'pouch-ask' },
        // 배가 좀 부른 때(80~99)에도 '지금 먹기'를 고르면 친구랑 같이 먹을지 물어본다. 가득 찼으면(100) 보관만 된다.
        plan === 'ask' ? btn('지금 먹기', () => (c2(), canShare(id) ? askShare() : void feedNow(id)), 'block', { id: 'pa-eat' }) : null,
        pantry.pouch ? null : btn('볼에 쏙', () => (c2(), void stashNow(id)), 'block pri', { id: 'pa-stash' }),
        btn('취소', c2, 'block ghost', { id: 'pa-cancel' }),
      ),
    ]);
  };
  const openPantry = () => {
    const fresh = (app.scratch.newSnacks as string[] | undefined) || [];
    delete app.scratch.newSnacks;
    const walk = walkState(pantry);
    app.sheet((close) => [
      h('div', { id: 'pantry' }, h('h3', '작은 저장고'), h('p.muted', '무엇을 줄까요? 도토리 · 해바라기씨 · 땅콩은 언제나 줄 수 있어요.'), fresh.length ? h('div.banner', { id: 'pantry-new' }, fresh.join(' ')) : null, h('p.tiny', { id: 'pantry-walk' }, `산책 도장 ${walk.stamps}/3 · 다음은 ${foodOf(walk.next)!.name}`)),
      pantry.pouch
        ? h('div.pouch-row', { id: 'pantry-pouch' }, h('img', { src: foodPic(pantry.pouch) || '', alt: '' }), h('span.grow', `볼에 보관 중 · ${foodOf(pantry.pouch)!.name}`), btn('꺼내 먹기', () => (close(), void pouchEat()), 'sm pri', { id: 'pouch-eat' }), btn('돌려놓기', () => (close(), void pouchBack()), 'sm', { id: 'pouch-back' }))
        : null,
      h(
        'div.pantry-grid',
        FOODS.map((f) => {
          const n = countOf(pantry, f.id);
          return h('button.food' + (n < 1 ? '.none' : ''), { type: 'button', 'data-food': f.id, 'data-count': f.free ? 'free' : String(n), onclick: () => pickFood(f.id, close) }, h('img', { src: foodPic(f.id) || '', alt: '' }), h('b', f.name), h('span', `포만감 +${f.full}`), h('em', f.free ? '무료' : n > 0 ? `${n}개` : f.how || '0개'),
            // 지금 친구랑 같이 먹을 수 있는 딸기에만 알려 준다(가득 찼으면 보관만 되므로 붙이지 않는다).
            n > 0 && canShare(f.id) && planFeed(data, f.id, nowMs()) !== 'stash-only' ? h('i.food-share', { id: 'food-share' }, '친구랑 같이 먹기') : null,
          );
        }),
      ),
      btn('닫기', close, 'block ghost', { style: 'margin-top:12px' }),
    ]);
  };
  /* ----- 선물과 추억(2단계): 손편지 → 다음 방문의 첫 답례 → 우리의 추억 ----- */
  const gifts = giftsOf(care);
  const ready = replyReady(care, nowMs(), day);
  // 가끔 오는 선물의 후보: 48시간 넘게 비웠다가 돌아온 날(도토리 주머니), 목표를 채운 날(들꽃). 선물로 정하는 것은 아래에서 한다.
  if (CONFIG.features.ingsuGifts && !previewing) {
    if (awayMs >= AWAY_MS) noteCandidate(data, 'back', day, nowMs());
    if (goalMet) noteCandidate(data, 'daisy', day, nowMs());
  }
  // 잉수가 먼저 준비하는 선물(친밀도 편지, 계절 선물): 들를 때 챙겨 둔다. 여러 번 그려도 같은 선물을 두 번 만들지 않는다.
  if (CONFIG.features.ingsuGifts && !previewing && prepareOffers(data, nowMs(), day, bondLevel(care.bond?.pts || 0).level, data.settings.nickname, basketsOf(care.pantry))) void app.save('core');
  // 한 번에 하나만 보여 준다: 첫 답례 → 기념 편지 → 일반 선물.
  const offer = ready ? undefined : nextOffer(gifts);
  const waiting = ready || !!offer;
  const giftPic = (item: string) => PANTRY_ART[item] || GIFT_ART[item] || '';
  const dayText = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
  /** 방의 '우리의 추억' 숫자: 주고받은 추억 수에 소장한 기념사진 수를 한 번 더한다 */
  const memCount = gifts.memories.length + ownedPhotos(data.detective).length;
  const openMemories = (tab: MemoryTab = 'all') => {
    const list = memoriesOf(gifts, tab);
    // 탐정단 기념사진: '전체'에만 날짜순으로 한 번씩 넣는다(받은 선물 · 준 선물 · 편지에는 넣지 않는다. 선물 기록에 복제하지 않는다).
    const photos = tab === 'all' ? ownedPhotos(data.detective) : [];
    const rows: { day: string; el: HTMLElement }[] = [
      ...list.map((m) => ({ day: m.day, el: h('div.mem', { 'data-id': m.id }, h('img', { src: giftPic(m.item), alt: '' }), h('div.grow', h('div.tiny', `${dayText(m.day)} · ${m.from === 'me' ? '내가 잉수에게' : '잉수가 나에게'}`), h('b', m.title), h('p', m.text))) })),
      ...photos.map((st) => ({ day: st.got!, el: h('button.mem.mem-photo', { type: 'button', 'data-id': st.photo.id, onclick: () => openPhoto(app, st) }, h('img', { src: photoArt(st.photo.id), alt: '' }), h('div.grow', h('div.tiny', `${dayText(st.got!)} · 잉수 탐정단`), h('b', `시즌 ${st.photo.season} 기념사진 · ${st.photo.title}`), h('p', st.photo.detective))) })),
    ].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
    app.sheet((close) => [
      h('div', { id: 'memories' }, h('h3', '우리의 추억'), h('p.muted', '주고받은 선물과 편지가 그때의 말 그대로 남아 있어요.')),
      // 잉수 탐정단의 기념사진: 선물과 편지가 없어도 보인다.
      albumRow(app, () => (close(), openAlbum(app, () => openMemories(tab)))),
      h('div.seg', (['all', 'got', 'gave', 'letter'] as const).map((t) => h('button' + (t === tab ? '.on' : ''), { type: 'button', 'data-tab': t, onclick: () => (close(), openMemories(t)) }, { all: '전체', got: '받은 선물', gave: '준 선물', letter: '편지' }[t]))),
      rows.length
        ? h('div.mem-list', rows.map((r) => r.el))
        : h('div.empty', h('p', gifts.memories.length ? '여기에는 아직 없어요.' : '아직 주고받은 것이 없어요.'), canWrite(gifts) ? btn('잉수에게 첫 편지 쓰기', () => (close(), openLetter()), 'pri', { id: 'mem-write' }) : null),
      btn('닫기', close, 'block ghost', { style: 'margin-top:12px' }),
    ]);
  };
  const openLetter = () => {
    if (!canWrite(gifts, day))
      return app.sheet((close) => [h('h3', '손편지'), h('p.muted', { id: 'give-done' }, ready ? '잉수가 답례를 준비했어요. 먼저 받아 볼까요?' : gifts.memories.some((m) => m.id === 'first-reply') ? '오늘은 이미 편지를 보냈어요. 내일 또 쓸 수 있어요.' : '편지를 받은 잉수가 답장을 준비하고 있어요. 다음에 들르면 만나요.'), btn('닫기', close, 'block')]);
    let pick = 0;
    app.sheet((close) => {
      const rows = LETTERS.map((t, i) => h('button.item' + (i === 0 ? '.on' : ''), { type: 'button', 'data-letter': String(i), 'aria-pressed': i === 0 ? 'true' : 'false', onclick: () => ((pick = i), rows.forEach((r, j) => (r.classList.toggle('on', j === i), r.setAttribute('aria-pressed', j === i ? 'true' : 'false')))) }, h('div.grow', h('div.t', t))));
      return [
        h('div', { id: 'give' }, h('h3', '손편지 쓰기'), h('p.muted', '잉수에게 전할 한마디를 골라 주세요. 손편지는 무료이고 하루에 한 통 보낼 수 있어요.')),
        h('div.list.letters', rows),
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn('취소', close, 'grow'),
          btn(
            '편지 보내기',
            async () => {
              const before = JSON.stringify(data.care);
              const firstLetter = !gifts.memories.some((m) => m.id === 'first-letter');
              if (!writeLetter(data, pick, nowMs(), day)) return close();
              if (!(await app.save('core'))) {
                data.care = JSON.parse(before);
                return close();
              }
              close();
              // 편지를 받은 잉수가 답장을 쓴다(자는 중이면 그림은 건너뛴다).
              if (!cs.asleep && firstLetter) {
                const steps = writingSteps();
                cst.snack = { steps, at: Date.now(), until: Date.now() + stepsMs(steps) };
                later(stepsMs(steps) + 60);
              }
              // 첫 편지에만 답례가 온다. 그 뒤의 편지는 추억으로 남는다.
              say(firstLetter ? '편지다! 답장 쓸게. 다음에 올 때 기대해!' : '한 글자씩 천천히 읽어 볼게.', 3600);
              rerender();
            },
            'pri grow',
            { id: 'give-send' },
          ),
        ),
      ];
    });
  };
  /* ----- 선물 도착 알림: 그림 → 열어 보기 → 선물 확인 → 고마워. 닫거나 나중에 보면 받지 않은 채로 남는다 ----- */
  const waitingId = ready ? 'first-reply' : offer?.id;
  const openArrive = () => {
    if (!waitingId) return;
    // 이 선물로 알림 창을 띄웠다고 적어 둔다(다음부터는 자동으로 띄우지 않는다. 받은 것은 아니다).
    if (markAnnounced(data, waitingId, nowMs())) void app.save('core');
    const letter = !ready && offer?.kind === 'letter';
    app.sheet((close) => {
      const art = h('div.arrive-art' + (cs.asleep ? '.asleep' : ''), { id: 'arrive-art' });
      // 깨어 있으면 등 뒤에서 꺼내 내미는 잉수, 자는 중이면 잠든 잉수 곁의 상자(깨우지 않는다).
      if (cs.asleep) art.append(mascot('sleep', 0), h('img.arrive-box', { src: REPLY_ART.present || '', alt: '' }));
      else art.append(snackLayer(surpriseSteps(), Date.now()));
      return [
        h('div.center', { id: 'gift-arrive', 'data-gift': waitingId, 'data-asleep': cs.asleep ? '1' : '0' }, h('div.tiny', '잉수가 보낸 마음'), h('h3', letter ? '편지가 도착했어요!' : '선물이 도착했어요!'), art, h('p.muted', cs.asleep ? '잉수가 잠들기 전에 챙겨 뒀어요.' : '잉수가 등 뒤에 뭔가 숨기고 있었어요.')),
        btn(letter ? '편지 읽기' : '열어보기', () => (close(), openReply()), 'pri block', { id: 'arrive-open' }),
        btn('나중에 볼게요', close, 'block ghost', { id: 'arrive-later' }),
      ];
    });
  };
  // 자동으로 띄우기: 오늘 화면이나 잉수의 방에서, 다른 창이 없을 때, 아직 알리지 않은 선물 하나만. 설정에서 끌 수 있다.
  // 받은 직후에는 다음 선물을 이어서 띄우지 않는다(다음에 들를 때 알린다).
  // 하루 학습량이 바뀐 것을 기존 사용자에게 한 번 알리고 고르게 한다(고르기 전에는 예전 새 표현 수를 지킨다).
  if (data.settings.dailyTotal === undefined && CONFIG.features.planAsk && !resume && !cst.bath && !cst.snack) {
    clearTimeout(app.scratch.planTimer);
    app.scratch.planTimer = setTimeout(() => {
      const top = app.stack[app.stack.length - 1]?.name;
      if (top !== 'today' || document.querySelector('.overlay') || data.settings.dailyTotal !== undefined) return;
      const keep = planSetting(data.settings);
      const choose = async (total: number, fresh: number, close: () => void, then?: () => void) => {
        data.settings.dailyTotal = total;
        data.settings.dailyNew = fresh;
        await app.save('settings');
        close();
        then ? then() : void app.render();
      };
      app.sheet((close) => [
        h('h3', { id: 'plan-ask' }, '하루 학습량을 정해요'),
        h('p', '이제 복습과 새 표현을 합쳐 하루에 풀 장수를 정해요. 복습이 많이 밀려 있어도 새 표현 몫은 꼭 나와요. 밀린 카드는 지워지지 않고 날짜도 그대로예요.'),
        btn(`추천 · 하루 ${PLAN.total}장 (새 표현 ${PLAN.fresh} · 복습 ${PLAN.total - PLAN.fresh})`, () => choose(PLAN.total, PLAN.fresh, close), 'block pri', { id: 'plan-ask-rec' }),
        keep.fresh !== PLAN.fresh || keep.total !== PLAN.total ? btn(`지금처럼 새 표현 ${keep.fresh}장 · 하루 ${keep.total}장`, () => choose(keep.total, keep.fresh, close), 'block', { id: 'plan-ask-keep', style: 'margin-top:8px' }) : null,
        btn('직접 정하기', () => choose(keep.total, keep.fresh, close, () => app.go('settings', { menu: 'learn' })), 'block ghost', { id: 'plan-ask-custom', style: 'margin-top:8px' }),
        h('p.tiny', '설정 → 하루 학습량에서 언제든 바꿀 수 있어요.'),
      ]);
    }, 700);
  }
  // 작은 잉수(기본값: 켜짐)의 첫 안내. 리수의 권한 창보다 먼저 무엇을 위한 권한인지 알린다. 한 번만 묻는다.
  if (!room && app.float?.needsAsk && !resume && !cst.bath && !cst.snack) {
    clearTimeout(app.scratch.floatAskTimer);
    app.scratch.floatAskTimer = setTimeout(() => {
      const f = app.float;
      const top = app.stack[app.stack.length - 1]?.name;
      if (!f?.needsAsk || top !== 'today' || document.querySelector('.overlay')) return;
      app.sheet(
        (close) => [
          h('h3', { id: 'float-first' }, '채팅 화면에 작은 잉수를 띄울까요?'),
          h('p', '채팅에 잉수를 띄우려면 리수의 화면 접근 권한이 필요해요. 거절해도 공부할 수 있어요.'),
          h('p.muted', '리수가 묻는 권한은 채팅 본문까지 볼 수 있는 넓은 권한이에요. 잉수는 자리를 잡는 데 필요한 화면 요소와 상태만 확인하고, 대화 내용과 입력은 읽지 않아요.'),
          h('p.tiny', '‘띄우기’를 누르면 이 화면이 잠깐 내려가고 리수의 확인 창이 떠요. 나중에 설정 → 잉수와 친구들에서 켜고 끌 수 있어요.'),
          h(
            'div.row',
            { style: 'margin-top:12px' },
            btn('나중에', async () => (close(), await f.declineDefault(), app.toast('설정 → 잉수와 친구들에서 언제든 켤 수 있어요.', 4200)), 'grow', { id: 'float-first-later' }),
            btn(
              '띄우기',
              async () => {
                close();
                const st = await f.enable();
                if (st !== 'on') app.toast('작은 잉수를 띄우지 못했어요. 설정 → 잉수와 친구들에서 다시 켤 수 있어요.', 4200);
                rerender();
              },
              'grow pri',
              { id: 'float-first-on' },
            ),
          ),
        ],
        { dismissable: false },
      );
    }, 900);
  }
  if (waitingId && CONFIG.features.giftPopup && (data.settings.giftPopup ?? CONFIG.features.giftPopupDefault) && !previewing && shouldAnnounce(gifts, waitingId) && !app.scratch.giftJustTaken && !cst.bath && !cst.snack) {
    clearTimeout(app.scratch.arriveTimer);
    app.scratch.arriveTimer = setTimeout(() => {
      const top = app.stack[app.stack.length - 1]?.name;
      if ((top !== 'today' && top !== 'care') || document.querySelector('.overlay') || !shouldAnnounce(giftsOf(data.care!), waitingId)) return;
      openArrive();
    }, 900);
  }
  /* ----- 산책에서 돌아온 장면: 간식은 채점할 때 이미 저장고에 들어갔다. 여기서는 보여 주고 '담기'로 닫을 뿐이다 ----- */
  const walk = care.pantry?.walkShow;
  const openWalk = () => {
    if (!walk) return;
    const f = foodOf(walk.food)!;
    const base = walk.friend ? SHOP?.items.find((i) => i.id === walk.friend) : undefined;
    const pal = base ? namedFriend(base, data.settings.friendNames) : undefined;
    // 혼자 호두를 가져온 날은 가끔 볼에 숨기고 시치미를 뗀다(연출뿐이고 받는 것은 같다).
    let puff = !pal && !cs.asleep && walk.food === 'walnut' && basketsOf(care.pantry) % 8 === 1;
    const mode = cs.asleep ? 'sleep' : pal ? 'friend' : 'solo';
    app.sheet(
      (close) => {
        const scene = h('div.walk-scene.' + mode, { id: 'walk-scene', 'data-mode': mode, 'data-food': walk.food });
        const title = h('h3');
        const sayEl = h('p.muted');
        const take = btn('', () => void 0, 'pri block', { id: 'walk-take' });
        const draw = () => {
          const foodImg = h('img.walk-food', { src: PANTRY_ART[walk.food] || '', alt: f.name });
          if (mode === 'sleep') scene.replaceChildren(mascot('sleep', 0), h('div.walk-tray', h('img', { src: WALK_ART.basket || '', alt: '' }), foodImg));
          else if (pal) {
            const hedge = pal.id === 'friend.hedge';
            const actor = h('div.walk-actor' + (hedge ? '.sniff' : ''), { style: `background-image:url(${hedge ? WALK_ART.sniff : pal.uri || ''});background-size:${hedge ? 300 : (pal.frames || 9) * 100}% 100%;--n:${hedge ? 3 : pal.frames || 9}` });
            scene.replaceChildren(actor, h('div.walk-tray.offer', h('img', { src: WALK_ART.basket || '', alt: '' }), foodImg));
          } else scene.replaceChildren(h('img.walk-solo', { src: (puff ? WALK_ART.puffy : WALK_ART.solo) || '', alt: '' }), ...(puff ? [] : [h('img.walk-food.solo', { src: PANTRY_ART[walk.food] || '', alt: f.name })]));
          scene.dataset.puff = puff ? '1' : '0';
          title.textContent = mode === 'sleep' ? '머리맡에 작은 선물이 있어요' : pal ? `${pal.name}, 기다렸어?` : puff ? '잉수야, 볼에 뭐 들었어?' : '잉수가 산책을 다녀왔어요';
          sayEl.textContent = mode === 'sleep' ? '잉수가 잠들기 전에 챙겨 뒀어요.' : pal ? '공부 끝났어? 이거 봐!' : puff ? '……안 먹었는데?' : walk.food === 'walnut' && scene.dataset.revealed ? '짜잔! 호두였지롱!' : '이거 봐! 내가 직접 찾았어!';
          take.textContent = puff ? '잉수 볼을 살짝 콕!' : walk.added ? `${f.name} 1개 저장고에 담기` : '확인';
        };
        take.onclick = async () => {
          if (puff) {
            puff = false;
            scene.dataset.revealed = '1';
            return draw();
          }
          if (walkSeen(data, nowMs())) await app.save('core');
          close();
          app.toast(walk.added ? `${f.name} 1개를 담았어요!` : snackLine({ id: walk.food, added: false }, ''));
          rerender();
        };
        draw();
        return [h('div.center', title, sayEl), scene, h('p.tiny.center', { id: 'walk-note' }, walk.added ? '산책 도장 세 개를 모아서 받은 간식이에요. 이미 저장고에 들어 있어요.' : snackLine({ id: walk.food, added: false }, '')), take];
      },
    );
  };
  // 산책 간식이 기다리면 먼저 알린다(오늘 화면과 잉수의 방 모두).
  const walkHint = walk && !previewing ? h('button.care-hint', { type: 'button', id: 'walk-hint', onclick: openWalk }, h('img', { src: WALK_ART.basket || '', alt: '', 'aria-hidden': 'true', draggable: 'false' }), h('span', cs.asleep ? '머리맡에 산책 간식이 있어요' : '산책에서 뭔가 가져왔어요'), h('em', '보기 〉')) : null;
  /* ----- 선물 주기(D6): 손편지는 무료, 나머지는 도토리로 사서 건넨다. 소장품은 잠잘 때 곁에 둘 수 있다 ----- */
  const presentPic = (id: string) => PANTRY_ART[id] || GIFT_ART[id] || '';
  const openKeep = (id: string) => {
    const p = present(id)!;
    app.sheet((close) => [
      h('div.center', { id: 'keep', 'data-gift': id }, h('img.gift-big', { src: BED_ART[id] || presentPic(id), alt: '' }), h('h3', p.name), h('p.muted', '내 소장품 · 추가 비용 없음. 잠잘 때는 한 가지만 골라요.')),
      btn(
        gifts.bed === id ? '잠잘 때 사용 해제' : '잠잘 때 사용',
        async () => {
          const before = JSON.stringify(data.care);
          toggleBed(data, id, nowMs());
          if (!(await app.save('core'))) data.care = JSON.parse(before);
          close();
          app.toast(giftsOf(data.care!).bed === id ? `잠잘 때 ${josa(p.name, '과', '와')} 함께해요.` : '기본 잠자리로 돌아갔어요.');
          rerender();
        },
        'pri block',
        { id: 'keep-bed' },
      ),
      btn('닫기', close, 'block ghost'),
    ]);
  };
  /**
   * 잠자리 꾸미기(L23): 가진 소장품 가운데 잠잘 때 함께할 하나를 고른다(바꾸기 · 해제). 다시 사지 않는다.
   * fresh: 방금 선물한 물건(그 물건을 먼저 권한다). 재우기 메뉴에서 열면 고른 뒤 바로 재울 수도 있다.
   */
  /** 재우고 나면 방 그림이 보이게 맨 위로 올린다(작은 화면에서 잉수가 화면 밖에 남지 않게). 그냥 닫을 때는 보던 자리를 지킨다 */
  const sleepNow = () => {
    app.scratch.toTop = true;
    void tuck();
    setTimeout(() => document.querySelector('main')?.scrollTo({ top: 0 }), 60);
  };
  const openBedtime = (fresh?: string) => {
    const keeps = PRESENTS.filter((p) => p.keep);
    const pick = async (id: string | undefined, close: () => void) => {
      const g = giftsOf(data.care!);
      if ((g.bed || undefined) !== id) {
        const before = JSON.stringify(data.care);
        if (id) {
          if (g.bed !== id) toggleBed(data, id, nowMs());
        } else if (g.bed) toggleBed(data, g.bed, nowMs());
        if (!(await app.save('core'))) data.care = JSON.parse(before);
      }
      delete app.scratch.bedAt;
      close();
      rerender(); // 뒤의 방도 바로 바뀐 잠자리로
      openBedtime();
    };
    app.sheet((close) => {
      const cur = bedOf(giftsOf(data.care!));
      const row = (id: string | undefined, name: string, pic: string, owned: boolean) =>
        h(
          'button.item.bed-row' + (cur === id ? '.on' : ''),
          { type: 'button', role: 'radio', 'aria-checked': String(cur === id), 'data-bed': id || 'none', disabled: owned ? undefined : true, onclick: () => void pick(id, close) },
          pic ? h('img', { src: pic, alt: '' }) : h('span.bed-none', { 'aria-hidden': 'true' }, '☾'),
          h('div.grow', h('div.t', name), h('div.s', !owned ? '미보유' : cur === id ? '사용 중' : '보유 중')),
          cur === id ? h('span.bed-check', { 'aria-hidden': 'true' }, '✓') : null,
        );
      return [
        h('div', { id: 'bedtime' }, h('h3', fresh ? '잠잘 때 함께할까요?' : '잠자리 꾸미기'), h('p.muted', fresh ? `${josa(present(fresh)!.name, '을', '를')} 소장함에 담았어요. 잠잘 때 함께할 하나를 골라요.` : '잠잘 때 함께할 소장품을 하나 골라요. 언제든 바꾸거나 뺄 수 있어요.')),
        h('div.list.bed-list', { role: 'radiogroup', 'aria-label': '잠자리 소장품', style: 'margin-top:10px' }, row(undefined, '기본 잠자리', '', true), ...keeps.map((p) => row(p.id, p.name, presentPic(p.id), ownsPresent(giftsOf(data.care!), p.id)))),
        keeps.some((p) => !ownsPresent(giftsOf(data.care!), p.id)) ? h('p.tiny', { id: 'bed-how', style: 'margin:8px 2px 0' }, '선물 주기에서 소장품을 얻을 수 있어요.') : null,
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn('닫기', close, 'grow', { id: 'bed-close' }),
          // 선물 직후: 지금 쓰는 잠자리는 그대로 두고, 방금 받은 것과 바로 잘 수 있게 한다(고르고 재운다. 자는 중이면 고르기만 한다).
          fresh && cur !== fresh
            ? btn(`${josa(present(fresh)!.name, '과', '와')} 함께 자기`, async () => { toggleBed(data, fresh, nowMs()); await app.save('core'); delete app.scratch.bedAt; close(); if (!cs.asleep && room) sleepNow(); else rerender(); }, 'pri grow', { id: 'bed-with' })
            : !cs.asleep && room
              ? btn('이대로 재우기', () => (close(), sleepNow()), 'pri grow', { id: 'bed-sleep' })
              : null,
        ),
      ];
    });
  };
  const openBuy = (id: string) => {
    const p = present(id)!;
    const have = data.acorns.total;
    if (have < p.cost)
      return app.sheet((close) => [h('div.center', { id: 'buy-short' }, h('img.gift-big', { src: presentPic(id), alt: '' }), h('h3', p.name), h('p.muted', `도토리가 ${p.cost - have}알 더 필요해요. 지금 가진 도토리 ${have}알 · 가격 ${p.cost}알`)), btn('돌아가기', close, 'block')]);
    let busy = false;
    app.sheet((close) => [
      h('div.center', { id: 'buy', 'data-gift': id }, h('img.gift-big', { src: presentPic(id), alt: '' }), h('h3', p.name), h('p.muted', p.detail), h('div.price-line', { id: 'buy-price' }, `도토리 ${have}알 → ${have - p.cost}알`)),
      h(
        'div.row',
        { style: 'margin-top:14px' },
        btn('취소', close, 'grow', { id: 'buy-cancel' }),
        btn(
          `${p.cost}알로 선물하기`,
          async () => {
            if (busy) return; // 연속으로 눌러도 한 번만
            busy = true;
            // 잔액 · 소장 · 추억을 한 번에 바꾸고, 저장에 실패하면 통째로 되돌린다.
            const before = { care: JSON.stringify(data.care), acorns: data.acorns.total };
            const r = buyPresent(data, id, nowMs(), day);
            if (!r.ok) return close();
            if (!(await app.save('core'))) {
              data.care = JSON.parse(before.care);
              data.acorns.total = before.acorns;
              close();
              app.toast('저장하지 못해 선물을 건네지 못했어요. 도토리는 그대로예요. 다시 시도해 주세요.', 4200);
              return rerender();
            }
            close();
            // 저장에 성공한 뒤에만 기뻐하는 모습을 보여 준다(자는 중에는 깨우지 않는다).
            if (!cs.asleep) {
              const steps = hugSteps();
              cst.snack = { steps, at: Date.now(), until: Date.now() + stepsMs(steps) };
              delete cst.anim;
              later(stepsMs(steps) + 60);
              say(p.reply, 3800);
            }
            app.toast(p.keep ? '소장함에 담았어요.' : '추억에 남겼어요.');
            rerender();
            // 소장품을 건넨 직후: 잠잘 때 함께할지 바로 고를 수 있게 한다(고르지 않아도 소장은 그대로다).
            if (p.keep) setTimeout(() => onHome() && openBedtime(id), 900);
          },
          'pri grow',
          { id: 'buy-ok' },
        ),
      ),
    ]);
  };
  const openGive = () => {
    app.sheet((close) => {
      const tile = (id: string, name: string, tag: string, mine: boolean, run: () => void) => h('button.food' + (mine ? '.mine' : ''), { type: 'button', 'data-gift': id, onclick: () => (close(), run()) }, h('img', { src: presentPic(id), alt: '' }), h('b', name), h('em', tag));
      const wrote = !canWrite(gifts, day);
      return [
        h('div', { id: 'give-shop' }, h('h3', '선물 주기'), h('p.muted', { id: 'give-balance' }, `가진 도토리 ${data.acorns.total}알`)),
        h('div.sec', '마음을 전해요'),
        h('div.pantry-grid', tile('letter', '손편지', wrote ? '오늘 보냄' : '무료', wrote, openLetter), ...PRESENTS.filter((p) => !p.keep).map((p) => tile(p.id, p.name, `${p.cost}알`, false, () => openBuy(p.id)))),
        h('div.sec', '오래 간직해요'),
        h('div.pantry-grid', PRESENTS.filter((p) => p.keep).map((p) => (ownsPresent(gifts, p.id) ? tile(p.id, p.name, gifts.bed === p.id ? '잠잘 때 사용' : '소장 중', true, () => openKeep(p.id)) : tile(p.id, p.name, `${p.cost}알`, false, () => openBuy(p.id))))),
        btn('닫기', close, 'block ghost', { style: 'margin-top:12px' }),
      ];
    });
  };
  /** 첫 답례 받기: 상자를 열어 보고 '고마워'를 눌러야 추억에 남는다(그 전에 닫으면 선물은 그대로 기다린다) */
  const openReply = () =>
    app.sheet((close) => [
      h('div.center', { id: 'reply', 'data-gift': ready ? 'first-reply' : offer?.id || '' }, h('div.tiny', offer?.kind === 'letter' ? '너한테 쓴 편지야!' : '짠! 내가 찾았어!'), h('img.gift-big', { src: giftPic(ready ? 'pebble' : offer?.item || ''), alt: ready ? '하트 무늬가 있는 돌멩이' : offer?.title || '' }), h('h3', ready ? '하트 돌멩이' : offer?.title || ''), h('blockquote.reply-text', ready ? firstReplyText(data.settings.nickname) : offer?.text || '')),
      btn(
        '고마워, 잉수야!',
        async () => {
          const before = JSON.stringify(data.care);
          if (!(ready ? acceptReply(data, nowMs(), day, data.settings.nickname) : offer && acceptOffer(data, offer.id, nowMs(), day))) return close();
          if (!(await app.save('core'))) {
            data.care = JSON.parse(before);
            return close();
          }
          close();
          app.scratch.giftJustTaken = true; // 이번에 머무는 동안에는 다음 선물을 이어서 띄우지 않는다
          delete app.scratch.surpriseAt;
          say(ready ? '우리 둘만 아는 하트야!' : '헤헤, 마음에 들어?', 3600);
          rerender();
        },
        'pri block',
        { id: 'reply-thanks' },
      ),
      btn('나중에 받을게요', close, 'block ghost', { id: 'reply-later' }),
    ]);
  // 자는 잉수에게 먹이·씻기·놀이를 하려면 먼저 물어본다. 취소하면 잠과 재고가 그대로다(우체통 002).
  const wakeFirst = (ask: string, run: () => void) => async () => {
    if (cs.asleep && !(await app.confirm('잉수가 자고 있어요', ask, '깨우기'))) return;
    run();
  };
  // 그림 버튼 네 개(먹이 · 씻기 · 놀이 · 잠). 그림은 장식이고 이름은 글자로 읽힌다.
  const pic = (uri: string | undefined) => (uri ? h('img', { src: uri, alt: '', 'aria-hidden': 'true', draggable: 'false' }) : null);
  const actBtn = (id: string, cls: string, label: string, img: string | undefined, run: () => void) => h('button.care-act.' + cls, { type: 'button', id, onclick: run }, pic(img), h('span', label));
  const careBtn: Record<MeterId, HTMLElement> = {
    full: actBtn('care-feed', 'full', '먹이 주기', SHOP?.ui?.acorn, wakeFirst('깨우고 먹이를 줄까요?', openPantry)),
    clean: actBtn('care-bathe', 'clean', '씻겨주기', SHOP?.ui?.careBath, wakeFirst('깨우고 씻겨 줄까요?', () => ((cst.bath = { n: 0 }), delete cst.say, delete app.scratch.carePreview, rerender()))),
    fun: actBtn('care-play', 'fun', '놀아주기', SHOP?.ui?.carePlay, wakeFirst('깨우고 같이 놀까요?', () => void play())),
    energy: cs.asleep ? actBtn('care-wake', 'energy', '깨우기', SHOP?.ui?.careSleep, wake) : actBtn('care-sleep', 'energy', '재우기', SHOP?.ui?.careSleep, tuck),
  };
  const carePanel = cst.bath
    ? h(
        'div.card.care-panel',
        { id: 'care-bath' },
        // 단계 표시: 지금 쓰는 도구를 강조한다.
        h('div.bath-steps', { id: 'bath-steps', 'data-step': String(cst.bath.n) }, (['shampoo', 'puff', 'shower'] as const).map((k, i) => h('div.bath-step' + (i === cst.bath!.n ? '.on' : i < cst.bath!.n ? '.done' : ''), h('img', { src: BATH_ART[k] || '', alt: '', draggable: 'false' }), ['샴푸', '샤워볼', '샤워기'][i]))),
        h('div.ko.lead', { id: 'bath-head' }, ['샴푸를 두 번 짜 주세요!', '샤워볼로 쓱싹쓱싹!', '샤워기로 헹궈요'][cst.bath.n] + ` (${cst.bath.n + 1}/3)`),
        h('div.muted', { id: 'bath-hint' }, ['샴푸 통을 누르면 거품이 나와요. 아래 버튼을 눌러도 돼요.', '샤워볼을 잡고 잉수를 문질러 주세요. 아래 버튼을 눌러도 돼요.', '샤워기를 누르고 있으면 물이 나와요. 손을 떼면 멈춰요.'][cst.bath.n]),
        h(
          'div.care-grid',
          btn(['샴푸 짜기', '쓱싹 씻기', '헹구기'][cst.bath.n], scrub, '', { id: 'bath-scrub' }),
          btn('한 번에 씻기', () => finishBath(), 'pri', { id: 'bath-all' }),
        ),
        btn('그만하기', () => (delete cst.bath, rerender()), 'block ghost', { id: 'bath-cancel', style: 'margin-top:8px' }),
      )
    : room
      ? h(
          'div',
          { id: 'care-panel' },
          // 네 상태: 다섯 칸과 한마디. 숫자는 눌렀을 때만 보인다.
          h(
            'div.card.care-stats',
            METERS.map((id) => {
              const v = shown(meters[id]);
              const d = cst.delta?.find((x) => x.id === id);
              const word = cs.asleep && id === 'energy' ? '자는 중' : meterWord(id, meters[id]);
              return h(
                'button.care-row',
                { type: 'button', 'data-meter': id, 'data-score': String(v), 'aria-pressed': String(cst.peek === id), 'aria-label': `${METER_NAME[id]} ${word}, ${v}점`, onclick: () => ((cst.peek = cst.peek === id ? undefined : id), rerender()) },
                h('span.care-line', h('b.care-name', METER_NAME[id]), h('small.care-word', d ? h('b.care-delta', `${d.from} → ${d.to}`) : cst.peek === id ? `${v}점` : word)),
                h('span.care-bar', cells(meters[id]).map((f) => h('i', h('b', { style: `width:${Math.round(f * 100)}%` })))),
              );
            }),
          ),
          h('h3.care-q', '잉수랑 뭐 할까?'),
          // 호두를 낑낑대는 동안: 도와주면 바로 쩍. 그냥 두어도 스스로 깬다(어느 쪽이든 수량·회복은 한 번).
          cst.snack?.help ? btn('도와주기', helpCrack, 'block pri', { id: 'walnut-help', style: 'margin-bottom:10px' }) : null,
          // 볼에 넣어 둔 간식: 배고프면 떠올리고, 언제든 꺼내 먹거나 돌려놓을 수 있다.
          pantry.pouch && !cst.snack
            ? h('div.pouch-row', { id: 'care-pouch', style: 'margin-bottom:10px' }, h('img', { src: foodPic(pantry.pouch) || '', alt: '' }), h('span.grow', band(meters.full) >= 2 ? `아 맞다, 내 ${foodOf(pantry.pouch)!.name}!` : `볼에 ${foodOf(pantry.pouch)!.name} 보관 중`), h('div.pouch-acts', btn('꺼내 먹기', wakeFirst('깨우고 꺼내 먹일까요?', () => void pouchEat()), 'sm pri', { id: 'care-pouch-eat' }), btn('돌려놓기', () => void pouchBack(), 'sm', { id: 'care-pouch-back' })))
            : null,
          // 첫 답례가 기다리고 있으면 맨 위에 알린다.
          room && walkHint ? h('div', { style: 'margin-bottom:10px' }, walkHint) : null,
          h('div.care-acts', careBtn.full, careBtn.clean, careBtn.fun, careBtn.energy),
          h('div.row', { style: 'margin-top:10px' }, btn('선물 주기', openGive, 'grow sm', { id: 'gift-give' }), btn(`우리의 추억${memCount ? ' ' + memCount : ''}`, () => openMemories(), 'grow sm', { id: 'gift-memories' })),
          // 옷장: 친밀도 아래의 작은 입구. 첫 옷을 받기 전에는 '첫 선물' 표시를 붙인다.
          btn(claimableOutfits(data).length ? (hasOutfit(data.shop, 'strawberry') ? '👕 옷장 · 받을 옷' : '👕 옷장 · 첫 선물') : '👕 옷장', () => (delete app.scratch.closet, app.go('closet')), 'block sm', { id: 'closet-open', style: 'margin-top:8px' }),
          // 잠자리 꾸미기: 소장품이 하나라도 있으면 보인다(재우기 버튼은 예전처럼 한 번에 재운다).
          PRESENTS.some((p) => p.keep && ownsPresent(gifts, p.id)) ? h('div.center', { style: 'margin-top:10px' }, btn(bedOf(gifts) ? `잠자리 꾸미기 · ${present(bedOf(gifts)!)!.name}` : '잠자리 꾸미기', () => openBedtime(), 'sm', { id: 'bed-open' })) : null,
          h('p.tiny.center', { style: 'margin-top:10px' }, '기본 돌봄은 언제나 무료예요. 돌보지 않아도 잃는 것은 없어요.'),
        )
      : null;
  const careFail = cst.failed
    ? h('div.banner.bad', { id: 'care-fail' }, '저장하지 못했어요. 잉수는 아까 그대로예요.', h('div', { style: 'margin-top:6px' }, btn('다시 시도', () => (cst.failed === 'feed' ? feed() : cst.failed === 'pat' ? pat() : cst.failed === 'sleep' ? tuck() : cst.failed === 'wake' ? wake() : doCare('bathe', 'towel', '뽀송뽀송해졌어!')), 'sm')))
    : null;
  if (app.store.retroBonus) {
    const n = app.store.retroBonus;
    app.store.retroBonus = 0;
    setTimeout(() => app.toast(`지난 진단 완료 보상으로 도토리 ${n}알을 받았어요`, 4200), 400);
  }
  delete app.scratch.justRewarded;

  /* ----- 계절(v0.5): 무료 초대, 겨울 첫 방문 기념장, 종료 안내 ----- */
  const seasons = SHOP ? activeSeasons(day) : [];
  // 겨울 첫 홈 방문(겨울마다 한 번). 여러 번 열어도 다시 주지 않는다.
  // (L29) 지급은 자격이 생긴 그때 한다(장부는 그대로). 알림만, 첫 실제 학습 묶음을 마칠 때까지 미룬다.
  // 실제 학습 = 건너뛰지 않고 푼 카드가 하나라도 있다(체험 · 담기만 한 것 · 건너뛰기는 아니다).
  const everStudied = data.reviews.some((r) => r.first !== 'skipped');
  /**
   * (L32) 첫 학습 안내: 설정을 마쳤지만 아직 실제로 한 장도 풀지 않은 사람에게, 오늘 화면의 잉수 말풍선으로 아래 단추를 알려 준다.
   * 체험은 학습 기록이 아니므로 세지 않는다. 한 장이라도 풀면 다음 날 · 복귀 뒤에도 다시 띄우지 않는다. 시즌 · 선물과는 무관하다.
   * 첫인사(뛰어올라 인사)가 재생되는 동안에는 미룬다. 다른 말풍선(복귀 인사 · 배고픔 등)이 있으면 그것이 먼저다.
   */
  const helloPlaying = !!(app.scratch.hello && !(app.scratch.hello as any).done) || (CONFIG.features.hello && !!CAST_ART.hello && newcomer && !data.diag && !data.settings.helloSeen);
  const firstGuide = CONFIG.features.firstGuide && !room && !!data.settings.onboarded && setupDone(data.settings) && !everStudied && !helloPlaying;
  const visit = winterVisit(data, SHOP, day);
  if (visit.length) {
    data.settings.badgeNotice = [...(data.settings.badgeNotice || []), ...visit];
    void app.save('core', 'settings');
  }
  // 알림 한 건: 오늘 화면에서, 풀던 묶음이 없고 다른 창이 떠 있지 않을 때. 본 뒤에는 다시 띄우지 않는다.
  const notice = data.settings.badgeNotice;
  if (!room && everStudied && notice?.length && !data.session && !app.scratch.badgeOpen) {
    app.scratch.badgeOpen = true;
    setTimeout(() => {
      if (document.querySelector('.overlay') || app.route.name !== 'today') return void delete app.scratch.badgeOpen;
      const seen = async () => {
        delete data.settings.badgeNotice;
        delete app.scratch.badgeOpen;
        await app.save('settings');
      };
      app.sheet(
        (close) => [
          h('div.center', { id: 'badge-notice' }, mascot('reward', 88)),
          h('h3.center', '시즌 배지를 받았어요'),
          h(
            'div.card.acorn',
            { id: 'winter-visit' },
            notice.map((u) => {
              const badge = u.id !== 'gift' ? badgeIcon(u.id, true) : null;
              const w = (WINTER as Record<string, { name: string; how: string }>)[u.id];
              return h('div.badge-row', { 'data-badge-row': u.id }, badge, h('div.grow', h('b', u.name), h('div.tiny', w ? `조건 · ${w.how}` : '겨울 서재를 이미 가진 분께 드리는 감사 선물')), u.acorns ? h('span.cost', acornIcon(), `+${u.acorns}`) : null);
            }),
          ),
          h('p.muted.center', '시즌 배지는 겨울마다 한 번씩 받을 수 있어요. 도토리는 이미 더해 두었어요.'),
          h('div.row', btn('고마워!', () => (close(), void seen()), 'grow', { id: 'badge-thanks' }), btn('덕질 수첩에서 보기', () => (close(), void seen(), (app.scratch.bookTab = 'season'), (app.scratch.lastUnlock = notice[0].id), app.go('book')), 'pri grow', { id: 'badge-book' })),
        ],
        { dismissable: false },
      );
    }, 350);
  }
  // 무료 기간이 끝나 원래 서재로 돌아왔다는 안내(한 번만)
  const ended = data.shop.season?.endedNotice;
  if (ended) {
    delete data.shop.season!.endedNotice;
    void app.save('core');
    setTimeout(() => app.toast(`‘${ended.name}’ 무료 기간이 끝나서 ${ended.to || '원래 서재'}로 돌아왔어요. 소품과 친구는 그대로예요.`, 5200), 500);
  }
  // 초대장: 지금 무료인 계절 서재를 아직 가지지 않았고, 쓰고 있지도 않고, '나중에'로 닫지 않았을 때
  const invite = seasons.find((sn) => {
    const item = itemOf(SHOP!, sn.item);
    return item && (CONFIG.shopFlags[item.id] ?? item.enabled) && !owns(data.shop, item) && data.shop.equipped.theme !== sn.item && !data.shop.season?.dismissed?.includes(sn.key);
  });
  const openShopWith = (item: string) => {
    delete app.scratch.shop; // 지난 미리보기는 남기지 않는다
    noteShopVisit(data, day);
    app.scratch.shopPreselect = item;
    app.go('shop');
  };
  // (L29) 시즌 초대도 첫 실제 학습 뒤에 보여 준다.
  const inviteCard = invite && everStudied
    ? h(
        'div.card.invite',
        { id: 'season-invite', 'data-season': invite.key },
        h('div.ko.lead', invite.id === 'winter' ? '잉수의 크리스마스에 초대해!' : `${invite.name}에 초대해!`),
        h('div.muted', invite.id === 'winter' ? `${dayLabel(invite.last)}까지 눈 내리는 서재를 무료로 쓸 수 있어.` : `${dayLabel(invite.last)}까지 ${invite.name}를 무료로 쓸 수 있어.`),
        h(
          'div.row',
          { style: 'margin-top:10px' },
          btn(
            '나중에',
            async () => {
              // 이번 계절의 자동 초대만 닫는다. 상점의 무료 표시는 그대로 남는다.
              const sn = (data.shop.season ||= {});
              sn.dismissed = [...new Set([...(sn.dismissed || []), invite.key])];
              await app.save('core');
              void app.render();
            },
            'sm',
          ),
          btn('무료로 꾸미기', () => openShopWith(invite.item), 'sm pri grow'),
        ),
      )
    : null;
  const snow = snowProgress(data, day);
  // 잉수를 같은 화면에서 스무 번 누르면 비밀 업적(권하지 않는다. 배너 권한 없이도 여기서 달성할 수 있다).
  const pokeable = (banner: HTMLElement) => {
    const who = banner.querySelector('.mascot') as HTMLElement | null;
    if (!who) return banner;
    who.style.pointerEvents = 'auto';
    who.addEventListener('click', () => {
      // 오늘 화면에서는 잉수의 방으로 간다. 방에서는 잉수를 누르면 쓰다듬는다(자는 동안에는 깨우지 않고 그대로 둔다).
      if (!room) return void app.go('care');
      if (cst.bath) return;
      // 의상 교감이 켜져 있으면 손짓 처리(아래 touchHands)가 맡는다: 같은 누름을 두 번 처리하지 않는다.
      if (who.dataset.touch === 'on' || cst.touch) return;
      if (cs.asleep) {
        countPoke();
        say('쿨쿨…');
        return rerender();
      }
      // 호두를 깨느라 낑낑대는 동안 잉수를 누르면 도와준다(아래의 [도와주기]와 같다). 쓰다듬기로 치지 않는다.
      if (cst.snack?.help) return helpCrack();
      // 다른 것을 먹는 동안에는 먹는 동작이 먼저다(쓰다듬기로 끊지 않는다).
      if (cst.snack && cst.snack.until > Date.now()) return;
      // 볼에 간식을 넣어 둔 동안에는 콕 누르면 시치미를 뗀다(쓰다듬기는 그대로 반영하고, 볼 빵빵 그림은 유지한다).
      if (pantry.pouch && !cst.snack) {
        if (!cst.busy) countPoke();
        const n = (app.scratch.quips = (app.scratch.quips || 0) + 1);
        return void doCare('pat', undefined, CHEEK_QUIPS[(n - 1) % CHEEK_QUIPS.length]);
      }
      void pat();
    });
    // 욕조 위에서 시작한 손짓만 인식한다(나머지 화면의 스크롤은 그대로). 도구를 직접 잡아도 같다(아래에서 도구에도 붙인다).
    const tub = banner.querySelector('#tub') as HTMLElement | null;
    if (tub) bathHands(tub);
    // 메뉴는 닫기 버튼이나 바깥(서재의 빈 곳)을 눌러 닫는다. 잉수·선물·욕조를 누른 것은 바깥이 아니다.
    banner.addEventListener('click', (e) => {
      if (!cst.open || cst.bath || (e.target as HTMLElement).closest('.mascot, .gift, .tub-hit')) return;
      cst.open = false;
      rerender();
    });
    return banner;
  };
  // L23: 첫 설정이 남았으면 아래 고정 영역의 주 버튼이 '수준 설정하기'(방식만 남았으면 '설정 이어하기')가 된다.
  // 안내도 그 자리의 한 줄로 합친다(따로 카드를 두면 작은 화면에서 아래 영역에 가려진다). 채팅을 읽는 버튼은 설정을 마친 뒤에 나온다.
  const sset = data.settings;
  const pending = !room && !setupDone(sset);
  if (pending) primary = btn(levelDone(sset) ? '설정 이어하기' : '수준 설정하기', () => resumeSetup(app), 'pri big', { id: 'setup-resume' });
  else if (resume) primary = btn(resume.extra === 'review' ? `추가 복습 이어 풀기 · ${resume.queue.length}장` : resume.extra === 'new' ? `추가 학습 이어 풀기 · ${resume.queue.length}장` : resumeMain ? `이어 풀기 · ${resumeMain}장` : `추가 연습 이어 풀기 · ${resumeAgain}장`, () => app.go('quiz'), 'pri big', { id: 'resume-study', 'data-extra': resume.extra || undefined });
  else if (p.reviewLeft > 0 && p.freshLeft > 0) primary = btn(`오늘 학습 ${p.left}장 시작`, () => begin(), 'pri big');
  // (L27) 오늘 이미 푼 것이 있고 남은 목표를 복습만으로 채우게 될 때는 그렇게 말한다.
  else if (p.reviewLeft > 0) primary = btn(p.goalDone > 0 && p.reviewLeft === p.goalLeft ? `복습 ${p.reviewLeft}장으로 목표 채우기` : `복습 ${p.reviewLeft}장 시작`, () => begin(), 'pri big', { id: 'start-review' });
  else if (p.freshLeft > 0) primary = btn(`새 표현 ${p.freshLeft}장 풀기`, () => begin(), 'pri big');
  else {
    // (L25) 학습과 따로 둔 입구: 들어가도 채팅을 읽지 않는다. 안에서 [채팅에서 표현 찾기]를 눌러야 읽는다.
    primary = btn('오늘의 표현 담기', () => app.go('find'), 'pri big', { id: 'open-collect' });
  }
  const findIsPrimary = primary.textContent === '오늘의 표현 담기' || pending;
  // (L29) 내장 예문을 권할 수 있는지: 내 수준의 예문이 남아 있고 오늘 목표에 빈자리가 있을 때
  const exOffer = exampleOffer(data, day, learnerLevel(app));
  const canExamples = exOffer > 0;
  // 풀 카드가 없어 [오늘의 표현 담기]가 주 단추이고 예문도 고를 수 있는 상태(첫 방문 · 설정 중은 따로 다룬다)
  // (L32) 첫 학습 안내의 빛: [채팅에서 표현 찾기] · [내장 예문으로 공부하기] 둘레로 두 번 퍼진다. 최초 한 번만이고(다시 들어오면 말풍선만),
  // 동작 줄이기에서는 보이지 않는다. 다시 그려도 이어서 재생되도록 시작한 시각을 적어 둔다.
  let glowDelay: number | undefined;
  if (firstGuide && newcomer && !pending && canExamples && findIsPrimary && !calm) {
    if (!data.settings.firstGlow && !app.scratch.firstGlow) {
      data.settings.firstGlow = true;
      app.scratch.firstGlow = { at: Date.now() };
      if (app.store.choice !== 'temp') void app.store.commit('settings');
    }
    const g = app.scratch.firstGlow as { at: number } | undefined;
    if (g && Date.now() - g.at < FIRST_GLOW_MS) glowDelay = g.at - Date.now();
  }
  const glowAttr = (id: string) => (glowDelay === undefined ? { id } : { id, 'data-glow': '1', style: `--gd:${glowDelay}ms` });
  const twoWays = canExamples && !newcomer && !pending && findIsPrimary;
  // 오늘 풀 카드가 하나도 없고 아직 푼 것도 없는 날: '0 / 10장'과 '연속 0일' 대신 찾기와 체험을 권한다(도장은 없다).
  const emptyDay = !pending && !resume && p.size === 0 && p.goalDone === 0;

  // 도장 옆에 0/3 을 보여주지 않는다: 복습만 한 날, 가능한 학습을 다 한 날은 그에 맞는 말로 바꾼다.
  const stampedToday = hasStamp(data, day);
  // (L25) 하루 목표의 분모는 설정한 총량 그대로다. 준비된 묶음을 다 풀어도 총량에 못 미치면 '이번 묶음을 다 풀었어요'와 남은 장수를 말한다.
  // 예전에 공부한 적이 있고, 연속 기록이 끊겼고, 오늘 아직 풀지 않았으며, 돌봄 · 보상 안내가 없을 때
  const comeback = !room && !pending && st === 0 && !needs.length && mood !== 'reward' && data.reviews.some((r) => r.first !== 'skipped');
  const goalTitle = '오늘의 목표';
  const over = Math.max(0, p.goalDone - p.target);
  const goalText = p.met || stampedToday ? `${p.target}/${p.target} 완료${over ? ` · 추가 ${over}장` : ''}` : `${p.goalDone} / ${p.target}장`;
  const goalPct = p.met || stampedToday ? 100 : Math.min(100, (p.goalDone / Math.max(1, p.target)) * 100);
  const goalMore = p.met || stampedToday || !p.goalDone ? '' : p.bundleDone && !resume ? `이번 묶음을 다 풀었어요 · 목표까지 ${p.goalLeft}장` : `목표까지 ${p.goalLeft}장 남았어요`;
  /**
   * (L36-3) 목표와 지금 풀 수 있는 수량을 구분한다: 목표에서 오늘 마친 카드와 지금 풀 수 있는 카드를 빼고도 모자라면, 몇 장을 더 담아야 하는지 알린다.
   * 새 표현을 배우지 않는 설정(복습만)이면 권하지 않는다. 예문은 실제로 남은 수까지만 적고, 고르는 화면(미선택)으로 열 뿐 대신 담지 않는다.
   */
  const short = Math.max(0, p.target - p.goalDone - p.left);
  const shortNote = short > 0 && p.left > 0 && p.freshLimit > 0 && !resume;
  const shortEx = shortNote ? Math.min(short, exampleOffer(data, day, learnerLevel(app))) : 0;
  const splitLine = [p.freshSize || p.freshLimit ? `새 표현 ${Math.min(p.freshDone, p.freshLimit)} / ${p.freshSize}장` : '', p.reviewSize || p.reviewLimit ? `복습 ${Math.min(p.reviewDone, p.reviewLimit)} / ${p.reviewSize}장` : ''].filter(Boolean).join(' · ');
  // 아직 열지 않은 유형은 기능 플래그(CONFIG.features)가 켜질 때만 보인다.
  const kinds: [string, CardKind | undefined | null][] = [['전체', undefined], ['어휘', 'vocab'], ['표현', 'expression']];
  if (CONFIG.features.grammar) kinds.push(['문법', null]);
  if (CONFIG.features.listening) kinds.push(['듣기', null]);
  const levelSheet = () =>
    app.sheet((close) => [
      h('h3', '오늘의 추천 난도'),
      h('div.card.flat', (['vocab', 'expression'] as const).map((d) => h('div.kv', h('span', DOMAIN_LABEL[d]), h('b', levelSummary(data.level[d], diagOn) === '아직 측정하지 않았어요' ? `${effectiveLevel(data.level[d])} · 임시 (아직 측정 전)` : levelSummary(data.level[d], diagOn))))),
      h('p.muted', '문항 수가 적어 잠정 결과예요. 내 실력에서 짧은 점검으로 다듬거나 직접 고를 수 있어요.'),
      h('div.row', btn('닫기', close, 'grow'), btn('내 실력 열기', () => (close(), app.go('myLevel')), 'grow pri')),
    ]);

  /* ----- 서재 그림, 친밀도, (필요할 때만) 한마디 ----- */
  const held = room && pantry.pouch && !cst.snack && !cst.anim && !cst.bath && !cs.asleep && !previewing;
  // 옷마다 빵빵볼 그림(넣기 · 보관 · 꺼내기)이 있다. 그림이 없는 옷만 입은 모습을 그대로 둔다.
  // (L32) 첫 학습 안내 말풍선: 다른 말 · 동작 · 목욕 · 잠이 없을 때만 보인다. 보이는 동안에는 다른 말풍선처럼 친밀도 표시를 잠깐 숨긴다(겹치지 않게).
  // 돌봄이 필요한 모습(배고픔 · 꼬질함 · 졸림 등)일 때는 미룬다: 평소 모습에 돌봄 알림이 없을 때만 말한다.
  const guideSay = firstGuide && mood === 'idle' && !needs.length && !cst.bath && !cst.say?.text && !cs.asleep && !cst.anim && !cst.snack && !previewing;
  const dressedPouch = held && !!wornOutfit(data.shop) && !SNACK_ART['cheeks-' + wornOutfit(data.shop)];
  const banner = pokeable(studyBanner(dressedPouch ? 'idle' : mood, data.shop.equipped, { nap: cs.asleep && !cst.bath && !cst.snack && !previewing ? (giftsOf(care).bed && ownsPresent(giftsOf(care), giftsOf(care).bed!) ? 'bed' : 'plain') : undefined, outfit: wornOutfit(data.shop), label: `잉수의 서재 · ${saidFull || said}`, glow: data.shop.glow, decorOff: data.shop.decorOff, dirt: cs.dirt, bath: cst.bath ? 0 : undefined, say: cst.bath ? undefined : cst.say?.text || (guideSay ? FIRST_STUDY_LINE : undefined),
        sayFrom: cst.say?.text === GIFT_LINE ? 'friend' : undefined,
        // 고슴도치 친구의 도토리: 고슴도치가 장착돼 있을 때만 그림을 보여준다(친구를 빼면 그림만 숨기고 선물은 남는다).
        friendPose: hedge && cst.offerUntil && cst.offerUntil > Date.now() && !cst.bath ? 'offer' : undefined,
        gift: care.pendingGift && hedge && !cst.bath && cst.giftShown !== false ? (cst.rollUntil && cst.rollUntil > Date.now() ? 'roll' : 'rest') : undefined,
        giftDelay: cst.offerAt ? cst.offerAt + GIFT_RELEASE_MS - Date.now() : 0,
        friendSince: cst.offerAt,
        since: cst.bath ? undefined : cst.anim ? cst.anim.at : cst.poseAt,
        dust: cst.bath || cst.anim ? undefined : cst.dust?.run,
        onGift: feed,
        friendNames: data.settings.friendNames,
      }));
  // 꼬질이 동작을 그린 자리를 기억한다: 다음에 그릴 때 이 그림이 화면에 없으면 새로 연 것이므로 지금 상태부터 다시 보여 준다.
  cst.dustBox = banner.querySelector('.mascot[data-loop="dust"]');
  // 간식 동작과 볼 빵빵: 잉수 그림 위에 같은 크기로 겹친다(방에서만). 씻는 중·자는 중·다른 동작 중에는 볼 빵빵을 그리지 않는다.
  {
    const who = banner.querySelector('.stage .mascot') as HTMLElement | null;
    // 첫인사 v2(신규 사용자에게 한 번, 오늘 화면에서): 왼쪽에서 책상 위로 뛰어올라 인사한다. 그동안 평소 그림은 숨긴다.
    // 기존 기록(문장 · 카드 · 풀이 · 진단 · 이어 풀기)이 있으면 하지 않는다. 화면을 떠나면 멈추고, 돌아와도 다시 하지 않는다.
    if (!room && who && CONFIG.features.hello && CAST_ART.hello && !cs.asleep && !previewing && !cst.bath) {
      if (newcomer && !data.diag && !data.settings.helloSeen) {
        data.settings.helloSeen = true;
        app.scratch.hello = { at: Date.now(), beat: Date.now() };
        // 저장 위치를 정한 뒤에만 저장에 남긴다(임시로 쓰는 동안에는 이번에 연 동안만 기억한다).
        if (app.store.choice !== 'temp') void app.store.commit('settings');
      }
      const hs = app.scratch.hello as { at: number; beat: number; done?: boolean } | undefined;
      if (hs && !hs.done) {
        if (Date.now() - hs.beat > 400) hs.done = true; // 다른 화면에 다녀왔다
        else playHello(banner.querySelector('.stage') as HTMLElement, who, hs);
      }
    }
    // 의상 교감: 켜져 있으면 손짓을 달고, 재생 중이던 동작은 이어서 그린다. 조건이 사라졌으면 남은 동작을 정리한다.
    // 오래된 동작(끝났어야 할 시간이 한참 지난 것)은 버린다: 다른 화면에 다녀오는 사이 멈춘 경우
    if (cst.touch && Date.now() - cst.touch.at > 30000) (delete cst.touch, delete cst.press);
    if (who && touchReady()) (touchHands(who), cst.touch && playTouch(who));
    else if (cst.touch && !cst.busy) delete cst.touch;
    // 오늘 화면: 삽화 오른쪽 아래에 '잉수의 방 〉'을 늘 둔다(그림을 눌러도, 이 버튼을 눌러도 한 번만 이동한다).
    if (!room) banner.appendChild(h('button.room-link', { type: 'button', id: 'room-link', onclick: (e: Event) => (e.stopPropagation(), app.go('care')) }, '잉수의 방 〉'));
    // 방의 첫 만남 안내: 아직 쓰다듬은 적이 없으면(또는 설정에서 다시 보기를 눌렀으면) "머리를 톡 눌러 줄래?"와 작아지는 동그라미 세 번.
    // 말풍선과 동그라미는 누름을 통과시킨다. 자는 중 · 목욕 · 먹는 중 · 선물 미리보기 · 다른 말을 하는 중에는 미룬다. 자는 잉수를 깨우지 않는다.
    const stageEl = banner.querySelector('.stage') as HTMLElement | null;
    // 배고파 바구니를 든 동안(hungry · starving)에는 첫 교감 안내와 다시 보기의 말풍선 · 원을 잠시 미룬다(본 것으로 적지 않는다. 배가 차면 이어진다).
    const basketNow = mood === 'hungry' || mood === 'starving';
    const guideOn = room && !basketNow && (!care.met || app.scratch.meetReplay) && !data.settings.meetGuideOff && !cs.asleep && !cst.bath && !cst.snack && !cst.anim && !cst.touch && !previewing && !(cst.say && cst.say.until > Date.now());
    if (who && stageEl && guideOn && !care.met) {
      who.append(h('div.meet-say', { id: 'meet-say', role: 'status' }, '머리를 톡 눌러 줄래?'), h('i.meet-ring', { 'aria-hidden': 'true' }));
    }
    // 교감 체험: 첫 쓰다듬기 뒤에 네 가지를 하나씩 안내한다. 지금 옷에 교감 그림이 있고 깨어 있고 깨끗할 때만 보인다. [그만 보기]로 끝낼 수 있다.
    const tourStep = data.settings.meetTour;
    if (who && stageEl && room && !basketNow && care.met && tourStep !== undefined && tourStep < TOUR.length && !data.settings.meetGuideOff && touchReady() && !cst.touch && !(cst.say && cst.say.until > Date.now())) {
      const t = TOUR[tourStep];
      who.append(h('div.meet-say', { id: 'meet-say', role: 'status', 'data-step': String(tourStep) }, `${t.say} (${tourStep + 1}/${TOUR.length})`), h('i.meet-ring' + (t.big ? '.big' : ''), { 'aria-hidden': 'true', style: `left:${t.x}%;top:${t.y}%` }));
      stageEl.append(h('button.meet-skip', { type: 'button', id: 'meet-skip', onclick: async (e: Event) => (e.stopPropagation(), (data.settings.meetTour = TOUR.length), await app.store.commit('settings'), rerender()) }, '안내 그만 보기'));
    }
    // 첫 쓰다듬기에 성공하면 하트 하나가 떠오른다(약 2초).
    if (who && room && app.scratch.meetHeart && Date.now() - app.scratch.meetHeart < 2200 && care.met) {
      const heart = h('i.meet-heart', { id: 'meet-heart', 'aria-hidden': 'true' }, '♥');
      who.append(heart);
      setTimeout(() => heart.remove(), Math.max(0, 2200 - (Date.now() - app.scratch.meetHeart)));
    }
    // 설정의 다시 보기: 이미 쓰다듬어 본 사람에게는 교감 체험을 처음부터 다시 보여 준다(기록 · 친밀도는 그대로).
    if (care.met && app.scratch.meetReplay) {
      delete app.scratch.meetReplay;
      data.settings.meetTour = 0;
      void app.store.commit('settings');
      setTimeout(() => onHome() && rerender(), 0);
    }
    // 기다리는 선물: 방석 옆에 상자를 둔다(자리는 고정, 안의 그림만 움직인다). 잉수는 하던 대로 있고, 자는 중이면 깨우지 않는다.
    const stage = banner.querySelector('.stage') as HTMLElement | null;
    // 상자가 실제로 보이는 동안만 왼쪽 소품을 숨긴다(자리가 겹친다). 장착값은 바꾸지 않는다: 받거나, 목욕 등으로 상자가 숨으면 소품이 다시 보인다.
    if (stage && room && waiting && !cst.bath && !previewing) stage.querySelectorAll<HTMLElement>('.prop.l').forEach((el) => ((el.style.visibility = 'hidden'), (el.dataset.hiddenForGift = '1')));
    if (stage && room && waiting && !cst.bath && !previewing)
      stage.appendChild(h('button.stage-gift', { type: 'button', id: 'gift-open', 'data-gift': waitingId || '', 'aria-label': '기다리는 선물 열기', onclick: (e: Event) => (e.stopPropagation(), openArrive()) }, h('img', { src: REPLY_ART.present || '', alt: '' }), h('i', { 'aria-hidden': 'true' }, '!')));
    // 잠잘 때 고른 소장품: 자는 그림 대신 그 그림과 꿈 효과를 보여 준다(잠 판정이나 소유는 그림이 바꾸지 않는다).
    // 오늘 화면과 잉수의 방 어디서 보든 같은 모습이다.
    const bedtime = cs.asleep && gifts.bed && ownsPresent(gifts, gifts.bed) && !cst.snack && !cst.bath && !previewing;
    if (who && bedtime) {
      who.classList.add('snacking');
      // 본체(아홉 칸, 3.22초)와 꿈 효과(다른 박자)를 따로 겹친다. 동작 줄이기에서는 본체의 첫 칸만 보인다.
      who.appendChild(snackLayer(bedSteps(gifts.bed!, wornOutfit(data.shop)), (app.scratch.bedAt ??= Date.now()), true));
      who.appendChild(snackLayer(dreamSteps(), app.scratch.bedAt, true));
    } else if (who && cs.asleep && hasOutfitSleep(wornOutfit(data.shop)) && !cst.snack && !cst.bath && !previewing) {
      // 옷을 입고 자는 평소 잠(소장품 없음): 그 옷의 잠 그림으로 바꾼다(입은 옷 값은 그대로다. 깨면 입은 모습으로 돌아온다).
      who.classList.add('snacking');
      who.appendChild(snackLayer(outfitSleepSteps(wornOutfit(data.shop)!), (app.scratch.bedAt ??= Date.now()), true));
    }
    if (who && stage && cst.bath) {
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
      const n = cst.bath.n;
      const soap = soapOf();
      // 잉수(욕조) 그림과 같은 자리 · 크기의 상자 안에, 시안의 자리 비율대로 도구와 거품을 놓는다.
      const layer = h(
        'div.bath-tools' + (reduced ? '.still' : ''),
        { id: 'bath-tools', 'aria-hidden': 'true', 'data-step': String(n), style: `left:${who.style.left};width:${who.style.width};bottom:${who.style.bottom};--soap:${soap}` },
        [0, 1, 2].map((i) => h('img.bath-foam', { src: BATH_ART.foam || '', alt: '', draggable: 'false', style: `left:${22.8 + i * 25.65}%;animation-delay:${-i * 0.5}s` })),
        Array.from({ length: 8 }, (_, i) => h('i.bath-bub', { style: `left:${50 + (i % 2 ? 1 : -1) * (30 + ((i * 7) % 18))}%;width:${4 + (i % 5) * 1.7}%;animation-delay:${-i * 0.37}s;background-image:url(${BATH_ART.foam || ''})` })),
        // 도구(샤워기에는 가는 물줄기 여섯 가닥이 딸려 다닌다: 샤워기 아래에서 비스듬히 흘러내리며 끝이 옅어진다)
        h(
          'div.bath-tool.t' + n,
          { id: 'bath-tool', 'data-tool': ['shampoo', 'puff', 'shower'][n] },
          h('img', { src: BATH_ART[['shampoo', 'puff', 'shower'][n]] || '', alt: '', draggable: 'false' }),
          n === 2 ? Array.from({ length: 6 }, (_, i) => h('i.bath-drop', { style: `left:${10 + i * 5}%;--tilt:${21 - i * 2.4}deg;animation-delay:${-i * 0.07}s` })) : null,
        ),
      );
      stage.appendChild(layer);
      // 도구를 직접 누르고 잡을 수 있다(샴푸 통 누르기, 샤워볼 끌기, 샤워기 누르고 있기).
      bathHands(layer.querySelector('.bath-tool') as HTMLElement);
    } else if (who && stage && cst.snack?.duet !== undefined) {
      // 같이 먹기: 평소 잉수와 친구 그림을 숨기고, 같은 자리에 맞춘 그림판을 올린다.
      const pct = (el: HTMLElement | null, k: 'left' | 'width' | 'bottom') => parseFloat(el?.style[k] || 'NaN');
      const pal = stage.querySelector('.friend') as HTMLElement | null;
      const box = (el: HTMLElement | null): Box => {
        const size = (pct(el, 'width') / 100) * 960;
        return { x: (pct(el, 'left') / 100) * 960, y: 640 - (pct(el, 'bottom') / 100) * 640 - size, size };
      };
      const sq = box(who);
      const fr = box(pal);
      const uri = itemOf(SHOP!, data.shop.equipped.friend)?.uri;
      if (uri && [sq.x, sq.y, sq.size, fr.x, fr.y, fr.size].every(Number.isFinite)) {
        stage.classList.add('duet-on');
        const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
        stage.appendChild(duetLayer(cst.snack.duet, cst.snack.at, sq, fr, uri, still, !!cst.snack.dusty));
      }
    } else if (who && room && (cst.snack || (held && !dressedPouch))) {
      who.classList.add('snacking');
      who.appendChild(cst.snack ? snackLayer(cst.snack.steps, cst.snack.at) : snackLayer(cs.dirt ? dustSteps(cheeksIdleSteps()) : cheeksIdleSteps(wornOutfit(data.shop)), (app.scratch.cheeksAt ??= Date.now()), true));
    }
  }
  const bondChip = h('span.bond-chip' + (room ? '.low' : ''), { id: 'care-bond', title: bond.toNext ? `다음 단계까지 ${bond.toNext}점` : '가장 가까운 사이예요', 'aria-label': `친밀도 ${bond.level}단계 ${bond.name}, 하트 ${bond.hearts}칸` }, h('span', `${'♥'.repeat(bond.hearts)}${'♡'.repeat(5 - bond.hearts)}`), ` Lv.${bond.level} ${bond.name}`);
  // 혼합형: 평소에는 친밀도만, 돌봄이 필요할 때만 방 아래에 한 줄. 자는 동안에는 재촉하지 않는다.
  const need = cs.asleep || previewing ? undefined : neediest(meters);
  const HINT_PIC = { full: SHOP?.ui?.acorn, clean: SHOP?.ui?.careBath, fun: SHOP?.ui?.carePlay, energy: SHOP?.ui?.careSleep };
  // 첫 답례가 기다리고 있으면 오늘 화면에서도 한 줄로 알린다(돌봄 재촉보다 먼저, 자는 중에는 알리지 않는다).
  // (L29) 선물 안내 한 줄도 첫 실제 학습 뒤에(선물은 여전히 방에서 상자를 눌러 연다).
  const giftHint = !room && waiting && !previewing && everStudied ? h('button.care-hint', { type: 'button', id: 'gift-hint', onclick: () => app.go('care') }, pic(PANTRY_ART.gift), h('span', cs.asleep ? '방석 옆에 선물이 있어요' : '잉수가 뭔가 준비했어요'), h('em', '보러 가기 〉')) : null;
  const hint = !room && walkHint ? walkHint : giftHint ? giftHint : !room && need ? h('button.care-hint', { type: 'button', id: 'care-hint', 'data-need': need, onclick: () => app.go('care') }, pic(HINT_PIC[need]), h('span', HINT_LINE[need]), h('em', '돌봐주기 〉')) : null;

  if (room)
    return h(
      'div',
      { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
      app.header('잉수의 방', { back: true, acorns: true }),
      h(
        'main.fade.care-room',
        previewing ? h('div.banner', { id: 'care-preview' }, h('div.row', h('span.grow', `모습 미리 보기: ${pv!.label}. 실제 돌봄 기록은 그대로예요.`), btn('끝내기', () => (delete app.scratch.carePreview, rerender()), 'sm'))) : null,
        h('div.study-wrap.room', banner, bondChip),
        careFail,
        carePanel,
      ),
    );

  // 상점 위 배지: 기간 한정 계절 서재가 있고 아직 받지 않았을 때 "이벤트 ~1/1"처럼 끝나는 날을 함께 보여 준다.
  const openEvent = seasons.filter((sn) => { const it = itemOf(SHOP!, sn.item); return !!it && !owns(data.shop, it); }).sort((a, b) => (a.last < b.last ? -1 : 1))[0];
  const eventBadge = openEvent ? `이벤트 ~${Number(openEvent.last.slice(5, 7))}/${Number(openEvent.last.slice(8, 10))}` : undefined;
  return h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    app.header('잉글리수', { acorns: true, shop: true, shopBadge: eventBadge, closetNew: claimableOutfits(data).length > 0 }),
    h(
      'main.fade',
      app.store.unsaved ? h('div.banner.bad', '아직 저장되지 않았어요. 선택은 그대로 두었어요. 설정에서 백업하고 정리해 주세요.') : null,
      app.store.choice === 'temp' && data.sentences.some((s) => !s.sample) ? h('div.banner.warn', '지금은 임시 보관 중이에요. 화면을 새로 열면 사라져요. 설정 → 저장 위치에서 정해 주세요.') : null,
      previewing ? h('div.banner', { id: 'care-preview' }, h('div.row', h('span.grow', `모습 미리 보기: ${pv!.label}. 실제 돌봄 기록은 그대로예요.`), btn('끝내기', () => (delete app.scratch.carePreview, rerender()), 'sm'))) : null,
      h('div.study-wrap' + (room ? '.room' : ''), room ? {} : { onclick: (e: Event) => { if (!(e.target as HTMLElement).closest('.gift, .tub-hit, #tub')) app.go('care'); } }, banner, (cst.say && cst.say.until > Date.now()) || guideSay ? null : bondChip),
      hint,
      // 첫 표현 한 장(아직 담은 것이 없을 때): 실제 찾기는 아래의 [채팅에서 표현 찾기]를 눌러야 시작한다. 예문 체험은 채팅을 읽지 않는 연습이다.
      inviteCard,
      // 겨울 서재를 쓰는 동안: '포근한 눈' 기념장까지 남은 장수
      snow && !snow.got && data.shop.equipped.theme === 'theme.xmas' ? h('div.tiny.center', { id: 'snow-progress', style: 'margin:-4px 0 8px' }, `❄ 화이트 크리스마스 · 겨울 서재에서 ${snow.done}/${snow.goal}장`) : null,
      // 연속 학습·주간 출석·오늘의 목표를 한 장에 모아, 작은 화면에서도 스크롤 없이 보이게 한다.
      h(
        'div.card.streak',
        // (돌봄 한마디나 보상 안내가 있을 때는 평소 줄을 그대로 둔다)
        (pending || emptyDay) && !st && said === '천천히 시작해 볼까요?' ? h('div.row', h('b.grow', { id: 'first-find', style: 'font-size:16px' }, '첫 표현을 찾아볼까요?')) : comeback
            ? // (1.81.0) 쉬다 돌아온 첫날, 아직 한 장도 풀기 전: '연속 학습 0일' 자리에 반기는 말을 적는다(연속 기록의 계산은 그대로다. 한 장 풀면 '연속 학습 1일'로 돌아온다).
              h('div.row', h('b.grow', { id: 'welcome-back', style: 'font-size:15px;line-height:1.35' }, '다시 만나서 반가워요! 오늘 한 장부터 가볍게 시작해 봐요.'))
            : h('div.row', h('div.grow', h('span.tiny', '연속 학습 '), h('span.num', `${st}일`)), h('div.said', said)),
        h(
          'div.week',
          { role: 'list', 'aria-label': '최근 7일 목표 달성' },
          [-6, -5, -4, -3, -2, -1, 0].map((off) => {
            const d = addDays(day, off);
            // 목표를 달성한 날에만 도토리 도장을 찍는다. 학습은 했지만 목표에 못 미친 날은 옅은 점으로 남긴다.
            const stamped = hasStamp(data, d);
            const state = stamped ? '목표 달성' : studied.has(d) ? '일부 학습' : '쉼';
            const crown = stamped && runAt(d) % 7 === 0;
            // 미학습은 빈 원, 일부 학습은 옅은 도토리, 달성은 황금 도토리. 색 말고도 날짜와 상태를 읽어 준다.
            return h(
              'div' + (stamped ? '.hit' : studied.has(d) ? '.part' : '') + (off === 0 ? '.now' : '') + (off === 0 && newStamp ? '.stamp' : ''),
              { role: 'listitem', 'aria-label': `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 ${weekdayKo(d)}요일 ${state}${crown ? ', 일주일 연속 달성' : ''}${off === 0 ? ', 오늘' : ''}` },
              weekdayKo(d),
              h('b', stamped ? acornIcon() : studied.has(d) ? acornIcon('pale') : '', crown ? h('i.crown-mini', { 'aria-hidden': 'true' }, '👑') : null),
            );
          }),
        ),
        // (1.81.4) 풀 카드가 없는 날의 '오늘 풀 카드가 없어요…' 안내는 뺐다(아래 단추가 할 일을 말한다). 담아 둔 것이 있으면 그 수만 적는다.
        pending || (emptyDay && data.sentences.length) ? h('div.goal' + (emptyDay ? '.goal-hint' : ''), { id: 'goal-empty' }, pending ? h('div.muted', '설정을 마치면 채팅에서 표현을 찾아 한 장씩 담을 수 있어요.') : null, data.sentences.length ? h('div.muted', { style: 'margin-top:6px' }, `복습 ${c.due}장 · 새 문장 ${c.fresh}개 · 미분석 ${c.unanalyzed}개`) : null) : null,
        // 설정을 마친 사람에게는 풀 카드가 없는 날에도 설정한 목표(0 / 10장)를 보여 준다. 설정이 남은 동안에만 숨긴다.
        pending ? null : h('div.goal', h('div.row', h('b.grow', { id: 'goal-title' }, goalTitle), h('b', { id: 'goal-text', style: 'color:var(--pri)' }, goalText)), h('div.bar', { style: 'margin-top:6px' }, h('i', { style: `width:${goalPct}%` })), stampNote ? h('div.stamp-note', { id: 'stamp-note', role: 'status' }, acornIcon(), `오늘의 도장을 찍었어요! 도토리 +${stampNote.acorns}`) : null, goalMore ? h('div.goal-more', { id: 'goal-more' }, goalMore) : null,
          // 오늘 계획을 마친 뒤에만 더 하기를 권한다(진도 막대 바로 아래, 실제로 가능한 장수). 새 표현과 복습을 따로 고른다. 목표의 분모는 늘리지 않는다.
          p.left === 0 && !resume && (p.spareFresh > 0 || p.backlog > 0) ? h('div.row.goal-extra', { id: 'goal-extra' }, p.left === 0 && !resume && p.spareFresh > 0 ? btn(`새 표현 더 배우기 · ${Math.min(p.spareFresh, 3)}장`, () => begin(Math.min(p.spareFresh, 3)), 'sm grow', { id: 'more-new' }) : null, p.left === 0 && !resume && p.backlog > 0 ? btn(`복습 더 하기 · ${Math.min(p.backlog, MORE_REVIEW)}장`, () => begin(0, Math.min(p.backlog, MORE_REVIEW)), 'sm grow', { id: 'more-review' }) : null) : null, // 풀 카드가 하나도 없을 때는 '0 / 0장'을 적지 않는다.
          p.size > 0 ? h('div.goal-split', { id: 'goal-split' }, splitLine) : null,
          shortNote ? h('div.goal-short', { id: 'goal-short' }, `지금 풀 수 있는 카드 ${p.left}장(새 표현 ${p.freshLeft}장, 복습 ${p.reviewLeft}장). 목표를 채우려면 ${short}장을 더 담아 주세요.`) : null, p.backlog > 0 ? h('div.goal-backlog', { id: 'goal-backlog' }, p.left > 0 ? `오늘은 ${p.left}장만! 나머지 ${p.backlog}장은 천천히 해도 괜찮아요.` : `남은 복습 ${p.backlog}장은 천천히 해도 괜찮아요.`) : null, h('div.muted', { style: 'margin-top:6px' }, `복습 ${c.due}장 · 새 문장 ${c.fresh}개 · 미분석 ${c.unanalyzed}개`)),
        // 자랑 카드로 바로 가기: 진도 바로 아래에 늘 둔다(보조 동작. 학습 시작이 주 동작으로 남는다).
        // 7일·30일째에 오늘 실제로 푼 것이 있을 때만 기념 문구로 바꾼다. 어제까지의 기록은 축하하지 않는다.
        // 학습 이력이 없을 때는 자랑 카드 입구를 첫 실제 학습 뒤로 미룬다(수준 설정과 첫 표현 찾기가 먼저 보이게).
        !data.reviews.some((r) => r.first !== 'skipped') ? null : cardEntry(app, 'card-from-today', !data.reviews.some((r) => r.first !== 'skipped') ? '첫 카드를 미리 꾸며 보세요' : doneToday.length && (st === 7 || st === 30) ? `${st}일 연속 학습을 기념해요` : '연속 학습과 누적 풀이를 담아요'),
        // 내 업적: 가장 가까운(또는 고정한) 업적 하나를 보여주고, 누르면 수첩이 열린다.
        h(
          'button.spot',
          { type: 'button', id: 'open-book', onclick: () => app.go('book'), 'aria-label': '내 업적 열기' },
          h('span.tiny', { style: 'font-weight:800;color:var(--pri)' }, '내 업적 · 덕질 수첩'),
          spot ? [h('span.tiny', { style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:42%' }, spot.a.name), h('div.bar', h('i', { style: `width:${(spot.n / spot.a.goal) * 100}%` })), h('span.tiny', `${spot.n}/${spot.a.goal}`)] : h('span.tiny.grow', '수첩 열기'),
          h('span.tiny', '›'),
        ),
        h(
          'button.lvrow',
          { type: 'button', onclick: levelSheet, 'aria-label': '오늘의 추천 난도 자세히 보기' },
          h('span.tiny', '오늘의 추천 난도'),
          (['vocab', 'expression'] as const).map((d) => chip(`${DOMAIN_LABEL[d]} ${effectiveLevel(data.level[d])}`, 'pri')),
          h('span.tiny', '›'),
        ),
      ),
      h(
        'div.seg',
        kinds.map(([label, k]) =>
          h(
            'button' + (k !== null && filter === k ? '.on' : ''),
            {
              type: 'button',
              disabled: k === null,
              onclick: () => {
                app.scratch.kind = k;
                void app.render();
              },
            },
            label,
          ),
        ),
      ),
      // 문장을 찾고 담는 두 입구와 학습 시작 버튼은 화면 아래에 늘 보이게 둔다(스크롤하지 않아도 닿는다).
      h(
        'div.actionbar.home',
        // 무엇부터 누르면 되는지 한 줄로 알려 준다.
        pending
          ? h('p.cta-guide', { id: 'setup-card', 'data-step': levelDone(sset) ? 'method' : 'level' }, h('b', levelDone(sset) ? '표현 찾기 방식을 아직 고르지 않았어요. ' : '아직 영어 수준을 설정하지 않았어요. '), levelDone(sset) ? '한 단계만 더 하면 설정이 끝나요.' : '내 수준에 맞는 표현을 추천받아 보세요.')
          : newcomer
            ? null // (1.81.4) 첫 설정 뒤의 안내 문장은 뺐다: 위의 '첫 표현을 찾아볼까요?'와 아래 두 단추면 된다
            : h('p.cta-guide', { id: 'cta-guide' }, shortNote ? `지금 ${p.left}장을 풀 수 있어요. 목표를 채우려면 ${short}장을 더 담아 주세요.` : twoWays ? `목표까지 ${p.goalLeft}장 남았어요 · ${p.goalDone}/${p.target}장. 어디서 더 찾아볼까요?` : resume ? (resume.extra ? '목표는 이미 채웠어요. 더 하기로 한 묶음이 남아 있어요.' : '풀던 묶음이 남아 있어요. 이어서 풀어요.') : p.backlog > 0 && p.left > 0 ? (p.reviewLeft > 0 && p.freshLeft > 0 ? `오늘은 복습 ${p.reviewLeft}장 + 새 표현 ${p.freshLeft}장만! 나머지는 천천히 해도 괜찮아요.` : `오늘은 ${p.left}장만! 나머지는 천천히 해도 괜찮아요.`) : p.reviewLeft > 0 && p.freshLeft > 0 ? `오늘은 복습 ${p.reviewLeft}장과 새 표현 ${p.freshLeft}장을 섞어서 풀어요.` : p.reviewLeft > 0 ? `오늘 복습할 카드가 ${p.reviewLeft}장 있어요. 복습부터 하고, 새 표현은 ‘오늘의 표현 담기’에서 담아요.` : p.freshLeft > 0 ? '담아 둔 새 표현을 풀 차례예요.' : p.met ? '오늘 목표를 다 채웠어요. 더 하고 싶으면 아래에서 골라요.' : p.bundleDone ? `이번 묶음을 다 풀었어요. 목표까지 ${p.goalLeft}장 남았어요. ‘오늘의 표현 담기’에서 더 담아 볼까요?` : '지금 풀 카드가 없어요. 채팅에서 새 표현을 찾아 담아 보세요.'),
        findIsPrimary ? null : primary,
        !findIsPrimary && resume && resumeMain && resumeAgain ? h('div.tiny.center', { id: 'resume-again', style: 'margin-top:6px' }, `추가 연습 ${resumeAgain}장도 함께 나와요.`) : null,
        // 처음 쓰는 사람(담은 것이 없다): 채팅을 읽지 않는 [예문으로 체험]과 [채팅에서 표현 찾기]를 스크롤 없이 나란히 둔다. 한영 같이 보기는 그 아래의 작은 글자 버튼으로 남긴다.
        (newcomer || pending || emptyDay) && findIsPrimary
          ? [
              // (L29) 첫 설정을 마친 새 사용자: [채팅에서 표현 찾기](명시적으로 누른 뒤에만 채팅을 읽는다)와 [내장 예문으로 공부하기]를 나란히 둔다.
              // 예문이 준비돼 있지 않으면(자료가 없거나 채울 자리가 없으면) 예전처럼 [예문으로 체험]을 그 자리에 둔다.
              // 예문 자료가 아직 없으면(canExamples 가 거짓) 이전 배치를 그대로 쓴다: [예문으로 체험] + [오늘의 표현 담기].
              // (1.81.4) 기록 없이 하는 체험은 첫인사 화면에서만 제공한다(오늘 화면의 [기록 없이 체험] · [예문으로 체험]은 뺐다).
              ...(newcomer && !pending && canExamples
                ? [h('div.row', btn('채팅에서 표현 찾기', () => (delete app.scratch.find, app.go('find', { read: true })), 'pri grow big' + (glowDelay === undefined ? '' : ' first-glow'), glowAttr('first-find-chat')), btn('내장 예문으로 공부하기', () => (delete app.scratch.examples, app.go('examples')), 'grow big' + (glowDelay === undefined ? '' : ' first-glow'), glowAttr('first-examples')))]
                : [h('div.row', h('div.grow2', primary))]), // 주 단추 하나만 남아도 예전의 줄 묶음 안에 둔다(단추 모양 · 화살표 규칙이 그 묶음에 걸려 있다)
              h('div.row.cta-links', h('button.linkbtn.cta-more', { type: 'button', id: 'cta-bilingual', onclick: () => app.go('bilingual') }, '한영 같이 보기')),
            ]
          : twoWays
            ? // (1.78.0) 풀 카드가 없고 두 길(예문 · 채팅)이 열려 있을 때: 두 단추를 한 줄에 두고 한영 같이 보기는 글자 단추로 내린다(아래 영역이 목표를 가리지 않게).
              [
                // (L43) 채팅 우선: 첫(왼쪽) 보라색 단추가 [채팅에서 표현 더 찾기](직접 누른 것이므로 들어가서 최근 답변을 읽는다), 그 옆이 보조 단추인 내장 예문이다.
                // 두 단추는 한 줄에 둔다(세로로 쌓으면 320px 에서 아래 영역이 목표를 가린다). 좁은 줄이라 보조 단추의 글자는 줄이고 전체 이름은 화면 읽기용으로 둔다.
                h('div.row', h('div.grow2', btn('채팅에서 표현 더 찾기', () => (delete app.scratch.find, app.go('find', { read: true })), 'pri big', { id: 'open-collect' })), btn(`내장 예문 · 최대 ${exOffer}장`, () => (delete app.scratch.examples, app.go('examples')), 'grow', { id: 'more-examples', 'aria-label': `내장 예문으로 채우기 · 최대 ${exOffer}장` })),
                h('button.linkbtn.cta-more', { type: 'button', id: 'cta-bilingual', onclick: () => app.go('bilingual') }, '한영 같이 보기'),
              ]
            : [
                h('div.row', btn('한영 같이 보기', () => app.go('bilingual'), 'grow'), findIsPrimary ? h('div.grow2', primary) : btn('오늘의 표현 담기', () => app.go('find'), 'grow', { id: 'open-collect' })),
                // (1.76.0) 풀 카드가 남아 있어도: 목표에 빈자리가 있고 담지 않은 예문이 남아 있으면 예문으로 이어 갈 수 있다(채팅을 읽지 않는다).
                !newcomer && !pending && canExamples ? btn(`내장 예문으로 채우기 · 최대 ${shortEx > 0 ? shortEx : exOffer}장`, () => (delete app.scratch.examples, app.go('examples')), 'block', { id: 'more-examples', 'data-short': shortEx > 0 ? String(shortEx) : undefined }) : null,
              ],
      ),
    ),
  );
}
