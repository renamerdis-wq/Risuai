/**
 * 간식 먹기 동작: 같은 크기의 시트 여러 장(몸통 → 먹이 → 앞발)을 겹쳐 놓고 칸을 따로 넘긴다.
 * 체험판(docs/pantry.html)의 순서를 그대로 따른다: 손을 한 번 올린 뒤 앞발은 4번 칸에 두고 몸통의 5·6번 표정만 번갈아 바꾼다.
 * 언제 시작했는지(at)만 알면 지금 어느 칸인지 계산할 수 있어, 화면을 다시 그려도 동작이 처음으로 돌아가지 않는다.
 */
import { h } from './dom';
import { BED_ART, REPLY_ART, SNACK_ART, SPRITES } from './mascotAssets';

/** 한 박자: [시트 이름, 칸(0부터), 위로 올릴지] 를 아래부터 위로 겹친다 */
export interface SnackStep {
  ms: number;
  layers: [string, number, boolean?][];
}

const REACH_MS = [160, 135, 145, 130, 170];
const CHEW_MS = [160, 205, 145, 180];
const AFTER_MS = 155;

/** 겹쳐 그리는 먹기(딸기·사과·밤·당근·해바라기씨·땅콩·블루베리, 호두 알맹이는 kernel) */
export function eatSteps(foodSheet: string): SnackStep[] {
  const nut = foodSheet === 'kernel';
  const beats = nut ? [5, 6, 5, 6, 5, 6, 5, 6, 5, 6, 5, 6] : [5, 6, 5, 6, 5, 6, 5, 6];
  const steps: SnackStep[] = [];
  for (let i = 0; i < 5; i++) steps.push({ ms: REACH_MS[i], layers: [['body', i], [foodSheet, i], ['paws', i]] });
  beats.forEach((b, j) => {
    const layers: SnackStep['layers'] = [['body', b]];
    // 마지막 박자에는 먹이가 사라진다. 호두 알맹이는 끝으로 갈수록 작은 조각(6번 칸)을 조금 위에 둔다.
    if (j < beats.length - 1) layers.push(nut && j >= 7 ? [foodSheet, 6, true] : [foodSheet, 4]);
    layers.push(['paws', 4]);
    steps.push({ ms: CHEW_MS[j % 4], layers });
  });
  for (let i = 5; i < 9; i++) steps.push({ ms: AFTER_MS, layers: [['body', i], ['paws', i]] });
  return steps;
}

/** 도토리 먹기(기존 eat 시트 한 장): 겹쳐 그리는 동작으로도 같은 박자로 보여 줄 수 있게 한 것. 꼬질할 때 얼룩을 얹으려고 쓴다 */
export const acornSteps = (): SnackStep[] => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => ({ ms: f === 8 ? 460 : 155, layers: [['eat', f]] }));

/**
 * (1.93.0) 꼬질한 채 먹을 때: 몸통 · 도토리 먹기 · 호두 깨기 그림 바로 위에 같은 칸의 얼룩을 한 번 얹는다(볼과 이마).
 * 얼룩은 그림과 같은 자리 · 크기로 붙어 다닌다. 먹이와 앞발은 얼룩 위에 온다. 먹기 시작할 때의 상태로 끝까지 간다.
 */
// (1.94.0) 볼에 쏙 · 볼 빵빵 대기 · 꺼내기: 기본 볼 시트 전용 얼룩이다(옷 시트에는 얹지 않는다. 꼬질할 때는 기본 시트를 쓴다).
const DUST_MASK: Record<string, string> = { body: 'bodyMask', eat: 'eatMask', walnut: 'walnutMask', pouch: 'pouchMask', cheeks: 'cheeksMask' };
export const dustSteps = (steps: SnackStep[]): SnackStep[] =>
  steps.map((s) => ({ ms: s.ms, layers: s.layers.flatMap((l) => (DUST_MASK[l[0]] && SNACK_ART[DUST_MASK[l[0]]] ? [l, [DUST_MASK[l[0]], l[1], l[2]] as SnackStep['layers'][number]] : [l])) }));

const one = (sheet: string, frames: number[], ms: number): SnackStep[] => frames.map((f) => ({ ms, layers: [[sheet, f]] }));

