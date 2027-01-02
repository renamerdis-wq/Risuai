import { buildSenseCheckRequest, buildStudyRequest, validateSenseCheck, validateStudy, type SenseCheck } from '../core/senseCheck';
import type { StudyKo } from '../core/analysis';
import { buildRequest, buildTranslateRequest, cacheKey, detectNames, maskNames, unmaskText, validateResponse, validateTranslation, type AnalysisKind, type ExpressionCandidate, type RequestSentence, type ValidateStats } from '../core/analysis';
import { begin, charsOf, checkBudget, classifyError, diagnosticText, ERROR_GUIDE, estimate, finish, fmtMoney, recordLocal, wasSent, type DebugRecord, type ErrorCode, type Estimate, type ModelMode } from '../core/usage';
import { lemmaOfForm } from '../core/lexiconData';
import { CONFIG } from '../core/config';
import { AI_ASK_MS, AI_BACKGROUND_MS, blocksNew, discard, phaseAt, releaseStale, settleOnce, type AiJob } from '../core/aiJob';
import { newId } from '../core/dates';
import { recentAnswers, type ChatSnapshot, type RecentResult } from '../core/extract';
import { effectiveLevel } from '../core/level';
import { cleanName, rememberWork, sourceMode, type SourceMode } from '../core/source';
import { findSameSentence } from '../core/store';
import type { Cefr, KoSource, LinkState, Sentence } from '../core/types';
import { hashString, normalizeAnswer } from '../core/text';
import type { App } from './app';
import { btn, h } from './dom';
import { mascot } from './mascot';

export interface Loaded {
  chat: ChatSnapshot;
  recent: RecentResult;
}

/** 현재 채팅의 최근 답변을 읽는다(읽기 전용). 문제가 있으면 안내 문구를 돌려준다. */
export async function loadRecent(app: App, offset = 0): Promise<Loaded | { error: string }> {
  let chat: ChatSnapshot | null;
  try {
    chat = await app.host.readChat();
  } catch {
    return { error: '채팅을 읽지 못했어요. 리수 화면에서 채팅을 연 뒤 다시 시도해 주세요.' };
  }
  if (!chat) return { error: '열려 있는 채팅이 없어요. 채팅을 연 뒤 다시 눌러 주세요.' };
  const recent = recentAnswers(chat, CONFIG.recent.answers, { transTags: app.store.data.settings.transTags }, offset);
  return { chat, recent };
}

/** 읽은 뒤 다른 채팅으로 옮겨 갔는지 확인한다. 옮겼으면 저장과 전송을 멈춘다. */
export async function sameChat(app: App, key: string): Promise<boolean> {
  const now = await app.host.chatKey();
  if (now === key) return true;
  app.toast('다른 채팅으로 이동했어요. 새 채팅을 다시 읽을게요.', 3600);
  return false;
}

export interface SaveItem {
  en: string;
  ko?: string;
  /** 정확한 번역이 없을 때의 문단 전체 해석 */
  koPara?: string;
  koSource?: KoSource;
  link: LinkState;
  /** 직접 붙여넣은 문장이면 true (RP 출처가 아니다) */
  pasted?: boolean;
  /** 내장 예문이면 true(L29. 채팅에서 온 것이 아니다) */
  example?: boolean;
}

/** 문장을 서재에 담는다. 같은 문장은 기존 문장으로 연결한다. 외부 요청은 하지 않는다. */
export async function saveSentences(app: App, items: SaveItem[], work: string, readKey?: string | null): Promise<{ saved: Sentence[]; added: number; ok: boolean }> {
  await app.ensureStorage();
  const data = app.store.data;
  const saved: Sentence[] = [];
  let added = 0;
  // (1.99.0) 출처는 이 문장들을 '읽은' 채팅이다: 읽은 뒤 담기 전에 다른 방으로 옮겼어도 읽은 방으로 적는다(읽을 때의 구분값을 받는다).
  const chatKey = items.some((i) => !i.pasted && !i.example) ? (readKey !== undefined ? readKey : await app.host.chatKey().catch(() => null)) : null;
  // 출처 이름: '읽어서 적기'를 고른 사람만, 채팅에서 담는 이 순간에만 읽는다. 지금 열린 채팅과 같은 채팅일 때만 쓴다.
  const names = chatKey && sourceMode(data.settings) === 'read' && app.host.sourceNames ? await app.host.sourceNames().catch(() => null) : null;
  const named = names && names.key === chatKey ? { name: cleanName(names.char), room: cleanName(names.room) } : null;
  for (const it of items) {
    const same = it.en ? findSameSentence(data, it.en, work) : data.sentences.find((s) => !s.en && s.work === work && s.ko === it.ko);
    if (same) {
      saved.push(same);
      continue;
    }
    const s: Sentence = { id: newId('s', app.store.clock), en: it.en, ko: it.ko, koPara: it.ko ? undefined : it.koPara, koSource: it.ko ? it.koSource || 'existing' : undefined, link: it.link, work, savedAt: app.store.now() };
    // 출처: 채팅에서 담았는지 붙여넣었는지와, 채팅·캐릭터를 구분하는 불투명한 값만 남긴다(이름·본문은 남기지 않는다).
    if (it.example) s.src = 'example';
    else if (it.pasted) s.src = 'paste';
    else if (chatKey) {
      s.src = 'chat';
      s.srcChat = hashString('chat\u0001' + chatKey);
      s.srcChar = hashString('char\u0001' + chatKey.split(':')[0]);
      if (named?.name) s.srcName = named.name;
      if (named?.room) s.srcRoom = named.room;
    }
    data.sentences.push(s);
    saved.push(s);
    added++;
  }
  // 작품 이름은 채팅마다 따로 기억한다(예전처럼 '마지막에 쓴 이름'을 다음 채팅에 먼저 쓰지 않는다).
  if (chatKey) rememberWork(data.settings, hashString('chat\u0001' + chatKey), work);
  const ok = await app.save('core', 'settings');
  return { saved, added, ok };
}

/**
 * 출처 이름을 어떻게 다룰지 정한다. '읽어서 적기'로 바꾸면, 지금 열려 있는 바로 그 채팅에서 담은 문장 가운데 이름이 없는 것만 채운다
 * (다른 채팅에서 담은 과거 문장에는 손대지 않는다). 채운 문장 수를 돌려준다.
 */
export async function setSourceMode(app: App, mode: SourceMode): Promise<number> {
  const data = app.store.data;
  data.settings.sourceNames = mode;
  let n = 0;
  if (mode === 'read' && app.host.sourceNames) {
    const names = await app.host.sourceNames().catch(() => null);
    if (names) {
      const key = hashString('chat\u0001' + names.key);
      const name = cleanName(names.char);
      const room = cleanName(names.room);
      for (const s of data.sentences)
        if (s.src === 'chat' && s.srcChat === key && !s.srcName && !s.srcRoom && (name || room)) {
          if (name) s.srcName = name;
          if (room) s.srcRoom = room;
          n++;
        }
    }
  }
  await app.save('core', 'settings');
  return n;
}

export function analysisReady(app: App): { ok: boolean; reason?: string } {
  const s = app.store.data.settings;
  if (!app.host.provider) return { ok: false, reason: '이 환경에서는 모델 호출을 쓸 수 없어요.' };
  if (s.provider === 'off') return { ok: false, reason: 'AI 분석이 꺼져 있어요. 설정 → AI 분석과 번역 → 찾기 방식에서 켤 수 있어요.' };
  return { ok: true };
}

/** 전송 전 화면에 보여줄 모델 설명. 실제 모델 이름은 리수 설정에서만 알 수 있다. */
export function modelLabel(app: App): string {
  const s = app.store.data.settings;
  return s.modelMode === 'main' ? 'RisuAI 메인 모델' : 'RisuAI 보조 모델';
}

