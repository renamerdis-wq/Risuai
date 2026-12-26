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

describe('채팅 화면의 작은 잉수: 기본 켜짐', () => {
  const was = CONFIG.features.floatDefault;
  afterEach(() => ((CONFIG.features as any).floatDefault = was));

  it('아직 정한 적이 없으면 시작할 때 한 번만 켜기를 시도한다. 거절하면 꺼 둔 채로 기억하고 다시 묻지 않는다', async () => {
    const kv = kvOf();
    const { host, calls } = denying();
    const a = new FloatManager({} as any, host, kv, '1.0.0');
    await a.boot();
    expect([calls.n, a.status, saved(kv).on, saved(kv).asked]).toEqual([1, 'denied', false, true]);
    const b = new FloatManager({} as any, host, kv, '1.0.0');
    await b.boot();
    expect([calls.n, b.status]).toEqual([1, 'off']);
  });
  it('설정에서 직접 끈 사람에게는 시작할 때 묻지 않는다', async () => {
    const kv = kvOf();
    const { host, calls } = denying();
    const a = new FloatManager({} as any, host, kv, '1.0.0');
    (CONFIG.features as any).floatDefault = false;
    await a.boot();
    await a.disable();
    (CONFIG.features as any).floatDefault = true;
    const b = new FloatManager({} as any, host, kv, '1.0.0');
    await b.boot();
    expect([calls.n, b.status, saved(kv).asked]).toEqual([0, 'off', true]);
  });
  it('지원하지 않는 호스트에서는 아무것도 요청하지 않는다', async () => {
    const kv = kvOf();
    const m = new FloatManager({} as any, { isOpen: () => false, open: async () => undefined, hide: async () => undefined } as any, kv, '1.0.0');
    await m.boot();
    expect(m.status).toBe('unsupported');
    expect(kv.m.has(FLOAT_KEY)).toBe(false);
  });
});
