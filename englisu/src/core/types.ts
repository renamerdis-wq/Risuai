/** 잉글리수 데이터 모델. 리수와 무관한 순수 타입만 둔다. */

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Cefr = (typeof LEVELS)[number];

export const DOMAINS = ['vocab', 'grammar', 'expression', 'reading'] as const;
export type Domain = (typeof DOMAINS)[number];

export const DOMAIN_LABEL: Record<Domain, string> = {
  vocab: '어휘',
  grammar: '문법',
  expression: '표현',
  reading: '독해',
};

/** YYYY-MM-DD (기기 현지 날짜) */
export type LocalDate = string;

export type KoSource = 'existing' | 'ai' | 'user';
/** confirmed: 대응 확인됨 · unconfirmed: 연결 확인 필요(출제 보류) · none: 번역 없음 */
export type LinkState = 'confirmed' | 'unconfirmed' | 'none';

export interface Sentence {
  id: string;
  /** 사용자가 고른 영어 원문 사본. 한글 책갈피는 빈 문자열. */
  en: string;
  ko?: string;
  koSource?: KoSource;
/** 정확한 문장 번역(ko)이 없을 때의 '문단 전체 해석'. 이 문장만의 번역이 아니다. 접어 둔 참고로만 보여 준다 */
  koPara?: string;
    link: LinkState;
  /** 작품 별칭 */
  work: string;
  savedAt: string;
  sample?: boolean;
  /** v0.5: 어디서 담았는지. chat = 리수 채팅에서, paste = 직접 붙여넣음. 없으면 이전 자료(구분 없음) */
  src?: 'chat' | 'paste' | 'example';
  /** 채팅·캐릭터 출처를 구분하는 불투명한 값(이름이나 본문이 아니다). 채팅에서 담은 문장에만 있다 */
  srcChat?: string;
  srcChar?: string;
  /** 출처 이름(캐릭터 이름이나 직접 붙인 별칭)과 채팅방 이름. 담는 순간의 값이거나 사용자가 붙인 값이다. 화면·백업에만 쓰고 자랑 카드·AI 요청에는 넣지 않는다 */
  srcName?: string;
  srcRoom?: string;
}

export interface ChoiceSpec {
  /** 문장 안에서 가릴 범위 */
  start: number;
  end: number;
  /** 정답 포함, 저장 순서는 의미 없음(출제 때 섞는다) */
  options: string[];
  correct: string;
}

export interface SrsState {
  /** 간격 단계 색인 (config.intervals). -1 = 아직 첫 학습 전 */
  stage: number;
  due?: LocalDate;
  learnedOn?: LocalDate;
  /** 단계가 마지막으로 바뀐 날. 같은 날 반복 정답으로 여러 단계 오르지 않게 한다. */
  lastGradedOn?: LocalDate;
}

export interface Card {
  id: string;
  sentenceId: string;
  /** 원문 속 정답 범위 */
  start: number;
  end: number;
  answer: string;
  meaningKo: string;
  hintKo?: string;
  usageKo?: string;
  register?: string;
  choice?: ChoiceSpec;
  /** 의미상 가능하다고 확인된 다른 답(원문 복원 성공과 따로 기록) */
  alternates?: string[];
  /** v0.4: 검증된 짧은 대상 구간(첫 빈칸). 원문 속 위치 */
  short?: { start: number; end: number };
  /** 사용자가 직접 고른 빈칸 범위 */
  blank?: { start: number; end: number };
  /** 다음에 낼 빈칸 단계(0 = 가장 짧게) */
  blankLevel?: number;
  /** (L45) blankLevel 을 어느 단계 방식으로 적었는지. 없으면 L45 이전의 데이터다 */
  blankVer?: number;
  /** 긴 표현도 전체 복원까지 넓힐지(사용자 선택) */
  fullRestore?: boolean;
  /** 예상 오답별 설명 */
  feedback?: { target: string; answer: string; tipKo: string }[];
  /** 핵심 단어가 왜 쓰였는지: 품사와 문맥상의 뜻(한두 문장) */
  noteKo?: string;
  /** 짧은 예문 */
  example?: { en: string; ko: string };
  /**
   * (L41 개정) 학습용 번역: 이 카드의 원문 · 표현 · 뜻에 맞춰 받은 한 문장(문장의 기존 번역과 따로 둔다).
   * for 는 받을 때의 원문 · 표현 · 뜻의 지문이다: 뜻이나 원문이 바뀌면 맞지 않으므로 낡은 해석을 쓰지 않는다.
   */
  studyKo?: { ko: string; start?: number; end?: number; for: string };
  /** dict = 내장 사전에서 찾은 표현(v0.7.1 시험) */
  source: 'manual' | 'ai' | 'sample' | 'dict';
  /** 내장·개인 사전의 표현 ID와 의미 ID, 만들 당시의 사전 개정 번호(선택. 이전 카드에는 없다) */
  exprId?: string;
  senseId?: string;
  /** (L34) 내장 낱말의 품사별 풀이 가운데 고른 선택지 ID(뜻 단위로 중복을 가리는 데 쓴다. 이전 카드에는 없다) */
  optId?: string;
  dictRev?: number;
  analysisVersion?: string;
  /** AI가 추정한 난도. 출제 배분 참고용이며 실력 측정에는 쓰지 않는다. */
  estLevel?: Cefr;
  active: boolean;
  /** 이미 아는 표현 → 자동 출제 중단 */
  known: boolean;
  /** (L29) 내장 예문에서 담은 카드: 그 예문의 고정 ID(같은 예문을 다시 권하지 않는 데 쓴다) */
  exampleId?: string;
  createdAt: string;
  srs: SrsState;
}

