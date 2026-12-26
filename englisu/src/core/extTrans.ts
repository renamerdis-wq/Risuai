/**
 * 다른 번역 플러그인이 남긴 기존 번역을 읽는다(L18). 읽기만 한다: 그 플러그인의 기록에 쓰지 않고, 번역을 새로 요청하지 않는다.
 * - 컵케익(CPM 내장 번역기): 채팅의 scriptstate['$cpm_tr_v1'] = {v:1, e:{키:{id, source, rendered, t, at, u, swipe?}}}.
 *   id 는 메시지의 chatId 또는 `index:순서`, source 는 그 메시지의 본문 그대로, t 가 번역문이다.
 * - 유미(Yumi Translator, 출력 번역): 본문이 `<!-- yumi-tr:v1:ID:start -->표시문<!-- yumi-tr:v1:ID:end -->` 로 바뀌어 있고,
 *   scriptstate['$__yumi_tr.' + ID] = {v:1, model:원문, status:'done', translatedAt} (그대로 · 'u:' · 'z:' gzip+base64 보관).
 * 메시지와 기록이 확실히 이어질 때만 짝을 돌려준다. 하나라도 어긋나면 짝짓지 않는다(영어만 쓰거나 그 메시지를 건너뛴다).
 * 필요한 두 종류의 값만 읽는다. scriptstate 전체를 복사하거나 저장하지 않는다.
 */
import type { RawMessage } from './extract';

export interface ExternalPair {
  /** 원문(영어). 유미는 본문이 번역문으로 바뀌어 있어 기록의 원문을 쓴다. 컵케익은 본문이 원문이라 비워 둔다 */
  en?: string;
  /** 번역문(한국어 후보). 화면에 쓰기 전에 기존 필터를 거친다 */
  ko: string;
  from: 'cpm' | 'yumi';
}

const CPM_KEY = '$cpm_tr_v1';
const YUMI_KEY = '$__yumi_tr.';
// \x3C: 번들이 HTML 안에 들어가므로 주석 여는 표기를 그대로 쓰지 않는다(쓰면 플러그인이 깨질 수 있다)
const YUMI_MARK = /\x3C!--\s*yumi-tr:v1:([A-Za-z0-9_-]+):(start|end)\s*-->/g;
/** 보관 기록을 풀 때의 한계(base64 글자 수). 넘으면 지원하지 않는 것으로 본다 */
export const YUMI_ARCHIVE_MAX = 2_000_000;

interface CpmEntry { id: string; source: string; t: string; at: number; u: number }
const validCpm = (e: any): e is CpmEntry =>
  !!e && typeof e.id === 'string' && typeof e.source === 'string' && typeof e.rendered === 'string' && typeof e.t === 'string' && e.t.length > 0 && Number.isFinite(e.at) && (e.u === 0 || e.u === 1);

/** 컵케익 기록을 읽는다. 버전이 다르거나 깨졌으면 null(아무것도 쓰지 않는다). 깨진 항목은 그 항목만 버린다. */
export function parseCpmStore(raw: unknown): CpmEntry[] | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const o = JSON.parse(raw);
    if (o?.v !== 1 || !o.e || typeof o.e !== 'object' || Array.isArray(o.e)) return null;
    return Object.values(o.e).filter(validCpm);
  } catch {
    return null;
  }
}

const INDEX = new WeakMap<CpmEntry[], Map<string, CpmEntry[]>>();
/** 이 메시지의 컵케익 번역. id 와 본문이 모두 같은 기록이 하나로 정해질 때만 돌려준다. */
export function cpmFor(store: CpmEntry[] | null, msg: { chatId?: unknown; data?: unknown }, index: number): string | undefined {
  if (!store || typeof msg.data !== 'string' || !msg.data) return undefined;
  const id = typeof msg.chatId === 'string' && msg.chatId ? msg.chatId : `index:${index}`;
  // 긴 채팅에서도 메시지마다 전체 기록을 훑지 않도록 id 로 한 번 묶어 둔다.
  let byId = INDEX.get(store);
  if (!byId) {
    byId = new Map();
    for (const e of store) (byId.get(e.id) || byId.set(e.id, []).get(e.id)!).push(e);
    INDEX.set(store, byId);
  }
  const hits = (byId.get(id) || []).filter((e) => e.source === msg.data);
  if (!hits.length) return undefined;
  // 같은 메시지 · 같은 원문에 서로 다른 번역이 남아 있으면 어느 것이 지금 것인지 확정할 수 없다.
  return new Set(hits.map((e) => e.t)).size === 1 ? hits[0].t : undefined;
}

