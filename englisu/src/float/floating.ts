/**
 * 플로팅 잉수 B안: 리수 본화면에 잉수 요소 하나를 직접 만들어 띄운다.
 *
 * 지키는 것
 * - 사용자가 설정에서 켜고 리수의 권한(mainDom)을 승인했을 때만 동작한다. 본체는 이 권한 없이도 다 쓸 수 있다.
 * - 채팅 본문, 입력값, 페이지 HTML 을 읽지 않는다. 쓰는 것은 '요소가 있는지'와 입력창의 위치·크기뿐이다.
 * - 전체 화면 덮개를 깔지 않는다. 요소는 잉수(와 그 말풍선·메뉴) 하나다.
 * - 위치나 상태를 판정할 수 없으면 보여주지 않는다. 판정 실패는 디버그 코드로만 남긴다.
 * - 끄거나 다시 시작할 때 타이머와 이벤트를 모두 정리한다. AI 요청과 소리는 없다.
 *
 * 리수의 제약(2026.6.214, 커밋 9d8791e 에서 확인)
 * - 포인터 이벤트는 요소가 아니라 문서 전체에 걸리고, 좌표만 넘어온다 → 눌린 곳이 잉수인지는 좌표로 직접 판정한다.
 *   잉수 밖의 좌표는 바로 버린다. 이동(pointermove) 감시는 드래그하는 동안에만 건다.
 * - 본화면 요소를 다룰 때마다 메시지를 주고받는다 → 그림은 CSS 애니메이션으로 돌리고, 상태 확인은 느린 주기로 한다.
 */
import type { FloatMood, FloatScript } from './lines';

/** 리수 SafeElement 가운데 쓰는 부분. 모두 비동기다. */
export interface FloatEl {
  appendChild(child: FloatEl): Promise<void>;
  remove(): Promise<void>;
  setStyleAttribute(value: string): Promise<void>;
  setStyle(prop: string, value: string): Promise<void>;
  setTextContent(text: string): Promise<void>;
  setClassName(name: string): Promise<void>;
  setAttribute(name: string, value: string): Promise<void>;
  querySelector(selector: string): Promise<FloatEl | null>;
  getBoundingClientRect(): Promise<{ left: number; top: number; width: number; height: number; right: number; bottom: number }>;
  clientWidth(): Promise<number>;
  clientHeight(): Promise<number>;
  addEventListener(type: string, listener: (e: { clientX?: number; clientY?: number }) => void): Promise<string>;
  removeEventListener(type: string, id: string): Promise<void>;
}
export interface FloatDoc extends FloatEl {
  createElement(tag: string): Promise<FloatEl>;
}

export interface FloatPrefs {
  /** 쓸 수 있는 영역 안에서의 위치 비율(0~1) */
  rx: number;
  ry: number;
  collapsed: boolean;
  /** 오늘 그만 보기를 누른 날 */
  hideDay?: string;
  /** 자동 말풍선을 보여준 날 */
  autoDay?: string;
}

export interface FloatDeps {
  doc: FloatDoc;
  /** 스프라이트 시트(상태 → data URI 와 프레임 수) */
  sprite(mood: FloatMood): { uri: string; frames: number; fps: number } | undefined;
  script(): FloatScript;
  today(): string;
  /** 잉글리수 화면이 열려 있는지 */
  appOpen(): boolean;
  /** 말풍선을 눌렀을 때: 오늘의 학습을 연다 */
  open(): void;
  /** 메뉴의 '끄기' */
  turnOff(): void;
  /** 잉수를 눌렀다(드래그 제외). 같은 화면에서 누른 횟수를 돌려받아 비밀 업적 판정에 쓴다 */
  poked?(count: number): void;
  prefs: FloatPrefs;
  savePrefs(p: FloatPrefs): void;
  /** 시험에서 시간 간격을 줄인다 */
  timing?: Partial<typeof TIMING>;
}

