/**
 * 잉글리수 플러그인 진입점 (RisuAI API v3).
 * 플러그인 iframe 안에서 화면을 그리고, 버튼을 눌렀을 때만 연다.
 */
import './risu/api';
import { createRisuHost } from './risu/host';
import { FloatManager } from './float/manager';
import { createApp } from './ui';

declare const __VERSION__: string;

const ICON = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 3.2c.8 0 1.5.4 1.9 1.1l7.2 12.6c.8 1.4-.2 3.1-1.9 3.1H4.8c-1.7 0-2.7-1.7-1.9-3.1L10.1 4.3c.4-.7 1.1-1.1 1.9-1.1z" fill="#7A5AF8"/></svg>';

(async () => {
  const api = globalThis.Risuai || globalThis.risuai;
  if (!api) {
    console.log('[EngliSu] RisuAI API v3 를 찾지 못했어요.');
    return;
  }
  const host = createRisuHost(api);
  const baseClose = host.close.bind(host);
  host.close = async () => {
    isOpen = false;
    await baseClose();
  };
  const app = createApp(host);
  let mounted: Promise<void> | null = null;
  let isOpen = false;
  const open = async () => {
    try {
      // 여는 데 쓴 누름이 새 화면의 단추에 떨어지지 않게 잠깐 막는다(작은 잉수 · 채팅 단추 · 메뉴 어디서 열든).
      app.guardClicks(500);
      await api.showContainer('fullscreen');
      app.guardClicks(500);
      isOpen = true;
      if (!mounted) mounted = app.mount();
      else {
        await mounted;
        await app.applyTheme();
        await app.render(); // 날짜가 바뀌었거나 채팅을 옮겼을 수 있다
      }
      await mounted;
    } catch (e) {
      console.log('[EngliSu] 화면을 열지 못했어요: ' + (e as Error).message);
    }
  };
  // 같은 id 로 등록하면 다시 불러와도 버튼이 겹치지 않는다.
  try {
    await api.registerButton({ name: '잉글리수', icon: ICON, iconType: 'html', location: 'chat', id: 'englisu-open-chat' }, open);
    await api.registerButton({ name: '잉글리수', icon: ICON, iconType: 'html', location: 'hamburger', id: 'englisu-open-menu' }, open);
    await api.registerSetting('잉글리수 EngliSu', open, ICON, 'html', 'englisu-open-setting');
  } catch (e) {
    console.log('[EngliSu] 버튼 등록 실패: ' + (e as Error).message);
  }
  // 플로팅 잉수(선택 기능): 설정에서 켠 사람에게만. 여기서는 권한 창을 띄우지 않는다.
  try {
    app.float = new FloatManager(app, { rootDoc: host.rootDoc, isOpen: () => isOpen, open, hide: () => host.close() }, host.adapters.device, typeof __VERSION__ === 'string' ? __VERSION__ : 'dev');
    await app.float.boot();
    // 플러그인이 내려갈 때 요소·타이머·이벤트를 정리한다.
    await api.onUnload?.(() => void app.float?.disableForUnload());
  } catch {
    /* 플로팅이 실패해도 본체는 그대로 쓴다 */
  }
})();
