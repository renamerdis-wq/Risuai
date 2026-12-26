/**
 * 플로팅 잉수의 켜고 끄기, 권한, 설정 보관.
 * - 기본은 꺼짐. 설정에서 켜고 안내를 읽은 뒤 '계속하기'를 눌렀을 때만 리수에 권한을 요청한다.
 * - 권한 승인은 리수가 플러그인 코드 단위로 기억한다. 플러그인이 업데이트되면 승인이 만료될 수 있으므로,
 *   승인받은 버전과 지금 버전이 다르면 배너를 멈추고 '다시 켜 주세요' 상태로 둔다(시작할 때 권한 창을 띄우지 않는다).
 * - 설정은 이 기기에만 둔다(백업으로 옮기지 않는다). 전체 삭제는 이 설정도 지운다.
 */
import { CONFIG } from '../core/config';
import { hasStamp } from '../core/acorns';
import { lineOf, poseOf, statusOf } from '../core/care';
import { notePoke, syncBook } from '../core/book';
import { addDays } from '../core/dates';
import { activeSeasons } from '../core/season';
import type { KV } from '../core/store';
import type { App } from '../ui/app';
import { BED_ART, SHOP, SPRITES } from '../ui/mascotAssets';
import { bedOf } from '../core/gifts';
import { Floating, type FloatDoc, type FloatPrefs } from './floating';
import { scriptFor, type FloatState } from './lines';

export const FLOAT_KEY = 'englisu:float';
export type FloatStatus = 'off' | 'on' | 'unsupported' | 'denied' | 'reapprove' | 'error';

interface Saved extends FloatPrefs {
  on: boolean;
  /** 승인받았을 때의 플러그인 버전 */
  ver?: string;
  playful?: boolean;
  /** 켤지 한 번이라도 정해졌는지(처음 한 번의 자동 요청, 또는 설정에서 켜고 끈 것). 정해진 뒤에는 시작할 때 다시 묻지 않는다 */
  asked?: boolean;
}

export interface FloatHost {
  /** 리수 본화면 접근. 없으면 지원하지 않는 호스트. 권한을 거절하면 null */
  rootDoc?: () => Promise<FloatDoc | null>;
  isOpen(): boolean;
  open(): Promise<void>;
  /** 잉글리수 화면을 잠깐 내린다(리수의 권한 창이 이 화면 뒤에 뜨기 때문에 필요하다) */
  hide(): Promise<void>;
}

export class FloatManager {
  status: FloatStatus = 'off';
  playful = false;
  private saved: Saved = { on: false, rx: 1, ry: 1, collapsed: false };
  private floating?: Floating;
  private loaded = false;

  constructor(
    private app: App,
    private host: FloatHost,
    private kv: KV,
    private version: string,
    private timing?: ConstructorParameters<typeof Floating>[0]['timing'],
  ) {}