/** menuHold: 메뉴 항목을 누른 뒤 메뉴를 그대로 두는 시간. 누르는 순간 메뉴를 치우면 뒤따르는 클릭이 그 아래의 리수 버튼에 닿는다 */
export const TIMING = { poll: 1200, autoAfter: 30000, autoFor: 5000, longPress: 550, bubbleFor: 6000, menuHold: 380 };
export const SIZE = 64;
const MARGIN = 8;
const BUBBLE = { w: 190, h: 58 };
const MENU = { w: 144, h: 176 };
const DRAG = 8;
/** 리수 화면에서 확인한 표지. 하나라도 판정이 안 되면 숨긴다. */
export const SEL = {
  input: 'textarea.text-input-area',
  send: '.button-icon-send',
  focused: 'textarea:focus, input:focus, [contenteditable="true"]:focus',
  modal: 'div.absolute.w-full.h-full.z-50',
  /** 리수의 ≡ 메뉴(플러그인 버튼·스크린샷 등이 든 목록). 열려 있는 동안에는 잉수를 숨긴다 */
  hostMenu: 'div.right-2.bottom-16.bg-darkbg',
};
const MARK = 'x-englisu-float';
/** 접었을 때 남는 동그라미의 크기(누르는 자리) */
const TAB = 44;

export type FloatCode = 'OK' | 'APP_OPEN' | 'HIDDEN_TODAY' | 'NO_INPUT' | 'TYPING' | 'GENERATING' | 'MODAL' | 'NO_ROOM' | 'CHECK_FAILED' | 'STOPPED';

interface Press {
  x: number;
  y: number;
  ox: number;
  oy: number;
  moved: boolean;
  long: boolean;
  /** 접힌 책갈피를 누른 것: 위아래로만 옮기고, 움직이지 않고 떼면 편다 */
  tab?: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

export class Floating {
  /** 마지막 판정 결과(설정 화면의 진단용). 화면 내용은 담지 않는다. */
  code: FloatCode = 'STOPPED';
  /** 잉글리수 화면이 닫혀 있을 때의 마지막 판정(설정 화면에서 '왜 안 보였는지'를 알려 주는 데 쓴다) */
  lastOutside: FloatCode = 'STOPPED';
  private els: { root?: FloatEl; sprite?: FloatEl; bubble?: FloatEl; menu?: FloatEl; tab?: FloatEl; style?: FloatEl } = {};
  private listeners: [string, string][] = [];
  private dragListeners: [string, string][] = [];
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private poller?: ReturnType<typeof setInterval>;
  private T: typeof TIMING;
  private visible = false;
  private area = { w: 0, h: 0 };
  private pos = { x: 0, y: 0 };
  private mood?: FloatMood;
  private spriteUri?: string;
  private line = 0;
  private bubbleOn = false;
  private menuOn = false;
  private press?: Press;
  /** 메뉴 항목을 누른 뒤 잠깐: 뒤따르는 클릭을 메뉴가 받는 동안 */
  private holding = false;
  /** 화면 아래쪽에 입력창이 차지하는 높이(맨 아래에 붙어 있을 때 잰 마지막 값) */
  private reserve = 0;
  private shownSince = 0;
  private pokes = 0;
  private stopped = false;
  private busy = false;
  private lastMove = 0;

  constructor(private d: FloatDeps) {
    this.T = { ...TIMING, ...(d.timing || {}) };
  }

  /** 요소와 이벤트의 수(시험용): 끈 뒤에는 모두 0 이어야 한다 */
  get counts() {
    return { listeners: this.listeners.length + this.dragListeners.length, timers: this.timers.size + (this.poller ? 1 : 0), elements: Object.values(this.els).filter(Boolean).length };
  }

