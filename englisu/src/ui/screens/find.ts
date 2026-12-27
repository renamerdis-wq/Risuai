import type { ExpressionCandidate } from '../../core/analysis';
import { openDict } from '../dictSheet';
import { markExpr } from '../markExpr';
import { blockedPhrase } from '../../core/lexContext';
import { senseCheckConsent } from '../flows';
import type { SenseCheck } from '../../core/senseCheck';
import { makeCardFromCandidate } from '../../core/cards';
import { CONFIG } from '../../core/config';
import { newId } from '../../core/dates';
import { countKo } from '../../core/grade';
import { cardFromMatch, knownKeys, knownWordIds, matchSentence, scanAll, wordAsMatch, type LexPick, type ScanResult } from '../../core/lexicon';
import { advIndex, BASIC_VERBS, commonIndex, RP_LEXICON, rpEntry, rpIndex, WORD_LEXICON, wordEntry, wordIndex } from '../../core/lexiconData';
import { fillPhrases, planWords } from '../../core/lexContext';
import { pairedKo, suggestSenses, type SenseHint } from '../../core/senseHint';
import { cleanMeaning, isMuted, MEANING_MAX, mute, rememberSense, scopeOfChat, userSenses } from '../../core/lexUser';
import { pickCandidates, type Candidate } from '../../core/extract';
import { rankByDistribution } from '../../core/level';
import { startSession, resumableSession } from '../../core/store';
import type { Card, Cefr } from '../../core/types';
import type { App } from '../app';
import { levelDone, resumeSetup, setupDone } from '../setup';
import { btn, chip, h, ICON } from '../dom';
import { analysisConsent, analysisReady, errorDetail, learnerLevel, loadRecent, sameChat, saveSentences, type Loaded } from '../flows';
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
  cf?: { i: number; pick?: string; text: string; koOpen?: boolean; at?: number; moreOpen?: boolean; ai?: { res?: SenseCheck; fail?: string; asked: string[] } };
  /** 이번 찾기에서 건너뛴 후보(문장) */
  cfSkip: Set<string>;
  /** 뜻을 확인해 담은 카드 */
  cfMade: string[];
  /** '필요한 문장만 AI'에서 후보를 모두 꺼 둔 채로 시작했는지 */
  saverInit?: boolean;
  /** (L28-1) 고급 학습자의 낮은 수준 추천을 한 번 접어 두었는지 */
  hiInit?: boolean;
  /** '함께 익힐 표현'을 펼쳐 두었는지 */
  lowerOpen?: boolean;
  /** (L25) 이번 찾기에서 이미 담은 사전 추천(문장) */
  savedEn?: Set<string>;
  /** (L25) AI 보완에서 '같은 문장도 AI로 살펴보기'를 눌렀는지(이번 요청의 범위만 넓힌다) */
  widen?: boolean;
  /** 사전 후보가 있는 문장을 빼기 전의 전체 후보 */
  allCands?: Candidate[];
}

