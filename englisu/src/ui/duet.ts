/**
 * 딸기 한 알, 두 입: 잉수와 친구가 딸기를 나눠 먹는 연출(찌삐삐의 docs/picnic/friends.html 을 옮김).
 * - 그림은 이미 들어 있는 먹기 시트(몸통 · 앞발 · 딸기)와 친구 시트만 쓴다. 친구의 앞발만 그려 넣는다.
 * - 시안의 절대 자리 대신 앱의 잉수 자리와 친구 자리에 각각 맞춰 그린다(시작과 끝에 그림이 튀지 않게).
 * - 그리기만 한다. 간식 수량 · 돌봄 수치 · 저장은 건드리지 않는다.
 */
import { SNACK_ART } from './mascotAssets';

export const DUET_MS = 9400;
/** 동작 줄이기: 함께 먹는 정지 장면 한 장을 이만큼 보여 준다 */
export const DUET_STILL_MS = 2800;
export const DUET_FRIENDS = ['friend.hedge', 'friend.lamb', 'friend.bunny', 'friend.cat', 'friend.retriever', 'friend.maltipoo'];
/** 친구별 가운데 대사(2.58초~6.8초). 두 줄인 친구는 [바뀌는 시각, 앞, 뒤] */
const MID: (string | [number, string, string])[] = ['냠냠…', '우물우물…', '쫑긋! 앙앙!', [3.45, '킁킁…', '살짝, 냠!'], [4, '한입에 앙!', '벌써 다 먹었어?'], [3.45, '갸우뚱…', '조금씩 쏙쏙!']];
/** 대사의 차례: [시작 초, 말] */
export function duetLines(j: number): [number, string][] {
  const m = MID[j];
  const mid: [number, string][] = typeof m === 'string' ? [[2.58, m]] : [[2.58, m[1]], [m[0], m[2]]];
  return [[0, '반쪽은 네 거야!'], ...mid, [6.85, '우리 둘 다 딸기 코야!']];
}

/** 960×640 기준의 자리: 왼쪽 위와 한 변 */
export interface Box {
  x: number;
  y: number;
  size: number;
}

const cache = new Map<string, HTMLImageElement>();
const img = (uri: string): HTMLImageElement => {
  let i = cache.get(uri);
  if (!i) {
    i = new Image();
    i.src = uri;
    cache.set(uri, i);
  }
  return i;
};

const PAW: [number, number, number, number, string, string, string][] = [
  [88, 187, 27, 14, '#ffebd7', '#ecc4a7', '#c99078'],
  [113, 201, 22, 15, '#fff8ef', '#f4decf', '#cfae9d'],
  [108, 178, 21, 14, '#fffaf0', '#f5ded0', '#c99983'],
  [98, 217, 15, 12, '#fff2df', '#e9cebb', '#bd9786'],
  [112, 180, 27, 17, '#ffe2b9', '#f9c181', '#cc874c'],
  [111, 181, 24, 16, '#fff2e4', '#f8d6bb', '#d89d7f'],
];

/** 친구의 앞발(친구 그림의 256px 좌표). front=false 는 배와 팔, true 는 딸기 앞의 발 */
function grip(ctx: CanvasRenderingContext2D, j: number, front: boolean, amount: number, mx: number, fy: number, reach: number, nibble: number): void {
  if (amount <= 0) return;
  const [cx, cy, span, r, light, fur, shade] = PAW[j];
  const cat = j === 3;
  ctx.save();
  ctx.globalAlpha = amount;
  const oval = (x: number, y: number, w: number, h: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, 7);
    ctx.fill();
  };
  if (!front) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, cat ? 0.92 : 0.58);
    const w = cat ? 28 : span + r + 3;
    const belly = ctx.createRadialGradient(0, 0, 0, 0, 0, w);
    belly.addColorStop(0, cat ? '#ffe4c9' : light);
    belly.addColorStop(0.76, cat ? '#e1bc9d' : fur);
    belly.addColorStop(1, shade + '00');
    oval(0, 0, w, w, belly);
    ctx.restore();
  }
  for (const d of [-1, 1]) {
    const x0 = cx + d * (cat ? 19 : span);
    const y0 = cy - [5, 12, 4, 20, 8, 8][j];
    // (1.94.0) 새 몸통에 맞춘 자리: 반쪽 딸기를 더 바짝 쥔다
    const x = x0 + (mx + d * (r + 2 + reach * 2 - 1.8 * nibble) - x0) * amount;
    const y = cy + (fy + 11 - 2 * nibble - 3 * reach - cy) * amount + d * 1.2;
    ctx.save();
    ctx.shadowColor = '#59231539';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 1;
    if (!front) {
      const w = cat ? 13 : r + 1;
      const grad = ctx.createLinearGradient(x0 - w, 0, x0 + w, 0);
      grad.addColorStop(0, cat ? '#352520' : shade);
      grad.addColorStop(0.46, cat ? '#614846' : fur);
      grad.addColorStop(1, cat ? '#392824' : shade);
      ctx.beginPath();
      ctx.moveTo(x0, Math.min(y0, y + 32));
      ctx.quadraticCurveTo(x0 + d * 6, (y + Math.min(y0, y + 32)) / 2, x, y);
      ctx.strokeStyle = grad;
      ctx.lineCap = 'round';
      ctx.lineWidth = w * 2;
      ctx.stroke();
    } else {
      if (!cat) ctx.shadowColor = 'transparent';
      ctx.translate(x, y);
      ctx.rotate(0.34 * d);
      const g = ctx.createRadialGradient(-0.36 * r, -0.45 * r, 0, 0, 0, r * 1.18);
      g.addColorStop(0, light);
      g.addColorStop(0.62, fur);
      g.addColorStop(1, shade);
      oval(0, 0, r * 1.05, r, g);
      ctx.shadowColor = 'transparent';
      if (j >= 3)
        for (const xx of [-0.27, 0.27]) {
          ctx.beginPath();
          ctx.moveTo(xx * r, -r * 0.88);
          ctx.lineTo(xx * r, -r * 0.54);
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = shade + '85';
          ctx.stroke();
        }
    }
    ctx.restore();
  }
  ctx.restore();
}