  async start(): Promise<void> {
    const { doc } = this.d;
    this.stopped = false;
    // 지난 실행이 남긴 요소가 있으면 먼저 치운다(다시 불러와도 겹치지 않게).
    for (let i = 0; i < 4; i++) {
      const old = await doc.querySelector(`[${MARK}]`);
      if (!old) break;
      await old.remove();
    }
    const style = (this.els.style = await doc.createElement('style'));
    await style.setAttribute(MARK, 'style');
    await style.setTextContent(CSS);
    const root = (this.els.root = await doc.createElement('div'));
    await root.setAttribute(MARK, 'root');
    await root.setClassName('englisu-float');
    await root.setStyleAttribute('display:none');
    const sprite = (this.els.sprite = await doc.createElement('div'));
    await sprite.setClassName('englisu-sp');
    const bubble = (this.els.bubble = await doc.createElement('div'));
    await bubble.setClassName('englisu-bubble');
    const menu = (this.els.menu = await doc.createElement('div'));
    await menu.setClassName('englisu-menu');
    // 잉글리수 열기는 맨 아래에 둔다(기존 세 항목의 자리는 그대로).
    for (const label of ['접기', '오늘 그만 보기', '끄기', '잉글리수 열기']) {
      const b = await doc.createElement('div');
      await b.setClassName('englisu-mi');
      await b.setTextContent(label);
      await menu.appendChild(b);
    }
    const tab = (this.els.tab = await doc.createElement('div'));
    await tab.setClassName('englisu-tab');
    await tab.setTextContent('🐿');
    for (const el of [sprite, bubble, menu, tab]) await root.appendChild(el);
    const body = await doc.querySelector('body');
    if (!body) throw new Error('NO_BODY');
    await body.appendChild(style);
    await body.appendChild(root);
    if (this.stopped) return void this.stop();
    // 누름만 늘 듣는다. 잉수 밖을 누른 좌표는 바로 버린다.
    this.listeners.push(['pointerdown', await doc.addEventListener('pointerdown', (e) => void this.onDown(e))]);
    this.poller = setInterval(() => void this.tick(), this.T.poll);
    await this.tick();
  }

  /** 요소·이벤트·타이머를 모두 치운다. 여러 번 불러도 된다. */
  async stop(): Promise<void> {
    this.stopped = true;
    this.code = 'STOPPED';
    if (this.poller) clearInterval(this.poller);
    this.poller = undefined;
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
    if (this.press?.timer) clearTimeout(this.press.timer);
    this.press = undefined;
    const { doc } = this.d;
    for (const [type, id] of [...this.listeners, ...this.dragListeners]) await doc.removeEventListener(type, id).catch(() => undefined);
    this.listeners = [];
    this.dragListeners = [];
    for (const el of [this.els.root, this.els.style]) await el?.remove().catch(() => undefined);
    this.els = {};
    this.visible = false;
  }

