import type { ExpressionCandidate } from '../../core/analysis';
import { openDict } from '../dictSheet';
import { markExpr } from '../markExpr';
import { blockedPhrase } from '../../core/lexContext';
import { workFor } from '../../core/source';
import { studyKey } from '../../core/cards';
import { hashString } from '../../core/text';
import { senseCheckConsent, translateConsent } from '../flows';
import { dayPlan } from '../../core/plan';
import type { SenseCheck } from '../../core/senseCheck';
import { buildQuestion, makeCardFromCandidate } from '../../core/cards';
import { koMeaningSpan } from '../../core/koSpan';
import { CONFIG } from '../../core/config';
import { newId } from '../../core/dates';
import { cardFromMatch, knownKeys, knownWordIds, matchSentence, POS_KO, scanAll, wordAsMatch, type LexPick, type ScanResult } from '../../core/lexicon';
import { advIndex, BASIC_VERBS, commonBaseIndex, commonIndex, commonPre8Index, lex8Tiers, RP_LEXICON, rpEntry, rpIndex, WORD_LEXICON, wordEntry, wordIndex } from '../../core/lexiconData';
import { fillLater, fillPhrases, planWords } from '../../core/lexContext';
import { judgeWord, knownWordSenses, optionKnown } from '../../core/wordKnown';
import { pairedKo, suggestSenses, type SenseHint } from '../../core/senseHint';
import { cleanMeaning, isMuted, MEANING_MAX, mute, rememberSense, scopeOfChat, userSenses } from '../../core/lexUser';
import { pickCandidates, type Candidate } from '../../core/extract';
import { rankByDistribution } from '../../core/level';
import { mergeIntoSession, recallPicks, startSession, resumableSession } from '../../core/store';
import type { Card, Cefr, Sentence } from '../../core/types';
import type { App } from '../app';
import { exampleCandidates, exampleRoom } from '../../core/examples';
import { levelDone, resumeSetup, setupDone } from '../setup';
import { btn, chip, h, ICON } from '../dom';
import { aiJobView, analysisConsent, savedRecommend, analysisReady, errorDetail, learnerLevel, loadRecent, openAiJob, sameChat, saveSentences, type Loaded } from '../flows';
import { mascot } from '../mascot';

interface Rec {
  cand: ExpressionCandidate;
  source: Candidate;
  start?: number;
}

interface FindState {
  loaded?: Loaded;
  error?: string;
  failedRec?: import('../../core/usage').DebugRecord;
  cands: Candidate[];
  off: Set<string>;
  recs?: Rec[];
  cached?: boolean;
  failed?: string;
  work: string;
  /** 기기 사전으로 찾은 결과(외부 요청 없음) */
  scan?: ScanResult;
  /** 낱말 후보(전부 뜻 확인용, 묶음당 최대 3개) */
  words?: LexPick[];
  /** 보충 표현(뜻 확인용, 기존 후보 뒤 남는 자리에 많아야 두 개) */
  fills?: LexPick[];
  /** (사전 8차) 기존 후보 뒤에 붙는 구동사 보충 표현 */
  fills8?: LexPick[];
  /** C2 학습자에게 낱말 후보가 없을 때, 누르면 보여 줄 C1 낱말(이번 결과에만) */
  lower?: LexPick[];
  /** [C1 낱말도 보기]를 눌렀는지 */
  lowerShown?: boolean;
  /** 기기 추천에서 뺀 문장 */
  lexOff: Set<string>;
  /** 기기 추천을 건너뛰고 다른 방법(직접 담기·AI)으로 넘어갔는지 */
  lexSkip?: boolean;
  /** 이 방을 구분하는 값(개인 뜻과 다시 묻지 않기의 범위) */
  scope?: string;
  /** 뜻 확인: 지금 보고 있는 후보의 번호, 고른 뜻, 적은 뜻 */
  cf?: { i: number; key?: string; seq?: boolean; pick?: string; text: string; koOpen?: boolean; at?: number; moreOpen?: boolean; ai?: { res?: SenseCheck; fail?: string; asked: string[] } };
  /** 이번 찾기에서 건너뛴 후보(문장) */
  cfSkip: Set<string>;
  /** (L28-1) 같은 문장의 다른 후보: 표현이 잡힌 문장에서 밀려난 낱말(문장 → 낱말). 한 문장에는 하나만 보여 준다 */
  alts?: Record<string, LexPick>;
  /** (L28-1 보완) 같은 문장의 다른 후보 전체: 겹치지 않는 다른 표현들과 낱말(문장 → 후보들). 처음 추천은 여기에 들지 않는다 */
  opts?: Record<string, LexPick[]>;
  /** 지금 보여 주는 후보의 번호(0 = 처음 추천) */
  altAt?: Record<string, number>;
  /** 방금 바꿔서 선택이 풀린 문장(안내 한 줄) */
  swapNote?: string;
  /** (L31) 뜻 고르기를 열기 전 목록의 스크롤 위치: 돌아올 때 보던 줄로 되돌린다 */
  listTop?: number;
  /** (L31) 이번 찾기에서 받은 AI 번역(문장 → 번역). 담을 때 그 문장에 함께 저장한다 */
  trs?: Record<string, string>;
  trFail?: Record<string, string>;
  /** 다른 후보 쪽을 보여 주고 있는 문장 */
  altOn?: Set<string>;
  altInit?: boolean;
  /** 뜻을 확인해 담은 카드 */
  cfMade: string[];
  /** '필요한 문장만 AI'에서 후보를 모두 꺼 둔 채로 시작했는지 */
  saverInit?: boolean;
  /** (L28-1) 고급 학습자의 낮은 수준 추천을 한 번 접어 두었는지 */
  hiInit?: boolean;
  /** '함께 익힐 표현'을 펼쳐 두었는지 */
  /** (L34) 뜻 확인 구역을 펼쳤는가(바로 담을 것이 없으면 처음부터 펼친다) */
  cfOpen?: boolean;
  /** (L25 통합 화면) 채팅을 읽기로 했는지(첫 안내에서 [채팅에서 표현 찾기]를 눌렀는지) */
  started?: boolean;
  /** 고른 항목(아직 담지 않은 것): 'd:문장|표현' · 'c:문장|표현' · 'a:문장번호|구절' */
  sel?: Set<string>;
  /** 뜻 확인에서 고른 뜻(담기 전까지는 여기에만 있다) */
  cfPick?: Record<string, { id?: string; ko: string; /** (L31) 고른 품사별 풀이(화면에서 다시 표시하는 데만 쓴다) */ opt?: string; /** (L33) 같은 형태의 다른 낱말에서 고른 풀이: 그 낱말로 카드를 남긴다 */ expr?: { id: string; sense: string; rev: number; lemma: string }; /** (L41 개정) 그 뜻으로 받은 학습용 번역 */ study?: { ko: string; start?: number; end?: number }; /** (1.90.1) 고른 풀이의 난도(카드에 남긴다) */ level?: Cefr }>;
  /** 실제로 담긴 항목과 출처별 장수 */
  savedKeys?: Set<string>;
  /** (2.8.0) 아래 '담은 표현'으로 접어 둔 줄들 · 그 접힘이 열려 있는지 · 저장된 AI 추천을 이미 열었는지 */
  folded?: Set<string>;
  savedOpen?: boolean;
  savedRecShown?: boolean;
  /** (2.9.0) 받은 AI 추천 가운데 지금 목록에 보이는 수 */
  recShown?: number;
  savedN?: { dict: number; ai: number };
  /** 방금 담았다는 아래쪽 알림(잠깐) */
  flash?: boolean;
  /** 이번 찾기를 시작할 때의 사용 기록 수(이번 찾기의 실제 AI 요청 횟수를 세는 기준) */
  usageMark?: number;
  /** 예문을 펼친 항목 */
  open?: Set<string>;
  /** AI가 추천을 하나도 돌려주지 않았는지 */
  aiEmpty?: boolean;
  /** (L35 후속) AI가 고른 것이 모두 이미 담은 표현이었다 */
  aiKnown?: boolean;
  /** (L42-1) 전체 펼침일 때 따로 접어 둔 줄 */
  closed?: Set<string>;
  /** (L44) 고르는 방식: 빈칸으로 고르기(정답을 가림) / 단어와 뜻 보기. 새 찾기는 빈칸으로 시작한다(저장하지 않는다) */
  pickMode?: 'blank' | 'term';
  /** (L44) 빈칸으로 고르는 동안 하나만 열어 본 줄 */
  peek?: Set<string>;
  /** (L44) 빈칸으로 고르는 동안 가려 둔 줄들의 출제 낱말(AI 문장 고르기에서도 가린다) */
  veil?: string[];
  /** (L44) AI 문장 고르기에서 원문을 열어 본 문장 */
  aiPeek?: Set<string>;
  /** (L39) AI 결과를 방금 받았다: 다음에 목록을 그린 뒤 그 자리(추천 · 빈 결과 안내 · 실패 안내)를 한 번 보이게 한다 */
  aiFocus?: 'recs' | 'empty' | 'fail';
  /** (L25) 이번 찾기에서 이미 담은 사전 추천(문장) */
  savedEn?: Set<string>;
  /** (L25) AI 보완에서 '같은 문장도 AI로 살펴보기'를 눌렀는지(이번 요청의 범위만 넓힌다) */
  widen?: boolean;
  /** 사전 후보가 있는 문장을 빼기 전의 전체 후보 */
  allCands?: Candidate[];
}

/** (L44) 가린 말이 있던 자리: 출제 칸과 다르게 그린다(적을 단어 수로 세지 않게) */
const veil = () => h('span.ublanks.dup', { role: 'img', 'aria-label': '가린 말' }, h('i.ublank.dup', { 'aria-hidden': 'true' }));
/**
 * (L44) 글에서 가릴 말을 찾아 가린다.
 * - 원문에서 직접 대소문자를 무시하고 찾는다(소문자로 바꾼 글의 자리를 쓰지 않는다: İ 처럼 길이가 바뀌는 글자가 있어도 자리가 밀리지 않는다).
 * - 독립된 낱말일 때만 가린다: 앞이 글자 · 숫자 · 어포스트로피가 아니고 뒤가 글자 · 숫자가 아닐 때. 하이픈은 경계로 본다(re-looked 의 looked 는 가린다),
 *   숫자가 붙은 것(looked2)과 다른 낱말의 일부(overlooked)는 다른 말로 보고 그대로 둔다. 부분 일치를 만나도 그 뒤를 계속 찾는다.
 */
