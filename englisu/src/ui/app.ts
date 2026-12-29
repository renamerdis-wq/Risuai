import type { AiJob } from '../core/aiJob';
import { PANTRY_ART } from './mascotAssets';
import { SingleFlight } from '../core/analysis';
import { seededRng, type Rng } from '../core/dates';
import { Bank } from '../core/level';
import { Store, type Part } from '../core/store';
import type { BankItem } from '../core/types';
import type { Host } from '../risu/host';
import { btn, clear, h, icon, ICON, LOGO, type Child } from './dom';
import { migrateBook, noteShopVisit } from '../core/book';
import { SHOP } from './mascotAssets';
import { acornIcon, mascot, shopIcon } from './mascot';
import { CSS, CSS2 } from "./styles";

export type Tab = 'today' | 'library' | 'vocab' | 'settings';
export interface Route {
  name: string;
  params?: Record<string, any>;
}
export type Screen = (app: App, params: Record<string, any>) => HTMLElement | Promise<HTMLElement>;

export interface ScreenDef {
  render: Screen;
  /** 하단 탭을 보일지 */
  tabs?: boolean;
  tab?: Tab;
  wide?: boolean;
}

const TAB_LABEL: [Tab, string, keyof typeof ICON][] = [
  ['today', '오늘', 'today'],
  ['library', '리수서재', 'library'],
  ['vocab', '단어장', 'vocab'],
  ['settings', '설정', 'settings'],
];

export class App {
  root!: HTMLElement;
  store: Store;
  bank: Bank;
  stack: Route[] = [{ name: 'today' }];
  screens: Record<string, ScreenDef> = {};
  flight = new SingleFlight();
  /** (L35) 보낸 뒤 답을 기다리는 AI 추천(메모리에만. 화면을 닫아도 플러그인이 살아 있는 동안 남는다) */
  aiJob?: AiJob<any, any>;
  /** 화면을 닫으면 버리는 임시 자료(저장하지 않은 후보 등) */
  scratch: Record<string, any> = {};
  /** 마지막으로 그린 화면 이름(같은 화면을 다시 그리는지 알기 위해) */
  private lastDrawn?: string;
  /** 외부 분석 요청 횟수(이번 실행). 담기·취소·복습에서는 0 이어야 한다. */
  analysisRequests = 0;
  rng: Rng;
  private renderSeq = 0;
  /**
   * (1.81.5) 창을 막 연 직후의 누름은 받지 않는다. 채팅 위의 작은 잉수를 눌러 열면, 손을 뗀 자리에서 생기는 클릭이
   * 방금 그려진 오늘 화면의 단추(같은 자리의 [내장 예문으로 공부하기] 등)에 떨어져 그 단추가 저절로 눌렸다.
   */
  private clickGuardUntil = 0;
  guardClicks(ms = 500): void {
    this.clickGuardUntil = Date.now() + ms;
  }
  /** 이번에 그리는 화면과, 바로 앞에 그렸던 화면의 이름(다른 화면에서 막 들어왔는지 알 때 쓴다) */
  shown = '';
  cameFrom = '';

  constructor(readonly host: Host, bankItems: BankItem[], opts: { rng?: Rng; clock?: () => Date } = {}) {
    this.store = new Store(host.adapters, opts.clock);
    this.bank = new Bank(bankItems);
    this.rng = opts.rng || seededRng(Date.now());
  }

  async mount(doc: Document = document): Promise<void> {
    doc.head.appendChild(h('meta', { name: 'viewport', content: 'width=device-width,initial-scale=1,viewport-fit=cover' }));
    doc.head.appendChild(h("style", CSS + CSS2));
    this.root = h('div#app');
    // 창 크기가 바뀌면(회전 · 분할 화면) 상단 줄을 다시 맞춘다.
    doc.defaultView?.addEventListener('resize', () => this.fitHeader());
    // 여는 순간에 따라온 클릭은 화면의 단추에 닿기 전에 버린다(캡처 단계). 그 짧은 시간이 지나면 평소대로다.
    doc.addEventListener(
      'click',
      (e) => {
        if (Date.now() >= this.clickGuardUntil) return;
        e.stopPropagation();
        e.preventDefault();
      },
      true,
    );
    doc.body.appendChild(this.root);
    // 저장된 자료를 읽는다. 덕질 수첩은 처음이면 기존 기록으로 확인되는 업적을 보상·알림 없이 옮긴다.
    await this.ensureData();
    await this.applyTheme();
    if (!this.store.data.settings.onboarded) this.stack = [{ name: 'welcome' }];
    await this.render();
  }