  private later(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (!this.stopped) fn();
    }, ms);
    this.timers.add(t);
    return t;
  }

  /** 지금 보여도 되는지 판정하고 자리를 잡는다. 판정할 수 없으면 숨긴다. */
  private async tick(): Promise<void> {
    if (this.stopped || this.busy || this.press) return;
    this.busy = true;
    try {
      const code = await this.check();
      this.code = code;
      if (code !== 'APP_OPEN') this.lastOutside = code;
      if (code !== 'OK') return void (await this.hide());
      await this.place();
      await this.dress();
      await this.show();
      this.maybeAuto();
    } catch {
      this.code = 'CHECK_FAILED';
      this.lastOutside = 'CHECK_FAILED';
      await this.hide().catch(() => undefined);
    } finally {
      this.busy = false;
    }
  }

  private async check(): Promise<FloatCode> {
    const { doc, prefs } = this.d;
    if (this.d.appOpen()) return 'APP_OPEN';
    if (prefs.hideDay === this.d.today()) return 'HIDDEN_TODAY';
    // 채팅 화면인지: 입력창이 있어야 한다(설정·다른 화면에는 없다). 값은 읽지 않고 위치만 쓴다.
    const input = await doc.querySelector(SEL.input);
    if (!input) return 'NO_INPUT';
    if (await doc.querySelector(SEL.modal)) return 'MODAL';
    if (await doc.querySelector(SEL.hostMenu)) return 'MODAL';
    if (await doc.querySelector(SEL.focused)) return 'TYPING';
    // 생성 중에는 전송 버튼이 취소 버튼으로 바뀐다.
    if (!(await doc.querySelector(SEL.send))) return 'GENERATING';
    const r = await input.getBoundingClientRect();
    const w = await doc.clientWidth();
    const h = await doc.clientHeight();
    if (!(r.width > 0 && r.height > 0 && w > 0 && h > 0)) return 'CHECK_FAILED';
    // 쓸 수 있는 영역: 화면 위쪽부터 입력창 위까지.
    // 입력창이 본문과 함께 스크롤되는 테마에서는 입력창의 위치가 계속 바뀐다. 그때마다 영역을 다시 잡으면
    // 스크롤할 때 잉수(와 접힌 책갈피)가 따라 움직인다. 그래서 입력창이 화면 맨 아래에 붙어 있을 때의 높이만 기억해 두고,
    // 입력창이 다른 곳에 있거나 화면 밖에 있을 때는 기억한 값을 그대로 쓴다.
    if (r.bottom >= h - 48 && r.top < h && r.top > h / 2) this.reserve = h - r.top;
    const bottom = h - this.reserve - MARGIN;
    if (bottom - MARGIN < SIZE || w - MARGIN * 2 < SIZE) return 'NO_ROOM';
    this.area = { w, h: bottom };
    return 'OK';
  }

  /** 저장한 비율로 자리를 잡는다. 화면이 돌거나 키보드로 영역이 바뀌어도 경계 안에 머문다. */
  private async place(): Promise<void> {
    const { prefs } = this.d;
    const maxX = this.area.w - SIZE - MARGIN;
    const maxY = this.area.h - SIZE;
    // 접었을 때는 화면 오른쪽 끝에 붙인다(높이는 그대로). 펴면 원래 자리로 돌아온다.
    const x = prefs.collapsed ? Math.max(0, this.area.w - SIZE) : Math.round(MARGIN + clamp(prefs.rx) * Math.max(0, maxX - MARGIN));
    const y = Math.round(MARGIN + clamp(prefs.ry) * Math.max(0, maxY - MARGIN));
    if (x === this.pos.x && y === this.pos.y && this.visible) return;
    this.pos = { x, y };
    await this.els.root!.setStyle('transform', `translate3d(${x}px,${y}px,0)`);
  }

  private async dress(): Promise<void> {
    const s = this.d.script();
    const collapsed = this.d.prefs.collapsed;
    await this.els.root!.setClassName('englisu-float' + (collapsed ? ' is-collapsed' : ''));
    const sp = this.d.sprite(s.mood) || this.d.sprite('idle');
    if (!sp) return;
    // 같은 기분이어도 그림이 달라질 수 있다(잠잘 때 곁에 둔 소장품을 바꾼 경우). 그림이 같으면 다시 칠하지 않는다.
    if (s.mood === this.mood && sp.uri === this.spriteUri) return;
    this.spriteUri = sp.uri;
    this.mood = s.mood;
    this.line = 0;
    // 그림은 CSS 애니메이션이 넘긴다(본화면을 프레임마다 건드리지 않는다).
    await this.els.sprite!.setStyleAttribute(`background-image:url(${sp.uri});background-size:${sp.frames * SIZE}px ${SIZE}px;--englisu-end:${-sp.frames * SIZE}px;animation-duration:${(sp.frames / sp.fps).toFixed(2)}s;animation-timing-function:steps(${sp.frames})`);
  }

  private async show(): Promise<void> {
    if (this.visible) return;
    this.visible = true;
    this.shownSince = Date.now();
    await this.els.root!.setStyle('display', 'block');
  }

  private async hide(): Promise<void> {
    if (!this.visible && !this.bubbleOn && !this.menuOn) return;
    this.visible = false;
    this.shownSince = 0;
    await this.setBubble(false);
    await this.setMenu(false);
    await this.els.root?.setStyle('display', 'none');
  }

  /** 자동 말풍선: 미완료인 날, 안전하게 보인 지 30초 뒤, 하루 한 번, 5초. 접었거나 숨겼거나 심야·완료면 내지 않는다. */
  private maybeAuto(): void {
    const { prefs } = this.d;
    const s = this.d.script();
    if (!s.auto || prefs.collapsed || prefs.autoDay === this.d.today() || this.bubbleOn || this.menuOn) return;
    if (!this.shownSince || Date.now() - this.shownSince < this.T.autoAfter) return;
    prefs.autoDay = this.d.today();
    this.d.savePrefs(prefs);
    void this.say(s.lines[0], this.T.autoFor);
  }

  private async say(text: string, ms: number): Promise<void> {
    await this.els.bubble!.setTextContent(text);
    await this.setBubble(true);
    this.later(() => void this.setBubble(false), ms);
  }
  private async setBubble(on: boolean): Promise<void> {
    if (this.bubbleOn === on) return;
    this.bubbleOn = on;
    if (on) await this.layoutPopups();
    await this.els.bubble?.setStyle('display', on ? 'flex' : 'none'); // flex: 글자를 가로세로 가운데에
  }
  private async setMenu(on: boolean): Promise<void> {
    if (this.menuOn === on) return;
    this.menuOn = on;
    if (on) await this.layoutPopups();
    await this.els.menu?.setStyle('display', on ? 'block' : 'none');
  }

  /* ---------- 누름·드래그: 좌표로 직접 판정한다 ---------- */

  private inside(e: { clientX?: number; clientY?: number }, box: { x: number; y: number; w: number; h: number }): boolean {
    const x = e.clientX ?? -1;
    const y = e.clientY ?? -1;
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  }
  /** 말풍선과 메뉴의 자리(화면 좌표). 잉수 위에 두되 화면 밖으로 나가지 않게 하고, 위에 자리가 없으면 아래에 둔다. */
  private popup(w: number, h: number): { x: number; y: number; w: number; h: number } {
    const { x, y } = this.pos;
    const px = Math.round(Math.min(Math.max(MARGIN, x + SIZE / 2 - w / 2), Math.max(MARGIN, this.area.w - w - MARGIN)));
    const py = y - h - 6 >= MARGIN ? y - h - 6 : y + SIZE + 6;
    return { x: px, y: py, w, h };
  }
  private get boxes() {
    const { x, y } = this.pos;
    return {
      sprite: { x, y, w: SIZE, h: SIZE },
      tab: { x: x + SIZE - TAB, y: y + 10, w: TAB, h: TAB },
      bubble: this.popup(BUBBLE.w, BUBBLE.h),
      menu: this.popup(MENU.w, MENU.h),
    };
  }
  /** 계산한 자리를 요소에 반영한다(잉수 기준 상대 위치). */
  private async layoutPopups(): Promise<void> {
    const b = this.boxes;
    for (const [el, box] of [[this.els.bubble, b.bubble], [this.els.menu, b.menu]] as const) {
      await el?.setStyle('left', `${box.x - this.pos.x}px`);
      await el?.setStyle('top', `${box.y - this.pos.y}px`);
    }
  }

  private async onDown(e: { clientX?: number; clientY?: number }): Promise<void> {
    if (this.stopped || !this.visible || this.press || this.holding) return;
    const b = this.boxes;
    const { prefs } = this.d;
    if (prefs.collapsed) {
      // 접었을 때는 책갈피만 남는다. 끌면 위아래로 옮기고, 그냥 누르면 다시 편다(뗄 때 판정).
      if (!this.inside(e, b.tab)) return;
      const press: Press = { x: e.clientX!, y: e.clientY!, ox: this.pos.x, oy: this.pos.y, moved: false, long: false, tab: true };
      this.press = press;
      await this.listenDrag(press);
      return;
    }
    if (this.menuOn && this.inside(e, b.menu)) {
      const i = Math.floor(((e.clientY ?? 0) - b.menu.y) / 44);
      // 누르는 순간 메뉴를 치우면, 손가락을 뗄 때 생기는 클릭이 메뉴 아래에 있던 리수의 버튼으로 간다.
      // 잠깐 그대로 두어 그 클릭을 메뉴가 받게 한 뒤에 치운다. 그동안의 다른 누름은 받지 않는다.
      this.holding = true;
      await new Promise((r) => setTimeout(r, this.T.menuHold));
      this.holding = false;
      if (this.stopped) return;
      await this.setMenu(false);
      if (i === 0) {
        prefs.collapsed = true;
        this.d.savePrefs(prefs);
        await this.setBubble(false);
        await this.dress();
        await this.place();
      } else if (i === 1) {
        prefs.hideDay = this.d.today(); // 현지 자정까지
        this.d.savePrefs(prefs);
        await this.tick();
      } else if (i === 2) this.d.turnOff();
      else if (i === 3) this.d.open();
      return;
    }
    if (this.bubbleOn && this.inside(e, b.bubble)) {
      // 말풍선을 누르면 오늘의 학습으로
      await this.setBubble(false);
      this.d.open();
      return;
    }
    if (!this.inside(e, b.sprite)) {
      // 잉수 밖을 눌렀다: 열려 있던 것만 닫고, 좌표는 쓰지 않는다.
      if (this.menuOn) await this.setMenu(false);
      return;
    }
    const press: Press = { x: e.clientX!, y: e.clientY!, ox: this.pos.x, oy: this.pos.y, moved: false, long: false };
    this.press = press;
    press.timer = setTimeout(() => {
      // 길게 누르기: 메뉴
      if (this.press !== press || press.moved) return;
      press.long = true;
      void this.setBubble(false).then(() => this.setMenu(true));
    }, this.T.longPress);
    await this.listenDrag(press);
  }

  /** 이동과 뗌은 누르고 있는 동안에만 듣는다. */
  private async listenDrag(press: Press): Promise<void> {
    const { doc } = this.d;
    this.dragListeners.push(['pointermove', await doc.addEventListener('pointermove', (ev) => void this.onMove(ev))]);
    this.dragListeners.push(['pointerup', await doc.addEventListener('pointerup', () => void this.onUp(false))]);
    this.dragListeners.push(['pointercancel', await doc.addEventListener('pointercancel', () => void this.onUp(true))]);
    if (this.press !== press) await this.dropDrag(); // 그 사이 이미 뗐다
  }

  private async onMove(e: { clientX?: number; clientY?: number }): Promise<void> {
    const p = this.press;
    if (!p || e.clientX === undefined || e.clientY === undefined) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    // 손가락이 8px 이상 움직이면 드래그로 본다(뗄 때 탭으로 치지 않는다).
    if (!p.moved && Math.hypot(dx, dy) < DRAG) return;
    p.moved = true;
    if (p.timer) clearTimeout(p.timer);
    // 접힌 책갈피는 오른쪽 끝에 붙은 채 위아래로만 움직인다.
    const x = p.tab ? p.ox : Math.round(Math.min(Math.max(MARGIN, p.ox + dx), this.area.w - SIZE - MARGIN));
    const y = Math.round(Math.min(Math.max(MARGIN, p.oy + dy), this.area.h - SIZE));
    this.pos = { x, y };
    const now = Date.now();
    if (now - this.lastMove < 32) return; // 본화면에 보내는 횟수를 줄인다
    this.lastMove = now;
    await this.els.root?.setStyle('transform', `translate3d(${x}px,${y}px,0)`);
  }

  private async dropDrag(): Promise<void> {
    const list = this.dragListeners;
    this.dragListeners = [];
    for (const [type, id] of list) await this.d.doc.removeEventListener(type, id).catch(() => undefined);
  }

  private async onUp(cancelled: boolean): Promise<void> {
    const p = this.press;
    if (!p) return;
    this.press = undefined;
    if (p.timer) clearTimeout(p.timer);
    await this.dropDrag();
    if (this.stopped) return;
    if (p.moved) {
      // 위치는 쓸 수 있는 영역에 대한 비율로 기억한다.
      const { prefs } = this.d;
      const spanX = Math.max(1, this.area.w - SIZE - MARGIN * 2);
      const spanY = Math.max(1, this.area.h - SIZE - MARGIN);
      if (!p.tab) prefs.rx = clamp((this.pos.x - MARGIN) / spanX);
      prefs.ry = clamp((this.pos.y - MARGIN) / spanY);
      this.d.savePrefs(prefs);
      await this.els.root?.setStyle('transform', `translate3d(${this.pos.x}px,${this.pos.y}px,0)`);
      await this.dress();
      return;
    }
    if (cancelled || p.long) return;
    if (p.tab) {
      // 뒤따르는 클릭을 책갈피가 받게 잠깐 둔 뒤에 편다(아래의 리수 버튼으로 새지 않게).
      this.holding = true;
      await new Promise((r) => setTimeout(r, this.T.menuHold));
      this.holding = false;
      if (this.stopped) return;
      const { prefs } = this.d;
      prefs.collapsed = false;
      this.d.savePrefs(prefs);
      await this.dress();
      await this.place();
      return;
    }
    // 탭: 한 줄 대사(누를 때마다 다음 대사)
    const s = this.d.script();
    this.d.poked?.(++this.pokes);
    await this.say(s.lines[this.line++ % s.lines.length], this.T.bubbleFor);
  }
}