  get supported(): boolean {
    return typeof this.host.rootDoc === 'function';
  }
  /** 마지막 판정 코드(진단용). 화면 내용은 들어 있지 않다. */
  get code(): string {
    return this.floating?.code || 'STOPPED';
  }
  /** 잉글리수 화면을 닫고 있던 동안의 마지막 판정과, 저장된 보기 설정(진단용. 화면 내용은 들어 있지 않다) */
  get outside(): { code: string; collapsed: boolean; hiddenToday: boolean } {
    return { code: this.floating?.lastOutside || 'STOPPED', collapsed: !!this.saved.collapsed, hiddenToday: !!this.saved.hideDay && this.saved.hideDay === this.app.store.today() };
  }
  /** 접기·오늘 그만 보기·자리를 처음 상태로 되돌린다(켜고 끄기와 권한은 그대로). */
  async resetView(): Promise<void> {
    this.saved.collapsed = false;
    this.saved.hideDay = undefined;
    this.saved.rx = 1;
    this.saved.ry = 1;
    this.persist();
  }
  get debugCounts() {
    return this.floating?.counts || { listeners: 0, timers: 0, elements: 0 };
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await this.kv.get(FLOAT_KEY);
      if (raw) this.saved = { ...this.saved, ...JSON.parse(raw) };
    } catch {
      /* 읽지 못하면 꺼진 상태로 둔다 */
    }
    this.playful = !!this.saved.playful;
  }
  private persist(): void {
    void this.kv.set(FLOAT_KEY, JSON.stringify(this.saved)).catch(() => undefined);
  }

  /**
   * 플러그인이 시작될 때. 켜 둔 사람에게만, 승인이 유효해 보일 때만 띄운다. 권한 창은 여기서 띄우지 않는다.
   * 기본값은 켜짐이지만, 처음에는 잉글리수 화면에서 우리 안내를 먼저 보여 준 뒤에 요청한다(needsAsk · declineDefault).
   * 업데이트 뒤의 재승인은 설정에서 다시 켤 때만 요청한다.
   */
  async boot(): Promise<void> {
    await this.load();
    if (!this.saved.on) return void (this.status = this.supported ? 'off' : 'unsupported');
    if (!this.supported) return void (this.status = 'unsupported');
    if (this.saved.ver !== this.version) {
      // 업데이트로 승인이 만료됐을 수 있다 → 멈추고, 사용자가 설정에서 다시 켤 때만 요청한다.
      this.saved.on = false;
      this.persist();
      this.status = 'reapprove';
      return;
    }
    await this.begin();
  }

  /** 아직 켤지 정한 적이 없어 처음 안내를 보여 줄 차례인지(기본값은 켜짐: 안내의 기본 선택이 '띄우기'다) */
  get needsAsk(): boolean {
    return this.loaded && CONFIG.features.floatDefault && this.supported && !this.saved.on && !this.saved.asked;
  }
  /** 처음 안내에서 '나중에'를 골랐다: 꺼 둔 채로 기억하고 다시 묻지 않는다(설정에서 직접 켤 수 있다) */
  async declineDefault(): Promise<void> {
    await this.load();
    this.saved.asked = true;
    this.persist();
  }

  /** 설정이나 처음 안내에서 사용자가 켜기를 눌렀다. 여기서만 리수의 권한 창이 뜰 수 있다. */
  async enable(): Promise<FloatStatus> {
    await this.load();
    if (!this.supported) return (this.status = 'unsupported');
    this.saved.asked = true;
    // 리수의 권한 창은 본화면에 뜨는데, 잉글리수 화면(전체 화면 iframe)이 그 위를 덮는다.
    // 그래서 묻는 동안 잉글리수 화면을 내리고, 답을 받은 뒤 다시 연다.
    const wasOpen = this.host.isOpen();
    if (wasOpen) await this.host.hide().catch(() => undefined);
    try {
      await this.begin();
    } finally {
      if (wasOpen) await this.host.open().catch(() => undefined);
    }
    return this.status;
  }

  async disable(): Promise<void> {
    await this.load();
    await this.floating?.stop();
    this.floating = undefined;
    this.saved.on = false;
    this.saved.asked = true; // 직접 껐다: 다음 시작에 다시 켜려 하지 않는다
    this.persist();
    this.status = this.supported ? 'off' : 'unsupported';
  }

  /** 플러그인이 내려갈 때: 화면에서만 치운다(켜 둔 설정은 그대로 둔다) */
  async disableForUnload(): Promise<void> {
    await this.floating?.stop();
    this.floating = undefined;
  }

  async setPlayful(on: boolean): Promise<void> {
    await this.load();
    this.playful = this.saved.playful = on;
    this.persist();
  }

  /** 전체 삭제: 배너를 끄고 설정까지 지운다 */
  async wipe(): Promise<void> {
    await this.floating?.stop();
    this.floating = undefined;
    this.saved = { on: false, rx: 1, ry: 1, collapsed: false };
    this.playful = false;
    this.status = this.supported ? 'off' : 'unsupported';
    await this.kv.remove(FLOAT_KEY).catch(() => undefined);
  }

  private async begin(): Promise<void> {
    await this.floating?.stop();
    this.floating = undefined;
    let doc: FloatDoc | null = null;
    try {
      doc = await this.host.rootDoc!();
    } catch {
      doc = null;
    }
    if (!doc) {
      // 거절·취소: 본체는 그대로 쓸 수 있다. 다른 버튼을 대신 추가하지 않는다.
      this.saved.on = false;
      this.persist();
      this.status = 'denied';
      return;
    }
    try {
      await this.app.ensureData();
      const prefs = this.saved;
      this.floating = new Floating({
        doc,
        sprite: (mood) => {
          // 잠든 잉수: 잠잘 때 곁에 두기로 한 소장품이 있으면 그 그림(정지 한 장)을 쓴다. 서재에서 보는 모습과 같다.
          // 꿈 효과는 겹치지 않는다(작은 잉수는 그림 한 장만 바꿔 끼운다).
          if (mood === 'sleep') {
            const care = this.app.store.data.care;
            const bed = care && statusOf(care, this.app.store.clock().getTime()).asleep ? bedOf(care.gifts) : undefined;
            if (bed && BED_ART[bed]) return { uri: BED_ART[bed], frames: 1, fps: 1 };
          }
          return SPRITES[mood] ? { uri: SPRITES[mood].uri, frames: SPRITES[mood].frames, fps: SPRITES[mood].fps } : undefined;
        },
        script: () => scriptFor(this.state()),
        today: () => this.app.store.today(),
        appOpen: () => this.host.isOpen(),
        open: () => {
          // 말풍선을 누르면 오늘의 학습 화면으로
          this.app.stack = [{ name: 'today' }];
          void this.host.open();
        },
        turnOff: () => void this.disable(),
        poked: (n) => {
          // 같은 화면에서 스무 번: 비밀 업적(알림은 다음에 홈을 열 때 한 번)
          if (n !== 20 || this.app.store.data.book?.got.H06) return;
          notePoke(this.app.store.data);
          const got = syncBook(this.app.store.data, SHOP, this.app.store.today());
          if (got.length) this.app.scratch.pendingUnlocks = [...(this.app.scratch.pendingUnlocks || []), ...got];
          void this.app.store.commit('core');
        },
        prefs,
        savePrefs: () => this.persist(),
        timing: this.timing,
      });
      await this.floating.start();
      this.saved.on = true;
      this.saved.ver = this.version;
      this.persist();
      this.status = 'on';
    } catch {
      // 호스트 구조가 바뀌어 요소를 만들지 못했다 → 조용히 끈다.
      await this.floating?.stop().catch(() => undefined);
      this.floating = undefined;
      this.status = 'error';
    }
  }

  /** 표정과 대사를 정할 상태. 저장된 학습 기록에서만 읽는다. */
  private state(): FloatState {
    const { store } = this.app;
    const data = store.data;
    const today = store.today();
    const goalMet = hasStamp(data, today);
    let run = 0;
    for (let d = today; hasStamp(data, d); d = addDays(d, -1)) run++;
    return {
      today,
      hour: store.clock().getHours(),
      studied: data.reviews.some((r) => r.date === today && r.first !== 'skipped'),
      goalMet,
      week: goalMet && run % 7 === 0,
      winter: activeSeasons(today).some((s) => s.id === 'winter'),
      sidetracked: data.book?.got.H02 === today || data.book?.got.H08 === today,
      playful: this.playful,
      care: data.care ? ((cs) => ({ pose: poseOf(cs), line: lineOf(cs, data.settings.nickname) }))(statusOf(data.care, store.clock().getTime())) : undefined,
    };
  }
}