/** 호두 낑낑: 준비(0·1) → 힘주기(2~6)를 세 번 → 스스로 쩍(7·8). 도와주면 crackSteps 로 바로 넘어간다 */
export const strainSteps = (): SnackStep[] => [...one('walnut', [0, 1], 220), ...one('walnut', [2, 3, 4, 5, 6, 2, 3, 4, 5, 6, 2, 3, 4, 5, 6], 190)];
/** 쩍! 쪼개진 모습을 0.9초쯤 보여 준 뒤 알맹이를 먹는다 */
export const crackSteps = (): SnackStep[] => [...one('walnut', [7], 300), ...one('walnut', [8], 600), ...eatSteps('kernel')];
/** 볼에 쏙: 한 번 재생하고 마지막 칸(볼 빵빵)에 머문다 */
/** 옷을 입고 있으면 그 옷의 빵빵볼 시트(pouch-옷 · cheeks-옷)를 쓴다. 없으면 기본 그림이다. 순서와 시간은 기본과 같다 */
const puff = (sheet: 'pouch' | 'cheeks', outfit?: string): string => (outfit && SNACK_ART[sheet + '-' + outfit] ? sheet + '-' + outfit : sheet);
export const pouchSteps = (outfit?: string): SnackStep[] => one(puff('pouch', outfit), [0, 1, 2, 3, 4, 5, 6, 7, 8], 200);
/** 볼에 넣어 둔 동안의 대기: 숨 쉬듯 세 칸을 오가다가 가끔 책을 읽는다(되풀이한다) */
export const cheeksIdleSteps = (outfit?: string): SnackStep[] => [0, 1, 2, 1, 0, 3].map((f, i) => ({ ms: [900, 500, 650, 500, 900, 5200][i], layers: [[puff('cheeks', outfit), f]] }));
/** 볼에서 꺼내기: 손을 볼에 대고 쏙 꺼낸다. 이어서 먹기 동작이나 돌려놓기로 넘어간다 */
export const takeOutSteps = (outfit?: string): SnackStep[] => [0, 5, 4, 6, 7, 8].map((f, i) => ({ ms: [180, 200, 620, 145, 130, 120][i], layers: [[puff('cheeks', outfit), f]] }));
/** 편지를 받고 답장을 쓰는 잉수(한 칸을 잠깐 보여 준다) */
export const writingSteps = (): SnackStep[] => [{ ms: 2600, layers: [['writing', 0]] }];
/** 등 뒤에 숨긴 선물을 꺼내 두 앞발로 건넨다: 여덟 칸을 한 번 재생하고 아홉째 칸에서 기다린다 */
export const surpriseSteps = (): SnackStep[] => [750, 480, 370, 230, 190, 210, 240, 520].map((ms, f) => ({ ms, layers: [['surprise', f]] as SnackStep['layers'] })).concat([{ ms: 1, layers: [['surprise', 8]] }]);
/** 선물을 받고 놀라서 품에 꼭 안는다(아홉 칸을 한 번) */
export const hugSteps = (): SnackStep[] => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => ({ ms: f === 8 ? 700 : 200, layers: [['hug', f]] }));
/** 잠잘 때 곁에 둔 소장품: 정지 그림 위에 꿈 효과만 4.2fps 로 되풀이한다 */
/** 잠자리 소장품과 함께 자는 본체 동작(L23): 아홉 칸, 3.22초에 한 바퀴. 칸마다 머무는 시간은 찌삐삐의 승인본(docs/l23/sleep/timing.json) 그대로다 */
export const BED_MS = [1050, 190, 190, 220, 490, 220, 190, 190, 480];
/** 옷마다 따로 그린 잠자리 그림(소장품-옷)이 있으면 그것을 쓴다. 순서와 시간은 같다 */
const bedSheet = (id: string, outfit?: string): string => 'bed-' + (outfit && BED_ART[id + '-' + outfit] ? id + '-' + outfit : id);
export const bedSteps = (id: string, outfit?: string): SnackStep[] => BED_MS.map((ms, f) => ({ ms, layers: [[bedSheet(id, outfit), f]] }));
/** 옷을 입고 자는 평소 잠(소장품 없음): [칸, 30fps 기준 머무는 틱 수]. 찌삐삐의 승인본(docs/sleep-outfits/strawberry/timing.json)의 값이다 */
export const OUTFIT_SLEEP: [number, number][] = [[0, 27], [1, 11], [0, 33], [1, 8], [2, 5], [3, 5], [4, 5], [5, 7], [6, 5], [7, 6], [8, 66], [7, 14], [8, 48], [7, 6], [6, 5], [5, 8], [4, 5], [3, 5], [2, 4], [1, 6], [0, 34], [1, 11], [0, 36]];
export const hasOutfitSleep = (outfit?: string): boolean => !!outfit && !!BED_ART['sleep-' + outfit];
export const outfitSleepSteps = (outfit: string): SnackStep[] => OUTFIT_SLEEP.map(([f, ticks]) => ({ ms: Math.round((ticks * 1000) / 30), layers: [['bed-sleep-' + outfit, f]] }));
/** 꿈 효과는 본체와 다른 박자(칸마다 238ms)로 따로 돈다 */
export const dreamSteps = (): SnackStep[] => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((f) => ({ ms: 238, layers: [['dream', f]] }));
/** 볼을 콕 눌렀을 때 돌아가며 하는 말 */
export const CHEEK_QUIPS = ['…응? 나 아무것도 안 먹었는데?', '이건… 나중에 먹으려고…', '내 볼 원래 이만해!'];