/**
 * (2.8.0) 지금 조건(이 채팅 · 그 문장들 · 수준 · 모델 · 보내는 방식)에 맞는 저장된 AI 추천이 있는지 본다. 요청은 보내지 않는다.
 * 그 추천을 받은 채팅이어야 하고(채팅 키의 해시), 저장분이 가리키는 문장을 모두 지금 후보나 이미 담은 문장에서 찾을 수 있어야 한다
 * (표현을 담으면 그 문장은 후보에서 빠지므로, 담은 문장도 함께 본다).
 * fresh: 이미 담은 것을 빼고 지금 후보 문장에서 보여 줄 수 있는 추천 수(0이면 저장된 추천을 모두 담은 것이다). total: 저장된 추천 수.
 */
export function savedRecommend(app: App, chat: string | undefined, cands: { n: string; en: string; ko?: string }[]): { cands: ExpressionCandidate[]; fresh: number; total: number } | null {
  if (!chat) return null;
  const data = app.store.data;
  const byHash = new Map<string, { n: string; en: string; ko?: string }>();
  data.sentences.forEach((s, i) => byHash.set(hashString(s.en), { n: `saved${i}`, en: s.en }));
  for (const c of cands) byHash.set(hashString(c.en), c);
  const here = new Set(cands.map((c) => c.n));
  const level = learnerLevel(app);
  const label = modelLabel(app);
  const lean = data.settings.aiLean;
  const learned = data.cards.filter((c) => c.active).map((c) => ({ answer: c.answer, meaningKo: c.meaningKo }));
  for (const hit of [...data.cache].reverse()) {
    if (!hit.sents?.length || hit.ns?.length !== hit.sents.length || hit.chat !== chat) continue;
    const list = hit.sents.map((x) => byHash.get(x));
    if (list.some((x) => !x)) continue;
    const sentences = list as { n: string; en: string; ko?: string }[];
    if (hit.key !== cacheKey('recommend', sentences.map((s) => s.en).sort().join('\u0002'), level, label, lean)) continue;
    try {
      // 저장할 때의 문장 번호를 지금 번호로 바꾼다(문장을 담으면 후보의 번호가 달라진다).
      const now = new Map(hit.ns.map((n, i) => [n, sentences[i].n]));
      const stored = JSON.stringify((hit.result as { sentenceId: string }[]).map((r) => ({ ...r, sentenceId: now.get(r.sentenceId) ?? r.sentenceId })));
      const total = validateResponse('recommend', stored, sentences, { study: true, uncapped: true }).length;
      const cands = validateResponse('recommend', stored, sentences, { known: learned, lemmaOf: lemmaOfForm, study: true }).filter((c) => here.has(c.sentenceN));
      return { cands, fresh: cands.length, total };
    } catch {
      continue;
    }
  }
  return null;
}

export function learnerLevel(app: App): Cefr {
  return effectiveLevel(app.store.data.level.expression);
}

export interface AnalysisOutcome {
  cands: ExpressionCandidate[];
  cached: boolean;
  /** (L35 후속) 후보가 0개인 까닭: AI가 고른 것이 모두 이미 담은 표현이었다 */
  note?: 'known';
}

declare const __VERSION__: string;
const TIMEOUT_MS = 90000;

export const modeOf = (app: App): ModelMode => (app.store.data.settings.modelMode === 'main' ? 'main' : 'sub');

/** 전송 전 한 줄 요약. 모르는 값은 지어내지 않고 모른다고 적는다. */
export function estimateLine(label: string, e: Estimate): string {
  const input = e.inTokens !== undefined ? `예상 입력 약 ${e.inTokens.toLocaleString()}토큰(추정) · ${e.inChars.toLocaleString()}자` : `입력 ${e.inChars.toLocaleString()}자 · 토큰 환산 기준 미설정`;
  const output = e.outTokens ? `예상 출력 ${e.outTokens[0].toLocaleString()}~${e.outTokens[1].toLocaleString()}토큰(지난 ${e.basedOn}건 기준)` : e.outChars ? `예상 출력 ${e.outChars[0].toLocaleString()}~${e.outChars[1].toLocaleString()}자(지난 ${e.basedOn}건 기준)` : '출력량은 가늠할 기록이 없음';
  const cost = e.cost ? `예상 비용 ${fmtMoney(e.cost[0], e.currency)}~${fmtMoney(e.cost[1], e.currency)}` : `${e.costUnknown}으로 금액 미확인`;
  return `${label} · 후보 ${e.sentences}문장 · 예상 요청 ${e.requests}회 · ${input} · ${output} · ${cost}`;
}

function logDebug(app: App, rec: Omit<DebugRecord, 'at'>): DebugRecord {
  const full: DebugRecord = { ...rec, at: app.store.now() };
  app.scratch.lastError = full; // 방금 일어난 일은 설정과 무관하게 화면에서 볼 수 있다(메모리에만)
  if (app.store.usage.debug) app.store.usage.debugLog.push(full);
  return full;
}

/** 오류 카드의 '자세히': 실패 단계, 대처 방법, 진단 정보 미리보기·복사. 복사는 사용자가 눌렀을 때만 한다. */
export function errorDetail(app: App, rec: DebugRecord, actions: { label: string; run: () => void }[] = []): void {
  const guide = ERROR_GUIDE[rec.code as ErrorCode] || ERROR_GUIDE.UNKNOWN;
  const entry = app.store.usage.entries.find((e) => e.id === rec.requestId);
  void app.host.describe().then((info) => {
    const text = diagnosticText({ pluginVersion: typeof __VERSION__ === 'string' ? __VERSION__ : 'dev', host: `${info.platform} · ${info.saveMethod}`, record: rec, entry });
    app.sheet((close) => [
      h('h3', '무슨 일이 있었나요?'),
      h('div.card.flat', h('div.kv', h('span', '단계'), h('b', guide.stage)), h('div.kv', h('span', '코드'), h('b', rec.code)), entry && wasSent(entry) && entry.status !== 'ok' ? h('div.kv', h('span', '과금'), h('b', entry.status === 'fail' ? '알 수 없음' : '됐을 수 있음')) : null),
      h('p.muted', guide.messageKo),
      actions.length ? h('div.stack', actions.map((a) => btn(a.label, () => (close(), a.run()), 'block'))) : null,
      h('details.fold', h('summary', '진단 정보 미리보기'), h('div.pre', text), h('div.tiny', '원문, 번역, 입력한 답, 프롬프트, 모델 응답, 채팅 정보는 들어 있지 않아요.')),
      h(
        'div.row',
        { style: 'margin-top:12px' },
        btn('닫기', close, 'grow'),
        btn(
          '진단 정보 복사',
          () => {
            const ta = h('textarea', { value: text, style: 'position:fixed;opacity:0' }) as HTMLTextAreaElement;
            document.body.appendChild(ta);
            ta.select();
            try {
              document.execCommand('copy');
              app.toast('복사했어요.');
            } catch {
              app.toast('복사하지 못했어요. 미리보기에서 길게 눌러 복사해 주세요.');
            }
            ta.remove();
          },
          'grow',
        ),
      ),
    ]);
  });
}

/**
 * 전송 직전 화면. 사용자가 누른 경우에만, 승인한 문장만 한 번에 보낸다.
 * 보낼 내용(요청 본문 전체)과 예상치, 예산을 보여주고, 요청 한 건의 시작·취소·완료를 한 기록으로 남긴다.
 */
/* ───────── (L35) 보낸 AI 추천을 끝까지 받기 ───────── */

type RecJob = AiJob<AnalysisOutcome, { msg: string; rec?: DebugRecord }>;

/** 화면이 쓸 상태: 기다리는 중 / 결과 도착(N개) / 받지 못함. owner 가 다르면(다른 방 · 새로 연 찾기) 결과를 그 화면에 보이지 않는다 */
export function aiJobView(app: App, owner: unknown): { state: 'waiting' | 'done' | 'failed'; n: number; count: number; mine: boolean } | null {
  const j = app.aiJob as RecJob | undefined;
  if (!j) return null;
  if (blocksNew(j)) return { state: 'waiting', n: j.n, count: 0, mine: j.owner === owner };
  if (j.state === 'done' || j.state === 'failed') return { state: j.state, n: j.n, count: j.result?.cands.length || 0, mine: j.owner === owner };
  return null;
}

