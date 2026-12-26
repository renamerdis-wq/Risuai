import type { AnalysisProvider, ChatMessage } from '../core/analysis';
import type { ChatSnapshot, RawMessage } from '../core/extract';
import type { KV, StoreAdapters } from '../core/store';
import type { RisuApi, RisuKV } from './api';
import { attachExternal } from '../core/extTrans';

/** 화면과 학습 로직이 바깥 세계를 보는 유일한 창구. 가상 채팅도 같은 모양으로 구현한다. */
export interface Host {
  /** 현재 채팅을 읽는다(읽기 전용). 열려 있는 채팅이 없으면 null. */
  readChat(): Promise<ChatSnapshot | null>;
  /** 채팅이 도중에 바뀌었는지 확인하는 키 */
  chatKey(): Promise<string | null>;
  /** 지금 열린 채팅의 캐릭터 이름과 채팅방 이름. 출처 이름을 '읽어서 적기'로 둔 경우에만 부른다. key 는 chatKey 와 같은 값 */
  sourceNames?(): Promise<{ key: string; char?: string; room?: string } | null>;
  /** (선택) 이 답변의 기존 번역을 찾는다. 느릴 수 있어 화면을 먼저 그린 뒤 부른다. */
  findTranslation?(data: string): Promise<string | null>;
  /** 플러그인 화면을 닫고 원래 대화로 돌아간다 */
  close(): Promise<void>;
  adapters: StoreAdapters;
  provider: AnalysisProvider | null;
  theme(): Promise<'dark' | 'light' | null>;
  /** 설정 화면에 보여줄 실행 환경 설명 */
  describe(): Promise<{ platform: string; saveMethod: string; syncNote: string }>;
  /** (선택) 리수 본화면 접근. 플로팅 잉수만 쓴다. 사용자가 권한을 거절하면 null */
  rootDoc?: () => Promise<import('../float/floating').FloatDoc | null>;
}

class RisuKVAdapter implements KV {
  constructor(private getKv: () => Promise<RisuKV>) {}
  async get(key: string) {
    const v = await (await this.getKv()).getItem(key);
    return typeof v === 'string' ? v : v == null ? null : JSON.stringify(v);
  }
  async set(key: string, value: string) {
    await (await this.getKv()).setItem(key, value);
  }
  async remove(key: string) {
    await (await this.getKv()).removeItem(key);
  }
}

/**
 * 번역 캐시를 찾을 글귀: HTML 로 바뀌어도 그대로 남을, 글자·공백·쉼표만으로 된 영어 구간.
 * 서로 다른 문장에서 최대 세 개를 고른다.
 */
