import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG } from '../src/core/config';
import { FLOAT_KEY, FloatManager } from '../src/float/manager';

function kvOf(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { m, get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => void m.set(k, v), remove: async (k: string) => void m.delete(k) } as any;
}
/** 리수가 권한을 거절하는 호스트(화면을 만들지 않고 흐름만 본다) */
function denying() {
  const calls = { n: 0 };
  const host = { rootDoc: async () => (calls.n++, null), isOpen: () => false, open: async () => undefined, hide: async () => undefined };
  return { host, calls };
}
const saved = (kv: any) => JSON.parse(kv.m.get(FLOAT_KEY) || '{}');

describe('채팅 화면의 작은 잉수: 기본 켜짐(안내 먼저)', () => {
  const was = CONFIG.features.floatDefault;
  afterEach(() => ((CONFIG.features as any).floatDefault = was));

  it('시작할 때는 리수에 권한을 묻지 않는다. 아직 정한 적이 없으면 첫 안내를 보여 줄 차례라고만 알린다', async () => {
    const kv = kvOf();
    const { host, calls } = denying();
    const m = new FloatManager({} as any, host, kv, '1.0.0');
    expect(m.needsAsk).toBe(false); // 아직 읽기 전
    await m.boot();
    expect([calls.n, m.status, m.needsAsk]).toEqual([0, 'off', true]);
  });
  it('안내에서 띄우기를 눌렀는데 리수가 거절하면 꺼 둔 채로 기억하고 다시 묻지 않는다', async () => {
    const kv = kvOf();
    const { host, calls } = denying();
    const a = new FloatManager({} as any, host, kv, '1.0.0');
    await a.boot();
    expect(await a.enable()).toBe('denied');
    expect([calls.n, saved(kv).on, saved(kv).asked, a.needsAsk]).toEqual([1, false, true, false]);
    const b = new FloatManager({} as any, host, kv, '1.0.0');
    await b.boot();
    expect([calls.n, b.needsAsk]).toEqual([1, false]);
  });
  it('나중에를 고르면 권한을 묻지 않고, 다음부터 안내도 띄우지 않는다. 설정에서 끈 사람도 같다', async () => {
    const kv = kvOf();
    const { host, calls } = denying();
    const a = new FloatManager({} as any, host, kv, '1.0.0');
    await a.boot();
    await a.declineDefault();
    const b = new FloatManager({} as any, host, kv, '1.0.0');
    await b.boot();
    expect([calls.n, b.needsAsk, b.status]).toEqual([0, false, 'off']);
    const kv2 = kvOf();
    const c = new FloatManager({} as any, host, kv2, '1.0.0');
    await c.boot();
    await c.disable();
    const d = new FloatManager({} as any, host, kv2, '1.0.0');
    await d.boot();
    expect(d.needsAsk).toBe(false);
  });
  it('지원하지 않는 호스트나 기능을 끈 빌드에서는 안내하지 않는다', async () => {
    const kv = kvOf();
    const m = new FloatManager({} as any, { isOpen: () => false, open: async () => undefined, hide: async () => undefined } as any, kv, '1.0.0');
    await m.boot();
    expect([m.status, m.needsAsk, kv.m.has(FLOAT_KEY)]).toEqual(['unsupported', false, false]);
    (CONFIG.features as any).floatDefault = false;
    const n = new FloatManager({} as any, denying().host, kvOf(), '1.0.0');
    await n.boot();
    expect(n.needsAsk).toBe(false);
  });
});