export type FirstResult = 'correct' | 'wrong' | 'revealed' | 'skipped' | 'alternate';

export interface ReviewLog {
  cardId: string;
  at: string;
  date: LocalDate;
  mode: 'choice' | 'recall';
  first: FirstResult;
  hint: boolean;
  /** 기록 뒤의 단계와 다음 복습일 */
  stage: number;
  nextDue?: LocalDate;
  /** 새 카드 첫 학습인지 */
  fresh: boolean;
  /** v0.4: 이번에 가린 구간의 글자 수·단계(통계용) */
  blankLevel?: number;
  /** 도움의 종류 */
  help?: ('hint' | 'choice' | 'reveal' | 'alternate')[];
}

export interface BankOption {
  id: string;
  text: string;
}
export interface BankItem {
  id: string;
  domain: Domain;
  level: Cefr;
  q: string;
  prompt: string;
  options: BankOption[];
  answer: string;
  explain: string;
  review: 'reviewed' | 'draft';
}

export type ResponseKind = 'correct' | 'wrong' | 'unknown';

export interface DiagResponse {
  itemId: string;
  domain: Domain;
  /** 실제 출제한 난도 */
  level: Cefr;
  kind: ResponseKind;
  at: string;
}

export interface DiagSession {
  bankVersion: string;
  startedAt: string;
  responses: DiagResponse[];
  /** 지금 화면에 낸 문항(응답 전). 닫았다 열어도 같은 문항으로 이어간다. */
  pending?: { itemId: string; domain: Domain; level: Cefr; order: string[] };
  done: boolean;
  /** 문항 부족으로 결과를 보류한 영역 */
  held: Domain[];
}

export interface CheckResponse {
  itemId: string;
  level: Cefr;
  /** 1 · 0.5 · 0 */
  score: number;
  at: string;
}

export interface DomainLevel {
  /** 앱이 측정한 추천 난도 */
  measured?: Cefr;
  provisional: boolean;
  basis?: { kind: 'diagnostic' | 'checkup'; count: number };
  /** 사용자가 고정한 난도 */
  manual?: Cefr;
  /** 현재 추천 난도에서 모으는 점검 묶음 */
  batch: CheckResponse[];
  /** 이번 평가 이력에서 이미 본 문항 */
  usedItemIds: string[];
  history: { at: string; kind: 'diagnostic' | 'checkup' | 'manual' | 'unpin'; from?: Cefr; to?: Cefr; note?: string }[];
}

export type LevelState = Record<Domain, DomainLevel>;

export interface StatRecord {
  date: LocalDate;
  familiar: number;
  learning: number;
  unmeasured: number;
  total: number;
}

export interface StatBaseline {
  id: string;
  work: string;
  name: string;
  createdAt: string;
  ruleVersion: string;
  /** 단어별 등장 횟수. 통계용 원문은 따로 보관하지 않는다. */
  counts: Record<string, number>;
  excluded: string[];
  sentenceIds: string[];
  records: StatRecord[];
}

export type StorageChoice = 'temp' | 'device' | 'save';