  /** 화면을 그리지 않고 저장된 자료만 읽는다(플로팅 잉수가 표정을 정할 때 쓴다). 한 번만 읽는다. */
  private dataReady?: Promise<void>;
  ensureData(): Promise<void> {
    return (this.dataReady ||= this.store.init().then(() => {
      if (migrateBook(this.store.data, SHOP, this.store.today()) && this.store.choice !== 'temp') void this.store.commit('core');
    }));
  }

  /** 플로팅 잉수(선택 기능). 호스트가 붙여 준다 */
  float?: import('../float/manager').FloatManager;

  async applyTheme(): Promise<void> {
    let t = this.store.data.settings.theme;
    if (t === 'auto') {
      const fromHost = await this.host.theme();
      t = fromHost || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    }
    document.documentElement.setAttribute('data-theme', t);
    this.applyPalette();
  }
  /** 화면 색을 입힌다. preview 를 주면 저장하지 않고 그 색으로만 보여 준다(취소하면 인자 없이 다시 부른다). */
  applyPalette(preview?: 'moon' | 'forest' | 'berry'): void {
    const p = preview || this.store.data.settings.palette || 'moon';
    const root = document.documentElement;
    if (p === 'forest' || p === 'berry') root.setAttribute('data-palette', p);
    else root.removeAttribute('data-palette');
    // 딸기 화면 색의 큰 버튼에 붙는 딸기 스티커(이미 들어 있는 간식 그림을 다시 쓴다)
    if (p === 'berry' && PANTRY_ART.strawberry) root.style.setProperty('--sticker', `url("${PANTRY_ART.strawberry}")`);
    else root.style.removeProperty('--sticker');
  }

  get route(): Route {
    return this.stack[this.stack.length - 1];
  }

  /** 화면을 떠나기 전에 물을 것이 있으면 둔다(저장하지 않은 입력). false 를 돌려주면 이동을 멈추고, 그 함수가 직접 안내한다 */
  guard?: (go: () => void) => boolean;
  private pass(run: () => void): boolean {
    const g = this.guard;
    if (!g) return true;
    return g(() => ((this.guard = undefined), run()));
  }

  go(name: string, params?: Record<string, any>): void {
    if (!this.pass(() => this.go(name, params))) return;
    document.querySelectorAll('.toast[data-nav]').forEach((t) => t.remove());
    this.stack.push({ name, params });
    void this.render();
  }
  replace(name: string, params?: Record<string, any>): void {
    this.stack[this.stack.length - 1] = { name, params };
    void this.render();
  }
  /** 탭 전환은 쌓인 화면을 비운다 */
  tab(name: Tab): void {
    if (!this.pass(() => this.tab(name))) return;
    document.querySelectorAll('.toast[data-nav]').forEach((t) => t.remove());
    this.stack = [{ name }];
    void this.render();
  }
  back(): void {
    if (!this.pass(() => this.back())) return;
    document.querySelectorAll('.toast[data-nav]').forEach((t) => t.remove());
    if (this.route.name === 'shop') delete this.scratch.shop; // 구매하지 않은 미리보기는 버린다
    if (this.stack.length > 1) this.stack.pop();
    else this.stack = [{ name: 'today' }];
    void this.render();
  }