/** 목록의 단추가 부른다: 기다리는 중이면 상태 창을 열고, 도착했으면 결과를 그 화면에 넘긴다(다른 화면의 결과면 넘기지 않고 알린다) */
export function openAiJob(app: App, owner: unknown): void {
  const j = app.aiJob as RecJob | undefined;
  if (!j) return;
  if (blocksNew(j)) return aiJobSheet(app);
  if (j.owner === owner) return j.deliver?.();
  app.aiJob = undefined;
  app.toast('다른 화면에서 보낸 추천이에요. 같은 문장을 다시 고르면 보내지 않고 저장된 결과를 보여 드려요.', 4600);
  void app.render();
}

/** 대기 상태 창: 안내만 바꾼다(타이머는 요청을 건드리지 않는다). 창을 닫아도 요청은 그대로다 */
export function aiJobSheet(app: App, opt: { auto?: boolean } = {}): void {
  const j = app.aiJob as RecJob | undefined;
  if (!j || !blocksNew(j)) return;
  const usage = app.store.usage;
  app.sheet(
    (close) => {
      const box = h('div', { id: 'ai-job', 'data-phase': '' });
      let timer: ReturnType<typeof setInterval> | undefined;
      const done = () => {
        if (timer) clearInterval(timer);
        if (j.closeView === shut) j.closeView = undefined;
        close();
      };
      const shut = () => done();
      j.closeView = shut;
      const later = (msg?: string) => {
        done();
        if (msg) app.toast(msg, 4200);
        void app.render();
      };
      const stop = async () => {
        if (!(await app.confirm('결과를 받지 않을까요?', '전송을 취소하는 것은 아니에요. 보낸 요청에는 요금이 발생할 수 있어요. 받지 않기로 하면 답이 와도 쓰지 않아요.', '결과 받지 않기'))) return;
        if (discard(j)) {
          finish(usage, j.id, { status: 'cancelled', ms: Date.now() - j.startedAt });
          void app.store.commitUsage();
        }
        later();
      };
      const clearOut = async () => {
        if (!(await app.confirm('이 요청을 정리할까요?', '전송을 취소하는 것은 아니에요. 보낸 요청에는 요금이 발생할 수 있고, 다시 보내면 한 번 더 들 수 있어요. 정리한 뒤에 답이 와도 결과는 쓰지 않아요.', '정리하기'))) return;
        if (releaseStale(j, Date.now())) {
          finish(usage, j.id, { status: 'timeout', ms: Date.now() - j.startedAt, code: 'TIMEOUT' });
          void app.store.commitUsage();
          app.aiJob = undefined;
        }
        later();
      };
      const paint = () => {
        if (!box.isConnected && box.dataset.phase) return void (timer && clearInterval(timer));
        if (!blocksNew(j)) return; // 도착했다: announce 가 창을 닫는다
        const ms = Date.now() - j.startedAt;
        const phase = phaseAt(ms);
        // 90초 안내를 보여 준 시점을 요청 기록에 따로 적는다(완료 시간과 구별한다).
        if (ms >= AI_ASK_MS && j.noticedAt === undefined) {
          j.noticedAt = Date.now();
          const e = usage.entries.find((x) => x.id === j.id);
          if (e) e.noticeMs = ms;
        }
        // 180초: 처음 띄운 전면 대기는 끝내고 목록으로 돌려보낸다(요청은 그대로. 오류로 확정하지 않고 다시 보내지도 않는다).
        if (opt.auto && ms >= AI_BACKGROUND_MS) return later('답이 오면 이 창에서 알려 드릴게요. 다시 보내지 않아도 돼요.');
        const key = phase + '|' + j.state;
        if (box.dataset.phase === key) return;
        box.dataset.phase = key;
        const gone = j.state === 'discarded';
        const line = gone
          ? '결과를 받지 않기로 한 요청이 아직 끝나지 않았어요. 끝나면 새로 보낼 수 있어요.'
          : phase === 'start'
            ? `잉수가 ${j.n}문장에서 표현을 찾고 있어요.`
            : phase === 'slow'
              ? '조금 더 걸리고 있어요.'
              : phase === 'ask'
                ? '아직 답을 기다리고 있어요. 다시 보내지 않아도 돼요.'
                : '아직 답이 오지 않았어요. 답이 오면 이 창에서 알려 드릴게요.';
        box.replaceChildren(
          h('h3', { id: 'ai-job-title' }, 'AI 추천을 기다리는 중'),
          h('div.center', { style: 'padding:6px 0 2px' }, mascot('reading', 88)),
          h('p', { id: 'ai-wait', role: 'status' }, line),
          h('p.tiny', { id: 'ai-job-note' }, '이 창을 닫아도 요청은 그대로예요. 플러그인을 닫거나 새로 고치면 결과를 받지 못할 수 있어요.'),
          h(
            'div.stack',
            phase === 'start' || phase === 'slow' ? null : opt.auto && phase === 'ask' ? btn('계속 기다리기', (e) => ((e.currentTarget as HTMLElement).textContent = '기다리는 중…'), 'pri block', { id: 'ai-job-wait' }) : null,
            phase === 'start' || phase === 'slow' ? null : btn(gone ? '닫기' : '나중에 확인하기', () => later(gone ? undefined : '답이 오면 이 창에서 알려 드릴게요.'), 'block', { id: 'ai-job-later' }),
            phase === 'stale' ? btn('이 요청 정리', () => void clearOut(), 'block', { id: 'ai-job-clear' }) : null,
            gone ? null : h('button.linkbtn', { type: 'button', id: 'ai-job-stop', onclick: () => void stop() }, '결과 받지 않기'),
          ),
        );
      };
      paint();
      timer = setInterval(paint, 500);
      return box;
    },
    { dismissable: false },
  );
}