export function cacheProbes(data: string): string[] {
  const out: string[] = [];
  for (const line of data.split('\n')) {
    if (/[<>\[\]{}|#]/.test(line)) continue;
    const m = line.match(/[A-Za-z][A-Za-z ,]{34,}[A-Za-z]/g);
    if (!m) continue;
    const pick = m.sort((a, b) => b.length - a.length)[0].slice(0, 48).trim();
    if (pick.split(' ').length >= 6) out.push(pick);
    if (out.length >= 3) break;
  }
  return out;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toRaw(m: any): RawMessage {
  return {
    role: m?.role === 'char' ? 'char' : 'user',
    data: typeof m?.data === 'string' ? m.data : '',
    id: typeof m?.chatId === 'string' ? m.chatId : undefined,
    disabled: !!m?.disabled,
    comment: !!m?.isComment,
  };
}

export function createRisuHost(api: RisuApi): Host {
  let localKv: Promise<RisuKV> | null = null;
  const found = new Map<string, string>();
  const where = async () => {
    const c = await api.getCurrentCharacterIndex();
    if (typeof c !== 'number' || c < 0) return null;
    const p = await api.getCurrentChatIndex();
    return { c, p };
  };

  return {
    async chatKey() {
      try {
        const w = await where();
        if (!w) return null;
        const chat = await api.getChatFromIndex(w.c, w.p);
        return chat ? `${w.c}:${w.p}:${chat.id || ''}` : null;
      } catch {
        return null;
      }
    },

    async sourceNames() {
      try {
        const w = await where();
        if (!w) return null;
        const chat = await api.getChatFromIndex(w.c, w.p);
        if (!chat) return null;
        // 리수는 캐릭터 정보를 통째로 건넨다. 이름 한 줄만 꺼내고 나머지는 어디에도 두지 않는다.
        const ch = api.getCharacterFromIndex ? await api.getCharacterFromIndex(w.c) : null;
        return { key: `${w.c}:${w.p}:${chat.id || ''}`, char: typeof ch?.name === 'string' ? ch.name : undefined, room: typeof chat.name === 'string' ? chat.name : undefined };
      } catch {
        return null;
      }
    },

    async readChat() {
      const w = await where();
      if (!w) return null;
      const chat = await api.getChatFromIndex(w.c, w.p);
      if (!chat || !Array.isArray(chat.message)) return null;
      const messages: RawMessage[] = chat.message.map(toRaw);
      // 다른 번역 플러그인(컵케익 · 유미)이 남긴 기존 번역을 읽어 붙인다(읽기 전용, 필요한 값만). 실패해도 채팅 읽기는 계속한다.
      await attachExternal(messages, chat.message, chat.scriptstate).catch(() => undefined);
      let streaming = !!chat.isStreaming;
      if (!streaming && messages.length && messages[messages.length - 1].role === 'char') {
        // 생성 완료 표시가 없더라도, 잠깐 뒤 다시 읽어 본문이 자라고 있으면 생성 중으로 본다.
        await sleep(250);
        const again = await api.getChatFromIndex(w.c, w.p);
        const last = again?.message?.[again.message.length - 1];
        if (again?.isStreaming || (last && last.data !== messages[messages.length - 1].data)) streaming = true;
      }
      return { key: `${w.c}:${w.p}:${chat.id || ''}`, title: typeof chat.name === 'string' ? chat.name : '', messages, streaming };
    },

    async close() {
      await api.hideContainer();
    },

    /**
     * 리수 기본(LLM) 번역은 채팅이 아니라 번역 캐시에 있고, 캐시의 키는 화면용 HTML 이라 본문과 똑같지 않다.
     * 본문에서 뽑은 글귀로 찾아 번역문을 가져온다(읽기 전용).
     * 캐시 전체를 훑는 느린 작업이라 채팅을 읽을 때 함께 하지 않고, 필요한 답변 하나씩 따로 부른다.
     */
    async findTranslation(data: string) {
      if (!api.searchTranslationCache) return null;
      if (found.has(data)) return found.get(data)!;
      const search = async () => {
        for (const probe of cacheProbes(data).slice(0, 2)) {
          const hit = (await api.searchTranslationCache!(probe)).find((r) => /[\uAC00-\uD7A3]/.test(r.value));
          if (hit) return hit.value;
        }
        return null;
      };
      try {
        // 오래 걸리면 기다리지 않는다(영어만 보여준다).
        const value = await Promise.race([search(), sleep(12000).then(() => null)]);
        if (value) found.set(data, value);
        return value;
      } catch {
        return null;
      }
    },

    adapters: {
      device: new RisuKVAdapter(() => (localKv ??= api.getLocalPluginStorage())),
      save: new RisuKVAdapter(async () => api.pluginStorage),
    },

    provider: createRisuProvider(api),

    async theme() {
      try {
        const cs = await api.getColorScheme?.();
        const t = cs?.scheme?.type;
        return t === 'dark' || t === 'light' ? t : null;
      } catch {
        return null;
      }
    },

    // 리수가 mainDom 권한을 물어본 뒤 SafeDocument 를 준다(거절하면 null). 호출하는 쪽은 사용자가 켰을 때만 부른다.
    rootDoc: typeof api.getRootDocument === 'function' ? async () => ((await api.getRootDocument!()) as any) || null : undefined,

    async describe() {
      try {
        const info = await api.getRuntimeInfo?.();
        const platform = info?.platform || 'unknown';
        const saveMethod = info?.saveMethod || 'unknown';
        const syncNote =
          saveMethod === 'account'
            ? '리수 계정 동기화를 쓰고 있어요. 세이브 저장을 고르면 다른 기기로도 옮겨져요.'
            : '세이브 저장을 고르면 리수 세이브 파일(백업·동기화 포함)에 함께 들어가요.';
        return { platform, saveMethod, syncNote };
      } catch {
        return { platform: 'unknown', saveMethod: 'unknown', syncNote: '' };
      }
    },
  };
}

/**
 * 리수에 설정한 보조 모델(otherAx) 또는 메인 모델(model)을 재사용한다. 어떤 모델인지는 리수가 정하며
 * 플러그인은 그 이름을 읽을 수 없다(getDatabase 허용 키에 aiModel·subModel 이 없음).
 * runLLMModel 은 넘겨준 messages 만 요청 본문으로 쓴다(캐릭터 카드·로어북·다른 메시지는 붙지 않음:
 * requestChatDataMain 에 formated 만 전달). 중단 신호는 받지 않으므로 '취소'는 응답을 버리는 방식이다.
 */
export function createRisuProvider(api: RisuApi): AnalysisProvider {
  return {
    id: 'risu',
    async send(messages: ChatMessage[], opt?: { main?: boolean }): Promise<string> {
      // 'otherAx' → 리수의 보조 모델, 'model' → 메인 모델. 스트리밍은 쓰지 않는다.
      // allowPlugins: 사용자가 고른 모델이 다른 플러그인이 제공하는 모델(pluginmodel:::)이어도 쓸 수 있게 한다.
      // 리수는 플러그인끼리 서로를 무한히 부르는 것을 막으려고 이를 기본으로 꺼 두지만,
      // 잉글리수는 모델 제공자가 아니고 사용자가 누를 때만 한 번 부르므로 되부름이 생기지 않는다.
      const res = await api.runLLMModel({ messages, mode: opt?.main ? 'model' : 'otherAx', allowPlugins: true });
      if (res && res.type === 'success' && typeof res.result === 'string') return res.result;
      if (res && res.type === 'fail') {
        const why = typeof res.result === 'string' ? res.result.slice(0, 200) : '요청 실패';
        throw new Error(/blocked by the caller/i.test(why) ? '리수가 플러그인 제공 모델 호출을 막았어요' : why);
      }
      throw new Error('지원하지 않는 응답 형식이에요(스트리밍 등).');
    },
  };
}
