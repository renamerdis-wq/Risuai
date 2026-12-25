/**
 * 꿀벌 배달부와 꼬마 탐정의 대기 동작(찌삐삐의 docs/picnic/closet136.html 을 옮김).
 * 새 그림 없이 옷 시트의 첫 칸 위에서 일부만 움직인다. 3.2초 주기.
 * - 꿀벌: 어깨는 그대로 두고 소매가 접히며 양 앞발과 꿀단지가 최대 5.5px 올라간다. 등 뒤의 원래 날개 끝만 가볍게 파닥인다. 배 줄무늬는 움직이지 않는다.
 * - 탐정: 몸과 발은 그대로 두고 꼬리 끝만 살랑이고, 돋보기 렌즈에 빛이 한 번 지나간다.
 * - 얼굴은 시트의 아홉 칸에서 눈 깜빡임만 가져온다.
 * 옷장 · 오늘 화면 · 잉수의 방의 평소 대기 모습에서만 쓴다. 동작 줄이기에서는 쓰지 않는다(정지 그림).
 */
export const MOVING_OUTFITS = ['bee', 'detective'];
const PERIOD = 3.2;

const ramp = (a: number, b: number, v: number) => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
// 원래 416px 그림의 좌표. 소매는 고정된 어깨에 겹친다.
const GRIP = 'M170 278 L170 271 Q172 269 170 265 C171 246 224 246 227 264 L225 270 Q229 272 227 278 L229 278 C239 255 269 273 264 294 Q261 304 250 306 Q239 317 223 308 Q219 317 199 317 Q179 317 174 308 Q160 317 144 306 Q132 303 130 294 C126 272 156 254 166 278 Z';
const KNIT = 'M127 285 Q138 267 160 270 L175 254 H221 L235 270 Q256 267 267 285 L263 307 C244 307 231 321 198 321 C162 321 151 307 131 307 Z';
const SLEEVES = 'M122 281 Q122 264 137 246 L139 244 H146 Q156 261 163 265 L169 279 L165 297 L135 300 Z M272 281 Q272 264 257 246 L255 244 H248 Q238 261 231 265 L225 279 L229 297 L259 300 Z';

/** 꿀벌: 꿀단지와 앞발을 들어 올린다(소매는 어깨와 소맷부리 사이에서 접힌다) */
function carry(ctx: CanvasRenderingContext2D, img: HTMLImageElement, a: number): void {
  const u = (1 - Math.cos(a)) / 2;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const lift = smooth(Math.min(1, u * 1.36));
  ctx.save();
  // 꿀단지 뒤의 어두운 니트 줄무늬를 되살린다(노란 밑단 위까지만).
  ctx.clip(new Path2D(KNIT));
  const wool = ctx.createLinearGradient(0, 270, 0, 321);
  wool.addColorStop(0, '#29100b');
  wool.addColorStop(1, '#532619');
  ctx.fillStyle = wool;
  ctx.fillRect(124, 246, 150, 84);
  ctx.strokeStyle = '#18060330';
  ctx.lineWidth = 1;
  for (let i = 130; i < 270; i += 3) {
    ctx.beginPath();
    ctx.moveTo(i, 280);
    ctx.lineTo(i, 322);
    ctx.stroke();
  }
  ctx.restore();
  const dy = 5.5 * lift;
  ctx.save();
  ctx.translate(0, 244);
  ctx.scale(1, 1 - dy / 36);
  ctx.translate(0, -244);
  ctx.clip(new Path2D(SLEEVES));
  ctx.drawImage(img, 0, 0, 416, 416, 0, 0, 416, 416);
  ctx.restore();
  ctx.save();
  ctx.translate(0, -dy);
  ctx.clip(new Path2D(GRIP));
  ctx.drawImage(img, 0, 0, 416, 416, 0, 0, 416, 416);
  ctx.restore();
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  if (r <= 0) return;
  c.save();
  c.translate(x, y);
  c.fillStyle = '#fff6b0';
  c.shadowColor = '#ffbb35';
  c.shadowBlur = 9;
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    c.lineTo(0, -r);
    c.quadraticCurveTo(1, 0, r, 0);
    c.rotate(Math.PI / 2);
  }
  c.fill();
  c.restore();
}