export function analysisConsent(app: App, kind: AnalysisKind, sentences: RequestSentence[], onDone: (r: AnalysisOutcome) => void, onFail?: (msg: string, rec?: DebugRecord) => void, opt: { owner?: unknown; chat?: string } = {}): void {
  const data = app.store.data;
  const usage = app.store.usage;
  const ready = analysisReady(app);
  if (!ready.ok) {
    app.sheet((close) => [h('h3', 'AI 분석을 쓸 수 없어요'), h('p.muted', ready.reason!), h('p.muted', '모델 없이도 문장을 담고, 뜻을 직접 적어 빈칸 카드를 만들 수 있어요.'), h('div.row', btn('닫기', close, 'grow'), btn('설정 열기', () => (close(), app.go('settings')), 'grow pri'))]);
    return;
  }
  // (L35) 앞서 보낸 추천이 아직 끝나지 않았으면 새로 보내지 않고 그 상태로 잇는다(연타 · 다시 들어오기 · 문장 순서 바꾸기로 새 호출을 만들지 않는다).
  if (blocksNew(app.aiJob)) return aiJobSheet(app);
  // 넘겨받지 않은 지난 결과는 저장된 분석에 남아 있다: 새 확인 창을 열 때 정리한다.
  if (app.aiJob && !blocksNew(app.aiJob)) app.aiJob = undefined;
  const level = learnerLevel(app);
  const label = modelLabel(app);
  const mode = modeOf(app);
  const main = mode === 'main';
  const lean = data.settings.aiLean;
  const known = () => data.cards.map((c) => c.answer);
  // (2.6.2) 이미 담은 것인지의 판정: 새 응답과 저장된 결과가 같은 기준을 쓴다(활성 카드의 기본형 + 뜻). 철자만 같고 뜻이 다른 추천은 남긴다.
  const learned = () => data.cards.filter((c) => c.active).map((c) => ({ answer: c.answer, meaningKo: c.meaningKo }));
  const cacheStats: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
  const base = () => ({ id: newId('r', app.store.clock), at: app.store.now(), date: app.store.today(), feature: kind, mode });
  const keyOf = (list: RequestSentence[]) => cacheKey(kind, list.map((s) => s.en).sort().join('\u0002'), level, label, lean);

  // 저장된 분석을 먼저 쓴다. 문장 분석은 문장별로 저장해 두었다가 이미 분석한 문장은 빼고 보낸다.
  const cachedCands: ExpressionCandidate[] = [];
  let todo = sentences;
  if (kind === 'analyze') {
    todo = [];
    for (const s of sentences) {
      const hit = data.cache.find((c) => c.key === keyOf([s]));
      try {
        if (!hit) throw new Error('miss');
        // 저장할 때의 임시 번호가 지금과 다를 수 있으므로 번호를 지금 것으로 바꿔 검증한다.
        const stored = JSON.parse(JSON.stringify(hit.result).replace(/"sentenceId":"[^"]*"/g, `"sentenceId":${JSON.stringify(s.n)}`));
        cachedCands.push(...validateResponse(kind, JSON.stringify(stored), [s], { knownQuotes: known(), study: true }));
      } catch {
        todo.push(s);
      }
    }
  } else {
    const hit = data.cache.find((c) => c.key === keyOf(sentences));
    if (hit) {
      try {
        cachedCands.push(...validateResponse(kind, JSON.stringify(hit.result), sentences, kind === 'recommend' ? { known: learned(), lemmaOf: lemmaOfForm, stats: cacheStats, study: true } : { knownQuotes: known(), study: true }));
        todo = [];
      } catch {
        /* 맞지 않는 캐시는 쓰지 않는다 */
      }
    }
  }
  if (!todo.length) {
    recordLocal(usage, { ...base(), sentences: sentences.length }, 'cache');
    void app.store.commitUsage();
    app.toast('저장된 분석 사용 · 추가 요청 0회');
    // 저장된 결과가 모두 이미 담은 표현이면 그렇게 알린다(진짜 빈 응답과 구분한다).
    onDone({ cands: cachedCands, cached: true, note: !cachedCands.length && cacheStats.known > 0 ? 'known' : undefined });
    return;
  }

  let includeKo = false;
  // (L41 개정) 고른 표현마다 학습용 번역 한 문장을 함께 받는다(기존 번역이 있어도. 호출은 늘지 않는다). 승인 화면에서 끌 수 있다. 기존 번역 포함과는 따로다.
  let withTr = kind === 'recommend';
  const detected = [...new Set([...data.settings.maskNames, ...detectNames(todo.map((s) => s.en))])];
  const masked = new Set<string>(data.settings.maskNames);
  let useMask = masked.size > 0;
  const hasKo = todo.some((s) => s.ko);
  let sent = false;

  app.sheet(
    (close) => {
      const preview = h('div.pre');
      const summary = h('p.muted', { id: 'ai-estimate' });
      const budgetBox = h('div');
      const build = () => {
        const m = useMask ? maskNames(todo, [...masked]) : { sentences: todo, restore: {} as Record<string, string> };
        return { messages: buildRequest(kind, m.sentences, level, includeKo, lean, withTr), restore: m.restore, study: withTr };
      };
      const send = btn(kind === 'recommend' ? `${todo.length}문장 보내고 추천받기` : `${todo.length}문장 분석하기`, () => go(), 'pri grow');
      // 문장 제외·번역 포함·이름 가리기를 바꿀 때마다 다시 계산한다.
      const refresh = () => {
        const req = build();
        preview.textContent = req.messages.map((m) => `[${m.role}]\n${m.content}`).join('\n\n');
        const est = estimate(usage, kind, mode, req.messages, todo.length);
        summary.textContent = estimateLine(label, est);
        const check = checkBudget(usage, mode, est, app.store.today());
        budgetBox.replaceChildren(
          ...check.remaining.map((r) => h('div.tiny', '예산 · ' + r)),
          ...check.warnings.map((w) => h('div.banner.warn', w)),
          ...(check.block ? [h('div.banner.bad', check.block, h('div', { style: 'margin-top:8px' }, btn('AI 사용량·예산 열기', () => (close(), app.go('usage')), 'sm')))] : []),
        );
        send.disabled = !!check.block;
        return { req, est, check };
      };
      refresh();
      const nameBox = h('div.row.wrap', { style: 'margin:6px 0' });
      const drawNames = () => {
        nameBox.replaceChildren(
          ...detected.map((n) =>
            h(
              'button.chip' + (masked.has(n) ? '.pri' : ''),
              {
                type: 'button',
                style: 'height:34px;font-size:13px',
                onclick: () => {
                  masked.has(n) ? masked.delete(n) : masked.add(n);
                  useMask = masked.size > 0;
                  drawNames();
                  refresh();
                },
              },
              (masked.has(n) ? '✓ ' : '') + n,
            ),
          ),
          h('input.field', {
            placeholder: '가릴 이름 추가 후 Enter',
            style: 'min-height:38px;flex:1;min-width:140px',
            onkeydown: (e: KeyboardEvent) => {
              const el = e.target as HTMLInputElement;
              if (e.key !== 'Enter' || e.isComposing || !el.value.trim()) return;
              detected.push(el.value.trim());
              masked.add(el.value.trim());
              useMask = true;
              drawNames();
              refresh();
            },
          }),
        );
      };
      drawNames();
      const body = h(
        'div',
        h('h3', kind === 'recommend' ? 'AI에 이 내용을 보낼까요?' : '선택한 문장을 분석할까요?'),
        h(
          'p.muted',
          kind === 'recommend' ? `추천 후보 ${todo.length}문장을 보내 표현을 최대 ${CONFIG.recommend.max}개 받습니다(목록에는 ${CONFIG.recommend.show}개씩 보여요). 결과로 뽑히지 않는 문장도 전송됩니다.` : `${todo.length}문장을 보내 문장마다 표현을 최대 ${CONFIG.analyze.perSentence}개 찾습니다.`,
        ),
        cachedCands.length || sentences.length !== todo.length ? h('div.banner.info', `이미 분석한 ${sentences.length - todo.length}문장은 저장된 결과를 쓰고 보내지 않아요.`) : null,
        h('div.card.flat', summary, budgetBox, h('div.tiny', { style: 'margin-top:6px' }, `리수 설정 → 채팅 봇 → 모델에서 고른 ${main ? '메인' : '보조'} 모델로 보내요. 리수가 모델 이름과 실제 토큰·요금을 알려주지 않아 여기 숫자는 글자 수와 직접 넣은 단가로 셈한 값이에요. 캐릭터 카드·다른 메시지·로어북·프로필은 보내지 않아요.`)),
        hasKo
          ? h(
              'button.row',
              {
                type: 'button',
                style: 'padding:8px 0;width:100%;text-align:left',
                onclick: (e: Event) => {
                  includeKo = !includeKo;
                  (e.currentTarget as HTMLElement).classList.toggle('on', includeKo);
                  refresh();
                },
              },
              h('span.check', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' }),
              h('span', '기존 번역 포함'),
            )
          : null,
        kind === 'recommend'
          ? h(
              'button.row' + (withTr ? '.on' : ''),
              {
                type: 'button',
                id: 'ai-with-tr',
                'aria-pressed': String(withTr),
                style: 'padding:8px 0;width:100%;text-align:left',
                onclick: (e: Event) => {
                  withTr = !withTr;
                  (e.currentTarget as HTMLElement).classList.toggle('on', withTr);
                  (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(withTr));
                  refresh();
                },
              },
              h('span.check', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' }),
              h('span', h('span', '학습용 번역도 함께 받아요'), h('div.tiny', { id: 'ai-with-tr-note' }, '고른 표현의 뜻이 드러나게 옮긴 한 문장이에요(기존 번역은 그대로 둬요). 응답이 길어져 시간 · 요금이 조금 늘 수 있어요.')),
            )
          : null,
        h('label.lab', '이름 가리기 · 누른 이름은 전송용 사본에서만 가명으로 바꿔요'),
        nameBox,
        h('details.fold', h('summary', '보낼 내용 펼치기'), preview),
        h(
          'div.row',
          { style: 'margin-top:14px' },
          btn(
            kind === 'recommend' ? '다시 고르기' : '취소',
            () => {
              // 보내기 전에 그만두면 외부 호출은 0회다.
              if (!sent) {
                recordLocal(usage, { ...base(), sentences: todo.length }, 'cancelled_before');
                void app.store.commitUsage();
              }
              close();
            },
            'grow',
          ),
          send,
        ),
      );
      let cancelled = false;
      async function go() {
        // 연속으로 눌러도 한 번만 전송한다(버튼 잠금 + 요청 ID).
        if (sent || app.flight.running) return;
        const { req, check } = refresh();
        const b = base();
        if (check.block) {
          recordLocal(usage, { ...b, sentences: todo.length }, 'blocked');
          logDebug(app, { requestId: b.id, feature: kind, stage: 'budget', code: 'BUDGET_BLOCKED', sentences: todo.length });
          void app.store.commitUsage();
          return;
        }
        sent = true;
        send.disabled = true;
        const started = Date.now();
        const inChars = charsOf(req.messages);
        if (kind === 'recommend') {
          /**
           * (L35) 추천은 한 번 보내면 끝까지 받는다. 실제 호출의 완료 처리와 잠금은 화면(대기 창 · 타이머)과 분리한다.
           * 늦게 온 답도 같은 함수가 한 번만 검증 · 보관하고, 자동으로 다시 보내지 않는다.
           */
          let unlock!: () => void;
          const released = new Promise<void>((r) => (unlock = r));
          const job: RecJob = { id: b.id, key: keyOf(sentences) + '\u0002' + [...masked].sort().join(',') + '\u0002' + (includeKo ? 'ko' : ''), n: todo.length, owner: opt.owner, startedAt: started, state: 'waiting', release: unlock };
          app.aiJob = job;
          job.deliver = () => {
            if (job.delivered) return;
            job.delivered = true;
            if (app.aiJob === job) app.aiJob = undefined;
            if (job.state === 'done') onDone(job.result!);
            else if (job.state === 'failed') fail(job.failure!.msg, job.failure!.rec);
          };
          const announce = () => {
            // 대기 창이 열려 있으면 닫고 바로 보여 준다. 다른 곳을 보고 있으면 화면을 옮기지 않고 알리기만 한다(목록의 단추로 연다).
            if (job.closeView) {
              job.closeView();
              return job.deliver!();
            }
            app.toast(job.state === 'done' ? 'AI 추천이 도착했어요. [오늘의 표현 담기]에서 볼 수 있어요.' : 'AI 추천을 받지 못했어요. 자동으로 다시 보내지 않아요.', 4600);
            void app.render();
          };
          const work = (async () => {
            app.analysisRequests++;
            app.scratch.lastRequest = req.messages; // 검증용: 마지막 전송 본문(메모리에만)
            begin(usage, { ...b, sentences: todo.length, inChars });
            void app.store.commitUsage();
            let text: string | undefined;
            let err = '';
            try {
              text = await app.host.provider!.send(req.messages, { main });
            } catch (e) {
              err = (e as Error).message || 'error';
            }
            const ms = Date.now() - started;
            const late = job.noticedAt !== undefined;
            if (job.state !== 'waiting') {
              // 받지 않기로 했거나 정리한 요청: 결과는 쓰지 않고 같은 기록의 사용량만 채운다(상태는 그대로 남는다).
              job.settledAt = Date.now();
              finish(usage, b.id, text === undefined ? { status: 'fail', ms } : { status: 'ok', ms, outChars: text.length });
              void app.store.commitUsage();
              if (app.aiJob === job) app.aiJob = undefined;
              void app.render();
              return;
            }
            if (text === undefined) {
              const code = classifyError('call', err);
              finish(usage, b.id, { status: 'fail', ms, code });
              const rec = logDebug(app, { requestId: b.id, feature: kind, stage: 'call', code, ms, sentences: todo.length, inChars });
              void app.store.commitUsage();
              settleOnce(job, Date.now(), { failure: { msg: ERROR_GUIDE[code].messageKo, rec } });
              return announce();
            }
            let cands: ExpressionCandidate[];
            // (L35 후속) 이미 담은 것과는 기본형 + 뜻으로 견준다. 빈 응답([])과 '전부 무효'를 가른다: 무효는 정상 결과로 저장하지 않는다.
            const stats: ValidateStats = { raw: 0, invalid: 0, known: 0, over: 0 };
            const lemmaOf = lemmaOfForm;
            // 저장해 둘 것: 이미 담은 것을 빼기 전의 유효한 후보 전부(다시 열 때 같은 판정을 다시 한다: 까닭이 사라지지 않고, 카드를 지운 뒤에는 다시 보인다).
            let keep: ExpressionCandidate[] = [];
            try {
              cands = validateResponse(kind, unmaskText(text, req.restore), todo, { known: learned(), lemmaOf, stats, study: req.study });
              // 상한 없이 남긴다: 다시 열 때 '이미 담은 것 빼기 → 문장당 하나 → 다섯 개'의 같은 순서로 다시 고르면 처음 보인 것과 같아진다.
              keep = validateResponse(kind, unmaskText(text, req.restore), todo, { study: req.study, uncapped: true });
              if (!cands.length && stats.raw > 0 && stats.invalid === stats.raw) throw new Error('전부 무효');
            } catch {
              finish(usage, b.id, { status: 'fail', ms, code: 'INVALID_RESULT', outChars: text.length });
              const rec = logDebug(app, { requestId: b.id, feature: kind, stage: 'validate', code: 'INVALID_RESULT', ms, sentences: todo.length, inChars, outChars: text.length });
              void app.store.commitUsage();
              settleOnce(job, Date.now(), { failure: { msg: ERROR_GUIDE.INVALID_RESULT.messageKo + ' 문제는 만들지 않았어요.', rec } });
              return announce();
            }
            // 늦게 온 정상 응답도 성공으로 센다(같은 요청 기록 한 건).
            finish(usage, b.id, { status: 'ok', ms, outChars: text.length });
            if (late) logDebug(app, { requestId: b.id, feature: kind, stage: 'response', code: 'LATE_OK', ms, sentences: todo.length, inChars, outChars: text.length, valid: cands.length });
            void app.store.commitUsage();
            const k = keyOf(sentences);
            data.cache = data.cache.filter((c) => c.key !== k);
            data.cache.push({ key: k, at: app.store.now(), result: toCacheShape(kind, keep), ...(kind === 'recommend' ? { sents: sentences.map((s) => hashString(s.en)), ns: sentences.map((s) => s.n), chat: opt.chat } : {}) });
            if (!(await app.store.commit('cache')) && app.store.choice !== 'temp') {
              const rec = logDebug(app, { requestId: b.id, feature: kind, stage: 'save', code: 'SAVE_FAILED', ms, sentences: todo.length });
              app.toast(ERROR_GUIDE.SAVE_FAILED.messageKo, 4000);
              app.scratch.saveRetry = rec;
            }
            if (!settleOnce(job, Date.now(), { result: { cands: [...cachedCands, ...cands], cached: false, note: !cands.length && stats.known > 0 ? 'known' : undefined } })) return;
            announce();
          })();
          // 잠금은 실제 호출이 끝날 때까지(또는 사용자가 300초 뒤 직접 정리할 때까지) 쥔다. 화면의 타이머로는 풀리지 않는다.
          void app.flight.run(() => Promise.race([work, released]));
          close();
          aiJobSheet(app, { auto: true });
          return;
        }
        const wait = h(
          'div.center',
          { style: 'padding:20px 0' },
          mascot('reading', 96),
          // 추천 요청에만 쓰는 문구다(번역 · 해설 같은 다른 요청에는 예전 문구를 쓴다).
          h('p', { id: 'ai-wait' }, (kind as AnalysisKind) === 'recommend' ? '잉수가 공부할 단어와 표현을 찾고 있어요…' : '잉수가 문장을 읽고 있어요…'),
          h('p.tiny', (kind as AnalysisKind) === 'recommend' ? '기다리기를 멈추면 결과를 받지 못해요. 이미 보낸 요청에는 요금이 부과될 수 있어요.' : '취소하면 결과를 받지 않아요. 이미 보낸 요청은 되돌릴 수 없어서 요금이 나갈 수 있어요.'),
          btn((kind as AnalysisKind) === 'recommend' ? '기다리기 중단' : '취소', () => {
            cancelled = true;
            finish(usage, b.id, { status: 'cancelled', ms: Date.now() - started });
            void app.store.commitUsage();
            close();
          }),
        );
        body.replaceWith(wait);
        let timedOut = false;
        const result = await app.flight
          .run(async () => {
            app.analysisRequests++;
            app.scratch.lastRequest = req.messages; // 검증용: 마지막 전송 본문(메모리에만)
            begin(usage, { ...b, sentences: todo.length, inChars });
            void app.store.commitUsage();
            const call = app.host.provider!.send(req.messages, { main });
            // 늦게라도 응답이 오면 같은 요청 기록을 갱신한다(새 건을 만들지 않는다).
            call.then(
              (text) => {
                if (cancelled || timedOut) {
                  finish(usage, b.id, { status: 'ok', ms: Date.now() - started, outChars: text.length });
                  void app.store.commitUsage();
                }
              },
              () => undefined,
            );
            return Promise.race([call, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS))]);
          })
          .catch((e: Error) => ({ error: e.message || '' }));
        if (cancelled) return;
        close();
        if (result === undefined) return; // 이미 다른 요청이 진행 중
        const ms = Date.now() - started;
        if (typeof result !== 'string') {
          timedOut = result.error === 'timeout';
          const code = timedOut ? 'TIMEOUT' : classifyError('call', result.error);
          finish(usage, b.id, { status: timedOut ? 'timeout' : 'fail', ms, code });
          const rec = logDebug(app, { requestId: b.id, feature: kind, stage: timedOut ? 'response' : 'call', code, ms, sentences: todo.length, inChars });
          void app.store.commitUsage();
          return fail(ERROR_GUIDE[code].messageKo, rec);
        }
        let cands: ExpressionCandidate[];
        try {
          cands = validateResponse(kind, unmaskText(result, req.restore), todo, { knownQuotes: known() });
        } catch {
          finish(usage, b.id, { status: 'fail', ms, code: 'INVALID_RESULT', outChars: result.length });
          const rec = logDebug(app, { requestId: b.id, feature: kind, stage: 'validate', code: 'INVALID_RESULT', ms, sentences: todo.length, inChars, outChars: result.length });
          void app.store.commitUsage();
          return fail(ERROR_GUIDE.INVALID_RESULT.messageKo + ' 문제는 만들지 않았어요.', rec);
        }
        finish(usage, b.id, { status: 'ok', ms, outChars: result.length });
        void app.store.commitUsage();
        // 검증을 통과한 후보만 보관한다. 본문 로그는 남기지 않는다.
        if (kind === 'analyze') {
          for (const s of todo) {
            const k = keyOf([s]);
            data.cache = data.cache.filter((c) => c.key !== k);
            data.cache.push({ key: k, at: app.store.now(), result: toCacheShape(kind, cands.filter((c) => c.sentenceN === s.n)) });
          }
        } else {
          const k = keyOf(sentences);
          data.cache = data.cache.filter((c) => c.key !== k);
          data.cache.push({ key: k, at: app.store.now(), result: toCacheShape(kind, cands) });
        }
        if (!(await app.store.commit('cache')) && app.store.choice !== 'temp') {
          // 저장에 실패해도 결과는 메모리에 있으므로 모델을 다시 부르지 않고 저장만 다시 시도할 수 있다.
          const rec = logDebug(app, { requestId: b.id, feature: kind, stage: 'save', code: 'SAVE_FAILED', ms, sentences: todo.length });
          app.toast(ERROR_GUIDE.SAVE_FAILED.messageKo, 4000);
          app.scratch.saveRetry = rec;
        }
        onDone({ cands: [...cachedCands, ...cands], cached: false });
      }
      function fail(msg: string, rec?: DebugRecord) {
        if (onFail) onFail(msg, rec);
        else {
          app.toast(msg + ' 자동으로 다시 보내지 않아요.', 4200);
          if (rec) errorDetail(app, rec);
        }
      }
      return body;
    },
    { dismissable: false },
  );
}

function toCacheShape(kind: AnalysisKind, cands: ExpressionCandidate[]): unknown {
  const one = (c: ExpressionCandidate) => ({ studyTranslationKo: c.studyKo ? (c.studyKo.start !== undefined && c.studyKo.end !== undefined ? c.studyKo.ko.slice(0, c.studyKo.start) + '[[' + c.studyKo.ko.slice(c.studyKo.start, c.studyKo.end) + ']]' + c.studyKo.ko.slice(c.studyKo.end) : c.studyKo.ko) : undefined, sentenceId: c.sentenceN, quote: c.quote, meaningKo: c.meaningKo, usageKo: c.usageKo, register: c.register, hintKo: c.hintKo, reasonKo: c.reasonKo, choiceTarget: c.choice?.target, distractors: c.choice?.distractors, level: c.estLevel, alternatives: c.alternates, shortTarget: c.short?.text, feedback: c.feedback, example: c.example, noteKo: c.noteKo });
  if (kind === 'recommend') return cands.map(one);
  const by = new Map<string, unknown[]>();
  for (const c of cands) by.set(c.sentenceN, [...(by.get(c.sentenceN) || []), one(c)]);
  return [...by.entries()].map(([sentenceId, candidates]) => ({ sentenceId, candidates }));
}

/** 요청용 임시 번호. 문장 내용과 무관한 값이어야 한다. */
/**
 * 번역하기(AI): 문제 화면에서 번역이 없는 문장 하나를 보내 한국어 번역을 받는다.
 * - 누르기 전에는 아무것도 보내지 않는다. 보낼 내용을 그대로 보여 주고 동의를 받은 뒤에만 보낸다.
 * - 그 문장 하나만 보낸다(이름을 고른 것이 있으면 가린다). 받은 번역은 그 문장에 저장해 다시 묻지 않는다.
 * - 거절하거나 실패해도 계속 풀 수 있다. 채점·복습 일정은 바꾸지 않는다.
 */
export function translateConsent(app: App, sentence: Sentence, onDone: () => void, onFail?: (why: string) => void, cancelNote = '취소해도 문제는 계속 풀 수 있어요.'): void {
  // (L35) AI 추천의 답을 기다리는 동안에는 다른 요청을 겹쳐 보내지 않는다: 누르면 그 상태를 보여 준다.
  if (blocksNew(app.aiJob)) return aiJobSheet(app);
  const data = app.store.data;
  const usage = app.store.usage;
  const ready = analysisReady(app);
  if (!ready.ok) {
    app.sheet((close) => [h('h3', 'AI 번역을 쓸 수 없어요'), h('p.muted', ready.reason!), btn('닫기', close, 'block')]);
    return;
  }
  const mode = modeOf(app);
  const main = mode === 'main';
  const names = data.settings.maskNames || [];
  const masked = names.length ? maskNames([{ n: 's1', en: sentence.en }], names) : { sentences: [{ n: 's1', en: sentence.en }], restore: {} as Record<string, string> };
  const messages = buildTranslateRequest(masked.sentences[0].en);
  const est = estimate(usage, 'translate', mode, messages, 1);
  const check = checkBudget(usage, mode, est, app.store.today());
  const b = { id: newId('r', app.store.clock), at: app.store.now(), date: app.store.today(), feature: 'translate' as const, mode };
  let sent = false;
  app.sheet(
    (close) => {
      const body = h(
        'div',
        { id: 'tr-consent' },
        h('h3', '이 문장을 번역해 달라고 보낼까요?'),
        h('p.muted', `이 문장 하나만 리수의 ${main ? '메인' : '보조'} 모델(${modelLabel(app)})로 보내요. 받은 번역은 이 문장에 저장해서 다음에는 묻지 않아요.`),
        h('div.card.flat', h('div.tiny', '보내는 내용'), h('div.pre', { id: 'tr-preview' }, messages.map((m) => `[${m.role}]\n${m.content}`).join('\n\n'))),
        h('div.card.flat', h('p.muted', { id: 'tr-estimate', style: 'margin:0' }, estimateLine(modelLabel(app), est)), ...check.remaining.map((r) => h('div.tiny', '예산 · ' + r)), ...check.warnings.map((w) => h('div.banner.warn', w)), check.block ? h('div.banner.bad', check.block) : null),
        h('p.tiny', '문장에 민감한 내용이 있으면 취소해 주세요. ' + cancelNote),
        h(
          'div.row',
          btn('취소', () => {
            if (!sent) recordLocal(usage, { ...b, sentences: 1 }, 'cancelled_before');
            void app.store.commitUsage();
            close();
          }, 'grow', { id: 'tr-cancel' }),
          btn('보내서 번역하기', () => void go(), 'pri grow', { id: 'tr-send', disabled: check.block ? true : undefined }),
        ),
      );
      const go = async () => {
        if (sent) return;
        sent = true;
        const started = Date.now();
        const inChars = charsOf(messages);
        body.replaceWith(h('div.center', { id: 'tr-wait' }, mascot('thinking', 88), h('p.muted', '번역을 받고 있어요…')));
        const result = await app.flight
          .run(async () => {
            app.analysisRequests++;
            app.scratch.lastRequest = messages;
            begin(usage, { ...b, sentences: 1, inChars });
            void app.store.commitUsage();
            return Promise.race([app.host.provider!.send(messages, { main }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS))]);
          })
          .catch((e: Error) => ({ error: e.message || '' }));
        close();
        if (result === undefined) return;
        const ms = Date.now() - started;
        if (typeof result !== 'string') {
          const timedOut = result.error === 'timeout';
          const code = timedOut ? 'TIMEOUT' : classifyError('call', result.error);
          finish(usage, b.id, { status: timedOut ? 'timeout' : 'fail', ms, code });
          logDebug(app, { requestId: b.id, feature: 'translate', stage: timedOut ? 'response' : 'call', code, ms, sentences: 1, inChars });
          void app.store.commitUsage();
          // 실패는 번역 자리에 알린다(화면 위에 뜨는 알림이 뜻을 가리지 않게).
          return onFail ? onFail(ERROR_GUIDE[code].messageKo) : app.toast(ERROR_GUIDE[code].messageKo + ' 번역 없이 계속 풀 수 있어요.', 4200);
        }
        let ko: string;
        try {
          ko = validateTranslation(unmaskText(result, masked.restore), sentence.en);
        } catch {
          finish(usage, b.id, { status: 'fail', ms, code: 'INVALID_RESULT', outChars: result.length });
          logDebug(app, { requestId: b.id, feature: 'translate', stage: 'validate', code: 'INVALID_RESULT', ms, sentences: 1, inChars, outChars: result.length });
          void app.store.commitUsage();
          return onFail ? onFail('받은 답이 번역으로 보이지 않았어요.') : app.toast('받은 답이 번역으로 보이지 않아 쓰지 않았어요. 번역 없이 계속 풀 수 있어요.', 4200);
        }
        finish(usage, b.id, { status: 'ok', ms, outChars: result.length });
        void app.store.commitUsage();
        // 번역은 그 문장에 저장한다(다음에는 묻지 않는다). 채점·복습 일정은 건드리지 않는다.
        sentence.ko = ko;
        sentence.koSource = 'ai';
        sentence.link = 'confirmed';
        await app.save('core');
        onDone();
      };
      return body;
    },
    { dismissable: false },
  );
}