function veilText(text: string, targets: string[]): any[] {
  const list = [...new Set(targets.map((t) => t.trim()).filter((t) => t.length >= 2))].sort((a, b) => b.length - a.length);
  if (!list.length || !text) return [text];
  const re = new RegExp(list.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|'), 'giu');
  const out: any[] = [];
  let from = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const at = m.index;
    const end = at + m[0].length;
    const alone = !/[\p{L}\p{N}'’]/u.test(text.slice(0, at).slice(-1)) && !/[\p{L}\p{N}]/u.test(text.slice(end, end + 2).slice(0, 1));
    if (alone) {
      out.push(text.slice(from, at), veil());
      from = end;
    } else re.lastIndex = at + 1; // 부분 일치: 한 글자 뒤부터 다시 찾는다
  }
  out.push(text.slice(from));
  return out;
}
/** 다른 줄에서도 가릴 만한 말인지: 두 글자 이상이면 가린다(2.6.3. 실제로 출제되는 out · if · sat 같은 짧은 말도 다른 줄에서 보이면 답이 된다). 문맥이 많이 가려지면 [이 표현만 보기]로 그 줄을 열어 확인한다 */
const veilWorthy = (t: string) => t.trim().length >= 2;

/** 채팅에서 표현 찾기: 누를 때만 최근 답변을 읽고, 승인한 후보만 한 번에 보낸다. */
export async function find(app: App, params: Record<string, any> = {}): Promise<HTMLElement> {
  const data = app.store.data;
  // L23: 첫 설정이 남았으면 채팅을 읽기 전에 그 단계부터 안내한다. 돌아가면 읽거나 보내지 않는다.
  if (!setupDone(data.settings))
    return h(
      'div',
      { style: 'display:flex;flex-direction:column;height:100%' },
      app.header('표현 찾기', { back: true }),
      h(
        'main.fade',
        { id: 'find-gate' },
        h('div.card', h('b', levelDone(data.settings) ? '표현 찾기 방식을 먼저 골라 주세요' : '영어 수준을 먼저 정해 주세요'), h('p.muted', { style: 'margin:6px 0 0' }, '설정을 마치기 전에는 채팅을 읽지 않아요. 돌아가도 아무것도 읽거나 보내지 않아요.')),
        h('div.actionbar.inline', btn('돌아가기', () => app.back(), '', { id: 'gate-back' }), btn(levelDone(data.settings) ? '방식 고르기' : '수준 설정하기', () => resumeSetup(app), 'pri grow', { id: 'gate-go' })),
      ),
    );
  const st: FindState = (app.scratch.find ??= { cands: [], off: new Set(), lexOff: new Set(), cfSkip: new Set(), cfMade: [], work: '' });
  // (L25) 들어올 때는 채팅을 읽지 않는다: [채팅에서 표현 찾기]를 눌러야 읽는다.
  // (L29) 오늘 화면의 [채팅에서 표현 찾기]를 직접 누르고 들어온 경우: 이미 읽겠다고 한 것이므로 첫 안내를 건너뛴다.
  if (params.read) st.started = true;
  if (CONFIG.features.findIntro && !st.started && !st.loaded)
    return h(
      'div',
      { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
      app.header('오늘의 표현 담기', { back: true }),
      h(
        'main.fade',
        { id: 'find-intro' },
        h('div.center', { style: 'margin-top:18px' }, mascot('reading', 120)),
        h('div.center', h('h2', { style: 'font-size:20px;margin:10px 0 6px;letter-spacing:-.02em' }, '오늘 배울 표현을 담아 볼까?'), h('p.muted.bal', { style: 'margin:0 12px' }, '채팅의 최근 답변에서 표현을 찾아요. 아래 단추를 누르기 전에는 채팅을 읽지 않아요. 찾기만 해서는 저장하거나 보내지 않아요.')),
        h('div.stack', { style: 'margin-top:20px' }, btn('채팅에서 표현 찾기', () => ((st.started = true), void app.render()), 'pri big', { id: 'find-read' }), btn('한영 같이 보기에서 직접 담기', () => app.replace('bilingual'), 'big', { id: 'find-bilingual' })),
      ),
    );
  if (!st.loaded && !st.error) {
    st.usageMark = app.store.usage.entries.length;
    const r = await loadRecent(app);
    if ('error' in r) st.error = r.error;
    else {
      st.loaded = r;
      st.work = workFor(data.settings, r.chat.key ? hashString('chat\u0001' + r.chat.key) : undefined, r.chat.title);
      st.cands = pickCandidates(r.recent.answers, learnerLevel(app), data.sentences.map((s) => s.en));
      // 기기 사전으로 먼저 찾는다: 허용된 최근 답변의 유효 문장을 모두 본 뒤 선별한다. 외부 요청은 없다.
      st.scope = scopeOfChat((await app.host.chatKey().catch(() => null)) || r.chat.key);
      if (CONFIG.features.localLexicon) st.scan = scanAll(r.recent.answers, rpIndex(), { level: learnerLevel(app), saved: data.sentences.map((s) => s.en), known: knownKeys(data.cards), block: blockedPhrase });
      // 낱말은 표현이 잡히지 않은 문장에서만, 학습자 수준과 같거나 한 단계 위인 것을 최대 세 개 고른다. 전부 뜻 확인을 거친다.
      if (st.scan && CONFIG.features.localWords) {
        // (L34) 이미 담은 낱말은 뜻 단위로 본다: 같은 뜻이면 빼고, 문맥상 분명히 다른 뜻이면 '새로운 뜻'으로 남긴다. 사전 연결이 없는 카드(AI · 직접 입력 · 예문)도 함께 견준다.
        const kn = knownWordSenses(data.cards, wordEntry, (f) => [...(wordIndex().byForm.get(f) || []), ...(advIndex().byForm.get(f) || [])]);
        const wopt = { level: learnerLevel(app), saved: data.sentences.map((s) => s.en), known: new Set([...knownWordIds(data.cards), ...kn.keys()]), judge: (m: Parameters<typeof judgeWord>[0]) => judgeWord(m, kn), takenSentences: new Set(st.scan.candidates.map((c) => c.en)), max: 3 };
        const asPick = (w: { en: string; msgId?: string; ko?: string; approx?: boolean; koPara?: string; match: any }): LexPick => ({ en: w.en, msgId: w.msgId, ko: w.ko, approx: w.approx, koPara: w.koPara, match: wordAsMatch(w.match) }) as LexPick;
        // 자주 쓰는 표현 보충을 낱말보다 먼저 고른다: 표현이 잡힌 문장은 표현으로 배우는 편이 낫다(16차 검수).
        const fillOpt = { level: learnerLevel(app), have: st.scan.candidates.length, taken: wopt.takenSentences, saved: data.sentences.map((s) => s.en), known: knownKeys(data.cards) };
        st.fills = fillPhrases(r.recent.answers, commonPre8Index(), { base: commonBaseIndex(), level: learnerLevel(app), have: st.scan.candidates.length, taken: wopt.takenSentences, saved: data.sentences.map((s) => s.en), known: knownKeys(data.cards) });
        // 낱말: 초급은 자기 수준 두 칸 먼저 · 20단어 이내, 그 밖은 기존 순서 뒤 빈자리에 고급 낱말을 보탠다. 보충 표현이 차지한 문장은 쓰지 않는다.
        const plan = planWords(r.recent.answers, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...wopt, cover: commonPre8Index(), takenSentences: new Set([...wopt.takenSentences, ...st.fills.map((f) => f.en)]) });
        st.words = plan.own.map(asPick);
        // (사전 8차) 구동사 100개는 위의 기존 후보(보충 표현 · 낱말 · C1 낱말)가 쓰지 않은 문장에서만, 보충 표현 두 개 한도의 남은 자리에 붙인다. 목록에서도 낱말 뒤에 온다.
        st.fills8 = fillLater(r.recent.answers, lex8Tiers(), { ...fillOpt, fills: st.fills.length, taken: new Set([...wopt.takenSentences, ...st.fills.map((x) => x.en), ...plan.own.map((x) => x.en), ...plan.lower.map((x) => x.en)]) });
        // C2 낱말이 하나도 없고 C1 낱말이 실제로 있을 때만 권한다. 누르기 전에는 섞지 않는다.
        st.lower = plan.lower.map(asPick);
        // (L28-1) 같은 문장 안의 두 후보: 표현이 차지한 문장에도 서로 겹치지 않는 낱말 후보가 있으면 '이 문장의 다른 표현'으로 남겨 둔다.
        // 문장을 통째로 빼기 전에 견주는 것이다. 표현 안에 든 낱말은 쪼개지 않는다(사전 표현의 범위 · 보충 표현의 범위 밖만). 저장 · 숨김 · 길이 · 문맥 조건은 그대로다.
        const primaries = [...st.scan.picks, ...st.scan.confirm, ...st.fills, ...st.fills8];
        const shownWords = new Set(st.words.map((w) => w.match.exprId));
        const every = planWords(r.recent.answers, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...wopt, cover: commonIndex(), besidePhrases: true, takenSentences: new Set(), max: 60 });
        st.alts = {};
        for (const w of every.own.map(asPick)) {
          const first = primaries.find((c) => c.en === w.en);
          if (!first || st.alts[w.en] || shownWords.has(w.match.exprId)) continue;
          if (primaries.some((c) => c.en === w.en && w.match.start < c.match.end && c.match.start < w.match.end)) continue;
          st.alts[w.en] = w;
        }
        // (L28-1 보완) 표현끼리도 바꿀 수 있게: 같은 문장에서 처음 추천과 겹치지 않는 다른 표현(사전 표현 · 보충 표현)을 모은다.
        // 같은 범위의 활용형 중복은 겹치므로 빠진다. 이미 카드가 있는 표현, 다른 문장에서 이미 보여 주는 표현은 넣지 않는다(같은 표현이 두 줄이 되지 않게).
        const knownP = knownKeys(data.cards);
        const usedExpr = new Set<string>([...primaries.map((c) => c.match.exprId), ...st.words.map((w) => w.match.exprId)]);
        st.opts = {};
        const doneEn = new Set<string>();
        for (const first of primaries) {
          if (doneEn.has(first.en)) continue;
          doneEn.add(first.en);
          const en = first.en;
          const rp = st.scan.candidates.find((f) => f.en === en)?.matches || [];
          const common = matchSentence(en, commonIndex()).filter((m) => !blockedPhrase(m.exprId, en.slice(m.end)));
          const taken: { start: number; end: number }[] = [first.match];
          const list: LexPick[] = [];
          for (const m of [...rp, ...common]) {
            if (usedExpr.has(m.exprId) || knownP.has(`${m.exprId}#${m.senseId}`)) continue;
            if (taken.some((t) => m.start < t.end && t.start < m.end)) continue;
            taken.push(m);
            usedExpr.add(m.exprId);
            list.push({ ...first, match: m } as LexPick);
          }
          const word = st.alts[en];
          if (word && !taken.some((t) => word.match.start < t.end && t.start < word.match.end)) list.push(word);
          if (list.length) st.opts[en] = list;
        }
      }
    }
  }
  const rerender = () => void app.render();
  const reset = () => {
    delete app.scratch.find;
    rerender();
  };
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('오늘의 표현 담기', { back: true }), h('main.fade', kids));
  /**
   * (L39) 새 표현을 하나도 찾지 못했을 때의 다음 길(사전 0개 · AI가 꺼져 있거나 AI도 0개).
   * - 배운 표현으로 공부하기: 기한이 안 된 배운 카드를 목표까지 남은 장수만큼 떠올려 본다(새 카드를 만들지 않고 복습 단계 · 예정일을 바꾸지 않는다). 없으면 숨긴다.
   * - 원문에서 직접 고르기: 한 문장만 보냈으면 그 문장을 미리 골라 둔다. · 다른 문장 가져오기: 채팅을 다시 읽는다.
   * 어느 것도 AI로 보내지 않는다.
   */
  /**
   * (L39) AI 결과가 방금 왔으면, 화면을 그린 뒤 그 자리(추천의 제목과 첫 추천 · 빈 결과 안내 · 실패 안내)가
   * 위쪽 머리와 아래 고정 영역 사이에 보이게 한 번만 옮긴다. 이미 보이면 그대로 둔다. 그 사이 화면을 떠났으면 하지 않는다.
   */
  const focusAi = () => {
    if (!st.aiFocus) return;
    const what = st.aiFocus;
    delete st.aiFocus;
    let again = 6;
    let tries = 0;
    const settle = () => {
      if (app.scratch.find !== st || app.route.name !== 'find') return;
      const main = document.querySelector('main');
      const head = document.querySelector<HTMLElement>(what === 'recs' ? '#sec-ai' : what === 'empty' ? '#ai-empty' : '#ai-error');
      if (!main || !head) return void (++tries < 40 && setTimeout(settle, 25));
      const first = what === 'recs' ? head.querySelector<HTMLElement>('.urow') : null;
      const m = main.getBoundingClientRect();
      const bar = document.querySelector('.actionbar')?.getBoundingClientRect();
      const bottom = Math.min(m.bottom, bar ? bar.top : m.bottom) - 8;
      const top = head.getBoundingClientRect().top;
      const end = (first || head).getBoundingClientRect().bottom;
      if (top < m.top + 8 || end > bottom) main.scrollTop += top - (m.top + 8);
      main.dataset.aiFocus = what;
      // 그리기가 끝나며 이전 스크롤 위치를 되돌려 놓을 수 있다: 잠시 뒤 다시 맞춘다.
      if (again-- > 0) setTimeout(settle, 80);
    };
    setTimeout(settle, 0);
  };
  /** 담을 때의 문장 항목: 이번 찾기에서 받은 AI 번역이 있으면 그것을 'AI 해석'으로, 없으면 기존 번역(길이로 맞춘 것은 미확정) */
  const itemOf = (c: { en: string; ko?: string; approx?: boolean }) => {
    const tr = !c.ko ? st.trs?.[c.en] : undefined;
    return tr ? { en: c.en, ko: tr, koSource: 'ai' as const, link: 'confirmed' as const } : { en: c.en, ko: c.ko, koSource: 'existing' as const, link: c.ko ? (c.approx ? ('unconfirmed' as const) : ('confirmed' as const)) : ('none' as const) };
  };
  const noFind = (pickEn?: string, why?: string) => {
    const picks = recallPicks(data, app.store.today());
    const startRecall = async () => {
      if (app.scratch.recallBusy) return; // 연타해도 한 번
      app.scratch.recallBusy = true;
      data.session = startSession(data, app.store.today(), { recall: true });
      await app.save('settings');
      delete app.scratch.recallBusy;
      delete app.scratch.quiz;
      if (data.session.queue.length) app.replace('quiz');
      else rerender();
    };
    return h(
      'div.card',
      { id: 'nofind', role: 'status', 'data-recall': String(picks.length) },
      h('div.row', mascot('thinking', 56), h('div.grow', h('b', { id: 'nofind-title' }, why || '오늘은 새 표현을 찾지 못했어.'), h('div', { id: 'nofind-say', style: 'margin-top:2px' }, picks.length ? '전에 배운 표현을 같이 떠올려 볼까?' : '원문에서 직접 골라 보거나 다른 문장을 가져와 볼까?'))),
      h(
        'div.stack',
        { style: 'margin-top:12px' },
        picks.length ? btn(`배운 표현으로 공부하기 · ${picks.length}장`, () => void startRecall(), 'pri block', { id: 'nofind-recall' }) : null,
        btn('원문에서 직접 고르기', () => (pickEn ? (app.scratch.biPick = pickEn) : delete app.scratch.biPick, app.replace('bilingual')), picks.length ? 'block' : 'pri block', { id: 'nofind-pick' }),
        btn('다른 문장 가져오기', reset, 'block ghost', { id: 'nofind-other' }),
      ),
      picks.length ? h('p.tiny', { id: 'nofind-note', style: 'margin:10px 0 0' }, '오늘 목표에 들어가요. 다음 복습 날짜는 그대로예요.') : null,
    );
  };

  if (st.error) return frame(h('div.empty', mascot('hungry', 96), h('p', st.error)), h('div.stack', btn('다시 읽기', reset, 'block'), btn('한영 같이 보기에서 직접 담기', () => app.replace('bilingual'), 'block')));
  const recent = st.loaded!.recent;
  const streaming = recent.skippedStreaming ? h('div.banner.warn', '아직 쓰고 있는 답변이에요. 그 답변은 빼고 직전 답변까지만 읽었어요.') : null;

  /* ----- 기기 사전으로 찾은 표현 (AI 요청 0회) ----- */
  const scan = st.scan;
  const scope = st.scope || '';
  // (L28-1) 고급 학습자에게는 자기 수준의 후보를 먼저 보여 준다: 0 = 내 수준, 1 = 한 단계 위, 2 = 그 밖(낮은 수준 · 등급 없음)
  const myLevel = learnerLevel(app);
  const hiLearner = myLevel === 'C1' || myLevel === 'C2';
  const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const tierOf = (c: LexPick): 0 | 1 | 2 => {
    // [C1 낱말도 보기]로 직접 불러온 낱말은 접지 않는다(누른 결과이므로 바로 보여 준다).
    if (isLower(c)) return 1;
    const d = c.match.levelHint ? CEFR_ORDER.indexOf(c.match.levelHint) - CEFR_ORDER.indexOf(myLevel) : -9;
    return d === 0 ? 0 : d === 1 ? 1 : 2;
  };
  /** 뜻 확인 후보의 열쇠(선택 · 고른 뜻 · 담음 표시에 쓴다) */
  const cKey = (c: LexPick) => 'c:' + c.en + '|' + c.match.exprId;
  /* (L28-1) 같은 문장의 다른 후보 */
  const altAt = (st.altAt ??= {});
  const firstOf = (en: string): LexPick | undefined => (scan ? [...scan.picks, ...scan.confirm, ...(st.fills || []), ...(st.fills8 || [])].find((c) => c.en === en) : undefined);
  /**
   * 한 문장의 후보들: [처음 추천, 다른 후보들…]. C1 · C2 학습자에게만 다른 후보가 있다(A1~B2의 화면은 그대로다).
   * 다른 후보는 내 수준 → 한 단계 위 → 그 밖, 같은 등급 안에서는 문장 속 순서대로다. 숨긴 표현은 뺀다.
   */
  const optsOf = (en: string): LexPick[] => {
    const first = firstOf(en);
    if (!first) return [];
    if (!hiLearner) return [first];
    const rest = (st.opts?.[en] || []).filter((c) => !isMuted(data, c.match.exprId, scope));
    return [first, ...[0, 1, 2].flatMap((t) => rest.filter((c) => tierOf(c) === t).sort((x, y) => x.match.start - y.match.start))];
  };
  const curOf = (en: string): LexPick | undefined => {
    const o = optsOf(en);
    return o[(altAt[en] || 0) % (o.length || 1)];
  };
  const swappedOut = (en: string) => (altAt[en] || 0) > 0 && optsOf(en).length > 1 && curOf(en) !== firstOf(en);
  /** 처음 추천 대신 보여 주고 있는 후보들 */
  const swappedIn = (): LexPick[] => Object.keys(altAt).filter(swappedOut).map((en) => curOf(en)!);
  /** 자동 추천 가운데 지금 보여 줄 것(다른 후보 쪽을 보고 있는 문장은 그 후보로 바꾼다) */
  const autoPicks = (): LexPick[] => (scan ? [...scan.picks.filter((p) => !swappedOut(p.en)), ...swappedIn().filter((c) => c.match.auto && !c.match.word)] : []);
  const WORD_MAX = 3;
  // 뜻 확인 후보: 자동 추천과 섞지 않는다. 문장당 하나, 같은 표현은 한 번, 자동 추천이 잡은 문장과 다시 묻지 않기로 한 표현은 뺀다.
  const confirmList = (): LexPick[] => {
    if (!scan) return [];
    const taken = new Set(autoPicks().map((p) => p.en));
    const seenEn = new Set<string>();
    const seenExpr = new Set<string>();
    // 표현이 먼저, 낱말은 그 뒤에 둔다.
    // 다른 후보 쪽을 보고 있는 문장: 표현 대신 그 문장의 낱말을 넣는다(한 문장에 하나, 두 장으로 세지 않는다).
    const swapped = swappedIn().filter((c) => !c.match.auto || c.match.word);
    const list = [...[...scan.confirm, ...(st.fills || [])].filter((c) => !swappedOut(c.en)), ...swapped, ...(st.words || []), ...(st.fills8 || []).filter((c) => !swappedOut(c.en))].filter((c) => {
      if (taken.has(c.en) || st.cfSkip.has(c.en) || seenEn.has(c.en) || seenExpr.has(c.match.exprId) || isMuted(data, c.match.exprId, scope)) return false;
      seenEn.add(c.en);
      seenExpr.add(c.match.exprId);
      return true;
    });
    // (L28-1) C1 · C2 학습자: 내 수준 → 한 단계 위 → 그 밖의 순서로 본다(같은 등급 안에서는 기존 순서 그대로). A1~B2는 순서를 바꾸지 않는다.
    return hiLearner ? [...list.filter((c) => tierOf(c) === 0), ...list.filter((c) => tierOf(c) === 1), ...list.filter((c) => tierOf(c) === 2)] : list;
  };
  // [C1 낱말도 보기]: C2 낱말이 없고 C1 후보가 있을 때만. 이번 결과에만 보태고 학습 수준은 그대로 둔다.
  const lowerLeft = () => (st.lowerShown ? [] : (st.lower || []).filter((c) => !isMuted(data, c.match.exprId, scope)));
  const lowerOffer = () => {
    const n = lowerLeft().length;
    if (!n) return null;
    const have = (st.words || []).length;
    return h(
      'div.card',
      { id: 'c1-offer', style: 'margin-top:12px' },
      h('p', { style: 'margin:0 0 8px' }, have ? `C2 낱말 ${have}개를 찾았어요. C1 낱말 ${n}개도 볼까요?` : `이번 답변에는 C2 낱말이 없었어요. C1 낱말은 ${n}개 있어요.`),
      // C2 낱말은 그 자리 그대로 두고 빈자리에만 보탠다(합쳐 최대 세 개). 이번 결과에만.
      btn('C1 낱말도 보기', () => ((st.words = [...(st.words || []), ...lowerLeft()]), (st.lowerShown = true), (st.lexSkip = false), rerender()), 'block', { id: 'c1-more' }),
      h('p.tiny', { style: 'margin:8px 0 0' }, '이번 결과에만 보여 드려요. 학습 수준은 C2 그대로예요.'),
    );
  };
  // 누른 뒤 보탠 C1 낱말에만 'C1 낱말' 표시를 붙인다.
  const isLower = (c: LexPick) => !!st.lowerShown && !!c.match.word && (st.lower || []).some((x) => x.match.exprId === c.match.exprId && x.en === c.en);
  if (scan && !st.altInit) {
    st.altInit = true;
    if (hiLearner) {
      let words = (st.words || []).length;
      for (const en of Object.keys(st.opts || {})) {
        const o = optsOf(en);
        const at = o.findIndex((c, i) => i > 0 && !!c.match.word);
        if (at < 0 || words >= WORD_MAX) continue;
        if (tierOf(o[at]) < 2 && tierOf(o[0]) === 2) ((altAt[en] = at), words++);
      }
    }
  }
  /**
   * (L25) 담은 뒤 오늘 학습으로: 풀던 묶음이 있으면 그대로 잇고, 없으면 오늘의 남은 계획을 시작한다.
   * 오늘 계획이 이미 끝났으면(또는 계획에 방금 담은 카드가 하나도 들지 않으면) 방금 담은 카드만으로 묶음을 만든다.
   */
  const studyToday = async (mine: Card[]) => {
    const today = app.store.today();
    if (!resumableSession(data, today)) {
      const plan = startSession(data, today);
      const ids = new Set(mine.map((c) => c.id));
      // 방금 담은 카드만으로 묶음을 만들 때는 최근 새 문제의 난도 배분을 보고 부족한 구간부터 낸다.
      const recentLv = data.cards.filter((c) => c.srs.stage >= 0 && c.estLevel).map((c) => c.estLevel as Cefr);
      const only = () => startSession(data, today, { only: rankByDistribution(mine, recentLv, learnerLevel(app)).map((c) => c.id) });
      data.session = plan.queue.length && (!mine.length || plan.queue.some((id) => ids.has(id))) ? plan : mine.length ? only() : plan;
    } else {
      // (L40-1) 풀던 묶음이 있으면 방금 담은 새 카드를 거기에 한 번 합친다(목표까지 남은 자리만큼. 넘치면 서재에 두고 알린다).
      const m = mergeIntoSession(data, today, mine.map((c) => c.id));
      if (m.kept) app.toast(m.added ? `${m.added}장은 오늘 묶음에 넣고, ${m.kept}장은 서재에 담아 뒀어요.` : `오늘 목표가 차서 ${m.kept}장은 서재에 담아 뒀어요.`, 3600);
    }
    await app.save('core', 'settings');
    delete app.scratch.find;
    app.stack = [{ name: 'today' }];
    app.go('quiz');
  };
  // 길이로 추정해 맞춘 번역은 '확인 필요'로 담는다(확정된 짝으로 저장하지 않는다).
  // (L31) 뜻 고르기에서 받은 AI 번역이 있으면 그 문장에 함께 저장한다(기존 번역이 있으면 그것이 먼저다).
  const sentenceItem = (p: LexPick) => {
    const tr = !p.ko ? st.trs?.[p.en] : undefined;
    return tr
      ? { en: p.en, ko: tr, koPara: undefined, koSource: 'ai' as const, link: 'confirmed' as const }
      : { en: p.en, ko: p.ko, koPara: p.koPara, koSource: 'existing' as const, link: p.ko ? (p.approx ? ('unconfirmed' as const) : ('confirmed' as const)) : ('none' as const) };
  };

  // 기존 번역으로 뜻 고르기 돕기(L14): 짝이 확실한 한 문장 번역에서만 단서를 찾는다. 기기 안에서만 보고, 자동으로 고르거나 담지 않는다.
  const hintsOf = (c: LexPick): { hints: SenseHint[]; ko?: string } => {
    if (c.match.word) return { hints: [] };
    const ko = pairedKo(st.loaded!.recent.answers.find((a) => a.msgId === c.msgId) as any, c.en);
    if (!ko) return { hints: [] };
    const e = rpEntry(c.match.exprId);
    const ids = [...(e?.senses || []).filter((x) => !/unsure$/.test(x.id)).map((x) => x.id), ...userSenses(data, c.match.exprId, scope).map((u) => u.senseId)];
    return { hints: suggestSenses({ exprId: c.match.exprId, paired: true, ko, options: [...new Set(ids)], previous: userSenses(data, c.match.exprId, scope)[0]?.senseId }), ko };
  };

  const SEP2 = '\u0001';
  /* ----- 뜻 확인 한 건 ----- */
  if (scan && st.cf) {
    const list = confirmList();
    const cf = st.cf;
    // (L25) 목록에서 [뜻 고르기]를 누른 그 후보를 연다. 고른 뜻은 선택 목록에만 반영하고, 담는 것은 목록의 담기 단추가 한다.
    const cur = list.find((c) => cKey(c) === cf.key) || (cf.key ? undefined : list[0]);
    if (!cur) {
      delete st.cf;
      return find(app);
    }
    const m = cur.match;
    const entry = m.word ? wordEntry(m.exprId) : rpEntry(m.exprId);
    // 여러 가능성을 함께 적은 임시 안내(…_unsure)는 고를 수 있는 뜻이 아니다. 하나를 고르거나 직접 적어야 담을 수 있다.
    const unsure = /unsure$/.test(m.senseId);
    const dictSenses: { id: string; ko: string }[] = (entry?.senses || []).filter((x) => !/unsure$/.test(x.id));
    const mine = userSenses(data, m.exprId, scope).filter((u) => !dictSenses.some((d) => d.id === u.senseId));
    /**
     * (L31) 낱말의 품사별 풀이: 사전의 한 뜻이 여러 풀이로 나뉘어 있으면, 묶인 문구 대신 이 문장 속 형태에서 가능한 풀이를 하나씩 보인다.
     * 고른 풀이 하나만 카드에 남는다(뜻 ID는 그대로다). 어느 것도 미리 고르지 않는다. 직접 적기는 늘 있다.
     */
    const SEP = '\u0001';
    const wordOpts = m.word && m.opts ? m.opts : undefined;
    type Opt = { id: string; ko: string; from: string; sid?: string; pos?: string; level?: Cefr; expr?: { id: string; sense: string; rev: number; lemma: string } };
    const options: Opt[] = [
      ...(wordOpts
        ? [...wordOpts.map((o) => ({ id: m.senseId + SEP + o.id, sid: o.expr ? o.expr.sense : m.senseId, ko: o.ko, pos: o.pos, level: o.level, expr: o.expr, from: `${POS_KO[o.pos] || o.pos} · ${WORD_LEXICON.name}` })), ...dictSenses.filter((d) => d.id !== m.senseId).map((d) => ({ id: d.id, ko: d.ko, from: WORD_LEXICON.name }))]
        : dictSenses.map((d) => ({ id: d.id, ko: d.ko, from: m.word ? WORD_LEXICON.name : RP_LEXICON.name }))),
      ...mine.map((u) => ({ id: u.senseId, ko: u.ko, from: '내가 적은 뜻' })),
    ].sort((x, y) => (x.id === m.senseId ? -1 : y.id === m.senseId ? 1 : 0));
    // 이 방에서 이 표현에 지난번 고르거나 적은 뜻이 있으면 그것을 맨 앞에 두고 먼저 권한다(개인 사전, L6). 다른 방의 뜻은 쓰지 않는다.
    const pref = userSenses(data, m.exprId, scope)[0];
    // 품사별 풀이에서는 지난번에 고른 풀이의 문구로 찾는다(뜻 ID가 같아서).
    const prefAt = pref ? options.findIndex((o) => (wordOpts && o.sid ? o.sid === pref.senseId && o.ko === pref.ko : o.id === pref.senseId)) : -1;
    if (prefAt >= 0) {
      const [o] = options.splice(prefAt, 1);
      options.unshift({ ...o, ko: pref!.ko, from: o.from === '내가 적은 뜻' ? '내가 적은 뜻 · 지난번' : `${o.from} · 지난번에 고름` });
    }
    // 번역에서 단서를 찾았으면 그 뜻들을 위에 올리되 미리 고르지 않는다(사람이 눌러야 담긴다). 번역은 펼쳐 둔다.
    const hint = hintsOf(cur);
    const hinted = hint.hints.length > 0;
    if (hinted && cf.pick === undefined) ((cf.pick = ''), (cf.koOpen = true));
    // 미리 고르는 것은 엔진이 고른 뜻 하나뿐이다. 같은 세기의 뜻이 겹쳤거나 임시 안내면 아무것도 고르지 않는다.
    // 패턴이 뜻을 가르는 표현(put on 의 착용 · 켜다 · 틀다 등)에서 지난번에 고른 뜻이 이번 패턴의 뜻과 다르면 미리 고르지 않는다(L17).
    // 예: 지난번에 '착용하다'를 골랐더라도 put the light on 에서는 그것을 체크해 두지 않는다. 둘 다 위에 보이고 사람이 고른다.
    const senseSplit = !m.word && new Set(((entry as any)?.patterns || []).map((p: any) => p.sense)).size > 1;
    const clash = prefAt >= 0 && senseSplit && !unsure && m.why !== 'tie' && pref!.senseId !== m.senseId;
    if (clash) {
      const at = options.findIndex((o) => o.id === m.senseId);
      if (at > 0) options.unshift(...options.splice(at, 1));
    }
    // (L31) 품사별 풀이는 하나만 남아도 미리 고르지 않는다(지난번에 직접 고른 풀이만 미리 표시한다).
    if (cf.pick === undefined) cf.pick = wordOpts ? (prefAt >= 0 && !(m as any).again ? options[0].id : '') : clash ? '' : prefAt >= 0 ? pref!.senseId : m.why === 'tie' || unsure ? '' : m.senseId;
    // 지금 고른 뜻. 적는 동안에는 화면을 다시 그리지 않으므로 누르는 순간의 값으로 읽는다.
    // (L42-2) AI가 사전에 없는 다른 뜻을 제안했으면 [✦ AI 추천] 선택지로 둔다(같은 뜻이 이미 선택지에 있으면 만들지 않는다).
    // 대신 골라 주지 않는다: 누르기 전에는 고른 것이 그대로다. 내장 풀이와 직접 적기도 그대로 있다.
    const aiRes = cf.ai?.res;
    const aiFitKo = aiRes && aiRes.fit > 0 ? cf.ai!.asked[aiRes.fit - 1] : undefined;
    const aiKo = aiRes ? cleanMeaning(aiRes.ko).slice(0, MEANING_MAX) : '';
    const aiOther = aiRes && aiRes.ko !== aiFitKo && aiKo && !options.some((o) => cleanMeaning(o.ko) === aiKo) ? aiKo : undefined;
    const pickNow = (): { id: string | undefined; ko: string } | null => {
      const custom = cleanMeaning(cf.text);
      if (cf.pick === '__ai') return aiOther ? { id: undefined, ko: aiOther } : null;
      return cf.pick === '__custom' ? (custom ? { id: undefined, ko: custom } : null) : options.find((o) => o.id === cf.pick) || null;
    };
    const chosen = pickNow();
    // (L31) 목록으로 돌아갈 때는 뜻 고르기를 열기 전에 보던 자리로 되돌린다(선택 · 고른 뜻은 그대로다).
    const back = () => {
      delete st.cf;
      if (st.listTop !== undefined) app.scratch.scrollTo = st.listTop;
      delete st.listTop;
      rerender();
    };
    /** 하나씩 고르기: 아직 뜻을 고르지 않은 다음 후보로 넘어간다. 더 없으면 목록으로 돌아간다 */
    const nextInSeq = () => {
      const at = list.indexOf(cur);
      const nx = list.slice(at + 1).find((c) => !(st.cfPick || {})[cKey(c)] && !st.savedKeys?.has(cKey(c)));
      if (!cf.seq || !nx) return back();
      st.cf = { i: cf.i + 1, key: cKey(nx), seq: true, text: '', at: Date.now() };
      app.scratch.toTop = true; // 다음 항목도 강조한 원문 카드부터 보인다
      rerender();
    };
    /** [이 뜻 선택]: 고른 뜻을 적어 두고 그 항목을 고른 상태로 만든다. 카드도 원문도 아직 저장하지 않는다 */
    const keep = () => {
      const chosen = pickNow();
      if (!chosen) return;
      // 연속 탭은 한 번만 처리한다(다음 후보의 같은 자리에 새 단추가 놓이기 때문).
      if (Date.now() - (cf.at || 0) < 500) return;
      // 품사별 풀이는 뜻 ID(main 등)로 남기고, 어느 풀이였는지는 문구로 기억한다.
      // (L41 개정) AI가 그 뜻으로 옮겨 준 학습용 번역이 있으면 함께 기억한다(고른 뜻이 AI가 말한 뜻과 같을 때만: 다른 뜻을 고르면 쓰지 않는다).
      const study = aiRes?.study && cleanMeaning(chosen.ko) === aiKo ? aiRes.study : undefined;
      (st.cfPick ??= {})[cKey(cur)] = { id: (chosen as Opt).sid ?? chosen.id, ko: chosen.ko, opt: (chosen as Opt).sid ? chosen.id : undefined, expr: (chosen as Opt).expr, level: (chosen as Opt).level, study };
      (st.sel ??= new Set()).add(cKey(cur));
      nextInSeq();
    };
    // (L34) 이미 담은 풀이: '이미 담음'으로 보이고 다시 고를 수 없다(같은 뜻의 카드를 또 만들지 않는다). 다른 풀이와 직접 적기는 그대로다.
    const knownNow = wordOpts ? knownWordSenses(data.cards, wordEntry, (f) => [...(wordIndex().byForm.get(f) || []), ...(advIndex().byForm.get(f) || [])]) : null;
    const heldIds = new Set(knownNow ? wordOpts!.filter((o) => optionKnown(m as any, o, knownNow)).map((o) => m.senseId + SEP + o.id) : []);
    const heldKos = knownNow ? [...new Set([m.exprId, ...wordOpts!.map((o) => o.expr?.id).filter(Boolean) as string[]].flatMap((id) => knownNow.get(id)?.kos || []))] : [];
    const radio = (id: string, label: any, from?: string) =>
      h(
        'button.pair.cf-opt' + (cf.pick === id ? '.on' : '') + (heldIds.has(id) ? '.held' : ''),
        { type: 'button', role: 'radio', 'aria-checked': String(cf.pick === id), 'data-sense': id, disabled: heldIds.has(id) ? true : undefined, onclick: () => ((cf.pick = id), rerender()) },
        h('span.check', { html: ICON.check }),
        h('div.grow', label, from || heldIds.has(id) ? h('div.tiny', [from, heldIds.has(id) ? '이미 담음' : ''].filter(Boolean).join(' · ')) : null),
      );
    const input = h('input.field', { id: 'cf-text', value: cf.text, maxlength: MEANING_MAX, placeholder: wordOpts ? '맞는 풀이가 없으면 직접 적어요' : '이 문장에서의 뜻을 직접 적어요', 'aria-label': '내가 적는 뜻' }) as HTMLInputElement;
    input.addEventListener('input', () => {
      cf.text = input.value;
      cf.pick = '__custom';
      // 다시 그리면 초점을 잃으므로 버튼과 선택 표시만 고친다.
      keepBtn.toggleAttribute('disabled', !cleanMeaning(cf.text));
      document.querySelectorAll('.cf-opt').forEach((o) => o.classList.toggle('on', (o as HTMLElement).dataset.sense === '__custom'));
    });
    input.addEventListener('focus', () => setTimeout(() => keepBtn.scrollIntoView({ block: 'nearest' }), 300));
    const keepBtn = btn('이 뜻 선택', keep, 'pri', { disabled: !chosen }) as HTMLButtonElement;
    keepBtn.id = 'cf-keep';
    const en = cur.en;
    // 번역 단서가 있을 때의 선택지: 단서가 가리키는 뜻(과 지난번에 고른 뜻)을 위에, 나머지는 접어 둔다. 직접 적기는 늘 보인다.
    const noteOf = (x: SenseHint) => [x.translation ? '번역에 비슷한 말이 있어요' : '', x.previous ? '지난번에 고름' : ''].filter(Boolean).join(' · ');
    // (L31) 앞 낱말로 품사가 분명하면 그쪽 풀이를 먼저 보이고 나머지는 접는다(접힌 것이 있다는 것을 늘 알린다). 지난번에 고른 풀이도 위에 둔다.
    const leadIds = wordOpts && m.lead ? new Set([...m.lead.map((id) => m.senseId + SEP + id), ...(prefAt >= 0 && !heldIds.has(options[0].id) ? [options[0].id] : [])]) : null; // 이미 담은 풀이는 '지난번에 고름'이라도 앞에 세우지 않는다
    const topIds = leadIds || new Set(hint.hints.map((x) => x.id));
    const rest = options.filter((o) => !topIds.has(o.id));
    const more = h(
      'details',
      { id: 'cf-more', 'data-noscroll': '' },
      h('summary', { id: 'cf-more-sum' }, !!cf.moreOpen || rest.some((o) => o.id === cf.pick) ? '다른 뜻 접기' : `다른 뜻 ${rest.length}개 보기`),
      rest.map((o) => radio(o.id, h('div.ko.lead', { style: 'margin:0' }, o.ko), wordOpts ? o.from : undefined)),
    ) as HTMLDetailsElement;
    more.open = !!cf.moreOpen || rest.some((o) => o.id === cf.pick);
    // 펼친 뒤에는 '다른 뜻 접기'로 바뀐다(고른 뜻은 그대로다. 접힌 쪽을 골라 둔 채 접어도 선택은 남는다).
    more.addEventListener('toggle', () => ((cf.moreOpen = more.open), (more.querySelector('summary')!.textContent = more.open ? '다른 뜻 접기' : `다른 뜻 ${rest.length}개 보기`)));
    const choices = hinted
      ? h(
          'div',
          { role: 'radiogroup', 'aria-label': '뜻 고르기', id: 'cf-hinted' },
          hint.hints.filter((x) => x.translation).length > 1 ? h('p.tiny', { id: 'cf-many', style: 'margin:0 0 4px' }, '번역에서 찾은 후보') : null,
          hint.hints.map((x) => {
            const o = options.find((y) => y.id === x.id)!;
            return radio(o.id, h('div.ko.lead', { style: 'margin:0' }, o.ko), noteOf(x));
          }),
          rest.length ? more : null,
          radio('__custom', input, `직접 적기 · ${MEANING_MAX}자까지`),
        )
      : leadIds
        ? h(
            'div',
            { role: 'radiogroup', 'aria-label': '뜻 고르기', id: 'cf-lead' },
            options.filter((o) => topIds.has(o.id)).map((o) => radio(o.id, h('div.ko.lead', { style: 'margin:0' }, o.ko), o.from)),
            rest.length ? more : null,
            radio('__custom', input, `직접 적기 · ${MEANING_MAX}자까지`),
          )
        : h('div', { role: 'radiogroup', 'aria-label': '뜻 고르기' }, options.map((o) => radio(o.id, h('div.ko.lead', { style: 'margin:0' }, o.ko), o.from)), radio('__custom', input, `${wordOpts ? '직접 적기' : '내가 적은 뜻'} · ${MEANING_MAX}자까지`));
    return frame(
      h('div.row', { id: 'cf-head' }, chip('뜻 확인', 'pri'), m.word ? chip(isLower(cur) ? 'C1 낱말' : '낱말') : null, h('b', '뜻 고르기'), h('span.grow'), btn('닫기', back, 'sm ghost', { id: 'cf-close' })),
      // (L31) 문맥: 강조한 원문과 번역을 늘 펼쳐 둔다(목록의 보기 방식과 무관). 기존 번역이 없을 때만, AI를 쓰기로 한 사람에게 번역 단추를 보인다.
      // 번역은 누르기 전에는 보내지 않고, 보낼 내용을 보여 준 뒤 승인을 받아야 보낸다(기존 확인 절차 그대로).
      h(
        'div.card.cf-ctx',
        { id: 'cf-ctx' },
        h('div.en', { id: 'cf-en' }, markExpr(en, m.start, m.end, m.word ? undefined : m.exprId)),
        cur.ko
          ? h('div.ko', { id: 'cf-ko' }, cur.ko, ' ', h('span.tiny', '· 기존 번역'))
          : st.trs?.[en]
            ? h('div.ko', { id: 'cf-ko', 'data-from': 'ai' }, st.trs[en], ' ', h('span.tiny', '· AI 번역'))
            : cur.koPara
              ? h('div.ko', { id: 'cf-ko-para' }, cur.koPara, h('div.tiny', { style: 'margin-top:4px' }, '이 문장만의 번역이 아니라, 이 문장이 든 문단 전체의 번역이에요.'))
              : data.settings.provider === 'risu' && analysisReady(app).ok
                ? h(
                    'div',
                    { style: 'margin-top:8px' },
                    st.trFail?.[en] ? h('div.tiny', { id: 'cf-tr-fail', role: 'status', style: 'margin-bottom:6px' }, '번역을 가져오지 못했어요. ' + st.trFail[en]) : null,
                    btn(
                      st.trFail?.[en] ? '✦ 다시 번역하기' : '✦ 번역하기',
                      () => {
                        const tmp = { en } as Sentence;
                        translateConsent(
                          app,
                          tmp,
                          () => (((st.trs ??= {})[en] = tmp.ko || ''), st.trFail && delete st.trFail[en], rerender()),
                          (why) => (((st.trFail ??= {})[en] = why), rerender()),
                          '취소해도 뜻은 그대로 고를 수 있어요.',
                        );
                      },
                      'sm ghost',
                      { id: 'cf-translate' },
                    ),
                  )
                : null,
      ),
      // 사전에서 찾기: 기기 안의 사전만 연다(이 화면은 모델 요청이 없다는 약속을 지킨다). 적는 칸은 아래의 '직접 적기'가 맡는다.
      // (1.83.1) 질문과 사전 찾기를 한 줄에 두고 선택지를 바로 잇는다(320px에서도 첫 풀이가 아래 고정 단추에 가리지 않게).
      // 사전에서 찾기: 기기 안의 사전만 연다(이 화면은 모델 요청이 없다는 약속을 지킨다). 적는 칸은 아래의 '직접 적기'가 맡는다.
      h(
        'div.row.cf-askrow',
        h('p.grow', { id: 'cf-ask' }, h('b', m.display), hinted || wordOpts ? ' · 이 문장에서는 어떤 뜻일까요?' : ' 의 뜻이 이 문장에서 맞는지 봐 주세요.'),
        btn('🔎 사전', () => openDict(app, { query: m.display, scope: st.scope || '', write: false }), 'sm ghost', { id: 'cf-dict', 'aria-label': '사전에서 찾기' }),
      ),
      hinted || wordOpts
        ? null
        : unsure
          ? h('p.tiny', { id: 'cf-unsure' }, `가능한 뜻: ${m.ko}. 하나를 고르거나 직접 적어 주세요.`)
          : h('p.tiny', '사전의 대표 뜻이에요. 문장과 다르면 다른 뜻을 고르거나 직접 고쳐 적을 수 있어요.'),
      // 맞는 풀이가 없는 형태만 선택지 위에서 알린다(직접 적어야 하므로).
      wordOpts && !wordOpts.length ? h('p.tiny', { id: 'cf-opts-guide' }, `사전의 풀이 가운데 ${en.slice(m.start, m.end)}에 맞는 것이 없어요. 문장을 보고 뜻을 직접 적어 주세요.`) : null,
      choices,
      aiOther ? h('div', { id: 'cf-ai-opt', role: 'radiogroup', 'aria-label': 'AI가 제안한 뜻' }, radio('__ai', h('div.ko.lead', { style: 'margin:0' }, aiOther), '✦ AI 추천 · 틀릴 수 있어요')) : null,
      // 뺀 풀이 안내와 참고 설명은 선택지 아래에 둔다.
      heldKos.length ? h('p.tiny', { id: 'cf-known' }, `이미 담은 뜻: ${heldKos.join(' · ')}. 이 문장에서 뜻이 다르면 새 카드로 담을 수 있어요.`) : null,
      wordOpts && wordOpts.length && m.optsCut ? h('p.tiny', { id: 'cf-opts-cut' }, `${en.slice(m.start, m.end)}에는 쓰이지 않는 풀이 ${m.optsCut}개를 뺐어요. 전체는 [🔎 사전]에 있어요.`) : null,
      wordOpts && m.note ? h('p.tiny', { id: 'cf-note' }, '참고 · ' + m.note) : null,
      // 뜻 확인(AI): 사전의 뜻이 이상해 보일 때 누른다. 누르기 전에는 보내지 않고, 보낼 내용을 보여 준 뒤 한 번만 보낸다.
      // 답은 참고용이다: 뜻을 대신 고르지 않는다. 다음 후보로 넘어갔으면 늦게 온 답은 버린다.
      (() => {
        const ai = cf.ai;
        const ask = () => {
          const senses = options.map((o) => o.ko);
          senseCheckConsent(
            app,
            { en, term: m.display, senses },
            (res) => ((cf.ai = { res, asked: senses }), st.cf === cf ? rerender() : undefined),
            (fail) => ((cf.ai = { fail, asked: senses }), st.cf === cf ? rerender() : undefined),
          );
        };
        const r = ai?.res;
        const fitKo = r && r.fit > 0 ? ai!.asked[r.fit - 1] : undefined;
        const fitOpt = fitKo ? options.find((o) => o.ko === fitKo) : undefined;
        const other = r && r.ko !== fitKo ? r.ko : undefined;
        return h(
          'div',
          { id: 'cf-ai', style: 'margin-top:10px' },
          r
            ? h(
                'div.card.flat',
                { id: 'cf-ai-result', role: 'status' },
                h('div.tiny', 'AI의 의견 · 틀릴 수 있어요'),
                fitKo ? h('p', { id: 'cf-ai-fit', style: 'margin:4px 0' }, '사전의 뜻 ', h('b', `‘${fitKo}’`), `${(fitKo.charCodeAt(fitKo.length - 1) - 0xac00) % 28 > 0 && /[가-힣]$/.test(fitKo) ? '이' : '가'} 이 문장에 맞아 보여요.`) : h('p', { id: 'cf-ai-fit', style: 'margin:4px 0' }, '사전의 뜻과는 달라 보여요.'),
                other ? h('p', { id: 'cf-ai-ko', style: 'margin:4px 0' }, '이 문장에서는 ', h('b', `‘${other}’`)) : null,
                r.why ? h('p.muted', { id: 'cf-ai-why', style: 'margin:4px 0' }, r.why) : null,
                h(
                  'div.row',
                  { style: 'gap:8px;flex-wrap:wrap;margin-top:6px' },
                  fitOpt && cf.pick !== fitOpt.id ? btn('이 뜻 고르기', () => ((cf.pick = fitOpt.id), rerender()), 'sm', { id: 'cf-ai-pick' }) : null,
                  // (L42-2) 사전에 없는 뜻은 위의 [✦ AI 추천] 선택지로 한 번에 고른다(직접 적기 칸을 덮어쓰지 않는다).
                  aiOther && cf.pick !== '__ai' ? btn('✦ AI 추천 뜻 고르기', () => ((cf.pick = '__ai'), rerender()), 'sm', { id: 'cf-ai-use' }) : null,
                ),
              )
            : ai?.fail
              ? h('div.banner.warn', { id: 'cf-ai-fail', role: 'status' }, ai.fail + ' 뜻을 직접 고르거나 적어서 담을 수 있어요.')
              : null,
          // 내장 사전 전용(또는 모델을 쓸 수 없을 때)에는 이 단추를 보이지 않는다.
          r || data.settings.provider !== 'risu' || !analysisReady(app).ok ? null : btn(ai?.fail ? '✦ AI에게 다시 물어보기' : '✦ AI에게 물어보기', ask, 'sm ai-ask', { id: 'cf-ai-ask' }),
        );
      })(),
      // 낱말 뒤에 부사·전치사가 이어지면 구동사일 수 있다. 빼지 않고 알리기만 한다.
      m.particle ? h('div.banner.warn', { id: 'cf-particle' }, `뒤에 오는 ${m.particle}와 함께 쓰이면 뜻이 달라질 수 있어요. 문장에서의 뜻을 보고 고쳐 적거나 건너뛰어도 돼요.`) : null,
      h('p.tiny', { id: 'cf-later' }, '여기서는 뜻만 골라요. 목록의 [선택한 표현 담기]를 눌러야 담겨요.'),
      h('p.tiny', { id: 'cf-blank' }, `담으면 이렇게 나와요: ${en.slice(0, m.mask.start)}＿＿${en.slice(m.mask.end)}`),
      h('div.row', { style: 'margin-top:4px' }, btn('이 표현 다시 묻지 않기', async () => (mute(data, m.exprId, scope, app.store.now()), await app.save('core'), app.toast('이 방에서는 다시 묻지 않을게요. 설정에서 되돌릴 수 있어요.'), nextInSeq()), 'sm ghost')),
      h('div.actionbar', cf.seq ? btn('건너뛰기', () => (Date.now() - (cf.at || 0) < 500 ? undefined : nextInSeq()), '', { id: 'cf-skip' }) : btn('취소', back, '', { id: 'cf-cancel' }), keepBtn),
    );
  }

  // (L35) 이 찾기에서 보낸 추천을 기다리는 중이면 문장 고르는 화면에 머물지 않고 목록으로 돌아온다(목록의 단추가 대기 상태를 보여 준다).
  if (st.lexSkip && aiJobView(app, st)?.mine && aiJobView(app, st)!.state !== 'failed') st.lexSkip = false;
  /* ----- (L25) 오늘의 표현 담기: 내장 사전 · 뜻 확인 · AI 추천을 한 목록에서 고르고, 아래 단추로 한 번에 담는다 ----- */
  if (scan && (autoPicks().length || confirmList().length || (st.recs || []).length || (st.savedKeys?.size || 0) > 0) && !st.lexSkip) {
    const picks = autoPicks();
    const confirms = confirmList();
    // (2.9.0) AI 추천은 열 개까지 받아 두고 다섯 개씩 보인다: 보이는 것만 고르기 · 가리기 · 세기에 들어간다. 나머지는 [추천 더 보기]로 잇는다(요청 없음).
    const recsAll = st.recs || [];
    const recShown = Math.min(recsAll.length, st.recShown ?? CONFIG.recommend.show);
    const recs = recsAll.slice(0, recShown);
    const recLeft = recsAll.length - recShown;
    const moreRecs = () => ((st.recShown = recShown + CONFIG.recommend.show), rerender());
    const sel = (st.sel ??= new Set<string>());
    const saved = (st.savedKeys ??= new Set<string>());
    // (2.8.0) 이미 담은 줄은 아래 '담은 표현 N장'으로 접는다: 아직 담지 않은 후보가 먼저 보인다.
    // 다른 화면에서 이 화면으로 들어올 때만 접는다. 고르는 도중(담은 직후 · 뜻 고르기에서 돌아올 때)에는 줄을 옮기지 않는다.
    if ((app as unknown as { lastDrawn?: string }).lastDrawn !== 'find') st.folded = new Set(saved);
    const folded = (st.folded ??= new Set<string>());
    const savedN = (st.savedN ??= { dict: 0, ai: 0 });
    const openSet = (st.open ??= new Set<string>());
    // (L42-1) 표현 목록의 줄은 처음부터 원문(활용형 강조)과 번역을 펼쳐 둔다. [전체 접기] ↔ [전체 펼치기]의 마지막 선택을 기억하고,
    // 줄마다 따로 접거나 펼 수 있다. 전에 '표현으로 보기'를 직접 골라 둔 사람은 그 선택대로 접힌 채 시작한다(전체 선택을 한 번 누르면 그것을 따른다).
    const expandAll = data.settings.findExpand ?? (CONFIG.features.expandRows && data.settings.findView !== 'term');
    const closedSet = (st.closed ??= new Set<string>());
    const isOpen = (k: string) => (expandAll ? !closedSet.has(k) : openSet.has(k));
    const openRow = (k: string) => (closedSet.delete(k), openSet.add(k));
    const flipRow = (k: string) => (isOpen(k) ? (expandAll ? closedSet.add(k) : openSet.delete(k)) : openRow(k));
    const picked = (st.cfPick ??= {});
    const dKey = (p: LexPick) => 'd:' + p.en + '|' + p.match.exprId;
    const aKey = (r: Rec) => 'a:' + r.source.n + '|' + r.cand.quote;
    // 이번 찾기에서 실제로 보낸 추천 요청 수(보내기 전에 그만둔 것 · 막힌 것은 세지 않는다)
    // (2.6.2) 이번 찾기에서 실제로 나간 요청만 센다. 저장된 결과를 다시 쓴 것은 요청이 아니다: 따로 적는다.
    const sinceMark = app.store.usage.entries.slice(st.usageMark ?? app.store.usage.entries.length).filter((e) => e.feature === 'recommend');
    const aiReqs = sinceMark.filter((e) => !['cancelled_before', 'blocked', 'cache'].includes(e.status as string)).length;
    const aiReused = sinceMark.some((e) => (e.status as string) === 'cache');
    const aiOn = data.settings.provider === 'risu' && analysisReady(app).ok;
    const jobView = aiJobView(app, st);
    const toggle = (key: string) => {
      if (saved.has(key)) return;
      st.swapNote = undefined;
      sel.has(key) ? sel.delete(key) : sel.add(key);
      rerender();
    };
    // (L31) 뜻 고르기를 열 때: 목록에서 보던 자리를 적어 두고, 뜻 고르기는 맨 위(강조한 원문 카드)부터 보인다.
    const openSense = (cf: NonNullable<FindState['cf']>) => {
      st.listTop = document.querySelector('main')?.scrollTop || 0;
      st.cf = cf;
      app.scratch.toTop = true;
      rerender();
    };
    const chooseSense = (c: LexPick) => openSense({ i: 0, key: cKey(c), text: picked[cKey(c)] && !picked[cKey(c)].id ? picked[cKey(c)].ko : '', pick: picked[cKey(c)] ? picked[cKey(c)].opt || picked[cKey(c)].id || '__custom' : undefined });
    // 고급 학습자(L28-1): 내 수준 · 한 단계 위의 뜻 확인 후보가 있으면 그것을 먼저 보여 주고, 낮은 수준의 추천은 '함께 익힐 표현'으로 접는다.
    const tierTag = (c: LexPick) => (!hiLearner ? null : tierOf(c) === 0 ? chip(`내 수준 ${myLevel}`, 'pri') : tierOf(c) === 1 ? chip(isLower(c) ? 'C1 낱말' : '한 단계 위') : null);

    /**
     * (L28-1) '이 문장의 다른 표현': 이 문장의 다른 후보로 바꿔 보여 준다. 바꾸면 앞서 한 선택과 고른 뜻은 지운다(한 문장에서 두 장을 담지 않는다).
     * 다시 누르면 돌아온다. 이미 담은 문장에는 없다. 낱말 쪽으로 바꾸는 것은 낱말 후보가 세 개 미만일 때만이다.
     */
    const wordsShown = confirms.filter((c) => c.match.word).length;
    const termOf = (c: LexPick) => (c.match.word ? c.en.slice(c.match.start, c.match.end) : c.match.display);
    /** 다음에 보여 줄 후보의 번호(없으면 -1). 낱말이 이미 세 개면 네 번째 낱말로는 넘어가지 않는다 */
    const nextAt = (en: string): number => {
      const o = optsOf(en);
      const cur = (altAt[en] || 0) % (o.length || 1);
      for (let k = 1; k < o.length; k++) {
        const i = (cur + k) % o.length;
        if (o[i].match.word && !o[cur].match.word && wordsShown >= WORD_MAX) continue;
        return i;
      }
      return -1;
    };
    const swapAlt = (en: string) => {
      const to = nextAt(en);
      if (to < 0) return;
      // 이 문장의 선택과 고른 뜻만 푼다(다른 줄은 그대로). 풀린 것이 있으면 알린다. 돌아와도 미선택이다.
      let cleared = false;
      for (const k of [...sel]) if (k.slice(2).startsWith(en + '|')) (sel.delete(k), (cleared = true));
      for (const k of Object.keys(picked)) if (k.slice(2).startsWith(en + '|')) (delete picked[k], (cleared = true));
      st.swapNote = cleared ? en : undefined;
      altAt[en] = to;
      // 바뀐 줄이 접혀 있는 '함께 익힐 표현' 안에 들어갈 수 있으므로 펼쳐 둔다.
      st.cfOpen = true;
      const want = dataKey(optsOf(en)[to]);
      void app.render();
      // 화면이 다시 그려진 뒤(그리기는 비동기다): 바뀐 줄이 위쪽 줄과 아래 고정 영역 사이에 보이게 하고, 초점을 새 전환 단추로 되돌린다.
      let tries = 0;
      const settle = () => {
        const row = [...document.querySelectorAll<HTMLElement>('.urow[data-key]')].find((r) => r.dataset.key === want);
        const main = document.querySelector('main');
        if (!row || !main) return void (++tries < 40 && setTimeout(settle, 25));
        const m = main.getBoundingClientRect();
        const bar = document.querySelector('.actionbar.ubar')?.getBoundingClientRect();
        const bottom = Math.min(m.bottom, bar ? bar.top : m.bottom) - 8;
        const r = row.getBoundingClientRect();
        // 옮길 거리를 한 번에 정한다(부드러운 스크롤 중에 두 번 나눠 쓰면 뒤의 값이 앞의 목표를 덮는다).
        let by = r.top < m.top + 8 ? r.top - (m.top + 8) : r.bottom > bottom ? Math.min(r.bottom - bottom, r.top - (m.top + 8)) : 0;
        // (L42-1) 문장을 펼친 줄은 화면보다 길 수 있다: 그럴 때는 방금 누른 전환 단추가 아래 고정 영역 위에 보이게 맞춘다(줄의 윗부분이 조금 올라가도).
        const ab = (row.querySelector('.alt-btn') as HTMLElement | null)?.getBoundingClientRect();
        if (ab && ab.bottom - by > bottom) by = ab.bottom - bottom;
        if (by) main.scrollTop += by;
        (row.querySelector('.alt-btn') as HTMLElement | null)?.focus({ preventScroll: true });
        // 그리기가 끝나며 이전 스크롤 위치를 되돌려 놓을 수 있다: 잠시 뒤 한 번 더 맞춘다.
        if (again-- > 0) setTimeout(settle, 80);
      };
      let again = 6; // 그리기가 늦게 끝나는 기기에서도 맞도록 0.5초쯤 지켜본다
      settle();
    };
    const dataKey = (c: LexPick) => (c.match.auto && !c.match.word ? dKey(c) : cKey(c));
    /** [⇄ ○○로 바꾸기]: 다음에 나올 후보를 단추에 적는다. 이미 담은 문장에는 없다 */
    const altBtn = (en: string): HTMLElement | null => {
      if ([...saved].some((k) => k.slice(2).startsWith(en + '|'))) return null;
      const to = nextAt(en);
      if (to < 0) return null;
      const next = optsOf(en)[to];
      return h('button.alt-btn', { type: 'button', 'data-alt': next.match.word ? 'word' : 'phrase', 'data-next': termOf(next), 'aria-label': `이 문장의 다른 표현: ${termOf(next)}로 바꾸기`, onclick: (e: Event) => (e.stopPropagation(), void swapAlt(en)) }, h('span', { 'aria-hidden': 'true' }, '⇄ '), h('span.en', { lang: 'en' }, termOf(next)), '로 바꾸기');
    };
    const swapNote = (en: string) => (st.swapNote === en ? h('div.tiny.swap-note', { id: 'swap-note', role: 'status' }, '표현을 바꿔서 이 문장의 선택을 해제했어요.') : null);
    /**
     * (L32) 보기 방식: 표현 목록(기본) ↔ 문장으로 보기. 내장 사전 · 뜻 확인 · AI 추천에 함께 적용하고, 마지막에 고른 것을 기억한다.
     * 바꿔도 체크 · 고른 뜻 · 담은 상태는 그대로다(화면에 그리는 모양만 바뀐다). 보던 줄이 화면에서 밀려나지 않게 자리를 맞춘다.
     */
    const sview = data.settings.findView === 'sentence';
    const switchView = () => {
      const main = document.querySelector('main');
      const rows = [...document.querySelectorAll<HTMLElement>('.urow[data-key]')];
      const top = main?.getBoundingClientRect().top || 0;
      const first = rows.find((r) => r.getBoundingClientRect().bottom > top + 4);
      const anchor = first && main && main.scrollTop > 0 ? { key: first.dataset.key!, off: first.getBoundingClientRect().top - top } : null;
      data.settings.findView = sview ? 'term' : 'sentence';
      // 저장 위치를 정한 뒤에만 저장에 남긴다(임시로 쓰는 동안에는 이번에 연 동안만 기억한다).
      if (app.store.choice !== 'temp') void app.store.commit('settings');
      void app.render();
      let tries = 0;
      const settle = () => {
        const btnEl = document.querySelector<HTMLElement>('#view-toggle');
        const m = document.querySelector('main');
        if (!btnEl || !m || (btnEl.dataset.view === (sview ? 'sentence' : 'term') && ++tries < 40)) return void (tries < 40 && setTimeout(settle, 25));
        if (anchor) {
          const row = [...document.querySelectorAll<HTMLElement>('.urow[data-key]')].find((r) => r.dataset.key === anchor.key);
          if (row) {
            (m as HTMLElement).style.scrollBehavior = 'auto';
            m.scrollTop += row.getBoundingClientRect().top - m.getBoundingClientRect().top - anchor.off;
            (m as HTMLElement).style.scrollBehavior = '';
          }
        }
        btnEl.focus({ preventScroll: true });
      };
      settle();
    };
    // 전체 접기 ↔ 전체 펼치기: 마지막 선택을 기억한다(줄마다 따로 접고 편 것은 이때 지운다). 보던 자리는 그대로 둔다.
    const flipAll = () => {
      data.settings.findExpand = !expandAll;
      closedSet.clear();
      openSet.clear();
      if (app.store.choice !== 'temp') void app.store.commit('settings');
      rerender();
    };
    const bview = (st.pickMode ?? (CONFIG.features.blankPick ? 'blank' : 'term')) === 'blank' && !sview;
    const peek = (st.peek ??= new Set<string>());
    // (L44) 고르는 방식 전환: 선택 · 고른 뜻 · 순서 · 담음 상태는 그대로다. 빈칸으로 돌아오면 하나씩 열어 본 것은 다시 가린다.
    const setMode = (m: 'blank' | 'term') => ((st.pickMode = m), m === 'blank' ? peek.clear() : undefined, rerender());
    const modeNow = sview ? 'term' : bview ? 'blank' : 'term';
    const modeToggle = h(
      'div.seg.umode',
      { id: 'pick-mode', role: 'group', 'aria-label': '고르는 방식' },
      h('button' + (modeNow === 'blank' ? '.on' : ''), { type: 'button', id: 'mode-blank', 'aria-pressed': String(modeNow === 'blank'), onclick: () => (sview ? ((data.settings.findView = 'term'), (st.pickMode = 'blank'), peek.clear(), rerender()) : setMode('blank')) }, '빈칸으로 고르기'),
      h('button' + (modeNow === 'term' ? '.on' : ''), { type: 'button', id: 'mode-term', 'aria-pressed': String(modeNow === 'term'), onclick: () => setMode('term') }, '단어와 뜻 보기'),
    );
    const viewToggleOld = h('div.uview', sview ? null : btn(expandAll ? '전체 접기' : '전체 펼치기', flipAll, 'sm ghost', { id: 'expand-all', 'data-expanded': String(expandAll), 'aria-label': expandAll ? '모든 줄의 문장 접기' : '모든 줄의 문장 펼치기' }), btn(sview ? '표현으로 보기' : '문장으로 보기', switchView, 'sm', { id: 'view-toggle', 'data-view': sview ? 'sentence' : 'term', 'aria-label': sview ? '표현 목록으로 보기' : '문장으로 보기(원문과 번역 함께)' }));
    const viewToggle = [modeToggle, bview ? null : viewToggleOld];
    /** 한 줄: 체크 · 표현과 뜻 · (뜻 고르기 / 담음) · 문장 펼치기 */
    // (L44) 빈칸으로 고르기: 영어 표현과 뜻 제목을 숨기고, 실제로 출제될 자리를 단어 수만큼의 빈칸으로 보인다. 번역에서는 대응하는 부분이 확실할 때만 칠한다.
    // 화면 읽기용 이름 · 접는 단추 · 알림에도 정답을 넣지 않는다. [이 표현만 보기]로 그 줄만 열어 볼 수 있다. 고르는 방식과 선택은 서로 독립이다.
    let rowNo = 0;
    const targetMap = new Map<string, string>();
    /** 이 후보를 담으면 실제로 가려질 자리(퀴즈가 쓰는 규칙 그대로) */
    const blankOf = (en: string, make: (sn: Sentence) => Card | null): { start: number; end: number } | undefined => {
      try {
        const sn = { id: 'peek', en, savedAt: '' } as unknown as Sentence;
        const card = make(sn);
        return card ? buildQuestion(card, sn).range : undefined;
      } catch {
        return undefined;
      }
    };
    const blanks = (n: number) => h('span.ublanks.main', { role: 'img', 'aria-label': `빈칸 ${n}단어` }, Array.from({ length: n }, () => h('i.ublank', { 'aria-hidden': 'true' })));
    /** 빈칸을 넣은 원문: 출제 자리는 빈칸으로, 같은 말이 또 나온 자리와 **다른 줄의 정답**이 보이는 자리는 점선으로 가린다 */
    const maskedEn = (en: string, r: { start: number; end: number }, key: string) => {
      const target = en.slice(r.start, r.end).trim();
      const n = target.split(/\s+/).length;
      const others = [...targetMap].filter(([k, t]) => k !== key && !peek.has(k) && veilWorthy(t)).map(([, t]) => t);
      const hide = (text: string) => veilText(text, [target, ...others]);
      return { n, nodes: [...hide(en.slice(0, r.start)), blanks(n), ...hide(en.slice(r.end))] };
    };
    const line = (o: { key: string; kind: 'd' | 'c' | 'a'; hint?: string; term: string; ko: string; en: any; koLine?: string; koTag?: string; tags?: any[]; foot?: any[]; act?: HTMLElement | null; need?: () => void; raw?: string; mask?: { start: number; end: number }; meaning?: string; exprId?: string; koSure?: boolean; study?: { ko: string; start?: number; end?: number } }) => {
      const done = saved.has(o.key);
      const on = sel.has(o.key);
      const no = ++rowNo;
      const hidden = bview && !peek.has(o.key) && !!o.raw && !!o.mask;
      const peekBtn = bview && o.raw && o.mask ? h('button.linkbtn.upeek', { type: 'button', 'data-peek': o.key, 'aria-expanded': String(!hidden), onclick: (e: Event) => (e.stopPropagation(), hidden ? peek.add(o.key) : peek.delete(o.key), rerender()) }, hidden ? '이 표현만 보기' : '다시 가리기') : null;
      if (hidden) {
        const m = maskedEn(o.raw!, o.mask!, o.key);
        // 번역: 학습용 번역의 검증된 구간 → 확정된 기존 번역에서 확실히 찾은 구간. 참고 번역 · 문단 · 못 찾은 경우는 칠하지 않는다.
        const span = o.study && o.study.start !== undefined ? ([o.study.start, o.study.end!] as [number, number]) : !o.study && o.koSure && o.koLine && o.meaning ? koMeaningSpan(o.meaning, o.koLine, o.exprId || '') : undefined;
        const koText = o.study?.ko || o.koLine;
        const ko = koText
          ? h('div.ko', span ? [koText.slice(0, span[0]), h('mark.pairmark', koText.slice(span[0], span[1])), koText.slice(span[1])] : koText, ' ', h('span.tiny', o.study ? '· 학습용 번역' : o.koTag || '· 기존 번역'))
          : // 문장 번역이 없으면 뜻을 보여 준다(문장 번역과 구별한다). 뜻을 아직 고르지 않은 줄에는 없다.
            o.meaning
            ? h('div.ko.umeaning', h('span.tiny', '뜻 · '), o.meaning)
            : null;
        return h(
          'div.urow.ublankrow' + (on ? '.on' : '') + (done ? '.saved' : '') + (o.kind === 'd' ? '.lexpick' : ''),
          { 'data-kind': o.kind, 'data-key': o.key, 'data-saved': done ? '1' : undefined, 'data-hint': o.hint, 'data-hidden': '1' },
          h(
            'button.ucheck',
            { type: 'button', role: 'checkbox', 'aria-checked': String(on || done), 'aria-label': `표현 후보 ${no} ${done ? '담음' : on ? '선택 해제' : '선택'}`, disabled: done ? true : undefined, onclick: () => (o.need && !on ? o.need() : toggle(o.key)) },
            h('span.check', { html: ICON.check }),
          ),
          h(
            'div.grow.umain',
            { onclick: () => (done ? undefined : o.need && !on ? o.need() : toggle(o.key)) },
            h('div.row.wrap.utags', h('span.chip.pri.ucount-words', `영어 ${m.n}단어`), o.tags || []),
            h('div.uex.open', h('div.en', { lang: 'en' }, m.nodes), ko),
            o.need ? h('div.tiny.uneed', '뜻을 고르는 화면에서는 영어 표현이 보여요.') : null,
          ),
          done ? h('span.chip.acorn.udone', '담음') : o.act || null,
          h('div.ufoot', peekBtn, o.foot || []),
        );
      }
      // (L32) 문장으로 보기에서는 모든 줄에 원문(활용형 강조, 빈칸 없음)과 기존 번역을 먼저 보인다. 표현으로 보기(기본)에서는 줄마다 펼칠 수 있다.
      const open = sview || isOpen(o.key) || (bview && peek.has(o.key));
      const ctx = open ? h('div.uex', h('div.en', { lang: 'en' }, o.en), o.koLine ? h('div.ko', o.koLine, ' ', h('span.tiny', o.koTag || '· 기존 번역')) : null) : null;
      return h(
        'div.urow' + (on ? '.on' : '') + (done ? '.saved' : '') + (o.kind === 'd' ? '.lexpick' : '') + (sview ? '.sview' : ''),
        { 'data-kind': o.kind, 'data-key': o.key, 'data-saved': done ? '1' : undefined, 'data-hint': o.hint },
        h(
          'button.ucheck',
          { type: 'button', role: 'checkbox', 'aria-checked': String(on || done), 'aria-label': `${o.term} ${done ? '담음' : on ? '선택 해제' : '선택'}`, disabled: done ? true : undefined, onclick: () => (o.need && !on ? o.need() : toggle(o.key)) },
          h('span.check', { html: ICON.check }),
        ),
        h(
          'div.grow.umain',
          { onclick: () => (done ? undefined : o.need && !on ? o.need() : toggle(o.key)) },
          sview ? ctx : null,
          h('b.en.uterm', { lang: 'en' }, o.term),
          h('div.ko.uko', o.ko),
          o.tags?.length ? h('div.row.wrap.utags', o.tags) : null,
          sview ? null : ctx,
        ),
        done ? h('span.chip.acorn.udone', '담음') : o.act || null,
        sview || bview ? null : h('button.uexp', { type: 'button', 'aria-expanded': String(open), 'aria-label': `${o.term} 문장 ${open ? '접기' : '보기'}`, onclick: () => (flipRow(o.key), rerender()) }, open ? '⌃' : '⌄'),
        // 전환 단추와 안내는 줄 전체 폭을 쓴다(좁은 화면에서 긴 표현이 여러 줄로 쪼개지지 않게).
        o.foot?.some(Boolean) || peekBtn ? h('div.ufoot', peekBtn, o.foot || []) : null,
      );
    };
    const dictRow = (p: LexPick) => line({ key: dKey(p), kind: 'd', term: p.match.display, ko: p.match.ko, en: markExpr(p.en, p.match.start, p.match.end, p.match.word ? undefined : p.match.exprId), koLine: p.ko, tags: [p.match.levelHint ? chip(`추정 ${p.match.levelHint}`) : null].filter(Boolean), foot: [altBtn(p.en), swapNote(p.en)], raw: p.en, mask: blankOf(p.en, (sn) => cardFromMatch(sn, p.match, { id: 'peek', at: '' })), meaning: p.match.ko, exprId: p.match.exprId, koSure: !!p.ko && !p.approx });
    const cfRow = (c: LexPick) => {
      const k = cKey(c);
      const mine = picked[k];
      const hs = hintsOf(c).hints;
      const one = hs.length === 1 && hs[0].translation ? rpEntry(c.match.exprId)?.senses.find((x) => x.id === hs[0].id) || userSenses(data, c.match.exprId, scope).find((u) => u.senseId === hs[0].id) : undefined;
      const ko = mine ? mine.ko : one ? `${one.ko} · 번역 참고` : /unsure$/.test(c.match.senseId) ? '뜻을 골라야 해요' : c.match.word && c.match.opts && !c.match.opts.length ? '뜻을 직접 적어야 해요' : `${c.match.ko}?`;
      return line({
        key: k,
        kind: 'c',
        hint: !mine && one ? hs[0].id : undefined,
        term: c.match.word ? c.en.slice(c.match.start, c.match.end) : c.match.display,
        ko,
        en: markExpr(c.en, c.match.start, c.match.end, c.match.word ? undefined : c.match.exprId),
        koLine: c.ko,
        raw: c.en,
        mask: blankOf(c.en, (sn) => cardFromMatch(sn, c.match, { id: 'peek', at: '' })),
        meaning: mine ? mine.ko : undefined,
        exprId: c.match.exprId,
        koSure: !!c.ko && !c.approx && !!mine,
        tags: [(c.match as any).again === 'new' ? chip('새로운 뜻', 'pri') : (c.match as any).again === 'compare' ? chip('뜻 비교') : null, tierTag(c), c.match.word ? chip(isLower(c) ? 'C1 낱말' : '낱말') : null, c.match.levelHint ? chip(`추정 ${c.match.levelHint}`) : null].filter(Boolean),
        foot: [altBtn(c.en), swapNote(c.en)],
        act: btn(mine ? '뜻 변경' : '뜻 고르기', () => chooseSense(c), 'sm sense-btn', { 'data-cf': k }),
        // 뜻을 고르기 전에는 고를 수 없다: 누르면 뜻 고르기가 열린다.
        need: mine ? undefined : () => chooseSense(c),
      });
    };
    const aiRow = (r: Rec) => {
      const at = r.start ?? r.cand.start;
      const en = r.source.en;
      const k = aKey(r);
      return line({
        key: k,
        kind: 'a',
        term: r.cand.quote,
        ko: r.cand.meaningKo,
        en: at === undefined ? en : [en.slice(0, at), h('mark', r.cand.quote), en.slice(at + r.cand.quote.length)],
        // (L41 개정) 학습용 번역이 있으면 그것을 보인다(기존 번역은 그대로 저장된다)
        koLine: r.cand.studyKo?.ko || r.source.ko || st.trs?.[en],
        koTag: r.cand.studyKo ? '· 학습용 번역' : r.source.ko ? undefined : '· AI 번역',
        raw: en,
        mask: at === undefined ? undefined : blankOf(en, (sn) => makeCardFromCandidate(sn, r.cand, at, app.store.clock)),
        meaning: r.cand.meaningKo,
        koSure: !!r.source.ko && (r.source as any).link !== 'unconfirmed' && !(r.source as any).approx,
        study: r.cand.studyKo,
        tags: [r.cand.estLevel ? chip(`AI 추정 ${r.cand.estLevel}`) : null, r.cand.studyKo ? chip('학습용 번역') : null].filter(Boolean),
        act: at === undefined ? btn('위치 고르기', () => (openRow(k), (app.scratch.findPos = k), rerender()), 'sm sense-btn') : null,
        need: at === undefined ? () => (openRow(k), (app.scratch.findPos = k), rerender()) : undefined,
      });
    };
    const posPick = (r: Rec) => (r.start === undefined && r.cand.start === undefined && isOpen(aKey(r)) ? h('div.banner.warn', { 'data-pos': aKey(r) }, '같은 구절이 여러 번 나와요. 어느 위치인지 골라 주세요.', h('div.row.wrap', { style: 'margin-top:8px' }, r.cand.positions.map((p, i) => btn(`${i + 1}번째`, () => ((r.start = p), sel.add(aKey(r)), rerender()), 'sm')))) : null);
    const section = (id: string, title: any, n: number, keys: string[], rows: any[], note?: string) =>
      n
        ? h(
            'section.usec',
            { id },
            h('div.row.usec-head', h('h3', { style: 'margin:0;font-size:15px' }, title, ' ', h('span.ucount', String(n))), h('span.grow'), note ? h('span.tiny', note) : null),
            h('div.ulist', rows),
          )
        : null;

    /** 고른 것을 한 번에 담는다. 실제로 담긴 것만 '담음'이 되고, 실패한 것은 고른 채로 남는다. 담은 카드를 돌려준다(없으면 빈 배열, 화면을 떠나야 하면 null) */
    const saveSelected = async (): Promise<Card[] | null> => {
      if (app.scratch.findBusy) return null;
      const dSel = picks.filter((p) => sel.has(dKey(p)));
      const cSel = confirms.filter((c) => sel.has(cKey(c)) && picked[cKey(c)]);
      const aSel = recs.filter((r) => sel.has(aKey(r)) && (r.start ?? r.cand.start) !== undefined);
      if (!dSel.length && !cSel.length && !aSel.length) return [];
      app.scratch.findBusy = true;
      try {
        if (!(await sameChat(app, st.loaded!.chat.key))) return (reset(), null);
        const before = JSON.stringify({ c: data.cards.length, s: data.sentences.length, lu: data.lexUser });
        const made: Card[] = [];
        const done: { key: string; ai: boolean }[] = [];
        const items = [...dSel.map(sentenceItem), ...cSel.map(sentenceItem), ...aSel.map((r) => itemOf(r.source))];
        const { saved: sents, ok } = await saveSentences(app, items, st.work, st.loaded?.chat.key);
        if (!ok) {
          // 원문을 저장하지 못했다: 만든 것을 남기지 않고, 고른 것은 그대로 둔다.
          const b = JSON.parse(before);
          data.sentences.length = b.s;
          app.scratch.findNote = '저장하지 못했어요. 고른 표현은 그대로 두었어요. 다시 눌러 주세요.';
          rerender();
          return null;
        }
        let n = 0;
        for (const p of dSel) {
          const sn = sents[n++];
          // 같은 문장 · 같은 표현 · 같은 뜻은 다시 만들지 않는다(같은 문장의 다른 표현은 따로 남는다).
          const existing = data.cards.find((c) => c.sentenceId === sn.id && c.exprId === p.match.exprId && c.senseId === p.match.senseId);
          const m = sn.en === p.en ? p.match : matchSentence(sn.en, rpIndex()).find((x) => x.exprId === p.match.exprId && x.senseId === p.match.senseId);
          const card = existing || (m ? cardFromMatch(sn, m, { id: newId('c', app.store.clock), at: app.store.now() }) : null);
          if (!card) continue;
          if (!existing) data.cards.push(card);
          made.push(card);
          done.push({ key: dKey(p), ai: false });
        }
        for (const c of cSel) {
          const sn = sents[n++];
          const m = c.match;
          const chosen = picked[cKey(c)];
          const mm = sn.en === c.en ? m : m.word ? undefined : [...matchSentence(sn.en, rpIndex()), ...matchSentence(sn.en, commonIndex())].find((x) => x.exprId === m.exprId);
          const card = mm ? cardFromMatch(sn, mm, { id: newId('c', app.store.clock), at: app.store.now(), meaningKo: chosen.ko }) : null;
          if (!card) continue;
          // 고른 뜻을 이 방의 개인 뜻으로 남긴다(다음에 같은 표현을 만나면 먼저 제안한다). 사전은 바뀌지 않는다.
          // (L33) 같은 형태의 다른 낱말에서 고른 풀이면 그 낱말 ID · 개정 번호로 남긴다(strained 에서 strain 의 동사 풀이를 고른 경우).
          if (chosen.expr) ((card.exprId = chosen.expr.id), (card.dictRev = chosen.expr.rev));
          // (1.90.1) 추천할 때의 난도와 고른 뜻의 난도가 다르면 고른 뜻의 것을 남긴다.
          if (chosen.level) card.estLevel = chosen.level;
          // (L41 개정) 뜻 확인에서 받은 학습용 번역: 이 카드의 원문 · 표현 · 뜻에 묶어 둔다.
          if (chosen.study) card.studyKo = { ...chosen.study, for: studyKey(sn.en, card.answer, card.meaningKo) };
          // (L34) 고른 선택지 ID를 카드에 남긴다(다음에 같은 낱말을 만났을 때 뜻 단위로 가린다). 순번 · 번역 문구를 키로 쓰지 않는다.
          if (chosen.opt) card.optId = chosen.opt.slice(Math.max(chosen.opt.lastIndexOf(SEP2), chosen.opt.lastIndexOf(':')) + 1);
          const kept = rememberSense(data, { exprId: card.exprId!, senseId: chosen.id, ko: chosen.ko, scope }, app.store.now());
          card.senseId = kept.senseId;
          const dup = data.cards.find((x) => x.sentenceId === sn.id && x.exprId === card.exprId);
          if (!dup) data.cards.push(card);
          made.push(dup || card);
          st.cfMade.push((dup || card).id);
          done.push({ key: cKey(c), ai: false });
        }
        for (const r of aSel) {
          const sn = sents[n++];
          const existing = data.cards.find((c) => c.sentenceId === sn.id && c.answer === r.cand.quote);
          const card = existing || makeCardFromCandidate(sn, r.cand, r.start, app.store.clock);
          if (!card) continue;
          if (!existing) data.cards.push(card);
          made.push(card);
          done.push({ key: aKey(r), ai: true });
        }
        if (!(await app.save('core'))) {
          // 저장 실패: 만든 것을 되돌리고 고른 것은 그대로 둔다(다시 누를 수 있다).
          const b = JSON.parse(before);
          data.cards.length = b.c;
          data.sentences.length = b.s;
          data.lexUser = b.lu;
          st.cfMade = st.cfMade.filter((id) => data.cards.some((c) => c.id === id));
          app.scratch.findNote = '저장하지 못했어요. 고른 표현은 그대로 두었어요. 다시 눌러 주세요.';
          rerender();
          return null;
        }
        for (const d of done) {
          if (saved.has(d.key)) continue;
          saved.add(d.key);
          sel.delete(d.key);
          d.ai ? savedN.ai++ : savedN.dict++;
        }
        delete app.scratch.findNote;
        return made;
      } finally {
        app.scratch.findBusy = false;
      }
    };
    // 담은 뒤에도 보던 자리를 유지한다(목록 아래에서 담았을 때 맨 위로 튀지 않게).
    const saveOnly = async () => {
      const top = document.querySelector('main')?.scrollTop || 0;
      const made = await saveSelected();
      if (!made) return;
      st.flash = true;
      void app.render();
      // 그리기는 비동기다: 다 그려진 뒤(느린 기기에서는 조금 뒤) 보던 자리로 되돌린다. 그사이 사용자가 직접 움직였으면 그만둔다.
      let tries = 0;
      let last = -1;
      const restore = () => {
        const m = document.querySelector('main');
        if (!m || app.scratch.find !== st) return;
        if (last >= 0 && Math.abs(m.scrollTop - last) > 2) return;
        if (document.querySelector('#saved-count.flash, #saved-count')) m.scrollTop = Math.min(top, m.scrollHeight - m.clientHeight);
        last = m.scrollTop;
        if (++tries < 8) setTimeout(restore, 70);
      };
      setTimeout(restore, 30);
      setTimeout(() => {
        if (app.scratch.find !== st || !st.flash) return;
        delete st.flash;
        const el = document.querySelector('#saved-count');
        if (el) ((el.textContent = `담음 ${(st.savedN?.dict || 0) + (st.savedN?.ai || 0)}장`), el.classList.remove('flash'));
      }, 2600);
    };
    const startLocal = async () => {
      const made = await saveSelected();
      if (!made) return;
      const mine = data.cards.filter((c) => c.srs.stage < 0 && (made.includes(c) || st.cfMade.includes(c.id)));
      if (!mine.length && !saved.size && !resumableSession(data, app.store.today())) return void ((app.scratch.findNote = '풀 표현을 하나 이상 골라 주세요.'), rerender());
      await studyToday(mine.length ? mine : made);
    };

    const n = [...sel].filter((k) => !saved.has(k)).length;
    const total = savedN.dict + savedN.ai;
    // (L34) 전체 선택은 바로 담을 수 있는 것(사전 · 위치가 정해진 AI 추천)에만 적용한다. 뜻 확인은 뜻을 정해야 고른 것이 된다.
    const selectable = [...picks.map(dKey), ...recs.filter((r) => (r.start ?? r.cand.start) !== undefined).map(aKey)].filter((k) => !saved.has(k));
    // (L44) 가려 둔 줄들의 출제 낱말: 다른 줄의 문장과 AI 문장 고르기에서도 가린다(한 줄의 정답이 다른 줄에서 보이지 않게).
    targetMap.clear();
    if (bview) {
      const put = (k: string, en: string, make: (sn: Sentence) => Card | null) => { const r = blankOf(en, make); if (r) targetMap.set(k, en.slice(r.start, r.end).trim()); };
      for (const p of picks) put(dKey(p), p.en, (sn) => cardFromMatch(sn, p.match, { id: 'peek', at: '' }));
      for (const c of confirms) put(cKey(c), c.en, (sn) => cardFromMatch(sn, c.match, { id: 'peek', at: '' }));
      for (const r of recs) { const at = r.start ?? r.cand.start; if (at !== undefined) put(aKey(r), r.source.en, (sn) => makeCardFromCandidate(sn, r.cand, at, app.store.clock)); }
    }
    st.veil = bview ? [...targetMap].filter(([k]) => !peek.has(k)).map(([, t]) => t) : [];
    const openPicks = picks.filter((p) => !folded.has(dKey(p)));
    const openConfirms = confirms.filter((c) => !folded.has(cKey(c)));
    const openRecs = recs.filter((r) => !folded.has(aKey(r)));
    const dictSec = section('sec-dict', '바로 담기', openPicks.length, openPicks.map(dKey), openPicks.map(dictRow));
    const foldedRows = [...picks.filter((p) => folded.has(dKey(p))).map(dictRow), ...confirms.filter((c) => folded.has(cKey(c))).map((c) => cfRow(c)), ...recs.filter((r) => folded.has(aKey(r))).map((r) => aiRow(r))];
    const savedSec = foldedRows.length
      ? h('details.fold.usec.ufold', { id: 'lex-saved', 'data-noscroll': '', open: st.savedOpen ? true : undefined, ontoggle: (e: Event) => (st.savedOpen = (e.currentTarget as HTMLDetailsElement).open) }, h('summary', { id: 'lex-saved-title' }, h('h3', { style: 'display:inline;margin:0;font-size:15px' }, `담은 표현 ${foldedRows.length}장`)), h('div.ulist', foldedRows))
      : null;
    const unpicked = confirms.filter((c) => !picked[cKey(c)] && !saved.has(cKey(c)));
    // 뜻을 차례로 고르는 지름길: 아직 고르지 않은 후보를 하나씩 연다(고르기만 한다. 담는 것은 아래 단추다).
    // (L34) 뜻 확인: 바로 담을 표현이 있으면 접어 두고(추가 선택), 없으면 처음부터 펼친다. 접혀 있어도 고른 수를 보인다. 수준은 구역 안의 순서에만 쓴다.
    const cfRows = [...openConfirms.map(cfRow), unpicked.length ? h('div.urow.useq', btn('하나씩 확인하기', () => openSense({ i: 0, key: cKey(unpicked[0]), seq: true, text: '', at: 0 }), 'block sm', { id: 'cf-start' })) : null];
    const cfChosen = confirms.filter((c) => sel.has(cKey(c)) && !saved.has(cKey(c))).length;
    const cfTitle = `표현 ${openConfirms.length}개를 더 발견했어요!`;
    const cfIsOpen = !CONFIG.features.confirmFolded || !picks.length || !!st.cfOpen;
    // (V3) 뜻 고르고 더 담기: 연보라 카드 전체를 눌러 펼치고 접는다. '뜻 확인 N개'만으로는 눌러서 더 담을 수 있다는 것이 보이지 않았다.
    const cfSec = openConfirms.length
      ? h(
          'details.fold.usec.ufold.umore',
          { id: 'lex-confirm', 'data-noscroll': '', 'data-kind': openConfirms.every((c) => c.match.word) ? 'words' : 'mixed', open: cfIsOpen ? true : undefined, ontoggle: (e: Event) => { const d = e.currentTarget as HTMLDetailsElement; st.cfOpen = d.open; const cta = d.querySelector('.umore-cta'); if (cta) cta.textContent = d.open ? '표현 접기 ⌃' : '뜻 고르고 더 담기 ›'; } },
          h(
            'summary',
            { id: 'lex-confirm-title', 'aria-label': `${cfTitle}. 문장에 맞는 뜻을 고르면 서재에 담을 수 있어요` },
            h('h3', { style: 'margin:0;font-size:16px' }, cfTitle),
            h('span.tiny', { id: 'lex-confirm-sub' }, '문장에 맞는 뜻을 고르면 서재에 담을 수 있어요.', cfChosen ? ` · ${cfChosen}개 선택` : ''),
            h('span.umore-cta', { 'aria-hidden': 'true' }, cfIsOpen ? '표현 접기 ⌃' : '뜻 고르고 더 담기 ›'),
          ),
          h('div.ulist', cfRows),
        )
      : null;
    // (2.8.0) 저장된 AI 추천: 이 채팅의 지금 후보 문장들로 저장분을 찾는다(요청 없음). 이 찾기에서 이미 받은 추천이 목록에 있으면 찾지 않는다.
    const pool = (st.allCands || st.cands || []).map((c) => ({ n: c.n, en: c.en, ko: c.ko }));
    const chatId = st.loaded?.chat.key ? hashString('chat\u0001' + st.loaded.chat.key) : undefined;
    const savedRec = aiOn && !recs.length && !st.aiEmpty ? savedRecommend(app, chatId, pool) : null;
    const openSavedRec = () => {
      if (!savedRec) return;
      // 저장된 결과만 쓰는 길이다: 확인 창과 전송이 없다(이 기기에 저장된 것을 다시 검증해 그대로 보인다).
      const all = st.allCands || st.cands || [];
      const got = savedRec.cands.map((cand) => ({ cand, source: all.find((c) => c.n === cand.sentenceN)! })).filter((x) => x.source);
      const have = new Set((st.recs || []).map((r) => r.source.n + '|' + r.cand.quote));
      st.recShown = Math.min((st.recs || []).length, st.recShown ?? 0) + CONFIG.recommend.show;
      st.recs = [...(st.recs || []), ...got.filter((r) => !have.has(r.source.n + '|' + r.cand.quote))];
      st.cached = true;
      st.savedRecShown = true;
      if (app.scratch.find === st && app.route.name === 'find') st.aiFocus = 'recs';
      app.toast('저장된 추천을 열었어요 · AI 요청 0회');
      rerender();
    };
    // (V3) 머리 카드의 오늘 학습 안내: 오늘 화면과 같은 계획 계산(dayPlan)을 쓴다. 담기만 해서는 목표 진행 · 보상이 바뀌지 않는다(여기서는 읽기만 한다).
    const plan = dayPlan(data, app.store.today());
    const planNeed = Math.max(0, plan.goalLeft - plan.left);
    const planShow = data.cards.length > 0;
    const planLine = plan.met
      ? '오늘 목표를 달성했어요!'
      : planNeed
        ? `오늘 풀 카드가 ${planNeed}장 더 필요해요.`
        : plan.spareFresh > 0
          ? `오늘은 ${plan.goalDone ? `남은 ${plan.goalLeft}장` : `${plan.target}장`}만 풀면 돼요.`
          : plan.goalDone
            ? `남은 ${plan.left}장이 준비됐어요!`
            : `오늘 풀 카드 ${plan.target}장이 준비됐어요!`;
    const planBox = planShow
      ? h(
          'div.uplan',
          { id: 'lex-plan', 'data-need': String(planNeed), 'data-wait': String(plan.met ? 0 : plan.spareFresh) },
          h('div.uplan-track', { role: 'img', 'aria-label': `오늘 푼 카드 ${Math.min(plan.goalDone, plan.target)}장, 목표 ${plan.target}장` }, h('i', { style: `width:${Math.min(100, Math.round((plan.goalDone / Math.max(1, plan.target)) * 100))}%` })),
          h('div.tiny', { id: 'lex-plan-done' }, `오늘 푼 카드 ${plan.goalDone}/${plan.target}장`),
          h('b', { id: 'lex-plan-line' }, planLine),
          !plan.met && plan.reviewLeft ? h('div.tiny', { id: 'lex-plan-mix' }, `복습 ${plan.reviewLeft}장 · 새 표현 ${plan.freshLeft}장`) : null,
          !plan.met && plan.spareFresh > 0 ? h('div.tiny', { id: 'lex-plan-wait' }, `새 표현 ${plan.spareFresh}장은 서재에서 기다려요.`) : null,
        )
      : null;
    focusAi();
    return frame(
      streaming,
      // 요약: 고르기 전에는 찾은 수와 이번 찾기의 실제 AI 요청 횟수, 담은 뒤에는 실제로 담긴 장수(출처별). 실패 · 중복은 더하지 않는다.
      h(
        'div.uhead' + (total ? '.done' : ''),
        { id: 'lex-head' },
        mascot(total ? 'complete' : 'reading', 64),
        h(
          'div.grow',
          h('b', { id: 'find-title' }, total ? `서재에 ${total}장 담았어요!` : '마음에 드는 표현을 골라 봐!'),
          h('div.tiny', { id: 'lex-counts' }, total ? [savedN.dict ? `내장 사전 ${savedN.dict}장` : '', savedN.ai ? `AI 추천 ${savedN.ai}장` : '', `AI 요청 ${aiReqs}회`].filter(Boolean).join(' · ') : [`사전 ${picks.length}`, `뜻 확인 ${confirms.length}`, recs.length || aiReqs || aiReused ? `AI ${recs.length}` : '', `AI 요청 ${aiReqs}회`, aiReused ? '저장된 결과 재사용' : ''].filter(Boolean).join(' · ')),
          planBox,
          aiOn || jobView ? null : h('div.tiny', { id: 'lex-ai-off', style: 'margin-top:6px' }, h('span.long', '지금은 내장 사전만 써요. AI로 더 찾으려면 '), h('span.short', '내장 사전만 쓰는 중 · '), h('button.linkbtn', { type: 'button', onclick: () => app.go('settings', { menu: 'ai' }) }, 'AI 설정'), h('span.long', '에서 방식을 바꿔 주세요.')),
        ),
      ),
      // (L34) AI 진입점: 요약 바로 아래 전체 폭의 연보라 단추 하나. 누르면 문장 고르는 화면으로 갈 뿐 보내지 않는다(전송은 확인 · 승인 뒤).
      // (L35) 보낸 추천을 기다리는 중 / 도착했으면 새로 보내지 않고 그 상태로 잇는다. 내장 사전 전용이면 단추를 두지 않는다.
      aiOn || jobView
        ? jobView
          ? btn(jobView.state === 'waiting' ? '✦ AI 추천 기다리는 중' : jobView.state === 'done' ? `✦ 추천 결과 보기 · ${jobView.count}개` : '✦ AI 추천 결과 확인', () => openAiJob(app, st), 'block ai-entry' + (jobView.state === 'waiting' ? '' : ' ready'), { id: 'lex-ai', 'data-job': jobView.state })
          : btn(['✦ AI로 채팅 표현 더 찾기 ', h('span', { 'aria-hidden': 'true' }, '›')], () => ((st.lexSkip = true), rerender()), 'block ai-entry ready', { id: 'lex-ai' })
        : null,
      // (2.8.0) 지금 조건에 맞는 저장된 AI 추천이 있으면 새 요청 단추와 따로, 요청 없이 바로 다시 연다. 모두 담았으면 그렇게 알린다.
      savedRec && !jobView && !st.savedRecShown
        ? savedRec.fresh
          ? btn(`저장된 AI 추천 다시 보기 · ${savedRec.fresh}개`, openSavedRec, 'block sm', { id: 'lex-ai-saved', 'aria-label': `저장된 AI 추천 다시 보기 ${savedRec.fresh}개. AI 요청 없이 이 기기에서 열어요` })
          : h('p.tiny.center', { id: 'lex-ai-saved-done', style: 'margin:6px 0 0' }, `저장된 AI 추천 ${savedRec.total}개는 모두 담았어요.`)
        : null,
      app.scratch.findNote ? h('div.banner.warn', { id: 'find-note', role: 'status' }, app.scratch.findNote) : null,
      st.failed ? h('div.banner.bad', { id: 'ai-error' }, `${st.failed} 고른 표현은 그대로예요. 사전에서 찾은 표현은 그대로 담을 수 있어요.`) : null,
      st.aiEmpty ? h('p.tiny', { id: 'ai-empty', role: 'status', 'data-why': st.aiKnown ? 'known' : 'none' }, st.aiKnown ? 'AI가 고른 표현은 이미 담은 표현이에요.' : '이번 문장에서는 AI가 새 표현을 찾지 못했어요.') : null,
      picks.length || confirms.length || recs.length ? viewToggle : null,
      dictSec,
      section('sec-ai', '✦ AI 추천', openRecs.length, openRecs.map(aKey), openRecs.flatMap((r) => [aiRow(r), posPick(r)])),
      recLeft > 0 ? btn(`추천 더 보기 · ${recLeft}개`, moreRecs, 'block sm', { id: 'ai-more', 'aria-label': `AI 추천 더 보기. 남은 ${recLeft}개 가운데 ${Math.min(recLeft, CONFIG.recommend.show)}개를 아래에 잇는다. AI 요청 없음` }) : null,
      cfSec,
      savedSec,
      lowerOffer(),
      scan.again.length ? h('p.tiny', { id: 'lex-again' }, `전에 배운 표현 ${new Set(scan.again.map((a) => a.match.exprId)).size}개를 다시 만났어요.`) : null,
      h('p.tiny.center', { style: 'margin-top:10px' }, h('button.linkbtn', { type: 'button', id: 'lex-other', onclick: () => ((st.lexSkip = true), rerender()) }, '다른 방법으로 찾기')),
      h(
        'div.actionbar.ubar',
        h(
          'div.row.ubar-info',
          h('b', { id: 'sel-count' }, `${n}장 선택`),
          // 목록 아래쪽에서 담아도 결과를 읽을 수 있게, 담은 직후에는 이 자리에서 알린다(위쪽 요약과 같은 수).
          h('span.tiny.grow.center' + (st.flash ? '.flash' : ''), { id: 'saved-count', role: 'status' }, st.flash ? `서재에 ${total}장 담았어요!` : `담음 ${total}장`),
          n
            ? h('button.linkbtn', { type: 'button', id: 'sel-clear', onclick: () => (sel.clear(), rerender()) }, '선택 해제')
            : selectable.length
              ? h('button.linkbtn', { type: 'button', id: 'sel-all', onclick: () => (selectable.forEach((k) => sel.add(k)), rerender()) }, '담을 수 있는 표현 선택')
              : null,
        ),
        h(
          'div.row.two',
          btn(n ? `선택한 표현 담기 · ${n}장` : '선택한 표현 담기', saveOnly, n ? 'pri' : '', { id: 'lex-save', disabled: !n }),
          btn(n ? '담고 오늘 학습하기' : '오늘 학습하기', startLocal, n ? '' : 'pri', { id: 'lex-study', disabled: !n && !total && !resumableSession(data, app.store.today()) }),
        ),
      ),
    );
  }

  // (AI 보완에서 사전이 찾은 문장을 뺀 뒤 비어 있는 것은 '후보 없음'이 아니다: 전체 후보로 판단한다)
  if (!(st.allCands || st.cands).length) {
    const noEn = recent.answers.length && recent.answers.every((a) => a.noEnglish);
    const amb = recent.answers.some((a) => a.ambiguous);
    const exOk = exampleRoom(data, app.store.today()) > 0 && exampleCandidates(data, learnerLevel(app)).length > 0;
    return frame(
      streaming,
      h('div.empty', mascot('hungry', 96), h('p', recent.empty ? (recent.noSource ? '번역된 답변은 있지만 영어 원문을 찾지 못했어요.' : '아직 영어 답변이 없어요.') : noEn ? '이 답변에는 한국어만 남아 있어요.' : amb ? '담을 부분을 직접 골라 주세요.' : '새로 추천할 만한 영어 문장을 찾지 못했어요.'), h('p.muted', { id: 'find-alt' }, recent.empty ? (exOk ? '잉수가 준비한 예문으로 먼저 공부해 볼까요?' : '영문을 직접 붙여넣어 담을 수 있어요.') : '수량을 맞추려고 문장을 지어내지 않아요.')),
      lowerOffer(),
      // (L29) 영어 답변이 없을 때의 다른 길: 내장 예문(준비돼 있을 때) · 영문 직접 붙여넣기 · 채팅으로 돌아가기
      h(
        'div.stack',
        recent.empty && exOk ? btn('내장 예문으로 공부하기', () => (delete app.scratch.examples, app.replace('examples')), 'pri block', { id: 'alt-examples' }) : null,
        btn(recent.empty ? '영문 직접 붙여넣기' : '한영 같이 보기에서 직접 담기', () => (delete app.scratch.pasteOpened, app.replace('bilingual', recent.empty ? { paste: true } : undefined)), recent.empty && exOk ? 'block' : 'pri block', { id: 'alt-paste' }),
        recent.empty ? btn('채팅으로 돌아가기', () => void app.closeToChat(), 'block ghost', { id: 'alt-chat' }) : btn('다시 읽기', reset, 'block'),
      ),
    );
  }

  const approved = () => st.cands.filter((c) => !st.off.has(c.n));
  const saveItem = (c: Candidate) => itemOf(c);

  /* ----- AI 추천 결과(사전 결과가 없는 경우에만 따로 보여 준다. 있으면 위의 통합 목록에 이어 붙는다) ----- */
  if (st.recs && (!scan || (!autoPicks().length && !confirmList().length && !st.recs.length && !st.savedKeys?.size))) {
    // (2.9.0) 여기서도 다섯 개씩 보인다. 담는 것은 보이는 것만이다.
    const recsAll = st.recs;
    const recShown = Math.min(recsAll.length, st.recShown ?? CONFIG.recommend.show);
    const recs = recsAll.slice(0, recShown);
    const recLeft = recsAll.length - recShown;
    /** 추천받은 표현을 서재에 담고 카드를 만든다(학습은 시작하지 않는다) */
    const saveRecs = async (): Promise<Card[] | null> => {
      const usable = recs.filter((r) => (r.start ?? r.cand.start) !== undefined);
      if (!usable.length) return (app.toast('표현의 위치를 먼저 골라 주세요.'), null);
      if (!(await sameChat(app, st.loaded!.chat.key))) return (reset(), null);
      const { saved, ok } = await saveSentences(app, usable.map((r) => saveItem(r.source)), st.work, st.loaded?.chat.key);
      if (!ok) return null;
      const made: Card[] = [];
      usable.forEach((r, i) => {
        const sn = saved[i];
        const existing = data.cards.find((c) => c.sentenceId === sn.id && c.answer === r.cand.quote);
        const card = existing || makeCardFromCandidate(sn, r.cand, r.start, app.store.clock);
        if (!card) return;
        if (!existing) data.cards.push(card);
        made.push(card);
      });
      if (!(await app.save('core'))) return null;
      return made;
    };
    const start = async () => {
      const made = await saveRecs();
      if (made) await studyToday(made);
    };
    const saveRecsOnly = async () => {
      const made = await saveRecs();
      if (!made) return;
      app.toast(`${made.length}장 담았어요. 학습은 오늘 화면에서 시작할 수 있어요.`, 3200);
      st.recs = undefined;
      st.lexSkip = false;
      rerender();
    };
    const another = async (r: Rec) => {
      const rest = approved().filter((c) => !recs.some((x) => x.source.n === c.n));
      st.recs = recsAll.filter((x) => x !== r);
      if (!rest.length) {
        app.toast('남은 후보가 없어요. 이 추천은 뺐어요.');
        return rerender();
      }
      rerender();
      // 남은 추천이 없으므로 추가 호출이 필요하다 → 먼저 알린다.
      if (!(await app.confirm('다른 문장을 추천받을까요?', `남은 후보 ${rest.length}문장을 한 번 더 보내야 해요. 이용 요금이 발생할 수 있어요.`, '보낼 내용 확인'))) return;
      analysisConsent(app, 'recommend', rest.map((c) => ({ n: c.n, en: c.en, ko: c.ko })), (res) => {
        const add = res.cands.map((cand) => ({ cand, source: st.cands.find((c) => c.n === cand.sentenceN)! })).filter((x) => x.source);
        st.recs = [...(st.recs || []), ...add].slice(0, CONFIG.recommend.max);
        rerender();
      }, undefined, { owner: st });
    };
    return frame(
      h('div.row', chip(st.cached ? '저장된 분석 결과' : 'AI 추천', 'pri'), h('span.tiny', `후보 ${approved().length}문장 → 오늘의 표현 ${recs.length}개`)),
      recs.length
        ? null
        : noFind(approved().length === 1 ? approved()[0].en : undefined, st.aiKnown ? 'AI가 고른 표현은 이미 담은 표현이에요.' : undefined),
      recs.map((r) => {
        const en = r.source.en;
        const at = r.start ?? r.cand.start;
        return h(
          'div.card',
          h('div.en', at === undefined ? en : [en.slice(0, at), h('mark', r.cand.quote), en.slice(at + r.cand.quote.length)]),
          r.source.ko ? h('div.ko', { style: 'margin-top:4px' }, r.source.ko, ' ', h('span.tiny', '· 기존 번역')) : null,
          r.cand.studyKo ? h('div.ko', { style: 'margin-top:4px', 'data-from': 'study' }, r.cand.studyKo.ko, ' ', h('span.tiny', '· 학습용 번역')) : null,
          h('div.ko.lead', { style: 'margin-top:10px' }, h('mark', r.cand.quote), ' ', r.cand.meaningKo),
          r.cand.reasonKo ? h('div.muted', { style: 'margin-top:4px' }, r.cand.reasonKo) : null,
          h('div.row.wrap', { style: 'margin-top:8px' }, r.cand.estLevel ? chip(`AI 추정 ${r.cand.estLevel}`) : null, r.cand.register && r.cand.register !== 'neutral' ? chip(r.cand.register, 'warn') : null, chip('직접 입력'), r.cand.choice ? chip('보기 도움 있음') : null),
          at === undefined
            ? h(
                'div.banner.warn',
                '같은 구절이 여러 번 나와요. 어느 위치인지 골라 주세요.',
                h('div.row.wrap', { style: 'margin-top:8px' }, r.cand.positions.map((p, i) => btn(`${i + 1}번째`, () => ((r.start = p), rerender()), 'sm'))),
              )
            : null,
          h('div.row', { style: 'margin-top:10px' }, btn('다른 문장', () => another(r), 'sm'), btn('빼기', () => ((st.recs = recsAll.filter((x) => x !== r)), rerender()), 'sm ghost')),
        );
      }),
      recLeft > 0 ? btn(`추천 더 보기 · ${recLeft}개`, () => ((st.recShown = recShown + CONFIG.recommend.show), rerender()), 'block sm', { id: 'ai-more' }) : null,
      h('p.tiny.center', { style: 'margin-top:8px' }, h('button.linkbtn', { type: 'button', id: 'recs-back', onclick: () => ((st.recs = undefined), rerender()) }, '처음으로')),
      recs.length
        ? h('div.actionbar.two', btn(`선택한 표현 담기 · ${recs.length}장`, saveRecsOnly, '', { id: 'recs-save' }), btn('담고 오늘 학습하기', start, 'pri', { id: 'recs-study' }))
        : null,
    );
  }

  /* ----- 기기에서 찾은 후보 ----- */
  const ready = analysisReady(app);
  // (L25) 방식과 상관없이 보낼 후보는 모두 미선택으로 시작한다. 고른 문장만, 보낼 내용을 확인한 뒤에 보낸다.
  // AI 보완: 내장 사전이 표현을 찾은 문장은 후보에서 뺀다. 남는 문장이 없으면 그렇다고 알리고, 원하면 이번 요청만 범위를 넓힌다.
  const saver = data.settings.provider === 'risu' && data.settings.aiMode === 'saver';
  const allCands = (st.allCands ??= st.cands.slice());
  const found = new Set((scan?.candidates || []).map((c) => c.en));
  st.cands = saver && !st.widen ? allCands.filter((c) => !found.has(c.en)) : allCands.slice();
  if (!st.saverInit) {
    st.saverInit = true;
    st.off = new Set(allCands.map((c) => c.n));
  }
  const list = h(
    'div',
    st.cands.map((c) =>
      h(
        'button.pair' + (st.off.has(c.n) ? '' : '.on'),
        {
          type: 'button',
          onclick: (e: Event) => {
            st.off.has(c.n) ? st.off.delete(c.n) : st.off.add(c.n);
            (e.currentTarget as HTMLElement).classList.toggle('on', !st.off.has(c.n));
            draw();
          },
        },
        h('span.check', { html: ICON.check }),
        h(
          'div.grow',
          // (L44) 빈칸으로 고르는 중이면 여기서도 가려 둔 정답 낱말을 가린다. [원문 보기]로 그 문장만 열 수 있고, 보내기 전 확인 화면에서는 보내는 글 전체가 보인다.
          (() => {
            const targets = (st.veil || []).filter((t) => (t.trim().length >= 2));
            const nodes = targets.length && !(st.aiPeek ??= new Set<string>()).has(c.n) ? veilText(c.en, targets) : [c.en];
            const veiled = nodes.length > 1;
            const en = h('div.en', { style: 'margin-top:0', 'data-veiled': veiled ? '1' : undefined }, nodes);
            return veiled
              ? [en, h('button.linkbtn.upeek', { type: 'button', 'data-ai-peek': c.n, onclick: (e: Event) => (e.stopPropagation(), st.aiPeek!.add(c.n), en.replaceChildren(c.en), en.removeAttribute('data-veiled'), (e.currentTarget as HTMLElement).remove()) }, '원문 보기')]
              : en;
          })(),
          c.ko ? h('div.ko', c.ko) : null,
        ),
      ),
    ),
  );
  const head = h('div');
  const bar = h('div.actionbar');
  const draw = () => {
    const n = approved().length;
    const lexNote = !scan ? null : autoPicks().length || confirmList().length ? h('p.tiny', { id: 'lex-back' }, btn(`내장 사전 결과 보기 · ${autoPicks().length + confirmList().length}개`, () => ((st.lexSkip = false), rerender()), 'sm')) : h('p.tiny', { id: 'lex-none' }, scan.confirm.length ? `${scan.scanned}문장을 살폈지만 새로 풀 표현은 못 찾았어.` : `${scan.scanned}문장을 살폈지만 이번 장면에선 아직 아는 표현을 못 찾았어.`);
    // 전체 선택 · 전체 해제: 직접 누를 때만 바뀐다(미리 골라 두지 않는 것은 그대로다). 보내기 전의 확인도 그대로 거친다.
    const all = n === st.cands.length;
    const pickAll = btn(
      all ? '전체 해제' : '전체 선택',
      () => {
        st.off = all ? new Set(st.cands.map((c) => c.n)) : new Set();
        list.querySelectorAll('button.pair').forEach((el, i) => el.classList.toggle('on', !st.off.has(st.cands[i].n)));
        draw();
      },
      'sm',
      { id: 'pick-all', 'aria-pressed': String(all) },
    );
    // 선택 수는 이 한 줄에만 적는다(제목과 본문에 되풀이하지 않는다).
    const pickRow = st.cands.length ? h('div.row', { id: 'pick-row', style: 'margin:6px 0 2px' }, h('span.tiny.grow', { id: 'pick-count' }, all ? `${st.cands.length}문장 모두 선택` : `${st.cands.length}문장 중 ${n}개 선택`), pickAll) : null;
    const aiNone = saver && !st.widen && !st.cands.length && allCands.length > 0;
    const guide = !ready.ok
      ? '아직 아무것도 보내지 않았어요. 민감한 문장은 눌러서 빼 주세요. 저장하지 않은 후보는 화면을 닫으면 사라져요.'
      : saver && !st.widen
        ? 'AI로 더 찾아볼 문장을 골라 주세요. 보내기 전에 내용을 확인할 수 있어요.'
        : '내장 사전이 이미 표현을 찾은 문장도 들어 있어요. AI로 더 찾아볼 문장을 골라 주세요. 보내기 전에 내용을 확인할 수 있어요.';
    head.replaceChildren(
      lexNote || '',
      lowerOffer() || '',
      h(
        'div',
        { id: !ready.ok ? 'cands-head' : saver && !st.widen ? 'saver-head' : 'wide-head' },
        h('div.row', chip(!ready.ok ? '문장 후보' : saver && !st.widen ? '내장 사전 + AI 보완' : 'AI로 폭넓게 분석', ready.ok ? 'pri' : undefined), h('b', { id: 'ai-pick-title' }, ready.ok ? 'AI로 단어와 표현 더 찾기' : '담을 문장 고르기')),
        // 고를 문장이 없을 때는 '골라 주세요' 안내를 보이지 않는다(목록이 생기면 보인다).
        aiNone ? null : h('p.muted', { id: 'pick-guide' }, guide),
        // AI 보완인데 남은 문장이 없다: 사전이 이미 다 찾았다고 알리고, 원하면 같은 문장도 살펴보게 한다(이번 요청만 넓힌다. 보내기 전 확인은 그대로다).
        aiNone
          ? h('div.banner.info', { id: 'ai-none' }, '내장 사전에서 이미 표현을 찾았어요. 같은 문장에서 AI로 다른 표현도 찾아볼까요?', h('div', { style: 'margin-top:8px' }, btn('같은 문장도 AI로 살펴보기', () => ((st.widen = true), rerender()), 'pri sm', { id: 'ai-widen' })))
          : null,
        pickRow,
      ),
    );
    bar.replaceChildren(
      btn(
        '서재에만 담기',
        async () => {
          if (!n) return;
          if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
          const { saved, ok } = await saveSentences(app, approved().map(saveItem), st.work, st.loaded?.chat.key);
          if (!ok) return;
          delete app.scratch.find;
          app.toast('문장은 서재에 있어요. 뜻을 직접 적어 빈칸을 만들 수 있어요.');
          app.stack = [{ name: 'library' }];
          app.go('reading', { id: saved[0].id });
        },
        '',
        { disabled: !n },
      ),
      // AI 보완 후보가 없을 때는 누를 수 없는 [보낼 내용 확인하기]를 보이지 않는다(위의 [같은 문장도 AI로 살펴보기]로 넓힌다).
      aiNone
        ? ''
        : btn(
        '보낼 내용 확인하기',
        async () => {
          // (L35) 앞서 보낸 추천이 있으면(기다리는 중 · 도착) 새로 보내지 않고 그것으로 잇는다.
          if (aiJobView(app, st)) return openAiJob(app, st);
          if (!n) return;
          if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
          st.failed = undefined;
          analysisConsent(
            app,
            'recommend',
            approved().map((c) => ({ n: c.n, en: c.en, ko: c.ko })),
            (res) => {
              const got = res.cands.map((cand) => ({ cand, source: allCands.find((c) => c.n === cand.sentenceN)! })).filter((x) => x.source);
              st.cached = res.cached;
              // (L25) 사전 결과가 있으면 같은 목록에 'AI 추천'으로 이어 붙인다: 이미 있는 것은 다시 넣지 않고, 사전 쪽의 선택과 고른 뜻은 그대로다.
              if (scan && (autoPicks().length || confirmList().length || (st.savedKeys?.size || 0) > 0 || (st.recs || []).length)) {
                const have = new Set((st.recs || []).map((r) => r.source.n + '|' + r.cand.quote));
                st.recShown = Math.min((st.recs || []).length, st.recShown ?? 0) + CONFIG.recommend.show; // 앞서 보이던 것 + 새로 다섯 개
                st.recs = [...(st.recs || []), ...got.filter((r) => !have.has(r.source.n + '|' + r.cand.quote))];
                st.aiEmpty = !got.length;
                st.aiKnown = res.note === 'known';
                st.lexSkip = false;
                // (L39) 이 화면에 그대로 있을 때만, 결과를 그린 뒤 한 번 그 자리로 옮긴다(떠났거나 다른 찾기로 바뀌었으면 끌어오지 않는다).
                if (app.scratch.find === st && app.route.name === 'find') st.aiFocus = got.length ? 'recs' : 'empty';
              } else {
                st.recs = got;
                st.recShown = CONFIG.recommend.show;
                st.aiKnown = res.note === 'known';
              }
              rerender();
            },
            (msg, rec) => {
              st.failed = msg;
              st.failedRec = rec;
              if (app.scratch.find === st && app.route.name === 'find') st.aiFocus = 'fail';
              rerender();
            },
            { owner: st, chat: st.loaded?.chat.key ? hashString('chat\u0001' + st.loaded.chat.key) : undefined },
          );
        },
        'pri',
        { id: 'ai-next', disabled: !n && !aiJobView(app, st) }, // (AI를 쓸 수 없을 때는 누르면 까닭을 알려 준다)
      ),

    );
  };
  draw();
  focusAi();
  return frame(
    streaming,
    head,
    st.failed
      ? h(
          'div.banner.bad',
          { id: 'ai-error' },
          `${st.failed} 후보는 그대로 있어요. ‘서재에만 담기’로 담아 두면 직접 뜻을 적거나 나중에 다시 요청할 수 있어요. 자동으로 다시 보내지 않아요.`,
          st.failedRec ? h('div', { style: 'margin-top:8px' }, btn('자세히', () => errorDetail(app, st.failedRec!), 'sm')) : null,
        )
      : null,
    ready.ok
      ? null
      : h(
          'div.banner.info',
          ready.reason!,
          app.host.provider
            ? h(
                'div',
                { style: 'margin-top:8px' },
                btn(
                  '리수 보조 모델로 켜기',
                  async () => {
                    data.settings.provider = 'risu';
                    data.settings.modelMode = 'sub';
                    data.settings.aiMode = 'saver'; // 새로 켜면 필요한 문장만 보내는 방식으로 시작한다
                    data.settings.saverAsked = true;
                    await app.save('settings');
                    app.toast('필요한 문장만 AI로 켰어요. 보내기 전에 항상 내용을 확인할 수 있어요.');
                    rerender();
                  },
                  'sm',
                ),
              )
            : null,
        ),
    // (L39) 내장 사전이 하나도 못 찾았고 AI도 쓰지 않는 동안: 다음 길을 바로 보여 준다(AI 없이 이어 갈 수 있다).
    scan && !autoPicks().length && !confirmList().length && !ready.ok ? noFind(st.cands.length === 1 ? st.cands[0].en : undefined) : null,
    list,
    bar,
  );
}