export interface Settings {
  /** 하루에 배울 새 표현 몫(하루 총량 안에서) */
  dailyNew: number;
  /** 하루 총량(새 표현 + 복습). 없으면 아직 고르지 않은 것: 예전 새 표현 수를 지키고 10장 이상으로 본다 */
  dailyTotal?: number;
  /** 분석 방식: off = 외부 분석 안 함 */
  provider: 'off' | 'risu';
  /** 리수의 어느 모델을 쓸지: 보조 모델 또는 메인 모델 */
  modelMode: 'sub' | 'main';
  /** (선택) 전송 전 화면에 보여줄 제공자·모델 이름 메모 */
  providerLabel: string;
  /** 전송용 사본에서 가릴 이름 */
  maskNames: string[];
  sideBySide: boolean;
  /** 한영 같이 보기 배치: 위아래 · 좌우 · 한국어만 */
  biMode: 'stack' | 'side' | 'ko';
  theme: 'auto' | 'light' | 'dark';
  /** 화면 색(색과 버튼 장식만 바꾼다. 방 · 친구 · 의상 · 밝기와는 따로다). 없으면 달빛 */
  palette?: 'moon' | 'forest' | 'berry';
  onboarded: boolean;
  savedNoticeShown: boolean;
  defaultWork: string;
  /** (1.99.0) 채팅마다 쓴 작품 이름(채팅 구분값 → 이름). 이름이나 본문이 아니라 불투명한 구분값이 열쇠다 */
  workByChat?: Record<string, string>;
  /** 출처 이름을 어떻게 다룰지. read = 담을 때 리수에서 읽어 적는다, alias = 직접 붙인 별칭만, hide = 보이지 않는다. 정하지 않았으면 alias 처럼 동작하고 단어장에서 한 번 묻는다 */
  sourceNames?: 'read' | 'alias' | 'hide';
  /** 선물이 도착했을 때 알림 창을 자동으로 보여 줄지(기본은 보여 준다). 꺼도 방석 옆 상자로 열 수 있다 */
  giftPopup?: boolean;
  /** 잉수가 부를 이름(선택). 없으면 호칭을 생략한다 */
  nickname?: string;
  friendNames?: Record<string, string>;
  /** 해설·추가 예문 생략(예전 이름: 절약 모드): 예상 오답 설명과 예문을 요청하지 않는다 */
  aiLean: boolean;
  /**
   * AI를 켰을 때의 방식(v0.7.1). provider 가 'off' 면 '기기에서만'이다.
   * saver = 필요한 문장만 AI(기기에서 못 찾은 문장 중 직접 고른 것만 보낸다), deep = AI 심화(기존 동선).
   * 값이 없으면 기존 사용자이므로 deep 으로 본다.
   */
  aiMode?: 'saver' | 'deep';
  /** '필요한 문장만 AI'로 바꿔 보라는 제안을 이미 보여 줬는지(한 번만 묻는다) */
  saverAsked?: boolean;
  /** 첫인사를 본 적이 있는지(신규 사용자에게 한 번). 첫 학습을 마쳤는지와는 따로다 */
  helloSeen?: boolean;
  /** (L32) 첫 학습 안내의 빛은 한 번만 보인다(말풍선은 첫 실제 학습 전까지 남는다) */
  firstGlow?: boolean;
  /** (L32) 오늘의 표현 담기의 보기 방식: 표현 목록(기본) · 문장으로 보기. 마지막에 고른 것을 기억한다 */
  findView?: 'term' | 'sentence';
  /** (L42-1) 표현 목록에서 줄마다 원문과 번역을 펼쳐 둘지(전체 펼치기 · 전체 접기의 마지막 선택). 정하지 않았으면 펼친다 */
  findExpand?: boolean;
  /** L23 · 첫 설정의 세 가지를 따로 관리한다. 값이 없으면(이전 판의 자료) 끝낸 것으로 본다. 새 사용자가 첫 화면을 떠날 때 false 로 적는다 */
  levelSet?: boolean;
  methodSet?: boolean;
  /** (L29) 받았지만 아직 알리지 않은 시즌 배지(지급은 이미 끝났다. 첫 실제 학습 묶음을 마친 뒤 한 번 알린다) */
  badgeNotice?: { id: string; key: string; name: string; gift: string; acorns: number }[];
  /** 예문 체험을 해 봤다는 표시만(문제 · 정오답 · 학습 기록은 남기지 않는다) */
  triedSample?: boolean;
  /** 방의 첫 만남 안내("머리를 톡 눌러 줄래?")를 닫았는지 */
  meetGuideOff?: boolean;
  /** 첫 쓰다듬기 뒤의 교감 체험(볼 콕 → 꼬리 톡 → 머리 쓱쓱 → 꼬옥 안기)에서 마친 단계 수. 4면 끝. 없으면 시작하지 않은 것 */
  meetTour?: number;
  /** 퀴즈에서 낱말을 눌러 뜻을 본 적이 있는지(첫 안내를 다시 보여 주지 않는다) */
  wordTapSeen?: boolean;
  /** 번역 플러그인이 쓰는 태그 이름 */
  transTags: string[];
}

