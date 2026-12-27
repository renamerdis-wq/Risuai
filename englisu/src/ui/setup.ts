/**
 * L23 · 첫 설정의 진행 상태. 체험 · 영어 수준 확정 · 표현 찾기 방식 확정을 따로 본다.
 * 이전 판의 자료에는 값이 없다 → 이미 쓰던 사람이므로 끝낸 것으로 본다(설정과 진도를 건드리지 않는다).
 */
import type { App } from './app';
import type { Settings } from '../core/types';

export const levelDone = (s: Settings): boolean => s.onboarded && s.levelSet !== false;
export const methodDone = (s: Settings): boolean => s.onboarded && s.methodSet !== false;
export const setupDone = (s: Settings): boolean => levelDone(s) && methodDone(s);

/** 첫 화면을 떠난다(닫기 · 체험 · 진단 시작): 아직 정하지 않은 것을 '미완료'로 적어 둔다 */
export function leaveWelcome(s: Settings): void {
  if (s.onboarded) return;
  s.onboarded = true;
  s.levelSet = false;
  s.methodSet = false;
}

/** 마지막으로 끝내지 못한 단계로 간다(수준 → 찾기 방식). 다 끝났으면 아무것도 하지 않는다 */
export function resumeSetup(app: App): void {
  const s = app.store.data.settings;
  if (!levelDone(s)) app.go('welcome', { step: 'level' });
  else if (!methodDone(s)) app.go('setupMethod');
}

/** 영어 수준을 확정했다: 표시를 남기고, 찾기 방식이 남았으면 그 단계로 잇는다(true 를 돌려주면 이동했다는 뜻) */
export function afterLevel(app: App): boolean {
  const s = app.store.data.settings;
  s.levelSet = true;
  if (methodDone(s)) return false;
  app.stack = [{ name: 'today' }];
  app.go('setupMethod');
  return true;
}
