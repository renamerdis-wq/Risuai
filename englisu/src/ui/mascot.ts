import { h } from './dom';
import { SPRITES } from './mascotAssets';

export type Mood = 'idle' | 'hungry' | 'reading' | 'thinking' | 'correct' | 'wrong' | 'reward' | 'complete' | 'sleep';

/** 스프라이트가 없는 상태는 가까운 상태로 대신한다. */
const FALLBACK: Record<Mood, Mood[]> = {
  idle: [], hungry: ['idle'], reading: ['thinking', 'idle'], thinking: ['reading', 'idle'], correct: ['reward', 'idle'],
  wrong: ['thinking', 'idle'], reward: ['correct', 'idle'], complete: ['reward', 'correct', 'idle'], sleep: ['idle'],
};
const PROP: Record<Mood, string> = { idle: '', hungry: '🧺', reading: '📖', thinking: '💭', correct: '✨', wrong: '❔', reward: '🌰', complete: '🌰', sleep: '💤' };

let styleInjected = false;
function ensureKeyframes(): void {
  if (styleInjected) return;
  styleInjected = true;
  document.head.appendChild(h('style', '@keyframes sp-run{to{background-position:100% 0}}'));
}

/** 잉수. size 는 px. */
export function mascot(mood: Mood, size = 72): HTMLElement {
  const key = [mood, ...FALLBACK[mood]].find((k) => SPRITES[k]);
  const box = h('div.mascot.' + mood, { style: `width:${size}px;height:${size}px`, role: 'img', 'aria-label': '잉수' });
  if (key) {
    ensureKeyframes();
    const s = SPRITES[key];
    box.appendChild(
      h('div.sprite', {
        style: `background-image:url(${s.uri});background-size:${s.frames * 100}% 100%;animation:sp-run ${(s.frames / s.fps).toFixed(2)}s steps(${s.frames},jump-none) ${s.loop ? 'infinite' : '2 forwards'}${s.alternate ? ' alternate' : ''}`,
      }),
    );
  } else {
    box.appendChild(h('span.face', { style: `font-size:${Math.round(size * 0.64)}px` }, '🐿️'));
    if (PROP[mood]) box.appendChild(h('span.prop', { style: `font-size:${Math.round(size * 0.3)}px` }, PROP[mood]));
  }
  return box;
}
