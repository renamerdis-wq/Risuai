import type { AnalysisProvider, ChatMessage } from '../core/analysis';
import type { ChatSnapshot, RawMessage } from '../core/extract';
import type { KV, StoreAdapters } from '../core/store';
import type { RisuApi, RisuKV } from './api';

/** 화면과 학습 로직이 바깥 세계를 보는 유일한 창구. 가상 채팅도 같은 모양으로 구현한다. */
export interface Host {
  /** 현재 채팅을 읽는다(읽기 전용). 열려 있는 채팅이 없으면 null. */
  readChat(): Promise<ChatSnapshot | null>;
  /** 채팅이 도중에 바뀌었는지 확인하는 키 */
  chatKey(): Promise<string | null>;
  /** 플러그인 화면을 닫고 원래 대화로 돌아간다 */
  close(): Promise<void>;
  adapters: StoreAdapters;
  provider: AnalysisProvider | null;
  theme(): Promise<'dark' | 'light' | null>;
  /** 설정 화면에 보여줄 실행 환경 설명 */
  describe(): Promise<{ platform: string; saveMethod: string; syncNote: string }>;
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

    async readChat() {
      const w = await where();
      if (!w) return null;
      const chat = await api.getChatFromIndex(w.c, w.p);
      if (!chat || !Array.isArray(chat.message)) return null;
      const messages: RawMessage[] = chat.message.map(toRaw);
      let streaming = !!chat.isStreaming;
      if (!streaming && messages.length && messages[messages.length - 1].role === 'char') {
        // 생성 완료 표시가 없더라도, 잠깐 뒤 다시 읽어 본문이 자라고 있으면 생성 중으로 본다.
        await sleep(250);
        const again = await api.getChatFromIndex(w.c, w.p);
        const last = again?.message?.[again.message.length - 1];
        if (again?.isStreaming || (last && last.data !== messages[messages.length - 1].data)) streaming = true;
      }
      // 리수 LLM 번역 캐시에 같은 본문의 번역이 있으면 '기존 번역'으로 쓴다(실험적: 캐시 키가 본문 전체일 때만 맞는다).
      const translations: Record<string, string> = {};
      if (api.getTranslationCache) {
        const recent = messages.filter((m) => m.role === 'char' && m.data).slice(-6);
        for (const m of recent) {
          try {
            const t = await api.getTranslationCache(m.data);
            if (typeof t === 'string' && t.trim()) translations[m.data] = t;
          } catch {
            /* 번역 캐시는 없어도 된다 */
          }
        }
      }
      return { key: `${w.c}:${w.p}:${chat.id || ''}`, title: typeof chat.name === 'string' ? chat.name : '', messages, streaming, translations };
    },

    async close() {
      await api.hideContainer();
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
      const res = await api.runLLMModel({ messages, mode: opt?.main ? 'model' : 'otherAx' });
      if (res && res.type === 'success' && typeof res.result === 'string') return res.result;
      if (res && res.type === 'fail') throw new Error(typeof res.result === 'string' ? res.result.slice(0, 200) : '요청 실패');
      throw new Error('지원하지 않는 응답 형식이에요(스트리밍 등).');
    },
  };
}