export interface AnalysisCacheEntry {
  key: string;
  at: string;
  /** 검증을 통과한 후보만 보관 */
  result: unknown;
  /**
   * (2.8.0) AI 추천: 어느 문장들의 결과인지(문장마다의 해시. 원문은 적지 않는다).
   * 같은 채팅에 그 문장들이 그대로 있으면 [저장된 AI 추천 다시 보기]로 요청 없이 다시 연다. 없으면(이전 버전의 저장분) 그 단추는 나오지 않는다.
   */
  sents?: string[];
  /** (2.8.0) sents 와 같은 순서의, 요청 때의 문장 번호(결과 안의 번호를 지금 번호로 바꾸는 데 쓴다) */
  ns?: string[];
  /** (2.8.0) 그 추천을 받은 채팅(채팅 키의 해시. 이름이나 본문은 적지 않는다): 다른 채팅에서는 다시 보기로 열지 않는다 */
  chat?: string;
}

export interface SessionState {
  date: LocalDate;
  queue: string[];
  done: string[];
  retry: string[];
  skipped: string[];
  kind: 'review' | 'new' | 'mixed';
  /** 하루 계획으로 만든 묶음인지(진행 표시를 하루 계획 기준으로 한다) */
  plan?: boolean;
  /** 목표를 채운 뒤 더 하기로 시작한 묶음: 추가 복습 · 새 표현 더 배우기(이어 풀 때 구별해 적는다) */
  extra?: 'review' | 'new';
  /** (L39) 배운 표현 떠올리기 묶음: 풀어도 복습 단계 · 예정일을 바꾸지 않는다 */
  recall?: boolean;
}

export interface Acorns {
  total: number;
  /** 한 번만 주는 보상의 이름(중복 지급 방지) */
  bonuses: string[];
  /** 마지막으로 도토리를 받은 날 */
  lastOn?: LocalDate;
  /** 도토리 기능 이전 자료의 소급을 마쳤는지 */
  migrated?: boolean;
  /**
   * 일일 목표를 달성한 날(도토리 도장). 한 번 찍힌 도장은 목표를 바꾸거나 도토리를 써도 사라지지 않는다.
   * undefined 면 아직 옮기지 않은 이전 자료다.
   */
  goalDays?: LocalDate[];
}

export interface AppData {
  formatVersion: number;
  sentences: Sentence[];
  cards: Card[];
  reviews: ReviewLog[];
  level: LevelState;
  diag?: DiagSession;
  /** 완료한 진단 응답 이력(해설 보기용) */
  diagHistory: DiagResponse[];
  baselines: StatBaseline[];
  settings: Settings;
  cache: AnalysisCacheEntry[];
  session?: SessionState;
  acorns: Acorns;
  /** 잉수 돌봄(v0.6): 마지막 식사·목욕·교류 시각. 없으면 아직 시작하지 않은 것 */
  care?: import('./care').CareState;
  /** 뜻 확인에서 남긴 개인 뜻과 다시 묻지 않기(v0.7). 없으면 없는 대로 */
  lexUser?: import('./lexUser').LexUser;
  /** 덕질 수첩(v0.5): 해금한 업적과 집계. 없으면 아직 옮기지 않은 이전 자료 */
  book?: import('./book').BookState;
  /** 잉수 탐정단: 해결한 사건과 수사 자리. 없으면 아직 시작하지 않은 것 */
  detective?: import('./detective').DetectiveState;
  /** 꾸미기 상점: 보유·장착·구매 기록 */
  shop: import('./shop').ShopState;
}