const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1);

/** 본화면에 넣는 스타일. 리수의 모달(z-50)보다 아래에 둔다. 모션 최소화에서는 그림을 멈춘다. */
const CSS = `
.englisu-float{position:fixed;left:0;top:0;width:${SIZE}px;height:${SIZE}px;z-index:40;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font:600 13px/1.35 system-ui,-apple-system,'Noto Sans KR',sans-serif;color:#33264a}
.englisu-sp{width:${SIZE}px;height:${SIZE}px;background-repeat:no-repeat;background-position:0 0;animation-name:englisu-walk;animation-iteration-count:infinite;filter:drop-shadow(0 2px 3px rgba(0,0,0,.28));cursor:grab}
@keyframes englisu-walk{to{background-position:var(--englisu-end,0) 0}}
@media (prefers-reduced-motion:reduce){.englisu-sp{animation:none}}
.englisu-bubble,.englisu-menu{display:none;position:absolute;background:#fffaf3;border-radius:14px;box-shadow:0 4px 14px rgba(0,0,0,.22)}
/* 말풍선을 누르면 잉글리수가 열린다는 것을 알려 주는 작은 표시 */
.englisu-bubble{position:absolute}
.englisu-bubble::after{content:'열기 ›';position:absolute;right:8px;bottom:-9px;padding:2px 8px;border-radius:999px;background:#6945DA;color:#fff;font-size:11px;font-weight:800;line-height:1.5;box-shadow:0 1px 3px rgba(0,0,0,.25)}
.englisu-bubble{width:${BUBBLE.w}px;height:${BUBBLE.h}px;padding:9px 12px;box-sizing:border-box;cursor:pointer;display:none;overflow:visible;align-items:center;justify-content:center;text-align:center}
.englisu-menu{width:${MENU.w}px;overflow:hidden}
.englisu-mi{height:44px;line-height:44px;padding:0 14px;cursor:pointer}
.englisu-mi+.englisu-mi{border-top:1px solid #eee6ef}
.englisu-tab{display:none;position:absolute;right:0;top:10px;width:30px;height:44px;line-height:44px;text-align:center;background:rgba(255,250,243,.72);border-radius:12px 0 0 12px;box-shadow:0 1px 6px rgba(0,0,0,.18);font-size:15px;cursor:grab;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
.is-collapsed{pointer-events:none}
.is-collapsed .englisu-tab{pointer-events:auto}
.is-collapsed .englisu-sp,.is-collapsed .englisu-bubble,.is-collapsed .englisu-menu{display:none !important}
.is-collapsed .englisu-tab{display:block}
`;