/** t초의 한 장면을 416×416 그림판에 그린다. */
export function drawOutfit(ctx: CanvasRenderingContext2D, img: HTMLImageElement, id: string, t: number): void {
  const bee = id === 'bee';
  const a = (t * Math.PI * 2) / PERIOD;
  const pulse = Math.pow(Math.max(0, Math.sin(a)), 2);
  ctx.clearRect(0, 0, 416, 416);
  ctx.drawImage(img, 0, 0, 416, 416, 0, 0, 416, 416);
  // 눈 깜빡임은 얼굴 안에서만.
  ctx.drawImage(img, 416 * (Math.floor(t * 5.625) % 9) + 104, 119, 190, 83, 104, 119, 190, 83);
  const x0 = bee ? 64 : 286;
  const y0 = bee ? 211 : 88;
  const w = bee ? 264 : 130;
  const h = bee ? 123 : 255;
  const frame = ctx.getImageData(x0, y0, w, h);
  const out = frame.data;
  const src = out.slice();
  const flutter = 5 * Math.sin(10 * a) * pulse;
  const swish = (11 * (1 - Math.cos(a))) / 2;
  for (let j = 1; j < h - 1; j++)
    for (let i = 1; i < w - 1; i++) {
      const x = i + x0;
      const y = j + y0;
      let delta: number;
      let stride: number;
      if (bee) {
        // 등 뒤 날개의 양 끝만 위아래로 떤다.
        delta = flutter * Math.max(ramp(136, 87, x), ramp(257, 310, x)) * ramp(211, 231, y) * ramp(307, 285, y);
        stride = w * 4;
      } else {
        // 꼬리 끝만 옆으로 살랑인다.
        delta = -swish * ramp(319, 366, x) * ramp(343, 165, y);
        stride = 4;
      }
      if (!delta) continue;
      const p = (j * w + i) * 4;
      const n = Math.floor(delta);
      const q = p + n * stride;
      const f = delta - n;
      if (q < 0 || q + stride + 3 >= src.length) continue;
      for (let m = 0; m < 4; m++) out[p + m] = src[q + m] * (1 - f) + src[q + stride + m] * f;
    }
  ctx.putImageData(frame, x0, y0);
  if (bee) carry(ctx, img, a);
  else {
    // 돋보기 렌즈를 지나는 빛과 작은 별 하나.
    ctx.save();
    ctx.translate(208 - 61, 416 - 166);
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(0.55);
    ctx.fillStyle = '#fffbe5b0';
    ctx.fillRect(-50 + 100 * pulse, -30, 6, 60);
    ctx.restore();
    star(ctx, 208 - 49, 416 - 182, 17 * Math.max(0, 1 - Math.abs(pulse - 0.68) * 4));
  }
}

const cache = new Map<string, HTMLImageElement>();

/** 옷 시트 한 장으로 움직이는 그림판을 만든다. 화면에서 빠지면 멈춘다. */
export function outfitCanvas(id: string, uri: string, since = Date.now()): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 416;
  cv.className = 'sprite outfit-cv';
  cv.dataset.mood = 'idle';
  cv.dataset.motion = id;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  let img = cache.get(uri);
  if (!img) {
    img = new Image();
    img.src = uri;
    cache.set(uri, img);
  }
  if (!ctx) return cv;
  let last = 0;
  let seen = false;
  const tick = (now: number) => {
    if (cv.isConnected) seen = true;
    else if (seen) return; // 화면에서 빠졌다
    // 초당 24칸 정도면 충분하다(화소를 직접 옮기므로 매 화면마다 그리지 않는다).
    if (now - last >= 40 && img!.complete && img!.naturalWidth) {
      last = now;
      drawOutfit(ctx, img!, id, (Date.now() - since) / 1000);
      cv.dataset.t = String(Math.round(((Date.now() - since) / 1000) * 100) / 100);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return cv;
}
