/**
 * 개발·시험용: 리수 본화면의 SafeDocument 를 흉내 낸다.
 * - 메서드는 모두 비동기다.
 * - 리수와 똑같이, 요소에 건 포인터 이벤트는 문서 전체에 걸리고 좌표만 넘어간다.
 * - 태그는 허용 목록만 만든다. 속성은 x- 로 시작하는 것만 쓸 수 있다.
 * 가짜 채팅 화면(입력창·전송 버튼)도 여기서 만든다. 대사는 가상 예문이다.
 */
import type { FloatDoc, FloatEl } from '../float/floating';

const ALLOWED = ['div', 'span', 'style', 'button', 'img'];
export const mockStats = { calls: 0, listeners: 0 };

class El implements FloatEl {
  constructor(protected el: Element) {}
  private ids = new Map<string, [string, EventListener]>();
  private tick<T>(v: T): Promise<T> {
    mockStats.calls++;
    return new Promise((r) => setTimeout(() => r(v), 1));
  }
  appendChild(c: FloatEl) {
    this.el.appendChild((c as El).el);
    return this.tick(undefined);
  }
  remove() {
    this.el.remove();
    return this.tick(undefined);
  }
  setStyleAttribute(v: string) {
    this.el.setAttribute('style', v);
    return this.tick(undefined);
  }
  setStyle(p: string, v: string) {
    ((this.el as HTMLElement).style as any)[p] = v;
    return this.tick(undefined);
  }
  setTextContent(t: string) {
    this.el.textContent = t;
    return this.tick(undefined);
  }
  setClassName(n: string) {
    this.el.className = n;
    return this.tick(undefined);
  }
  setAttribute(n: string, v: string) {
    if (!n.startsWith('x-')) throw new Error("Can only set attributes starting with 'x-'");
    this.el.setAttribute(n, v);
    return this.tick(undefined);
  }
  querySelector(sel: string) {
    const f = this.el.querySelector(sel);
    return this.tick(f ? new El(f) : null);
  }
  getBoundingClientRect() {
    const r = this.el.getBoundingClientRect();
    return this.tick({ left: r.left, top: r.top, width: r.width, height: r.height, right: r.right, bottom: r.bottom });
  }
  clientWidth() {
    return this.tick(this.el.clientWidth);
  }
  clientHeight() {
    return this.tick(this.el.clientHeight);
  }
  addEventListener(type: string, listener: (e: { clientX?: number; clientY?: number }) => void) {
    if (!/^(click|pointer(down|move|up|cancel))$/.test(type)) throw new Error('not allowed: ' + type);
    const id = 'l' + Math.random().toString(36).slice(2);
    // 리수처럼 문서 전체에 걸고, 좌표만 넘긴다(대상 요소는 넘기지 않는다).
    const fn: EventListener = (e) => listener({ clientX: (e as PointerEvent).clientX, clientY: (e as PointerEvent).clientY });
    document.addEventListener(type, fn);
    this.ids.set(id, [type, fn]);
    mockStats.listeners++;
    return this.tick(id);
  }
  removeEventListener(type: string, id: string) {
    const hit = this.ids.get(id);
    if (hit) {
      document.removeEventListener(hit[0], hit[1]);
      this.ids.delete(id);
      mockStats.listeners--;
    }
    return this.tick(undefined);
  }
}

class Doc extends El implements FloatDoc {
  constructor() {
    super(document.documentElement);
  }
  createElement(tag: string) {
    return Promise.resolve(new El(document.createElement(ALLOWED.includes(tag) ? tag : 'div')));
  }
}

export const mockDoc = (): FloatDoc => new Doc();

/** 가짜 리수 채팅 화면: 본문(가상 예문), 입력창, 전송 버튼. 플러그인 화면(#app) 뒤에 깔린다. */
export function mockChatPage(): void {
  if (document.getElementById('fake-risu')) return;
  const page = document.createElement('div');
  page.id = 'fake-risu';
  page.setAttribute('style', 'position:fixed;inset:0;background:#2e2938;color:#ddd;font:16px system-ui;display:flex;flex-direction:column');
  page.innerHTML =
    '<div id="fake-log" style="flex:1;overflow:auto;padding:16px"><p>“Then it hit me. I had left my keys at home.”</p><p>SECRET-CHAT-LINE-ZEBRA</p></div>' +
    '<div id="fake-bar" style="display:flex;padding:8px;gap:0"><textarea class="text-input-area" style="flex:1;height:44px;font-size:16px" placeholder="메시지 입력"></textarea><button class="button-icon-send" style="width:48px">➤</button></div>';
  document.body.prepend(page);
}
