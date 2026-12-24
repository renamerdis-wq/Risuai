/**
 * 잉글리수가 실제로 쓰는 RisuAI API v3 의 부분집합.
 * 공식 타입 정의(src/ts/plugins/apiV3/risuai.d.ts)와 구현(v3.svelte.ts)에서 확인한 것만 적는다.
 * 채팅 쓰기 API(setChatToIndex, sendChat, setCharacter 등)는 일부러 선언하지 않는다.
 */
export interface RisuKV {
  getItem(key: string): Promise<any>;
  setItem(key: string, value: any): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface RisuApi {
  apiVersion?: string;
  showContainer(mode: 'fullscreen'): Promise<void>;
  hideContainer(): Promise<void>;
  registerButton(
    arg: { name: string; icon: string; iconType: 'html' | 'img' | 'none'; location?: 'action' | 'chat' | 'hamburger'; id?: string },
    callback: () => void,
  ): Promise<{ id: string }>;
  registerSetting(name: string, callback: () => void, icon?: string, iconType?: 'html' | 'img' | 'none', id?: string): Promise<{ id: string }>;
  getCurrentCharacterIndex(): Promise<number>;
  getCurrentChatIndex(): Promise<number>;
  getChatFromIndex(characterIndex: number, chatIndex: number): Promise<any | null>;
  /** 캐릭터 정보 전체를 돌려준다. 출처 이름을 '읽어서 적기'로 둔 사람이 문장을 담을 때만, 이름 한 줄을 꺼내려고 부른다 */
  getCharacterFromIndex?(index: number): Promise<any | null>;
  /** 세이브 파일에 묶여 기기 사이에 동기화된다. 모든 플러그인이 키 공간을 함께 쓴다. */
  pluginStorage: RisuKV;
  /** 기기 로컬 저장소 */
  getLocalPluginStorage(): Promise<RisuKV>;
  runLLMModel(options: { messages: { role: string; content: string }[]; staticModel?: string; mode: string; allowPlugins?: boolean }): Promise<any>;
  getTranslationCache?(key: string): Promise<string | null>;
  /** 번역 캐시에서 키(화면용 HTML)에 주어진 글귀가 들어 있는 항목을 찾는다 */
  searchTranslationCache?(partialKey: string): Promise<{ key: string; value: string }[]>;
  getColorScheme?(): Promise<{ name: string; scheme: { type?: string; bgcolor?: string } }>;
  getRuntimeInfo?(): Promise<{ apiVersion: string; platform: string; saveMethod: string }>;
  onUnload?(fn: () => void): Promise<void>;
  /** 본화면의 제한된 DOM(SafeDocument). 사용자에게 mainDom 권한을 묻고, 거절하면 null. 플로팅 잉수만 쓴다. */
  getRootDocument?(): Promise<unknown | null>;
}

declare global {
  // eslint-disable-next-line no-var
  var Risuai: RisuApi | undefined;
  // eslint-disable-next-line no-var
  var risuai: RisuApi | undefined;
}
