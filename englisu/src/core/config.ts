import type { Cefr, Domain } from './types';

/**
 * 학습 규칙의 계수와 경계값. 기획서 v0.3의 제안값이며 바꿀 때는 version 을 올린다.
 */
export const CONFIG = {
  version: 'rules-2026.12-1',
  formatVersion: 1,
  bankVersion: 'bank-2026.12-1',
  promptVersion: 'prompt-2026.12-4',
  statsRuleVersion: 'stats-1',
  /** 복습 간격(일) */
  intervals: [1, 3, 7, 14, 30],
  recent: { answers: 5, perAnswer: 2, total: 10 },
  /** (L44) 바로 담기 · AI 추천 각각 최대 5개(3 → 5). 모자라도 자동으로 더 요청하지 않는다 */
  /**
   * AI 추천. max: 한 번에 AI에게 받는 최대 수(문장당 하나). show: 목록에 한 번에 보이는 수([추천 더 보기]로 이만큼씩 더 본다) ·
   * 내장 사전의 바로 담기 수. (2.9.0) 이미 담은 표현이 섞여 와도 남는 것이 있도록 받는 수와 보이는 수를 나눴다.
   */
  recommend: { max: 10, show: 5 },
  analyze: { perSentence: 2 },
  daily: { defaultNew: 3 },
  defaultLevel: 'A2' as Cefr,
  diagnostic: { vocab: 8, grammar: 5, expression: 4, reading: 3 } as Record<Domain, number>,
  checkup: { perRound: 5, batch: 10, up: 0.85, down: 0.5 },
  /** 최근 새 문제 20장 기준 난도 배분: 현재 단계 대비 차이 → 목표 장수 */
  distribution: { window: 20, target: { '-1': 4, '0': 10, '1': 5, '2': 1 } as Record<string, number> },
  mastery: { dates: 2, spanDays: 7 },
  /** 이 단어 수를 넘으면 문제에서 짧은 절만 먼저 보여준다 */
  longSentenceWords: 18,
  /** 도토리 보상 */
  acorns: { perCard: 1, diagFirst: 5 },
  /**
   * 계절 무료 이용 달력(v0.5). 해마다 반복하고 양 끝 날짜를 포함한다(기기 현지 달력).
   * 크리스마스 전후는 사용자 결정, 나머지 날짜는 조정 가능한 기본값이다.
   */
  seasons: [
    { id: 'spring', item: 'theme.spring', from: [3, 25], to: [4, 10], name: '벚꽃 서재' },
    { id: 'summer', item: 'theme.day', from: [7, 15], to: [7, 31], name: '햇살 도서관' },
    { id: 'fall', item: 'theme.fall', from: [10, 20], to: [11, 5], name: '단풍 호숫가' },
    { id: 'winter', item: 'theme.xmas', from: [12, 18], to: [1, 1], name: '크리스마스 이브' },
  ],
  /** 돌봄(v0.6): 모습이 바뀌는 경과 시간(시간 단위). 체험하며 조정할 초깃값 */
  care: { hungry: [12, 24], dirty: [24, 48], tired: [24, 48, 72] },
  /** 추가 보상(v0.5, 조정 가능한 기본값). 각 1회 */
  rewards: { firstStudy: 20, dailyGoal: 5, streak7: 15, streak30: 50 },
  /** 겨울 한정 기념장(겨울마다 각 1회). day 는 [월, 일] */
  winter: {
    visit: 10,
    ownerGift: 20,
    xmasDay: { day: [12, 25], acorns: 20 },
    yearEnd: { day: [12, 31] },
    newYear: { day: [1, 1], acorns: 20 },
    snowCards: 10,
    snowItem: 'effect.snow',
  },
  /** 아직 열지 않은 학습 유형. 구현되면 true 로 바꾼다. */
  features: { /** (2.10.1) 리수서재의 작품 통계: 숨긴다(무엇을 재는지 알기 어려워 쓰이지 않았다). 화면과 저장된 기준은 그대로 두고 들어가는 단추만 없앤다 */ workStats: false, /** (L34) 뜻 확인 구역을 접어 둔다(바로 담을 표현이 있을 때). 개발 화면의 예전 시험은 cffold=off 로 편다 */ confirmFolded: true, /** (L42-1) 표현 목록의 줄마다 원문과 번역을 처음부터 펼쳐 둔다. 개발 화면의 예전 시험은 expand=off 로 접은 채 시작한다 */ expandRows: true, /** (L44) 표현 담기 목록은 정답을 가린 '빈칸으로 고르기'로 시작한다. 개발 화면의 예전 시험은 blank=off 로 단어와 뜻부터 본다 */ blankPick: true, /** (L32) 첫 학습 안내(말풍선 · 한 번의 빛). 개발 화면의 다른 시험은 firstguide=off 로 끈다 */ firstGuide: true, /** 기기 사전으로 표현 찾기(v0.7). 끄면 예전 후보 목록부터 보여 준다 */ localLexicon: true, /** 잉수가 먼저 준비하는 선물(계절 선물, 친밀도 편지). 첫 답례는 이것과 무관하게 동작한다 */ ingsuGifts: true, /** 선물 도착 알림 창을 자동으로 띄운다(사용자가 설정에서 끌 수 있다) */ /** (L25) [오늘의 표현 담기]에 들어가도 채팅을 읽지 않고, 안의 [채팅에서 표현 찾기]를 눌러야 읽는다 */ findIntro: true, giftPopup: true, /** 선물 도착 창을 저절로 띄울지의 기본값(L25: 기본은 끔. 설정에서 켠 사람만 저절로 뜬다) */ giftPopupDefault: false, /** 표현이 모자랄 때 낱말 후보를 뜻 확인 목록에 더한다(묶음당 최대 3개) */ localWords: true, /** 기존 사용자에게 하루 학습량을 한 번 묻는다 */ planAsk: true, /** 채팅 화면의 작은 잉수를 기본으로 켠다(처음 한 번 리수의 권한 창이 뜬다) */ floatDefault: true, /** 신규 사용자에게 오늘 화면에서 첫인사를 한 번 보여 준다 */ hello: true, grammar: false, listening: false },
  /** 상점 아이템을 manifest 의 enabled 와 다르게 켜거나 끌 때 쓴다(예: { 'effect.crown': true }) */
  shopFlags: {} as Record<string, boolean>,
} as const;