export const stepsMs = (steps: SnackStep[]): number => steps.reduce((a, s) => a + s.ms, 0);

/** 지난 시간으로 지금 박자를 고른다(끝났으면 마지막 박자) */
export function stepAt(steps: SnackStep[], elapsed: number): SnackStep {
  let t = 0;
  for (const s of steps) {
    t += s.ms;
    if (elapsed < t) return s;
  }
  return steps[steps.length - 1];
}

/** 도토리 먹기 시트(mascot/eat)는 접지점이 다른 시트와 2px · 4px 다르다(기존 스프라이트와 같은 보정). 얼룩도 함께 옮긴다 */
const eatShift = (): string => { const o = SPRITES.eat?.offset?.[0]; return o && (o[0] || o[1]) ? `;transform:translate(${((o[0] / 416) * 100).toFixed(3)}%,${((o[1] / 416) * 100).toFixed(3)}%)` : ''; };
const EAT_SHIFT: Record<string, string> = {};
const artOf = (sheet: string): string => {
  if (sheet === 'eat' || sheet === 'eatMask') EAT_SHIFT[sheet] = eatShift();
  return (sheet === 'eat' ? SPRITES.eat?.uri : undefined) || SNACK_ART[sheet] || REPLY_ART[sheet] || BED_ART[sheet.replace('bed-', '')] || '';
};

function paint(box: HTMLElement, step: SnackStep): void {
  const key = step.layers.map((l) => l.join(':')).join('|');
  if (box.dataset.step === key) return;
  box.dataset.step = key;
  box.replaceChildren(
    // writing 은 한 칸짜리 그림이다(나머지는 아홉 칸 시트. 잠자리 그림도 L23부터 아홉 칸이다).
    ...step.layers.map(([sheet, f, up]) => h('i', { 'data-sheet': sheet, 'data-f': String(f), style: `background-image:url(${artOf(sheet)});${sheet === 'writing' ? 'background-size:100% 100%' : `background-position:${(f * 100) / 8}% 0`}${up ? ';top:-6%' : ''}${EAT_SHIFT[sheet] || ''}` })),
  );
}

/**
 * 잉수 그림 위에 겹치는 동작 한 겹. 스스로 칸을 넘기다가 화면에서 떨어지면 멈춘다.
 * 움직임 줄이기에서는 가운데 한 칸만 보여 준다.
 */
export function snackLayer(steps: SnackStep[], at: number, loop = false): HTMLElement {
  const box = h('div.snack', { 'aria-hidden': 'true' });
  const total = stepsMs(steps);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !total) {
    // 되풀이하는 대기는 첫 칸, 한 번 하는 동작은 가운데 칸만 보여 준다.
    const still = steps[loop ? 0 : ['surprise', 'hug'].includes(steps[0].layers[0][0]) ? steps.length - 1 : Math.min(steps.length - 1, Math.floor(steps.length / 2))];
    // 꿈 효과는 움직임 줄이기에서 생략한다.
    paint(box, { ms: 0, layers: still.layers.filter((l) => l[0] !== 'dream') });
    return box;
  }
  const tick = () => {
    const el = Date.now() - at;
    paint(box, stepAt(steps, loop ? el % total : el));
    if (loop || el < total) setTimeout(() => box.isConnected && tick(), loop ? 80 : 40);
  };
  tick();
  // 붙기 전에 한 번 그려 두고, 붙은 뒤에 이어서 돈다.
  setTimeout(() => box.isConnected && tick(), 0);
  return box;
}
