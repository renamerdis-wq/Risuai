import { setExamples } from '../core/examples';
import { ensureSample } from '../ui/sample';
import { startSession } from '../core/store';
/**
 * 가상 채팅으로 여는 개발 화면. 실제 플러그인과 같은 화면 코드를 쓰고,
 * 리수 연결부(Host)만 가짜로 바꿔 끼운다. e2e 시험도 이 화면을 쓴다.
 *   ?chat=en|gigatrans|enko|merged|ko|mixed|broken|userlast|empty|streaming
 *   ?date=2026-12-24   (시계 고정)
 *   ?season=off        (계절 무료 기간·기념장 끄기)
 *   ?float=grant|deny  (리수 본화면 접근 흉내: 플로팅 잉수 시험)
 *   ?ai=ok|fail|bad|slow|blocked|key
 */
import type { ChatMessage } from '../core/analysis';
import { seededRng } from '../core/dates';
import { FloatManager } from '../float/manager';
import { mockChatPage, mockDoc, mockStats } from './mockDoc';
import { setSeasonCalendar } from '../core/season';
import type { KV } from '../core/store';
import type { Host } from '../risu/host';
import { CONFIG } from '../core/config';
import { createApp } from '../ui';
import { mascot, studyBanner } from '../ui/mascot';
import { debug as spriteDebug } from '../ui/spritePlayer';
import { cannedRecommend, FIXTURES } from './fixtures';
import { attachExternal } from '../core/extTrans';
import { TRIO_SEQUENCE } from '../ui/trioMotion';
import { berryRun } from '../ui/berryMotion';
import { TOUCH_SETS } from '../ui/touchMotion';

const params = new URLSearchParams(location.search);

class LocalKV implements KV {
  constructor(private ns: string) {}
  async get(key: string) {
    return localStorage.getItem(this.ns + key);
  }
  async set(key: string, value: string) {
    if ((window as any).__dev.quotaFull) throw new Error('QuotaExceededError');
    localStorage.setItem(this.ns + key, value);
  }
  async remove(key: string) {
    localStorage.removeItem(this.ns + key);
  }
}

const dev = ((window as any).__dev = {
  /** 시험용: 내장 예문 묶음을 바꾼다(L29. 앱에 들어 있는 예문은 examples.json 하나다) */
  setExamples,
  /** 시험용: 예문 카드 한 장으로 학습을 연다(L23부터 앱의 첫 화면은 일반 학습에 예문을 넣지 않는다) */
  /** 시험용: 지정한 카드만으로 묶음을 시작한다 */
  sessionOf: (app: any, ids: string[]) => { app.store.data.session = startSession(app.store.data, app.store.today(), { only: ids }); },
  sampleSession: (app: any) => { const card = ensureSample(app.store.data, app.store.now()); app.store.data.session = startSession(app.store.data, app.store.today(), { only: [card.id] }); return card.id; },
  /** 시험용: 승인된 9칸 재생 순서 */
  TRIO: TRIO_SEQUENCE,
  /** 딸기 V6 대기 동작의 시작 시각(시험에서 at 을 옮겨 원하는 칸으로 간다) */
  berry: berryRun,
  /** 시험용: 옷마다의 교감 순서와 대사 */
  TOUCH: TOUCH_SETS,
  chat: params.get('chat') || 'en',
  date: params.get('date') || '',
  ai: params.get('ai') || 'ok',
  nameReads: 0,
  requests: [] as ChatMessage[][],
  /** ai=hold: 답을 쥐고 있다가 release(방식)로 보낸다(지연 응답 시험. 방식: ok · bad · fail · long) */
  held: [] as ((how: string) => void)[],
  release(how = 'ok') {
    const n = this.held.length;
    this.held.splice(0).forEach((r: (how: string) => void) => r(how));
    return n;
  },
  closed: 0,
  open: true,
  permissionAsked: 0,
  hour: 10,
  // 주소의 shift=시간: 껐다 켠 뒤에도 같은 가상 시각으로 이어서 볼 때 쓴다(시험 전용)
  shiftH: Number(params.get('shift') || 0),
  mockStats,
  quotaFull: false,
  app: null as unknown,
});