export type YumiMark = { id: string; display: string } | 'none' | 'bad';
/** 본문의 유미 표식을 읽는다. 표식이 없으면 'none', 있는데 짝이 맞지 않거나 여럿이면 'bad'. */
export function yumiMark(data: string, pointer?: unknown): YumiMark {
  if (!data.includes('yumi-tr:v1:')) return 'none';
  const marks = [...data.matchAll(YUMI_MARK)];
  if (marks.length !== 2 || marks[0][2] !== 'start' || marks[1][2] !== 'end' || marks[0][1] !== marks[1][1]) return 'bad';
  const id = marks[0][1];
  if (typeof pointer === 'string' && pointer && pointer !== id) return 'bad';
  const display = data.slice(marks[0].index! + marks[0][0].length, marks[1].index!).replace(/^\r?\n|\r?\n$/g, '');
  return display.trim() ? { id, display } : 'bad';
}

async function gunzipBase64(b64: string): Promise<string> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** 유미 기록에서 원문(model)을 읽는다. 완료(done)된 v1 기록만. 보관 형태(u: · z:)도 읽는다. 읽지 못하면 undefined. */
export async function yumiSource(raw: unknown, inflate: (b64: string) => Promise<string> = gunzipBase64): Promise<string | undefined> {
  if (typeof raw !== 'string' || !raw) return undefined;
  let text = raw;
  try {
    if (raw.startsWith('u:')) text = raw.slice(2);
    else if (raw.startsWith('z:')) {
      if (raw.length > YUMI_ARCHIVE_MAX || typeof DecompressionStream === 'undefined') return undefined;
      text = await inflate(raw.slice(2));
    }
    const o = JSON.parse(text);
    if (o?.v !== 1 || o.status !== 'done' || typeof o.model !== 'string' || !o.model.trim() || typeof o.translatedAt !== 'number') return undefined;
    // 일부만 번역됐거나 실패한 조각이 있으면 쓰지 않는다
    if (o.segments !== undefined && (!Array.isArray(o.segments) || o.segments.some((s: any) => s?.status !== 'done'))) return undefined;
    return o.model;
  } catch {
    return undefined;
  }
}

/**
 * 캐릭터 답변마다 확실히 이어진 외부 번역을 붙인다(msg.ext). 본문에 유미 표식이 있으면 유미만 본다.
 * @param rawMsgs 리수가 준 메시지(chatId · data · __yumi_tr 만 읽는다)
 * @param scriptstate 그 채팅의 scriptstate(위 두 종류의 키만 읽는다)
 */
export async function attachExternal(messages: RawMessage[], rawMsgs: readonly any[], scriptstate: unknown, inflate?: (b64: string) => Promise<string>): Promise<void> {
  const ss: Record<string, unknown> = scriptstate && typeof scriptstate === 'object' ? (scriptstate as Record<string, unknown>) : {};
  let cpm: CpmEntry[] | null | undefined;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role !== 'char' || !m.data) continue;
    const mark = yumiMark(m.data, rawMsgs[i]?.__yumi_tr);
    // 유미 표식이 있는 본문은 번역문이다. 표식이 어긋났거나 완료된 원문 기록을 읽지 못하면 그 답변은 건너뛴다(번역문을 원문처럼 다루지 않는다).
    if (mark === 'bad') {
      m.noSource = true;
      continue;
    }
    if (mark !== 'none') {
      const en = await yumiSource(ss[YUMI_KEY + mark.id], inflate);
      if (en) m.ext = { en, ko: mark.display, from: 'yumi' };
      else m.noSource = true;
      continue;
    }
    if (cpm === undefined) cpm = parseCpmStore(ss[CPM_KEY]);
    const ko = cpmFor(cpm, { chatId: rawMsgs[i]?.chatId, data: m.data }, i);
    if (ko) m.ext = { ko, from: 'cpm' };
  }
}