/**
 * 뜻 확인(AI): 사전이 고른 뜻이 이 문장에서 맞는지 물어본다.
 * - 누르기 전에는 아무것도 보내지 않는다. 보낼 내용을 그대로 보여 주고 동의를 받은 뒤에만, 한 번만 보낸다(실패해도 다시 보내지 않는다).
 * - 문장 하나 · 표현 · 사전의 뜻 후보만 보낸다(이름을 고른 것이 있으면 가린다).
 * - 답은 참고용으로 화면에만 보여 준다. 저장하지 않고, 뜻을 대신 고르지 않으며, 채점 · 복습 일정을 바꾸지 않는다.
 */
export function senseCheckConsent(app: App, ask: { en: string; term: string; senses: string[] }, onDone: (r: SenseCheck) => void, onFail: (why: string) => void): void {
  if (blocksNew(app.aiJob)) return aiJobSheet(app);
  const data = app.store.data;
  const usage = app.store.usage;
  const ready = analysisReady(app);
  if (!ready.ok) {
    app.sheet((close) => [h('h3', { id: 'sc-off' }, 'AI 확인을 쓸 수 없어요'), h('p.muted', ready.reason!), h('p.muted', '사전의 뜻을 고르거나 직접 적어서 담을 수 있어요.'), btn('닫기', close, 'block')]);
    return;
  }
  const mode = modeOf(app);
  const main = mode === 'main';
  const names = data.settings.maskNames || [];
  const masked = names.length ? maskNames([{ n: 's1', en: ask.en }], names) : { sentences: [{ n: 's1', en: ask.en }], restore: {} as Record<string, string> };
  // (L41 개정) 학습용 번역을 같은 답에 함께 받는다(켜짐이 기본. 승인 화면에서 끌 수 있다. 호출은 늘지 않는다).
  let withStudy = true;
  let messages = buildSenseCheckRequest(masked.sentences[0].en, ask.term, ask.senses, withStudy);
  const est = estimate(usage, 'sense', mode, messages, 1);
  const check = checkBudget(usage, mode, est, app.store.today());
  const b = { id: newId('r', app.store.clock), at: app.store.now(), date: app.store.today(), feature: 'sense' as const, mode };
  let sent = false;
  app.sheet(
    (close) => {
      const body = h(
        'div',
        { id: 'sc-consent' },
        h('h3', '이 뜻이 맞는지 AI에게 물어볼까요?'),
        h('p.muted', `이 문장 하나와 표현, 사전의 뜻 후보만 리수의 ${main ? '메인' : '보조'} 모델(${modelLabel(app)})로 보내요. 답은 참고용으로만 보여 주고, 담을 뜻은 직접 골라요.`),
        h(
          'button.row.on',
          {
            type: 'button',
            id: 'sc-with-study',
            'aria-pressed': 'true',
            style: 'padding:8px 0;width:100%;text-align:left',
            onclick: (e: Event) => {
              withStudy = !withStudy;
              messages = buildSenseCheckRequest(masked.sentences[0].en, ask.term, ask.senses, withStudy);
              (e.currentTarget as HTMLElement).classList.toggle('on', withStudy);
              (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(withStudy));
              const pre = document.querySelector('#sc-preview');
              if (pre) pre.textContent = messages.map((m) => `[${m.role}]\n${m.content}`).join('\n\n');
            },
          },
          h('span.check', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' }),
          h('span', h('span', '학습용 번역도 함께 받아요'), h('div.tiny', '그 뜻이 드러나게 옮긴 한 문장이에요. 응답이 조금 길어져 시간 · 요금이 늘 수 있어요.')),
        ),
        h('div.card.flat', h('div.tiny', '보내는 내용'), h('div.pre', { id: 'sc-preview' }, messages.map((m) => `[${m.role}]\n${m.content}`).join('\n\n'))),
        h('div.card.flat', h('p.muted', { id: 'sc-estimate', style: 'margin:0' }, estimateLine(modelLabel(app), est)), ...check.remaining.map((r) => h('div.tiny', '예산 · ' + r)), ...check.warnings.map((w) => h('div.banner.warn', w)), check.block ? h('div.banner.bad', check.block) : null),
        h('p.tiny', '문장에 민감한 내용이 있으면 취소해 주세요. 취소해도 뜻을 직접 고르거나 적어서 담을 수 있어요.'),
        h(
          'div.row',
          btn('취소', () => {
            if (!sent) recordLocal(usage, { ...b, sentences: 1 }, 'cancelled_before');
            void app.store.commitUsage();
            close();
          }, 'grow', { id: 'sc-cancel' }),
          btn('보내서 물어보기', () => void go(), 'pri grow', { id: 'sc-send', disabled: check.block ? true : undefined }),
        ),
      );
      const go = async () => {
        if (sent) return;
        sent = true;
        const started = Date.now();
        const inChars = charsOf(messages);
        body.replaceWith(h('div.center', { id: 'sc-wait' }, mascot('thinking', 88), h('p.muted', '답을 기다리고 있어요…')));
        const result = await app.flight
          .run(async () => {
            app.analysisRequests++;
            app.scratch.lastRequest = messages;
            begin(usage, { ...b, sentences: 1, inChars });
            void app.store.commitUsage();
            return Promise.race([app.host.provider!.send(messages, { main }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS))]);
          })
          .catch((e: Error) => ({ error: e.message || '' }));
        close();
        if (result === undefined) return;
        const ms = Date.now() - started;
        if (typeof result !== 'string') {
          const timedOut = result.error === 'timeout';
          const code = timedOut ? 'TIMEOUT' : classifyError('call', result.error);
          finish(usage, b.id, { status: timedOut ? 'timeout' : 'fail', ms, code });
          logDebug(app, { requestId: b.id, feature: 'sense', stage: timedOut ? 'response' : 'call', code, ms, sentences: 1, inChars });
          void app.store.commitUsage();
          return onFail(ERROR_GUIDE[code].messageKo);
        }
        let got: SenseCheck;
        try {
          got = validateSenseCheck(unmaskText(result, masked.restore), ask.senses, { study: withStudy, en: ask.en });
        } catch {
          finish(usage, b.id, { status: 'fail', ms, code: 'INVALID_RESULT', outChars: result.length });
          logDebug(app, { requestId: b.id, feature: 'sense', stage: 'validate', code: 'INVALID_RESULT', ms, sentences: 1, inChars, outChars: result.length });
          void app.store.commitUsage();
          return onFail('받은 답을 읽을 수 없어서 쓰지 않았어요.');
        }
        finish(usage, b.id, { status: 'ok', ms, outChars: result.length });
        void app.store.commitUsage();
        // 답은 화면에만 보여 준다(저장하지 않는다). 담을 뜻은 사람이 고른다.
        onDone(got);
      };
      return body;
    },
    { dismissable: false },
  );
}

