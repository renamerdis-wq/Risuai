import { h } from './dom';
import { SPRITES, STUDIES } from './mascotAssets';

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

/** 잉수. size 는 px. 0 이면 크기를 정하지 않는다(부모의 CSS 가 정함). */
export function mascot(mood: Mood, size = 72): HTMLElement {
  const key = [mood, ...FALLBACK[mood]].find((k) => SPRITES[k]);
  const box = h('div.mascot.' + mood, { style: size ? `width:${size}px;height:${size}px` : undefined, role: 'img', 'aria-label': '잉수' });
  if (key) {
    ensureKeyframes();
    const s = SPRITES[key];
    box.appendChild(
      h('div.sprite', {
        style: `background-image:url(${s.uri});background-size:${s.frames * 100}% 100%;animation:sp-run ${(s.frames / s.fps).toFixed(2)}s steps(${s.frames},jump-none) ${s.loop ? 'infinite' : '2 forwards'}${s.alternate ? ' alternate' : ''}`,
      }),
    );
  } else {
    box.appendChild(h('span.face', { style: `font-size:${Math.round((size || 110) * 0.64)}px` }, '🐿️'));
    if (PROP[mood]) box.appendChild(h('span.prop', { style: `font-size:${Math.round((size || 110) * 0.3)}px` }, PROP[mood]));
  }
  return box;
}

export const DEFAULT_STUDY = 'treehouse';

/**
 * 잉수의 서재: 배경 그림과 잉수를 서로 다른 레이어로 겹친다.
 * 배경 그림과 같은 비율의 무대(stage) 안에서 잉수 자리를 %로 잡으므로,
 * 화면 크기가 달라지거나 배너가 위아래를 잘라 보여줘도 방석 위 위치가 유지된다.
 * 배경이 없으면(그림을 빼고 빌드한 경우) 잉수만 가운데에 보여준다.
 */
export function studyBanner(mood: Mood, themeId: string = DEFAULT_STUDY, label = ''): HTMLElement {
  const theme = STUDIES[themeId] || STUDIES[DEFAULT_STUDY];
  if (!theme) return h('div.study.plain', { role: 'img', 'aria-label': label || '잉수' }, mascot(mood, 132));
  const m = theme.mascot;
  const who = mascot(mood, 0);
  who.setAttribute('style', `left:${m.left}%;width:${m.width}%;bottom:${m.bottom}%`);
  who.removeAttribute('role');
  return h(
    'div.study',
    { role: 'img', 'aria-label': label || `${theme.name}의 잉수`, style: `--study-aspect:${theme.aspect}` },
    h(
      'div.stage',
      { style: `background-image:url(${theme.uri})` },
      theme.shadow ? h('i.floor', { style: `left:${theme.shadow.left}%;width:${theme.shadow.width}%;bottom:${theme.shadow.bottom}%;height:${theme.shadow.height}%` }) : null,
      who,
    ),
  );
}
