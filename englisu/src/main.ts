/**
 * 잉글리수 플러그인 진입점 (RisuAI API v3).
 * 플러그인 iframe 안에서 화면을 그리고, 버튼을 눌렀을 때만 연다.
 */
import './risu/api';
import { createRisuHost } from './risu/host';
import { createApp } from './ui';

const ICON = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 3.2c.8 0 1.5.4 1.9 1.1l7.2 12.6c.8 1.4-.2 3.1-1.9 3.1H4.8c-1.7 0-2.7-1.7-1.9-3.1L10.1 4.3c.4-.7 1.1-1.1 1.9-1.1z" fill="#7A5AF8"/></svg>';

(async () => {
  const api = globalThis.Risuai || globalThis.risuai;
  if (!api) {
    console.log('[EngliSu] RisuAI API v3 를 찾지 못했어요.');
    return;
  }
  const host = createRisuHost(api);
  const app = createApp(host);
  let mounted: Promise<void> | null = null;
  const open = async () => {
    try {
      await api.showContainer('fullscreen');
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
})();