/** 시안의 기준 자리(잉수 416px 시트의 왼쪽 위, 친구 256px 시트의 왼쪽 위) */
const SQ0 = { x: 176, y: 120 };
const FR0 = { x: 545, y: 287 };

/** t초의 장면을 그린다. sq · fr 는 앱에서의 잉수 · 친구 자리(960×640 기준) */
export function drawDuet(c: CanvasRenderingContext2D, t: number, j: number, sq: Box, fr: Box, friendUri: string, dusty = false): boolean {
  const body = img(SNACK_ART.body);
  const paws = img(SNACK_ART.paws);
  const berry = img(SNACK_ART.strawberry);
  const pal = img(friendUri);
  // (1.94.0) 꼬질한 채 나눠 먹으면 몸통 바로 위에 얼룩을 그린다. 얼룩 그림이 준비되기 전에는 그리지 않는다(깨끗한 한 컷이 끼지 않게).
  const mask = dusty && SNACK_ART.bodyMask ? img(SNACK_ART.bodyMask) : null;
  if (![body, paws, berry, pal, ...(mask ? [mask] : [])].every((i) => i.complete && i.naturalWidth)) return false;
  const pi = Math.PI;
  const s = Math.sin;
  const step = (start: number, d: number) => 0.5 - 0.5 * Math.cos(pi * Math.min(1, Math.max(0, (t - start) / d)));
  const pass = step(1.12, 0.86);
  const split = step(0.8, 0.32);
  const eat = step(2.35, 0.53);
  const last = step(6.48, 0.46);
  const bite = step(3.25, 0.16) + step(4.35, 0.16) + step(5.5, 0.16);
  const chew = (1 - last) * eat;
  const beat = chew * s((t - 2.9) * pi * 3.6);
  const bob = 4 * beat + 2 * s(t * 4);
  const hop = 18 * s(pi * step(1.67, 0.64)) + 12 * s(pi * step(7.18, 0.5));
  const ks = sq.size / 416;
  const kf = fr.size / 256;
  const sqMap = (x: number, y: number): [number, number] => [sq.x + (x - SQ0.x) * ks, sq.y + (y - SQ0.y) * ks];
  const frMap = (x: number, y: number): [number, number] => [fr.x + (x - FR0.x) * kf, fr.y + (y - FR0.y) * kf];
  /** 시안의 좌표를 그대로 쓸 수 있게 잉수 자리 · 친구 자리로 옮겨 그린다 */
  const inSq = (fn: () => void) => {
    c.save();
    c.translate(sq.x, sq.y);
    c.scale(ks, ks);
    c.translate(-SQ0.x, -SQ0.y);
    fn();
    c.restore();
  };
  const inFr = (fn: () => void) => {
    c.save();
    c.translate(fr.x, fr.y);
    c.scale(kf, kf);
    c.translate(-FR0.x, -FR0.y);
    fn();
    c.restore();
  };
  const sprite = (im: HTMLImageElement, i: number, x: number, y: number, n: number) => c.drawImage(im, n * i, 0, n, n, x, y, n, n);
  const a = t < 1.12 ? 0 : t < 1.3 ? 1 : t < 1.51 ? 2 : t < 1.8 ? 1 : t < 2.5 ? 0 : t < 2.68 ? 1 : t < 2.84 ? 2 : t < 3.1 ? 3 : t < 6.95 ? 4 + Math.round(1 - s((t - 3.1) * 5.6)) : t < 7.18 ? 6 : t < 7.36 ? 7 : 8;
  const X = 176 + 17 * s(pi * step(0.85, 0.95));
  const Y = 120 + bob;
  const F = 545 - 9 * chew;
  let H = 287 - hop - 4 * beat;
  let h = t < 2.32 ? 0 : t < 6.98 ? Math.round(1 + Math.cos((t - 2.8) * 10)) : 0;
  inSq(() => {
    sprite(body, a, X, Y, 416);
    if (mask) sprite(mask, a, X, Y, 416);
  });
  const wave = (u: number, d: number) => s(pi * step(u, d));
  const v = (t - 2) * pi;
  const sniff = wave(2.02, 0.42) + wave(2.5, 0.42);
  let tilt = 0;
  if (j === 1) {
    h = t < 2.8 ? Math.round(2 * wave(1, 1.7)) : t < 6.95 ? 6 + (t > 5 ? 1 : 0) : 8;
    H = 286 - 6 * eat * s(v * 1.45) - hop * 0.3;
  }
  if (j === 2) {
    h = Math.round(2 * wave(0.92, 1) + 2 * wave(2, 1) + 5 * wave(3, 1.05) + 2 * wave(4.25, 1) + 5 * wave(5.6, 1.3) + 2 * wave(7, 1));
    H = 286 - hop - 6 * chew * s(v * 4.6);
  }
  if (j === 3) {
    h = Math.round(4 * wave(1.92, 1.15) + 4 * wave(3.9, 0.8) + 4 * wave(5.6, 0.9) + 2 * wave(7, 1));
    tilt = -0.12 * sniff;
    H = 286 + 6 * sniff - 3 * chew * s(v * 2);
  }
  if (j === 4) {
    h = Math.round(4 * wave(3.42, 0.86) + 2 * wave(1, 1) + 2 * wave(6, 1));
    H = 286 - 20 * wave(0.8, 0.62) - 33 * wave(1.46, 0.8) - 16 * wave(2.35, 0.65) - 8 * wave(3.48, 0.5) - 18 * wave(4.1, 0.58) - 10 * wave(7, 0.68);
  }
  if (j === 5) {
    h = Math.round(3 * wave(3.5, 0.65) + 3 * wave(5.55, 0.75) + 3 * wave(7.22, 0.55));
    tilt = 0.19 * wave(1.95, 1.25) - 0.08 * wave(3.2, 0.7);
    H = 286 - 3 * chew * s(v * 3);
  }
  h = Math.max(0, Math.min(8, h));
  const profile = [[86 - 4 * h, 133 + 10 * h, 188], [111, 117, 185], [108, 139, 179], [101, 122, 193], [105, 120, 182], [104, 119, 182]][j];
  /** 친구 그림 안(256px 좌표)에서 그린다: 기울기의 중심은 발치 */
  const inPal = (fn: () => void) =>
    inFr(() => {
      c.translate(F + 128, H + 230);
      c.rotate(tilt);
      c.translate(-128, -230);
      fn();
    });
  inPal(() => sprite(pal, h, 0, 0, 256));
  const size = (1 - 0.162 * bite) * (1 - last);
  const bx = X + [180, 180, 181, 184, 187, 187, 185, 181, 180][a];
  const by = Y + [286, 259, 246, 247, 236, 252, 267, 280, 286][a];
  /** 딸기 반쪽. 지금 좌표계에서 (x, y)에 k배로 */
  const part = (x: number, y: number, r: number, k: number, right: boolean) => {
    if (k <= 0) return;
    c.save();
    c.translate(x, y);
    c.rotate(r);
    c.scale(k, k);
    c.beginPath();
    c.rect(right ? 0 : -45, -50, 45, 100);
    c.clip();
    c.drawImage(berry, 138, 241, 84, 91, -42, -45, 84, 91);
    c.restore();
  };
  // (1.94.0) 나눠 먹을 때만의 자리: 두 앞발 사이를 벌려 반쪽을 쥐고, 씹는 동안 볼의 흔들림을 따라간다(혼자 먹기와 공용 그림은 그대로)
  const gather = step(1.21, 0.52);
  const release = step(6.92, 0.28);
  const midX = bx + split * (2 + 3 * gather);
  const sway = [0, 0, 0, 0, 0, 12, 24, 0, 0][a] * chew;
  const midY = by - sway + chew * (5 - (1 - size) * 14);
  const edge = midX + split * (6 + 11 * gather) * size;
  if (t < 6.94) inSq(() => part(edge, midY, 0, size, false));
  const [mx, my, cy] = profile;
  const pace = [2.35, 2.55, 2.14, 2.96, 3.1, 3.08][j];
  const finish = [6.48, 6.72, 6.1, 6.56, 3.64, 6.74][j];
  const lift = step(pace, 0.45);
  const gone = step(finish, 0.36);
  const up = lift * (1 - gone);
  const nibble = j === 4 ? 0 : [0, 1, 2].reduce((n, i) => n + step(pace + 0.62 + (i * (finish - pace - 0.85)) / 3, 0.18), 0);
  const fy = cy - 9 - (cy - my - 29) * lift - (j === 3 ? sniff * 26 : 0) + 4 * up * s(v * (j + 1));
  const fx = mx - 14 * (1 - 0.145 * nibble) * (1 - gone);
  const tx = F + 128 + (fx - 128) * Math.cos(tilt) - (fy - 230) * s(tilt);
  const ty = H + 230 + (fx - 128) * s(tilt) + (fy - 230) * Math.cos(tilt);
  const hold = step(1.42, 0.48) * (1 - step(finish + 0.25, 0.47));
  const layer = (front: boolean) => inPal(() => grip(c, j, front, hold, mx, fy, 1 - step(1.85, 0.22), nibble));
  layer(false);
  if (gone < 1) {
    // 건너가는 반쪽: 잉수 자리에서 떠나 친구 자리에 닿는다(두 자리의 크기가 달라 사이를 잇는다).
    const [ax, ay] = sqMap(bx + 15 * split, by - 3 * split);
    const [qx, qy] = frMap(tx, ty);
    const k = ks * (1 - pass) + kf * pass;
    part(ax * (1 - pass) + qx * pass, ay * (1 - pass) + qy * pass - 79 * s(pi * pass) * k, -0.52 * s(pi * pass) + tilt * pass, (1 - 0.23 * pass) * (1 - 0.145 * nibble) * (1 - gone) * k, true);
  }
  layer(true);
  // 앞발: 왼쪽 · 오른쪽 조각을 따로 옮겨 반쪽을 쥔 간격을 맞춘다. 씹는 동안 앞발은 4번 칸에 머문다(볼은 그대로 움직인다)
  inSq(() => {
    const rest = 1 - release;
    const pinch = split * (1 - size);
    const left = rest * (split * (3 + 6 * gather) + 8 * pinch);
    const right = rest * (6 - 8 * split + 13 * gather + 9 * pinch);
    const rise = rest * (chew * 4 + pinch * 8);
    const handFrame = t >= 3.1 && t < 7.08 ? 4 : a;
    c.drawImage(paws, 416 * handFrame, 0, 183, 416, X + left, Y - rise, 183, 416);
    c.drawImage(paws, 416 * handFrame + 183, 0, 233, 416, X + 183 - right, Y - rise, 233, 416);
  });
  // 마지막의 하트 셋: 둘 사이에서 떠오른다.
  const [hx0, hy0] = sqMap(490, 351);
  const mid = (hx0 + frMap(490, 351)[0]) / 2;
  for (let i = 0; i < 3; i++) {
    const p = step(6.85 + 0.23 * i, 1.8);
    if (!p || p === 1) continue;
    c.save();
    c.translate(mid + (42 * i + 9 * s(p * 6)) * ks, hy0 - (185 * p + 18 * (i % 2)) * ks);
    c.scale(1.4 * s(p * pi) * ks, 1.4 * s(p * pi) * ks);
    c.fillStyle = ['#f5445c', '#ff8297', '#e93650'][i];
    c.strokeStyle = '#fff3da';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 13);
    c.bezierCurveTo(-32, -6, -10, -21, 0, -10);
    c.bezierCurveTo(10, -21, 32, -6, 0, 13);
    c.fill();
    c.stroke();
    c.restore();
  }
  return true;
}

/** 서재 위에 올리는 투명한 그림판. at 부터 재생하고, 끝나거나 화면에서 빠지면 멈춘다. still 이면 정지 장면 한 장 */
export function duetLayer(j: number, at: number, sq: Box, fr: Box, friendUri: string, still: boolean, dusty = false): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.className = 'duet';
  cv.width = 960 * 2;
  cv.height = 640 * 2;
  cv.setAttribute('aria-hidden', 'true');
  cv.dataset.friend = String(j);
  if (dusty) cv.dataset.dusty = '1';
  const c = cv.getContext('2d');
  if (!c) return cv;
  const frame = () => {
    const t = still ? 3.2 : Math.min(DUET_MS / 1000, (Date.now() - at) / 1000);
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, 960, 640);
    const ok = drawDuet(c, t, j, sq, fr, friendUri, dusty);
    cv.dataset.t = t.toFixed(2);
    if (ok) cv.dataset.drawn = '1';
    // 그림이 아직 준비되지 않았으면 다음 차례에 다시 그린다. 정지 장면은 한 번 그리면 끝이다.
    if (cv.isConnected && (!ok || (!still && t < DUET_MS / 1000))) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return cv;
}
