/**
 * 첫 화면의 인사: 기본 서재 그림 위에 첫인사 v2(아홉 칸)를 겹쳐 한 번 재생하고 마지막 자세로 머문다.
 * 오늘 화면의 첫인사와 같은 경로(helloPose)를 쓴다. 동작 줄이기에서는 마지막 자세와 인사말을 바로 보여 준다.
 */
import { h } from './dom';
import { studyBanner } from './mascot';
import { CAST_ART } from './mascotAssets';
import { HELLO_END, HELLO_LINE, helloPose } from './helloMotion';

export function helloStage(at: number): HTMLElement {
  const banner = studyBanner('idle', undefined, { label: '서재에서 인사하는 잉수' });
  const stage = banner.querySelector('.stage') as HTMLElement | null;
  const who = banner.querySelector('.mascot') as HTMLElement | null;
  if (!stage || !who || !CAST_ART.hello) return h('div.welcome-stage', banner);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const img = h('i.hello-sprite', { id: 'hello-sprite', 'aria-hidden': 'true', style: `background-image:url(${CAST_ART.hello})` });
  const say = h('b.hello-say', { id: 'hello-say' }, HELLO_LINE);
  stage.append(img, say);
  who.classList.add('greeting');
  let waits = 0;
  const tick = () => {
    if (!img.isConnected) return void (++waits < 40 && requestAnimationFrame(tick));
    const t = still ? HELLO_END + 200 : Date.now() - at;
    const p = helloPose(t);
    img.dataset.frame = String(p.frame);
    img.style.left = p.left + '%';
    img.style.top = p.top + '%';
    img.style.backgroundPosition = `${p.frame * 12.5}% 0`;
    say.style.opacity = p.say ? '1' : '0';
    if (t <= HELLO_END + 100) requestAnimationFrame(tick);
  };
  tick();
  return h('div.welcome-stage', banner);
}