/** 채팅에서 표현 찾기: 누를 때만 최근 답변을 읽고, 승인한 후보만 한 번에 보낸다. */
export async function find(app: App): Promise<HTMLElement> {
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
  if (!st.loaded && !st.error) {
    const r = await loadRecent(app);
    if ('error' in r) st.error = r.error;
    else {
      st.loaded = r;
      st.work = data.settings.defaultWork || r.chat.title || '내 작품';
      st.cands = pickCandidates(r.recent.answers, learnerLevel(app), data.sentences.map((s) => s.en));
      // 기기 사전으로 먼저 찾는다: 허용된 최근 답변의 유효 문장을 모두 본 뒤 선별한다. 외부 요청은 없다.
      st.scope = scopeOfChat((await app.host.chatKey().catch(() => null)) || r.chat.key);
      if (CONFIG.features.localLexicon) st.scan = scanAll(r.recent.answers, rpIndex(), { level: learnerLevel(app), saved: data.sentences.map((s) => s.en), known: knownKeys(data.cards), block: blockedPhrase });
      // 낱말은 표현이 잡히지 않은 문장에서만, 학습자 수준과 같거나 한 단계 위인 것을 최대 세 개 고른다. 전부 뜻 확인을 거친다.
      if (st.scan && CONFIG.features.localWords) {
        const wopt = { level: learnerLevel(app), saved: data.sentences.map((s) => s.en), known: knownWordIds(data.cards), takenSentences: new Set(st.scan.candidates.map((c) => c.en)), max: 3 };
        const asPick = (w: { en: string; msgId?: string; ko?: string; approx?: boolean; koPara?: string; match: any }): LexPick => ({ en: w.en, msgId: w.msgId, ko: w.ko, approx: w.approx, koPara: w.koPara, match: wordAsMatch(w.match) }) as LexPick;
        // 자주 쓰는 표현 보충을 낱말보다 먼저 고른다: 표현이 잡힌 문장은 표현으로 배우는 편이 낫다(16차 검수).
        st.fills = fillPhrases(r.recent.answers, commonIndex(), { level: learnerLevel(app), have: st.scan.candidates.length, taken: wopt.takenSentences, saved: data.sentences.map((s) => s.en), known: knownKeys(data.cards) });
        // 낱말: 초급은 자기 수준 두 칸 먼저 · 20단어 이내, 그 밖은 기존 순서 뒤 빈자리에 고급 낱말을 보탠다. 보충 표현이 차지한 문장은 쓰지 않는다.
        const plan = planWords(r.recent.answers, rpIndex(), wordIndex(), advIndex(), BASIC_VERBS, { ...wopt, takenSentences: new Set([...wopt.takenSentences, ...st.fills.map((f) => f.en)]) });
        st.words = plan.own.map(asPick);
        // C2 낱말이 하나도 없고 C1 낱말이 실제로 있을 때만 권한다. 누르기 전에는 섞지 않는다.
        st.lower = plan.lower.map(asPick);
      }
    }
  }
  const rerender = () => void app.render();
  const reset = () => {
    delete app.scratch.find;
    rerender();
  };
  const frame = (...kids: any[]) => h('div', { style: 'display:flex;flex-direction:column;height:100%;min-height:0' }, app.header('채팅에서 표현 찾기', { back: true }), h('main.fade', kids));

  if (st.error) return frame(h('div.empty', mascot('hungry', 96), h('p', st.error)), h('div.stack', btn('다시 읽기', reset, 'block'), btn('한영 같이 보기에서 직접 담기', () => app.replace('bilingual'), 'block')));
  const recent = st.loaded!.recent;
  const streaming = recent.skippedStreaming ? h('div.banner.warn', '아직 쓰고 있는 답변이에요. 그 답변은 빼고 직전 답변까지만 읽었어요.') : null;

  /* ----- 기기 사전으로 찾은 표현 (AI 요청 0회) ----- */
  const scan = st.scan;
  const scope = st.scope || '';
  const MAX = CONFIG.recommend.max;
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
  // 뜻 확인 후보: 자동 추천과 섞지 않는다. 문장당 하나, 같은 표현은 한 번, 자동 추천이 잡은 문장과 다시 묻지 않기로 한 표현은 뺀다.
  const confirmList = (): LexPick[] => {
    if (!scan) return [];
    const taken = new Set(scan.picks.map((p) => p.en));
    const seenEn = new Set<string>();
    const seenExpr = new Set<string>();
    const madeExpr = new Set(data.cards.filter((c) => st.cfMade.includes(c.id)).map((c) => c.exprId));
    // 표현이 먼저, 낱말은 그 뒤에 둔다.
    const list = [...scan.confirm, ...(st.fills || []), ...(st.words || [])].filter((c) => {
      if (taken.has(c.en) || st.cfSkip.has(c.en) || seenEn.has(c.en) || seenExpr.has(c.match.exprId) || madeExpr.has(c.match.exprId) || isMuted(data, c.match.exprId, scope)) return false;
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
    }
    await app.save('core', 'settings');
    delete app.scratch.find;
    app.stack = [{ name: 'today' }];
    app.go('quiz');
  };
  // 길이로 추정해 맞춘 번역은 '확인 필요'로 담는다(확정된 짝으로 저장하지 않는다).
  const sentenceItem = (p: LexPick) => ({ en: p.en, ko: p.ko, koPara: p.koPara, koSource: 'existing' as const, link: p.ko ? (p.approx ? ('unconfirmed' as const) : ('confirmed' as const)) : ('none' as const) });

  // 기존 번역으로 뜻 고르기 돕기(L14): 짝이 확실한 한 문장 번역에서만 단서를 찾는다. 기기 안에서만 보고, 자동으로 고르거나 담지 않는다.
  const hintsOf = (c: LexPick): { hints: SenseHint[]; ko?: string } => {
    if (c.match.word) return { hints: [] };
    const ko = pairedKo(st.loaded!.recent.answers.find((a) => a.msgId === c.msgId) as any, c.en);
    if (!ko) return { hints: [] };
    const e = rpEntry(c.match.exprId);
    const ids = [...(e?.senses || []).filter((x) => !/unsure$/.test(x.id)).map((x) => x.id), ...userSenses(data, c.match.exprId, scope).map((u) => u.senseId)];
    return { hints: suggestSenses({ exprId: c.match.exprId, paired: true, ko, options: [...new Set(ids)], previous: userSenses(data, c.match.exprId, scope)[0]?.senseId }), ko };
  };

  /* ----- 뜻 확인 한 건 ----- */
  if (scan && st.cf && !st.recs) {
    const list = confirmList();
    const cf = st.cf;
    const cur = list[0];
    const room = MAX - st.cfMade.length;
    if (!cur || room <= 0) {
      delete st.cf;
      return find(app);
    }
    const m = cur.match;
    const entry = m.word ? wordEntry(m.exprId) : rpEntry(m.exprId);
    // 여러 가능성을 함께 적은 임시 안내(…_unsure)는 고를 수 있는 뜻이 아니다. 하나를 고르거나 직접 적어야 담을 수 있다.
    const unsure = /unsure$/.test(m.senseId);
    const dictSenses: { id: string; ko: string }[] = (entry?.senses || []).filter((x) => !/unsure$/.test(x.id));
    const mine = userSenses(data, m.exprId, scope).filter((u) => !dictSenses.some((d) => d.id === u.senseId));
    const options = [...dictSenses.map((d) => ({ id: d.id, ko: d.ko, from: m.word ? WORD_LEXICON.name : RP_LEXICON.name })), ...mine.map((u) => ({ id: u.senseId, ko: u.ko, from: '내가 적은 뜻' }))].sort((x, y) => (x.id === m.senseId ? -1 : y.id === m.senseId ? 1 : 0));
    // 이 방에서 이 표현에 지난번 고르거나 적은 뜻이 있으면 그것을 맨 앞에 두고 먼저 권한다(개인 사전, L6). 다른 방의 뜻은 쓰지 않는다.
    const pref = userSenses(data, m.exprId, scope)[0];
    const prefAt = pref ? options.findIndex((o) => o.id === pref.senseId) : -1;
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
    if (cf.pick === undefined) cf.pick = clash ? '' : prefAt >= 0 ? pref!.senseId : m.why === 'tie' || unsure ? '' : m.senseId;
    // 지금 고른 뜻. 적는 동안에는 화면을 다시 그리지 않으므로 누르는 순간의 값으로 읽는다.
    const pickNow = (): { id: string | undefined; ko: string } | null => {
      const custom = cleanMeaning(cf.text);
      return cf.pick === '__custom' ? (custom ? { id: undefined, ko: custom } : null) : options.find((o) => o.id === cf.pick) || null;
    };
    const chosen = pickNow();
    const next = () => {
      st.cf = { i: cf.i + 1, text: '', at: Date.now() };
      rerender();
    };
    const keep = async () => {
      // 연속 탭은 한 번만 처리한다: 처리 중이거나, 방금 다음 후보로 넘어온 직후의 탭은 무시한다(같은 자리에 새 버튼이 놓이기 때문).
      const chosen = pickNow();
      if (!chosen || app.scratch.cfBusy || Date.now() - (cf.at || 0) < 500) return;
      app.scratch.cfBusy = true;
      try {
        if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
        const before = JSON.stringify({ c: data.cards.length, lu: data.lexUser });
        const sentencesBefore = data.sentences.length;
        const { saved, ok } = await saveSentences(app, [sentenceItem(cur)], st.work);
        if (!ok) {
          data.sentences.length = sentencesBefore; // 저장하지 못한 문장을 메모리에도 남기지 않는다
          return app.toast('저장하지 못했어요. 다시 눌러 주세요.');
        }
        const s = saved[0];
        const mm = s.en === cur.en ? m : m.word ? undefined : [...matchSentence(s.en, rpIndex()), ...matchSentence(s.en, commonIndex())].find((x) => x.exprId === m.exprId);
        const made = mm ? cardFromMatch(s, mm, { id: newId('c', app.store.clock), at: app.store.now(), meaningKo: chosen.ko }) : null;
        if (!made) return app.toast('카드를 만들지 못했어요.');
        // 고른 뜻을 이 방의 개인 뜻으로 남긴다(다음에 같은 표현을 만나면 먼저 제안한다). 사전은 바뀌지 않는다.
        const kept = rememberSense(data, { exprId: m.exprId, senseId: chosen.id, ko: chosen.ko, scope }, app.store.now());
        made.senseId = kept.senseId;
        const dup = data.cards.find((c) => c.sentenceId === s.id && c.exprId === made.exprId);
        if (!dup) data.cards.push(made);
        if (!(await app.save('core'))) {
          // 저장 실패: 만든 것을 되돌리고 적어 둔 뜻은 화면에 남긴다
          const b = JSON.parse(before);
          data.cards.length = b.c;
          data.lexUser = b.lu;
          data.sentences.length = sentencesBefore;
          return app.toast('저장하지 못했어요. 다시 눌러 주세요.');
        }
        st.cfMade.push((dup || made).id);
        next();
      } finally {
        app.scratch.cfBusy = false;
      }
    };
    const radio = (id: string, label: any, from?: string) =>
      h(
        'button.pair.cf-opt' + (cf.pick === id ? '.on' : ''),
        { type: 'button', role: 'radio', 'aria-checked': String(cf.pick === id), 'data-sense': id, onclick: () => ((cf.pick = id), rerender()) },
        h('span.check', { html: ICON.check }),
        h('div.grow', label, from ? h('div.tiny', from) : null),
      );
    const input = h('input.field', { id: 'cf-text', value: cf.text, maxlength: MEANING_MAX, placeholder: '이 문장에서의 뜻을 직접 적어요', 'aria-label': '내가 적는 뜻' }) as HTMLInputElement;
    input.addEventListener('input', () => {
      cf.text = input.value;
      cf.pick = '__custom';
      // 다시 그리면 초점을 잃으므로 버튼과 선택 표시만 고친다.
      keepBtn.toggleAttribute('disabled', !cleanMeaning(cf.text));
      document.querySelectorAll('.cf-opt').forEach((o) => o.classList.toggle('on', (o as HTMLElement).dataset.sense === '__custom'));
    });
    input.addEventListener('focus', () => setTimeout(() => keepBtn.scrollIntoView({ block: 'nearest' }), 300));
    const keepBtn = btn('이 뜻으로 담기', keep, 'pri', { disabled: !chosen }) as HTMLButtonElement;
    keepBtn.id = 'cf-keep';
    const en = cur.en;
    // 번역 단서가 있을 때의 선택지: 단서가 가리키는 뜻(과 지난번에 고른 뜻)을 위에, 나머지는 접어 둔다. 직접 적기는 늘 보인다.
    const noteOf = (x: SenseHint) => [x.translation ? '번역에 비슷한 말이 있어요' : '', x.previous ? '지난번에 고름' : ''].filter(Boolean).join(' · ');
    const topIds = new Set(hint.hints.map((x) => x.id));
    const rest = options.filter((o) => !topIds.has(o.id));
    const more = h(
      'details',
      { id: 'cf-more', 'data-noscroll': '' },
      h('summary', `다른 뜻 ${rest.length}개 보기`),
      rest.map((o) => radio(o.id, h('div.ko.lead', { style: 'margin:0' }, o.ko))),
    ) as HTMLDetailsElement;
    more.open = !!cf.moreOpen || rest.some((o) => o.id === cf.pick);
    more.addEventListener('toggle', () => (cf.moreOpen = more.open));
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
      : h('div', { role: 'radiogroup', 'aria-label': '뜻 고르기' }, options.map((o) => radio(o.id, h('div.ko.lead', { style: 'margin:0' }, o.ko), o.from)), radio('__custom', input, `내가 적은 뜻 · ${MEANING_MAX}자까지`));
    return frame(
      h('div.row', { id: 'cf-head' }, chip('뜻 확인', 'pri'), m.word ? chip(isLower(cur) ? 'C1 낱말' : '낱말') : null, h('b', `${st.cfMade.length + 1}번째 · 남은 후보 ${list.length}개`), h('span.grow'), btn('닫기', () => (delete st.cf, rerender()), 'sm ghost')),
      h('div.card', h('div.en', { id: 'cf-en' }, markExpr(en, m.start, m.end, m.word ? undefined : m.exprId)), cur.ko ? h('div', { style: 'margin-top:6px' }, cf.koOpen ? h('div.ko', cur.ko, ' ', h('span.tiny', '· 기존 번역')) : btn('이 대목의 번역 보기', () => ((cf.koOpen = true), rerender()), 'sm ghost')) : null),
      // 사전에서 찾기: 기기 안의 사전만 연다(이 화면은 모델 요청이 없다는 약속을 지킨다). 적는 칸은 아래의 '직접 적기'가 맡는다.
      h('div.row', { style: 'margin-top:8px' }, h('span.grow'), btn('🔎 사전에서 찾기', () => openDict(app, { query: m.display, scope: st.scope || '', write: false }), 'sm ghost', { id: 'cf-dict' })),
      hinted
        ? h('p', { id: 'cf-ask', style: 'margin:12px 0 6px' }, h('b', m.display), ' · 이 문장에서는 어떤 뜻일까요?')
        : h('p', { id: 'cf-ask', style: 'margin:12px 0 4px' }, h('b', m.display), ' 의 뜻이 이 문장에서 맞는지 봐 주세요.'),
      hinted ? null : unsure ? h('p.tiny', { id: 'cf-unsure' }, `가능한 뜻: ${m.ko}. 하나를 고르거나 직접 적어 주세요.`) : h('p.tiny', '사전의 대표 뜻이에요. 문장과 다르면 다른 뜻을 고르거나 직접 고쳐 적을 수 있어요.'),
      choices,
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
                  other ? btn('직접 적기 칸에 넣기', () => ((cf.text = cleanMeaning(other).slice(0, MEANING_MAX)), (cf.pick = '__custom'), rerender()), 'sm', { id: 'cf-ai-use' }) : null,
                ),
              )
            : ai?.fail
              ? h('div.banner.warn', { id: 'cf-ai-fail', role: 'status' }, ai.fail + ' 뜻을 직접 고르거나 적어서 담을 수 있어요.')
              : null,
          r ? null : btn(ai?.fail ? '🤖 AI에게 다시 물어보기' : '🤖 뜻이 이상한가요? AI에게 물어보기', ask, 'sm ghost', { id: 'cf-ai-ask' }),
        );
      })(),
      // 낱말 뒤에 부사·전치사가 이어지면 구동사일 수 있다. 빼지 않고 알리기만 한다.
      m.particle ? h('div.banner.warn', { id: 'cf-particle' }, `뒤에 오는 ${m.particle}와 함께 쓰이면 뜻이 달라질 수 있어요. 문장에서의 뜻을 보고 고쳐 적거나 건너뛰어도 돼요.`) : null,
      h('p.tiny', { id: 'cf-blank' }, `담으면 이렇게 나와요: ${en.slice(0, m.mask.start)}＿＿${en.slice(m.mask.end)}`),
      h('div.row', { style: 'margin-top:4px' }, btn('이 표현 다시 묻지 않기', async () => (mute(data, m.exprId, scope, app.store.now()), await app.save('core'), app.toast('이 방에서는 다시 묻지 않을게요. 설정에서 되돌릴 수 있어요.'), next()), 'sm ghost')),
      h('div.actionbar', btn('건너뛰기', () => (Date.now() - (cf.at || 0) < 500 ? undefined : (st.cfSkip.add(cur.en), next()))), keepBtn),
    );
  }

  if (scan && (scan.picks.length || confirmList().length || st.cfMade.length) && !st.lexSkip && !st.recs) {
    const picks = scan.picks;
    const confirms = confirmList();
    const madeCards = data.cards.filter((c) => st.cfMade.includes(c.id));
    // 한 번의 찾기에서 푸는 새 카드는 최대 세 장. 뜻을 확인해 담은 카드가 먼저 자리를 차지하고, 남은 자리만큼 자동 추천을 쓴다.
    // (L25) 세 장은 첫 추천 묶음일 뿐이다: 뜻 확인과 담기를 그 수로 막지 않는다. 이미 담은 추천은 '담음'으로 남겨 둔다.
    const savedEn = (st.savedEn ??= new Set<string>());
    const chosen = () => picks.filter((p) => !st.lexOff.has(p.en) && !savedEn.has(p.en));
    /** 고른 추천을 서재에 담고 카드를 만든다(학습은 시작하지 않는다). 만든(또는 이미 있던) 카드를 돌려준다 */
    const saveChosen = async (): Promise<Card[] | null> => {
      const use = chosen();
      if (!use.length) return [];
      if (!(await sameChat(app, st.loaded!.chat.key))) return (reset(), null);
      // 풀기로 확정한 문장과 표현만 저장한다(찾았다는 이유로 원문을 모으지 않는다).
      const { saved, ok } = await saveSentences(app, use.map(sentenceItem), st.work);
      if (!ok) return null;
      const made: Card[] = [];
      use.forEach((p, i) => {
        const sn = saved[i];
        // 같은 문장 · 같은 표현 · 같은 뜻은 다시 만들지 않는다(같은 문장의 다른 표현은 따로 남는다).
        const existing = data.cards.find((c) => c.sentenceId === sn.id && c.exprId === p.match.exprId && c.senseId === p.match.senseId);
        // 저장된 원문에서 위치를 다시 확인한다. 어긋나면 같은 표현을 다시 찾아 쓴다.
        const m = sn.en === p.en ? p.match : matchSentence(sn.en, rpIndex()).find((x) => x.exprId === p.match.exprId && x.senseId === p.match.senseId);
        const card = existing || (m ? cardFromMatch(sn, m, { id: newId('c', app.store.clock), at: app.store.now() }) : null);
        if (!card) return;
        if (!existing) data.cards.push(card);
        made.push(card);
        savedEn.add(p.en);
      });
      if (!(await app.save('core'))) return null;
      return made;
    };
    /** [선택한 표현 담기]: 담기만 하고 남은 후보를 계속 보여 준다. 복습 일정과 보상은 만들지 않는다 */
    const saveOnly = async () => {
      const made = await saveChosen();
      if (!made) return;
      if (!made.length) return app.toast('담을 표현을 하나 이상 골라 주세요.');
      app.toast(`${made.length}장 담았어요. 학습은 [담고 오늘 학습하기]나 오늘 화면에서 시작해요.`, 3200);
      rerender();
    };
    /** [담고 오늘 학습하기]: 담은 뒤 오늘의 남은 묶음을 시작하거나 잇는다(이번에 고른 카드만으로 기존 묶음을 바꾸지 않는다) */
    const startLocal = async () => {
      const made = await saveChosen();
      if (!made) return;
      const mine = [...madeCards, ...made, ...data.cards.filter((c) => [...savedEn].some((en) => data.sentences.find((x) => x.id === c.sentenceId)?.en === en) && c.srs.stage < 0)];
      if (!mine.length && !resumableSession(data, app.store.today())) return app.toast('풀 표현을 하나 이상 골라 주세요.');
      await studyToday(mine);
    };
    const row = (p: LexPick, i: number) => {
      const m = p.match;
      const done = savedEn.has(p.en);
      const on = !done && !st.lexOff.has(p.en) && chosen().includes(p);
      return h(
        'button.pair.lexpick' + (on ? '.on' : '') + (done ? '.saved' : ''),
        {
          type: 'button',
          'aria-pressed': String(on),
          'data-saved': done ? '1' : undefined,
          disabled: done ? true : undefined,
          onclick: () => {
            st.lexOff.has(p.en) ? st.lexOff.delete(p.en) : st.lexOff.add(p.en);
            rerender();
          },
        },
        h('span.check', { html: ICON.check }),
        h(
          'div.grow',
          h('div.en', { style: 'margin-top:0' }, markExpr(p.en, m.start, m.end, m.word ? undefined : m.exprId)),
          p.ko ? h('div.ko', p.ko, ' ', h('span.tiny', '· 기존 번역')) : null,
          h('div.ko.lead', { style: 'margin-top:8px' }, h('b', m.display), ' ', m.ko),
          h('div.row.wrap', { style: 'margin-top:6px' }, done ? chip('담음', 'acorn') : null, chip(RP_LEXICON.name), m.levelHint ? chip(`추정 ${m.levelHint}`) : null, chip(`${countKo(m.answer.trim().split(/\s+/).length)} 입력`)),
        ),
      );
    };
    // (L28-1) 고급 학습자: 내 수준 · 한 단계 위의 후보가 있으면, 낮은 수준의 자동 추천은 '함께 익힐 표현'으로 접고 기본 선택을 푼다(한 번만).
    const upper = hiLearner ? confirms.filter((c) => tierOf(c) < 2) : [];
    const foldLower = hiLearner && upper.length > 0;
    if (foldLower && !st.hiInit) {
      st.hiInit = true;
      for (const p of picks) st.lexOff.add(p.en);
    }
    const n = chosen().length;
    const aiOn = data.settings.provider === 'risu' && analysisReady(app).ok;
    return frame(
      streaming,
      h('div.row.wrap', { id: 'lex-head' }, chip('내장 사전에서 찾음', 'pri'), h('b', picks.length ? `잉수가 표현 ${picks.length}개를 찾았어!` : '뜻을 확인하면 풀 수 있는 표현이 있어!')),
      h('p.muted', { id: 'lex-counts' }, `${scan.scanned}문장 탐색 · 후보 ${scan.candidates.length}문장 · 추천 ${picks.length}장 · AI 요청 0회`),
      // (L25) 첫 결과의 위쪽에서 AI로 더 찾을 수 있게 한다. 누르면 보낼 문장을 고르는 화면으로 간다(이 화면의 체크와 확인한 뜻은 그대로 남는다).
      aiOn
        ? btn('AI로 단어·표현 더 찾기', () => ((st.lexSkip = true), rerender()), 'block', { id: 'lex-ai', style: 'margin:6px 0 2px' })
        : h('p.tiny', { id: 'lex-ai-off' }, '지금은 내장 사전만 써요. AI로 더 찾으려면 ', h('button.linkbtn', { type: 'button', onclick: () => app.go('settings', { menu: 'ai' }) }, 'AI 설정'), '에서 방식을 바꿔 주세요.'),
      h('p.tiny', '아직 아무것도 저장하지 않았어요. 풀기로 고른 문장과 표현만 서재에 담겨요. 민감한 문장은 눌러서 빼 주세요.'),
      madeCards.length ? h('div.banner.info', { id: 'cf-made' }, `뜻을 확인해 ${madeCards.length}장 담았어요: ${madeCards.map((c) => c.answer).join(', ')}`) : null,
      // 뜻 확인 후보 한 줄(낱말 · 표현, 추정 수준과 번역 참고)
      ...(() => {
        const cfRow = (c: LexPick) => h('div.row', { style: 'padding:5px 0' }, h('b', c.en.slice(c.match.start, c.match.end)), c.match.word ? h('span.tiny', { style: 'margin-left:6px' }, isLower(c) ? 'C1 낱말' : '낱말') : null, (() => {
              // 번역이 한 뜻만 가리키고 지난 선택과 부딪치지 않을 때만 그 뜻을 '번역 참고'로 보여 준다(고른 것은 아니다).
              const hs = hintsOf(c).hints;
              const one = hs.length === 1 && hs[0].translation ? rpEntry(c.match.exprId)?.senses.find((x) => x.id === hs[0].id) || userSenses(data, c.match.exprId, scope).find((u) => u.senseId === hs[0].id) : undefined;
              return one ? h('span.muted.grow', { style: 'margin-left:8px', 'data-hint': hs[0].id }, `${one.ko} · 번역 참고`) : h('span.muted.grow', { style: 'margin-left:8px' }, /unsure$/.test(c.match.senseId) ? '뜻을 골라야 해요' : `${c.match.ko}?`);
            })());
        const cfCard = (list: LexPick[]) => h('div.card', list.slice(0, 8).map((c) => h('div.cf-line', { 'data-tier': String(tierOf(c)) }, cfRow(c), c.match.levelHint ? h('span.tiny.cf-lv', `추정 ${c.match.levelHint} · 뜻 확인`) : null)), list.length > 8 ? h('div.tiny', `외 ${list.length - 8}개`) : null);
        const autoBlock = picks.length ? [h('h3', { id: 'lex-auto-title', style: 'margin:14px 0 4px;font-size:15px' }, `바로 풀 수 있어요 · ${picks.length}`), picks.map(row)] : [];
        const checkBtn = btn('하나씩 확인하기', () => ((st.cf = { i: 0, text: '' }), rerender()), 'block', { id: 'cf-start' });
        if (!hiLearner) {
          // A1~B2: 예전 순서 그대로(바로 풀 수 있는 추천 → 뜻 확인 후보)
          return [
            ...autoBlock,
            confirms.length
              ? h('div', { id: 'lex-confirm' }, h('h3', { style: 'margin:16px 0 4px;font-size:15px' }, `뜻을 확인하면 풀 수 있어요 · ${confirms.length}`), h('p.tiny', '사전의 대표 뜻이 이 문장에서도 맞는지 봐야 하는 표현과 낱말이에요.'), cfCard(confirms), checkBtn)
              : null,
          ];
        }
        const same = confirms.filter((c) => tierOf(c) === 0);
        const above = confirms.filter((c) => tierOf(c) === 1);
        const rest = confirms.filter((c) => tierOf(c) === 2);
        const lowerN = picks.length + rest.length;
        const lowerOn = chosen().length;
        return [
          upper.length
            ? h(
                'div',
                { id: 'lex-confirm' },
                same.length ? [h('h3', { id: 'lex-mine', style: 'margin:14px 0 4px;font-size:15px' }, `내 수준에서 찾았어요 · ${myLevel} · ${same.length}`), cfCard(same)] : null,
                above.length ? [h('h3', { id: 'lex-above', style: 'margin:14px 0 4px;font-size:15px' }, myLevel === 'C2' ? `C1 낱말 · ${above.length}` : `한 단계 위 · ${above.length}`), cfCard(above)] : null,
                h('p.tiny', '뜻을 확인한 뒤에 담겨요. 확인 전에는 고르거나 바로 풀지 않아요.'),
                checkBtn,
              )
            : h('p.muted', { id: 'lex-no-upper', style: 'margin:12px 0 0' }, lowerN ? `이번엔 ${myLevel} 표현과 낱말을 찾지 못했어요. 아래 표현도 살펴볼까요?` : `이번엔 ${myLevel} 표현과 낱말을 찾지 못했어요.`),
          lowerN
            ? h(
                'details.fold.lex-lower',
                { id: 'lex-lower', open: foldLower && !st.lowerOpen ? undefined : true, ontoggle: (e: Event) => (st.lowerOpen = (e.currentTarget as HTMLDetailsElement).open) },
                h('summary', { id: 'lex-lower-title' }, `함께 익힐 표현 ${lowerN}개` + (lowerOn ? ` · ${lowerOn}개 선택` : '')),
                ...autoBlock,
                rest.length ? [h('h3', { style: 'margin:14px 0 4px;font-size:15px' }, `뜻을 확인하면 풀 수 있어요 · ${rest.length}`), cfCard(rest), upper.length ? null : h('div', { id: 'lex-confirm' }, checkBtn)] : null,
              )
            : null,
        ];
      })(),
      lowerOffer(),
      scan.again.length ? h('p.tiny', { id: 'lex-again' }, `전에 배운 표현 ${new Set(scan.again.map((a) => a.match.exprId)).size}개를 다시 만났어요.`) : null,
      h('p.tiny.center', { style: 'margin-top:10px' }, h('button.linkbtn', { type: 'button', id: 'lex-other', onclick: () => ((st.lexSkip = true), rerender()) }, '다른 방법으로 찾기')),
      // 담기와 학습을 나눈다: 왼쪽은 담기만, 오른쪽은 담고 오늘의 묶음을 시작하거나 잇는다.
      h('div.actionbar.two', btn(n ? `선택한 표현 담기 · ${n}장` : '선택한 표현 담기', saveOnly, '', { id: 'lex-save', disabled: !n }), btn('담고 오늘 학습하기', startLocal, 'pri', { id: 'lex-study', disabled: !n && !madeCards.length && !savedEn.size })),
    );
  }

  // (AI 보완에서 사전이 찾은 문장을 뺀 뒤 비어 있는 것은 '후보 없음'이 아니다: 전체 후보로 판단한다)
  if (!(st.allCands || st.cands).length) {
    const noEn = recent.answers.length && recent.answers.every((a) => a.noEnglish);
    const amb = recent.answers.some((a) => a.ambiguous);
    return frame(
      streaming,
      h('div.empty', mascot('hungry', 96), h('p', recent.empty ? '아직 완료된 캐릭터 답변이 없어요.' : noEn ? '이 답변에는 한국어만 남아 있어요.' : amb ? '담을 부분을 직접 골라 주세요.' : '새로 추천할 만한 영어 문장을 찾지 못했어요.'), h('p.muted', '수량을 맞추려고 문장을 지어내지 않아요.')),
      lowerOffer(),
      h('div.stack', btn('한영 같이 보기에서 직접 담기', () => app.replace('bilingual'), 'pri block'), btn('다시 읽기', reset, 'block')),
    );
  }

  const approved = () => st.cands.filter((c) => !st.off.has(c.n));
  const saveItem = (c: Candidate) => ({ en: c.en, ko: c.ko, koSource: 'existing' as const, link: c.ko ? (c.approx ? ('unconfirmed' as const) : ('confirmed' as const)) : ('none' as const) });

  /* ----- AI 추천 결과 ----- */
  if (st.recs) {
    const recs = st.recs;
    /** 추천받은 표현을 서재에 담고 카드를 만든다(학습은 시작하지 않는다) */
    const saveRecs = async (): Promise<Card[] | null> => {
      const usable = recs.filter((r) => (r.start ?? r.cand.start) !== undefined);
      if (!usable.length) return (app.toast('표현의 위치를 먼저 골라 주세요.'), null);
      if (!(await sameChat(app, st.loaded!.chat.key))) return (reset(), null);
      const { saved, ok } = await saveSentences(app, usable.map((r) => saveItem(r.source)), st.work);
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
      st.recs = recs.filter((x) => x !== r);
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
      });
    };
    return frame(
      h('div.row', chip(st.cached ? '저장된 분석 결과' : 'AI 추천', 'pri'), h('span.tiny', `후보 ${approved().length}문장 → 오늘의 표현 ${recs.length}개`)),
      recs.length
        ? null
        : h('div.empty', mascot('idle', 88), h('p', '지금 난도에 맞는 표현을 찾지 못했어요.'), h('p.muted', '억지로 수량을 맞추지 않았어요. 문장을 직접 담아 빈칸을 만들 수 있어요.')),
      recs.map((r) => {
        const en = r.source.en;
        const at = r.start ?? r.cand.start;
        return h(
          'div.card',
          h('div.en', at === undefined ? en : [en.slice(0, at), h('mark', r.cand.quote), en.slice(at + r.cand.quote.length)]),
          r.source.ko ? h('div.ko', { style: 'margin-top:4px' }, r.source.ko, ' ', h('span.tiny', '· 기존 번역')) : null,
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
          h('div.row', { style: 'margin-top:10px' }, btn('다른 문장', () => another(r), 'sm'), btn('빼기', () => ((st.recs = recs.filter((x) => x !== r)), rerender()), 'sm ghost')),
        );
      }),
      h('p.tiny.center', { style: 'margin-top:8px' }, h('button.linkbtn', { type: 'button', id: 'recs-back', onclick: () => ((st.recs = undefined), rerender()) }, '처음으로')),
      recs.length
        ? h('div.actionbar.two', btn(`선택한 표현 담기 · ${recs.length}장`, saveRecsOnly, '', { id: 'recs-save' }), btn('담고 오늘 학습하기', start, 'pri', { id: 'recs-study' }))
        : h('div.actionbar', btn('직접 담으러 가기', () => app.replace('bilingual'), 'pri')),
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
        h('div.grow', h('div.en', { style: 'margin-top:0' }, c.en), c.ko ? h('div.ko', c.ko) : null),
      ),
    ),
  );
  const head = h('div');
  const bar = h('div.actionbar');
  const draw = () => {
    const n = approved().length;
    const lexNote = !scan ? null : scan.picks.length || confirmList().length ? h('p.tiny', { id: 'lex-back' }, btn(`내장 사전 결과 보기 · ${scan.picks.length + confirmList().length}개`, () => ((st.lexSkip = false), rerender()), 'sm')) : h('p.tiny', { id: 'lex-none' }, scan.confirm.length ? `${scan.scanned}문장을 살폈지만 새로 풀 표현은 못 찾았어.` : `${scan.scanned}문장을 살폈지만 이번 장면에선 아직 아는 표현을 못 찾았어.`);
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
        h('p.muted', { id: 'pick-guide' }, guide),
        // AI 보완인데 남은 문장이 없다: 사전이 이미 다 찾았다고 알리고, 원하면 같은 문장도 살펴보게 한다(이번 요청만 넓힌다. 보내기 전 확인은 그대로다).
        saver && !st.widen && !st.cands.length && allCands.length
          ? h('div.banner.info', { id: 'ai-none' }, '이 장면은 내장 사전에서 이미 찾았어요.', h('div', { style: 'margin-top:8px' }, btn('같은 문장도 AI로 살펴보기', () => ((st.widen = true), rerender()), 'sm', { id: 'ai-widen' })))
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
          const { saved, ok } = await saveSentences(app, approved().map(saveItem), st.work);
          if (!ok) return;
          delete app.scratch.find;
          app.toast('문장은 서재에 있어요. 뜻을 직접 적어 빈칸을 만들 수 있어요.');
          app.stack = [{ name: 'library' }];
          app.go('reading', { id: saved[0].id });
        },
        '',
        { disabled: !n },
      ),
      btn(
        '보낼 내용 확인하기',
        async () => {
          if (!n) return;
          if (!(await sameChat(app, st.loaded!.chat.key))) return reset();
          st.failed = undefined;
          analysisConsent(
            app,
            'recommend',
            approved().map((c) => ({ n: c.n, en: c.en, ko: c.ko })),
            (res) => {
              st.recs = res.cands.map((cand) => ({ cand, source: st.cands.find((c) => c.n === cand.sentenceN)! })).filter((x) => x.source);
              st.cached = res.cached;
              rerender();
            },
            (msg, rec) => {
              st.failed = msg;
              st.failedRec = rec;
              rerender();
            },
          );
        },
        'pri',
        { id: 'ai-next', disabled: !n }, // (AI를 쓸 수 없을 때는 누르면 까닭을 알려 준다)
      ),
    );
  };
  draw();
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
    list,
    bar,
  );
}