const floatMode = params.get('float');
const clock = () => {
  if (!dev.date) return new Date();
  const [y, m, d] = dev.date.split('-').map(Number);
  // shiftH: 가상으로 흘려보낸 시간(돌봄 시험용). 배포판에는 시간을 바꾸는 기능이 없다.
  return new Date(new Date(y, m - 1, d, dev.hour, 0, 0).getTime() + dev.shiftH * 3600000);
};

const host: Host = {
  async readChat() {
    // 실제 플러그인처럼 번역은 따로 찾는다(findTranslation).
    (dev as any).chatReads = ((dev as any).chatReads || 0) + 1; // 시험용: 채팅을 읽은 횟수
    if (!FIXTURES[dev.chat]) return null;
    // 가상 채팅도 실제처럼 읽는다: 다른 번역 플러그인의 기록(가상 scriptstate)이 있으면 같은 함수로 붙인다.
    // liveChat 은 시험에서 재번역 · 원문 수정 · 스와이프를 흉내 내려고 바꿀 수 있는 사본이다.
    const w = window as any;
    // (시험이 도중에 가상 채팅을 바꾸면 사본도 새로 뜬다)
    if (!w.__liveChat || w.__liveKey !== dev.chat) ((w.__liveChat = structuredClone(FIXTURES[dev.chat])), (w.__liveKey = dev.chat));
    const live = w.__liveChat as any;
    const snap = { ...structuredClone(live), translations: undefined } as any;
    delete snap.scriptstate;
    await attachExternal(snap.messages, live.messages.map((m: any) => ({ chatId: m.id, data: m.data, __yumi_tr: m.__yumi_tr })), live.scriptstate).catch(() => undefined);
    return snap;
  },
  async findTranslation(data) {
    await new Promise((r) => setTimeout(r, Number(params.get('trdelay') || 300)));
    return FIXTURES[dev.chat]?.translations?.[data] ?? null;
  },
  async chatKey() {
    (dev as any).chatKeyReads = ((dev as any).chatKeyReads || 0) + 1; // 시험용: 지금 어느 채팅인지 물은 횟수(본문은 읽지 않는다)
    return FIXTURES[dev.chat]?.key ?? null;
  },
  // 출처 이름(가상): 부른 횟수를 세어, '읽어서 적기'가 아닐 때는 부르지 않는지 시험한다
  async sourceNames() {
    dev.nameReads++;
    const f = FIXTURES[dev.chat];
    return f?.key ? { key: f.key, char: params.get('char') || 'Mina', room: f.title || '비 오는 날의 약속' } : null;
  },
  async close() {
    dev.closed++;
    document.body.setAttribute('data-closed', String(dev.closed));
    // 플로팅 시험에서는 실제처럼 플러그인 화면을 숨긴다
    if (floatMode) {
      (document.getElementById('app') as HTMLElement).style.display = 'none';
      dev.open = false;
    }
  },
  // ?float=grant|deny : 리수 본화면 접근을 흉내 낸다(없으면 지원하지 않는 호스트)
  rootDoc: floatMode
    ? async () => {
        dev.permissionAsked++;
        return floatMode === 'grant' ? mockDoc() : null;
      }
    : undefined,
  adapters: { device: new LocalKV('dev:'), save: new LocalKV('save:') },
  provider: {
    id: 'mock',
    async send(messages) {
      dev.requests.push(messages);
      // ai=hold: 시험이 release() 할 때까지 답하지 않는다(늦게 오는 답 · 응답 없는 요청)
      const how = dev.ai === 'hold' ? await new Promise<string>((r) => dev.held.push(r)) : '';
      if (how === 'fail') throw new Error('network down');
      if (how === 'bad') return 'Sure! Here are some ideas: 1) let out a sigh';
      if (how === 'junk') {
        // 형식은 JSON이지만 쓸 수 없는 후보뿐인 답: 단독 대명사 · 문장 전체 인용 · 원문에 없는 인용
        const ss = JSON.parse(messages[messages.length - 1].content.slice(messages[messages.length - 1].content.lastIndexOf('\n') + 1)).sentences as { id: string; en: string }[];
        const long = ss.find((x) => x.en.split(/\s+/).length >= 4) || ss[0];
        const pro = ss.map((x) => ({ x, w: (x.en.match(/\b(?:She|He|It|They|We|I|You|him|her|them|it)\b/) || [])[0] })).find((y) => y.w);
        return JSON.stringify([...(pro ? [{ sentenceId: pro.x.id, quote: pro.w, meaningKo: '그' }] : []), { sentenceId: long.id, quote: long.en, meaningKo: '문장 전체' }, { sentenceId: ss[0].id, quote: 'not in the text at all', meaningKo: '없음' }]);
      }
      if (how === 'empty') return '[]';
      if (how === 'trjunk') {
        // (L41 개정) 추천은 정상이고 학습용 번역만 이상한 답: 영어 그대로 · JSON 조각 · 지나치게 긴 글
        const list = JSON.parse(cannedRecommend(messages[messages.length - 1].content)) as any[];
        const bad = ['This is not Korean at all.', '{"ko":"조각"}', '길다 '.repeat(400)];
        return JSON.stringify(list.map((o, i) => ({ ...o, studyTranslationKo: bad[i % bad.length] })));
      }
      if (how === 'trplain') {
        // (L41 개정) 표식이 없거나 여럿인 해석: 글은 쓰되 강조는 하지 않아야 한다
        const list = JSON.parse(cannedRecommend(messages[messages.length - 1].content)) as any[];
        return JSON.stringify(list.map((o, i) => ({ ...o, studyTranslationKo: i % 2 ? `[[${o.meaningKo}]] 표식이 [[둘]]인 해석이에요.` : `${o.meaningKo} 표식이 없는 해석이에요.` })));
      }
      if (how === 'long') {
        // 합성한 긴 정상 응답(16,850자쯤): 한 후보의 설명이 아주 길다
        const base = JSON.parse(cannedRecommend(messages[messages.length - 1].content));
        const list = Array.isArray(base) ? base : base.results || base.candidates || [];
        if (list[0]) list[0].usageKo = '길게 덧붙인 설명 '.repeat(1700).slice(0, 16500);
        return JSON.stringify(base);
      }
      if (dev.ai === 'slow') await new Promise((r) => setTimeout(r, 1500));
      else if (!how) await new Promise((r) => setTimeout(r, 120));
      if (dev.ai === 'fail') throw new Error('network down');
      if (dev.ai === 'blocked') throw new Error('Plugin calls are blocked by the caller.');
      // 가짜 키와 가상 대사가 든 오류: 어디에도 남지 않아야 한다
      if (dev.ai === 'key') throw new Error('401 Authorization: Bearer sk-test-FAKE-0000 while sending "The lighthouse keeper whispered."');
      if (dev.ai === 'bad') return 'Sure! Here are some ideas: 1) let out a sigh';
      // 한 문장 번역 요청(시험용 답): ai=trbad 이면 번역이 아닌 답을 돌려준다
      if (/translate one English sentence/.test(messages[0].content)) return dev.ai === 'trbad' ? 'Sure, here is the translation you asked for.' : '"가게가 문을 닫은 날, 미나는 잠시 간판을 바라보았다."';
      // (L42-3) 학습용 번역만 따로 부탁하는 요청(시험용 답): ai=stbad 이면 해석이 아닌 답, ai=stplain 이면 표식이 없는 해석
      if (/write a study translation/.test(messages[0].content)) {
        const ask = JSON.parse(messages[1].content) as { meaningKo: string };
        if (dev.ai === 'stbad') return '{"studyKo":"Sorry, I cannot do that."}';
        return JSON.stringify({ studyKo: dev.ai === 'stplain' ? `${ask.meaningKo} 표식 없이 온 모의 해석이에요.` : `[[${ask.meaningKo}]] 따로 받은 모의 해석이에요.` });
      }
      // 뜻 확인 요청(시험용 답): ai=scnone 이면 "맞는 후보 없음", ai=scbad 이면 형식이 아닌 답
      if (/check dictionary meanings/.test(messages[0].content)) {
        if (dev.ai === 'scbad') return 'I think the first one is fine.';
        // (L41 개정) 학습용 번역을 부탁받았으면 지어낸 해석을 붙인다(시험용 답)
        const wantStudy = /"studyKo"/.test(messages[0].content);
        if (dev.ai === 'scnone') return JSON.stringify({ fit: 0, ko: '손에 쥐다', why: '사전 후보와는 조금 다른 동작이에요.', ...(wantStudy ? { studyKo: '그는 그것을 [[손에 쥐었다]].' } : {}) });
        const cands = (JSON.parse(messages[1].content).candidates || []) as { n: number; ko: string }[];
        const hit = cands.find((c) => c.ko.includes('집')) || cands[0];
        return `Here you go.\n{"fit":${hit.n},"ko":${JSON.stringify(hit.ko)},"why":"탁자에서 물건을 손으로 드는 장면이에요."}`;
      }
      return cannedRecommend(messages[messages.length - 1].content);
    },
  },
  async theme() {
    return (params.get('theme') as 'dark' | 'light' | null) || null;
  },
  async describe() {
    return { platform: '가상 채팅', saveMethod: 'localStorage', syncNote: '개발 화면에서는 브라우저 localStorage 에 저장돼요.' };
  },
};