  async render(): Promise<void> {
    const seq = ++this.renderSeq;
    this.cameFrom = this.shown;
    this.shown = this.route.name;
    const def = this.screens[this.route.name] || this.screens.today;
    let el: HTMLElement;
    try {
      const pending = def.render(this, this.route.params || {});
      if (pending instanceof Promise) {
        // 채팅을 읽는 등 시간이 걸리는 화면: 눌렀다는 것을 바로 보여준다.
        const slow = setTimeout(() => {
          if (seq !== this.renderSeq) return;
          clear(this.root);
          this.root.appendChild(h('div', { style: 'display:flex;flex-direction:column;height:100%' }, this.header('잉글리수', { back: this.stack.length > 1 }), h('main.center', h('div', { style: 'margin-top:18vh' }, mascot('reading', 120)), h('p.muted', '잉수가 읽는 중이에요…'))));
        }, 180);
        try {
          el = await pending;
        } finally {
          clearTimeout(slow);
        }
      } else el = pending;
    } catch (e) {
      // 화면을 그리다 문제가 생기면 조용히 멈추지 않고 알린다.
      if (seq !== this.renderSeq) return;
      el = h(
        'div',
        { style: 'display:flex;flex-direction:column;height:100%' },
        this.header('잉글리수', { back: this.stack.length > 1 }),
        h('main', h('div.empty', mascot('wrong', 110), h('p', '화면을 여는 중에 문제가 생겼어요.'), h('p.tiny.sel-user', String((e as Error)?.message || e).slice(0, 300)), h('div.stack', btn('오늘 화면으로', () => this.tab('today'), 'pri'), btn('다시 시도', () => void this.render())))),
      );
    }
    if (seq !== this.renderSeq) return; // 그 사이 다른 화면으로 넘어감
    // 아래 고정 버튼은 스크롤 영역 밖으로 꺼내 본문을 가리지 않게 한다.
    // (입력형 문제의 버튼은 키보드에 가리지 않도록 본문 안에 둔다: .inline)
    el.querySelectorAll('main > .actionbar:not(.inline)').forEach((bar) => {
      bar.classList.add('foot');
      bar.parentElement!.after(bar);
    });
    // 같은 화면을 다시 그릴 때(돌봄 버튼, 선택 바꾸기 등)는 들어오는 애니메이션을 다시 틀지 않고 스크롤도 그대로 둔다.
    // 다시 틀면 누를 때마다 화면이 한 번 사라졌다 나타나 번쩍인다.
    const same = this.lastDrawn === this.route.name;
    this.lastDrawn = this.route.name;
    // 화면이 '이번에는 맨 위부터 보여 달라'고 하면(단계가 바뀐 탐정단 등) 스크롤을 되살리지 않는다.
    const toTop = !!this.scratch.toTop;
    delete this.scratch.toTop;
    // 화면이 '이 자리로 돌아가 달라'고 하면(뜻을 고르고 목록으로 돌아올 때 등) 그 자리를 쓴다.
    const wantTop = this.scratch.scrollTo as number | undefined;
    delete this.scratch.scrollTo;
    const scroll = wantTop !== undefined ? wantTop : same && !toTop ? this.root.querySelector('main')?.scrollTop || 0 : 0;
    if (same) {
      el.classList.remove('fade');
      el.querySelectorAll('.fade').forEach((n) => n.classList.remove('fade'));
    }
    clear(this.root);
    this.root.classList.toggle('wide', !!def.wide);
    this.root.appendChild(el);
    if (scroll) {
      // 보던 자리는 바로 되돌린다(부드러운 스크롤로 맨 위에서부터 다시 내려가면 다시 그릴 때마다 화면이 흘러내린다).
      const m = this.root.querySelector<HTMLElement>('main');
      if (m) {
        m.style.scrollBehavior = 'auto';
        m.scrollTop = scroll;
        m.style.scrollBehavior = '';
      }
    }
    this.fitHeader();
    // 가로로 넘기는 탭 줄(상점 · 수첩): 고른 탭을 화면 안으로 들이고, 더 있는 쪽 가장자리에만 흐림을 준다.
    this.root.querySelectorAll<HTMLElement>('.seg.shop-tabs').forEach((row) => {
      const on = row.querySelector<HTMLElement>('.on');
      if (on) {
        const a = on.getBoundingClientRect();
        const b = row.getBoundingClientRect();
        if (a.left < b.left + 16) row.scrollLeft += a.left - b.left - 16;
        else if (a.right > b.right - 28) row.scrollLeft += a.right - (b.right - 28);
      }
      const mark = () => {
        row.classList.toggle('more-l', row.scrollLeft > 4);
        row.classList.toggle('more-r', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
      };
      row.addEventListener('scroll', mark, { passive: true });
      mark();
    });
    if (def.tabs) {
      this.root.appendChild(
        h(
          'nav.tabs',
          TAB_LABEL.map(([t, label, ic]) => h('button' + (def.tab === t ? '.on' : ''), { type: 'button', onclick: () => this.tab(t), 'aria-current': def.tab === t ? 'page' : undefined }, icon(ic), label)),
        ),
      );
    }
  }

  /**
   * (L32) 상단 줄 맞추기: 도토리 · 옷장 · 상점이 함께 있는 머리(오늘 화면 · 상점)는 넓으면 글자를 모두 보이고, 모자라면 차례로 줄인다.
   * 이름('잉글리수')은 끝까지 남긴다 → ① [채팅으로]의 글자를 숨기고 아이콘만 ② 간격과 안쪽 여백을 줄이고 ③ 옷장 · 상점을 아이콘으로.
   * 도토리 수 · 이벤트 배지 · 알림 점 · 누르는 넓이(44px) · 접근성 이름은 어느 단계에서도 그대로다.
   */
  fitHeader(): void {
    const top = this.root?.querySelector<HTMLElement>('header.top.fit');
    if (!top) return;
    const steps = ['fit1', 'fit2', 'fit3', 'fit4'];
    top.classList.remove(...steps);
    const over = () => top.scrollWidth > top.clientWidth + 0.5;
    for (const c of steps) {
      if (!over()) break;
      top.classList.add(c);
    }
  }

  /** 화면 머리: 제목 + (뒤로) + 채팅으로 돌아가기 */
  header(title: string, opt: { back?: boolean; sub?: string; right?: HTMLElement | null; acorns?: boolean; shop?: boolean; shopBadge?: string; closet?: boolean; closetNew?: boolean } = {}): HTMLElement {
    return h(
      'header.top' + (opt.shop || opt.closet ? '.fit' : ''),
      opt.back ? h('button.iconbtn', { type: 'button', onclick: () => this.back(), 'aria-label': '뒤로' }, icon('back')) : null,
      h('h1', opt.back ? null : h('span.logo', { html: LOGO }), h('span', title), opt.sub ? h('small', opt.sub) : null),
      opt.acorns ? h('span.acorn-count', { role: 'img', 'aria-label': `모은 도토리 ${this.store.data.acorns.total}알`, title: '모은 도토리' }, acornIcon(), String(this.store.data.acorns.total)) : null,
      // 옷장으로 바로 가기(오늘 화면의 상점 옆, 상점 화면의 위쪽). 뒤로 가면 들어온 화면으로 돌아온다.
      opt.shop || opt.closet
        ? h('button.pill.closet-go', { type: 'button', id: 'closet-go', 'aria-label': opt.closetNew ? '옷장, 받을 옷이 있어요' : '옷장', onclick: () => (delete this.scratch.closet, this.go('closet')) }, SHOP?.ui?.closet ? h('img', { src: SHOP.ui.closet, alt: '', 'aria-hidden': 'true', draggable: 'false' }) : h('span', { 'aria-hidden': 'true' }, '👕'), h('span.lbl', '옷장'), opt.closetNew ? h('i.dot', { 'aria-hidden': 'true' }) : null)
        : null,
      opt.shop
        ? h(
            'button.shop-btn',
            {
              type: 'button',
              'aria-label': opt.shopBadge ? `도토리 상점, 기간 한정 무료 서재가 있어요(${opt.shopBadge})` : '도토리 상점',
              onclick: () => {
                delete this.scratch.shop; // 지난 미리보기는 남기지 않는다
                // 다른 화면에서 상점으로 들어온 횟수(탭 전환·다시 그리기는 세지 않는다)
                noteShopVisit(this.store.data, this.store.today());
                void this.store.commit('core');
                this.go('shop');
              },
            },
            shopIcon(),
            h('span.lbl', '상점'),
            // 배지의 앞말('이벤트 ')은 좁은 화면에서 숨길 수 있게 따로 싼다(접근성 이름은 단추의 글자 전체로 남는다).
            opt.shopBadge ? h('i.badge', /^(\S+ )(.+)$/.test(opt.shopBadge) ? [h('span.bpre', RegExp.$1), RegExp.$2] : opt.shopBadge) : null,
          )
        : null,
      opt.right === undefined ? h('button.pill.chat', { type: 'button', onclick: () => this.closeToChat(), 'aria-label': '채팅으로 돌아가기' }, icon('chat'), h('span.lbl', '채팅으로')) : opt.right,
    );
  }

  async closeToChat(): Promise<void> {
    // 저장하지 않은 후보는 화면을 닫으면 폐기한다.
    this.scratch = {};
    await this.host.close();
  }

  /** nav: 다른 화면으로 옮기면 바로 닫는 알림(수준 안내처럼 그 화면에만 뜻이 있는 것). 오류 알림은 남긴다 */
  toast(msg: string, ms = 2600, opt: { nav?: boolean } = {}): void {
    document.querySelectorAll('.toast').forEach((t) => t.remove());
    const t = h('div.toast', { role: 'status', 'data-nav': opt.nav ? '1' : undefined }, msg);
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  /** 아래에서 올라오는 시트. close() 를 돌려준다. */
  sheet(build: (close: () => void) => Child, opt: { dismissable?: boolean } = {}): () => void {
    const overlay = h('div.overlay');
    const close = () => overlay.remove();
    const body = h('div.sheet', { role: 'dialog', 'aria-modal': 'true' }, h('div.grip'), build(close));
    overlay.appendChild(body);
    if (opt.dismissable !== false) overlay.addEventListener('click', (e) => e.target === overlay && close());
    document.body.appendChild(overlay);
    return close;
  }

  confirm(title: string, body: string | HTMLElement, okLabel = '확인', danger = false): Promise<boolean> {
    return new Promise((resolve) => {
      let done = false;
      const finish = (v: boolean, close: () => void) => {
        if (done) return;
        done = true;
        close();
        resolve(v);
      };
      this.sheet(
        (close) => [
          h('h3', title),
          typeof body === 'string' ? h('p.muted', body) : body,
          h('div.row', { style: 'margin-top:16px' }, btn('취소', () => finish(false, close), 'grow'), btn(okLabel, () => finish(true, close), 'grow ' + (danger ? 'danger' : 'pri'))),
        ],
        { dismissable: false },
      );
    });
  }

  /** 바뀐 조각을 저장한다. 실패하면 선택을 유지한 채 알린다. */
  async save(...parts: Part[]): Promise<boolean> {
    const ok = await this.store.commit(...parts);
    if (!ok) this.toast('아직 저장되지 않았어요. 설정에서 백업과 정리를 해 주세요.', 4200);
    return ok;
  }

  /**
   * 처음 저장할 때 저장 범위를 묻는다. 정하기 전에는 임시(메모리)로만 동작한다.
   * 채팅을 지워도 학습 사본이 남는다는 점도 이때 알린다.
   */
  async ensureStorage(): Promise<void> {
    const s = this.store.data.settings;
    if (this.store.choice !== 'temp' || s.savedNoticeShown) return;
    const info = await this.host.describe();
    await new Promise<void>((resolve) => {
      const pick = async (choice: 'device' | 'save' | 'temp', close: () => void) => {
        s.savedNoticeShown = true;
        if (choice !== 'temp') {
          const ok = await this.store.chooseStorage(choice);
          if (!ok) this.toast('아직 저장되지 않았어요. 임시로 계속할게요.', 4000);
        }
        close();
        resolve();
      };
      this.sheet(
        (close) => [
          h('h3', '어디에 보관할까요?'),
          h('p.muted', '담은 문장은 원본 채팅과 따로 보관돼요. 나중에 채팅을 지워도 학습 사본은 남아요.'),
          h(
            'div.stack',
            h('button.pair', { type: 'button', onclick: () => pick('device', close) }, h('div.grow', h('div.ko.lead', '이 기기에만'), h('div.muted', '이 브라우저·앱 안에만 남아요. 다른 기기로는 옮겨지지 않아요.'))),
            h('button.pair', { type: 'button', onclick: () => pick('save', close) }, h('div.grow', h('div.ko.lead', '리수 세이브와 함께'), h('div.muted', info.syncNote || '리수 세이브 파일에 함께 저장돼요.'))),
            h('button.pair', { type: 'button', onclick: () => pick('temp', close) }, h('div.grow', h('div.ko.lead', '지금은 임시로'), h('div.muted', '화면을 새로 열면 사라져요. 설정에서 언제든 바꿀 수 있어요.'))),
          ),
        ],
        { dismissable: false },
      );
    });
  }
}
