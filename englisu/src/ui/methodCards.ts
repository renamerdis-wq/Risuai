/**
 * 표현 찾기 방식 세 가지(L23): 첫 설정과 설정 화면이 같은 세로 카드를 쓴다. 설명은 늘 보인다.
 * 고르는 것만으로는 아무것도 보내지 않는다.
 */
import { h } from './dom';

export type FindMode = 'local' | 'saver' | 'deep';

export const FIND_MODES: { id: FindMode; name: string; note: string; tag?: string }[] = [
  { id: 'local', name: '내장 사전만 사용', note: '잉글리수 내장 사전에서만 찾아요. AI는 사용하지 않아요.' },
  { id: 'saver', name: '내장 사전 + AI 보완', note: '내장 사전에서 찾지 못한 문장 중 직접 고른 문장을 AI가 분석해요.', tag: '추천' },
  { id: 'deep', name: 'AI로 폭넓게 분석', note: '내장 사전에서 이미 표현을 찾은 문장에서도 AI가 새로운 표현을 찾아요.' },
];

export function methodCards(mode: FindMode, aiReady: boolean, onPick: (m: FindMode) => void, id = 'ai-mode'): HTMLElement {
  return h(
    'div.mcards',
    { id, role: 'radiogroup', 'aria-label': '표현 찾기 방식' },
    FIND_MODES.map((m) => {
      const off = m.id !== 'local' && !aiReady;
      return h(
        'button.mcard' + (mode === m.id ? '.on' : ''),
        { type: 'button', role: 'radio', 'aria-checked': String(mode === m.id), 'data-mode': m.id, disabled: off ? true : undefined, onclick: () => onPick(m.id) },
        h('span.mcard-dot', { 'aria-hidden': 'true' }),
        // 추천 꼬리표는 그 방식을 실제로 고를 수 있을 때만 보인다(모델을 쓸 수 없어 꺼진 카드에는 붙이지 않는다).
        h('span.grow', h('b', m.name, m.tag && !off ? h('em', m.tag) : null), h('span.mcard-note', off ? '이 환경에서는 AI 모델을 부를 수 없어요. 내장 사전으로 계속 쓸 수 있어요.' : m.note)),
      );
    }),
  );
}