/**
 * (L42-3) 학습용 번역만 따로 받기: 내장 사전으로 담은 카드에서 [✦ 학습용 번역]을 눌렀을 때.
 * 보낼 내용과 예상 사용량을 보여 주고 승인한 뒤 한 번만 보낸다. 실패해도 다시 보내지 않는다. 받은 해석을 어디에 둘지는 부른 쪽이 정한다.
 */
export function studyConsent(app: App, ask: { en: string; term: string; meaningKo: string }, onDone: (r: StudyKo) => void, onFail: (why: string) => void): void {
  if (blocksNew(app.aiJob)) return aiJobSheet(app);
  const data = app.store.data;
  const usage = app.store.usage;
  const ready = analysisReady(app);
  if (!ready.ok) {
    app.sheet((close) => [h('h3', { id: 'st-off' }, '학습용 번역을 받을 수 없어요'), h('p.muted', ready.reason!), h('p.muted', '기존 번역으로 계속 공부할 수 있어요.'), btn('닫기', close, 'block')]);
    return;
  }
  const mode = modeOf(app);
  const main = mode === 'main';
  const names = data.settings.maskNames || [];
  const masked = names.length ? maskNames([{ n: 's1', en: ask.en }], names) : { sentences: [{ n: 's1', en: ask.en }], restore: {} as Record<string, string> };
  const messages = buildStudyRequest(masked.sentences[0].en, ask.term, ask.meaningKo);
  const est = estimate(usage, 'study', mode, messages, 1);
  const check = checkBudget(usage, mode, est, app.store.today());
  const b = { id: newId('r', app.store.clock), at: app.store.now(), date: app.store.today(), feature: 'study' as const, mode };
  let sent = false;
  app.sheet(
    (close) => {
      const body = h(
        'div',
        { id: 'st-consent' },
        h('h3', '학습용 번역을 받을까요?'),
        h('p.muted', `이 문장 하나와 표현, 공부하는 뜻만 리수의 ${main ? '메인' : '보조'} 모델(${modelLabel(app)})로 보내요. 그 뜻이 드러나게 옮긴 한 문장을 받아 이 카드에 따로 저장해요(기존 번역은 그대로 둬요).`),
        h('div.card.flat', h('div.tiny', '보내는 내용'), h('div.pre', { id: 'st-preview' }, messages.map((m) => `[${m.role}]\n${m.content}`).join('\n\n'))),
        h('div.card.flat', h('p.muted', { id: 'st-estimate', style: 'margin:0' }, estimateLine(modelLabel(app), est)), ...check.remaining.map((r) => h('div.tiny', '예산 · ' + r)), ...check.warnings.map((w) => h('div.banner.warn', w)), check.block ? h('div.banner.bad', check.block) : null),
        h('p.tiny', '요청 한 번이 더 나가요(시간 · 요금이 들 수 있어요). 문장에 민감한 내용이 있으면 취소해 주세요. 취소해도 기존 번역으로 계속 공부할 수 있어요.'),
        h(
          'div.row',
          btn('취소', () => {
            if (!sent) recordLocal(usage, { ...b, sentences: 1 }, 'cancelled_before');
            void app.store.commitUsage();
            close();
          }, 'grow', { id: 'st-cancel' }),
          btn('보내서 받기', () => void go(), 'pri grow', { id: 'st-send', disabled: check.block ? true : undefined }),
        ),
      );
      const go = async () => {
        if (sent) return;
        sent = true;
        const started = Date.now();
        const inChars = charsOf(messages);
        body.replaceWith(h('div.center', { id: 'st-wait' }, mascot('thinking', 88), h('p.muted', '번역을 기다리고 있어요…')));
        const result = await app.flight
          .run(async () => {
            app.analysisRequests++;
            app.scratch.lastRequest = messages;
            begin(usage, { ...b, sentences: 1, inChars });
            void app.store.commitUsage();
            return Promise.race([app.host.provider!.send(messages, { main }), new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS))]);
          })
          .catch((e: Error) => ({ error: e.message || '' }));
        close();
        if (result === undefined) return;
        const ms = Date.now() - started;
        if (typeof result !== 'string') {
          const timedOut = result.error === 'timeout';
          const code = timedOut ? 'TIMEOUT' : classifyError('call', result.error);
          finish(usage, b.id, { status: timedOut ? 'timeout' : 'fail', ms, code });
          logDebug(app, { requestId: b.id, feature: 'study', stage: timedOut ? 'response' : 'call', code, ms, sentences: 1, inChars });
          void app.store.commitUsage();
          return onFail(ERROR_GUIDE[code].messageKo);
        }
        let got: StudyKo;
        try {
          got = validateStudy(unmaskText(result, masked.restore), ask.en);
        } catch {
          finish(usage, b.id, { status: 'fail', ms, code: 'INVALID_RESULT', outChars: result.length });
          logDebug(app, { requestId: b.id, feature: 'study', stage: 'validate', code: 'INVALID_RESULT', ms, sentences: 1, inChars, outChars: result.length });
          void app.store.commitUsage();
          return onFail('받은 번역을 읽을 수 없어서 쓰지 않았어요.');
        }
        finish(usage, b.id, { status: 'ok', ms, outChars: result.length });
        void app.store.commitUsage();
        onDone(got);
      };
      return body;
    },
    { dismissable: false },
  );
}

export function requestNumber(i: number): string {
  return `s${i + 1}`;
}

export function sentenceKey(en: string): string {
  return hashString(normalizeAnswer(en));
}