// 검토 중인 아이템을 개발 화면에서만 켜 본다: ?crown=1
if (params.get('crown')) CONFIG.shopFlags['effect.crown'] = true;
(dev as any).mascot = mascot;
(dev as any).banner = studyBanner; // 장면을 서재에 올려 눈으로 확인하는 용도
(dev as any).sprites = spriteDebug;
// ?season=off : 계절 무료 기간과 기념장을 끈다(계절과 무관한 시험용)
if (params.get('season') === 'off') setSeasonCalendar([]);
// ?examples=off : 내장 예문 없이(L29 이전의 첫 화면. 예문과 무관한 시험용)
if (params.get('examples') === 'off') setExamples([]);
// lex=off: 기기 사전 찾기를 끄고 예전 후보 목록부터 보는 시험용
if (params.get('lex') === 'off') (CONFIG.features as { localLexicon: boolean }).localLexicon = false;
// gifts=off: 잉수가 먼저 준비하는 선물(계절·친밀도 편지)을 끈다(돌봄 그림을 보는 기존 시험용)
if (params.get('gifts') === 'off') (CONFIG.features as { ingsuGifts: boolean }).ingsuGifts = false;
// giftpop=off: 선물 도착 알림 창을 자동으로 띄우지 않는다(다른 것을 보는 시험이 창에 가리지 않게)
// floatdefault=on 일 때만 작은 잉수를 처음부터 켜려고 한다(다른 시험은 꺼진 상태에서 시작한다)
if (params.get('floatdefault') !== 'on') (CONFIG.features as { floatDefault: boolean }).floatDefault = false;
// findintro=on 일 때만 [오늘의 표현 담기]의 첫 안내 화면을 거친다(기존 시험은 들어가자마자 읽는 상태에서 시작한다)
if (params.get('findintro') !== 'on') (CONFIG.features as { findIntro: boolean }).findIntro = false;
// planask=on 일 때만 하루 학습량 확인 창을 띄운다(다른 시험이 창에 가리지 않게 기본은 끔)
if (params.get('planask') !== 'on') (CONFIG.features as { planAsk: boolean }).planAsk = false;
// hello=on 일 때만 신규 사용자의 첫인사를 재생한다(다른 시험은 평소 대기 모습에서 시작한다)
if (params.get('hello') !== 'on') (CONFIG.features as { hello: boolean }).hello = false;
// cffold=off 이면 뜻 확인 구역을 늘 펴 둔다(그 구역의 줄을 바로 누르는 예전 시험용)
if (params.get('cffold') === 'off') (CONFIG.features as { confirmFolded: boolean }).confirmFolded = false;
// expand=off 이면 표현 목록의 줄을 접은 채 시작한다(접힌 목록을 전제로 한 예전 시험용. 실제 기본은 펼침이다)
if (params.get('expand') === 'off') (CONFIG.features as { expandRows: boolean }).expandRows = false;
// picks=3 이면 바로 담기 · AI 추천의 상한을 예전의 세 개로 둔다(세 장짜리 묶음을 전제로 한 예전 시험용. 실제 기본은 다섯 개다)
if (params.get('picks')) ((CONFIG.recommend as { max: number }).max = Number(params.get('picks')) || CONFIG.recommend.max), ((CONFIG.recommend as { show: number }).show = CONFIG.recommend.max);
// stats=on 이면 숨겨 둔 작품 통계 단추를 보인다(그 화면이 열리는지 보는 시험용. 실제 기본은 숨김이다)
if (params.get('stats') === 'on') (CONFIG.features as { workStats: boolean }).workStats = true;
// blank=off 이면 표현 담기 목록을 '단어와 뜻 보기'로 시작한다(표현과 뜻이 보이는 목록을 전제로 한 예전 시험용. 실제 기본은 빈칸으로 고르기다)
if (params.get('blank') === 'off') (CONFIG.features as { blankPick: boolean }).blankPick = false;
// firstguide=off 이면 첫 학습 안내(말풍선 · 빛)를 끈다(돌봄 · 말풍선을 보는 다른 시험이 평소 모습에서 시작하게)
if (params.get('firstguide') === 'off') (CONFIG.features as { firstGuide: boolean }).firstGuide = false;
if (params.get('giftpop') === 'off') (CONFIG.features as { giftPopup: boolean }).giftPopup = false;
// giftpop=on: 예전 시험들이 보던 '저절로 뜨는 창'을 켠 상태로 시작한다(앱의 기본은 끔이다)
if (params.get('giftpop') === 'on') (CONFIG.features as { giftPopupDefault: boolean }).giftPopupDefault = true;
const app = createApp(host, { clock, rng: seededRng(Number(params.get('seed') || 7)) });
dev.app = app;
if (floatMode) {
  mockChatPage();
  const openApp = async () => {
    (document.getElementById('app') as HTMLElement).style.display = '';
    dev.open = true;
    await app.render();
  };
  // 시험에서는 기다리는 시간을 줄인다. ?fver= 로 '승인받은 뒤 업데이트된' 상황을 만든다.
  (dev as any).reopen = openApp; // 시험용: 채팅 화면에서 잉글리수를 다시 연다
  app.float = new FloatManager(app, { rootDoc: host.rootDoc, isOpen: () => dev.open, open: openApp, hide: () => host.close() }, host.adapters.device, params.get('fver') || 'dev-1', { poll: 150, autoAfter: Number(params.get('auto') || 1500), autoFor: 900, longPress: 350, bubbleFor: 2500, menuHold: 120 });
}
void app.mount().then(() => {
  if (floatMode) (document.getElementById('app') as HTMLElement).style.cssText += ';position:fixed;inset:0;z-index:10;background:var(--bg,#fbf8f3)';
  return app.float?.boot();
});
