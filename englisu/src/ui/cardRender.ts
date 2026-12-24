/**
 * 자랑 카드 그리기. 미리보기와 저장본이 이 함수 하나로 그려진다(화면을 갈무리하지 않는다).
 * 무늬·테두리·책갈피는 모두 코드로 그린다. 글꼴은 기기의 글꼴을 쓴다.
 * 받는 것은 숫자와 이미 걸러진 문구·그림뿐이다.
 */
import type { CardRatio, CardTheme } from '../core/shareCard';
import { CARD_SIZE } from '../core/shareCard';

export interface CardView {
  theme: CardTheme;
  themeName: string;
  ratio: CardRatio;
  /** 첫 번째가 대표 숫자 */
  stats: { label: string; value: number; unit: string }[];
  title?: string;
  badge?: CanvasImageSource;
  /** 잉수 그림과 그 안에서 쓸 영역(스프라이트 시트의 한 컷) */
  mascot?: { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number };
  line?: string;
}

const FONT = 'Pretendard,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,-apple-system,"Segoe UI",sans-serif';
const PALETTE = {
  strawberry: { paper: '#FFF9F5', check: '#FFD8DF', cross: '#FFBECF', edge: '#F5A6B8', hero: '#A74465', body: '#654451', accent: '#8B6FD6' },
  cream: { paper: '#FFF8E9', edge: '#E9CFAC', ribbon: '#9671B9', accent: '#E9AD45', hero: '#704A91', body: '#594438' },
} as const;

const num = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 너비에 맞게 글자 크기를 줄여 정한다. */
function fit(c: CanvasRenderingContext2D, text: string, maxW: number, size: number, min: number, weight = 800): number {
  let s = size;
  for (; s > min; s -= 2) {
    c.font = `${weight} ${s}px ${FONT}`;
    if (c.measureText(text).width <= maxW) break;
  }
  c.font = `${weight} ${s}px ${FONT}`;
  return s;
}

/** 두 줄까지 나눈다(띄어쓰기에서 먼저 끊고, 안 되면 글자에서 끊는다). 넘치면 줄여서 맞춘다. */
export function wrap2(measure: (s: string) => number, text: string, maxW: number): string[] {
  if (measure(text) <= maxW) return [text];
  const words = text.split(' ');
  let best = -1;
  for (let i = 1; i < words.length; i++) if (measure(words.slice(0, i).join(' ')) <= maxW) best = i;
  if (best > 0) return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  let cut = text.length - 1;
  while (cut > 1 && measure(text.slice(0, cut)) > maxW) cut--;
  return [text.slice(0, cut), text.slice(cut)];
}

function gingham(c: CanvasRenderingContext2D, w: number, h: number): void {
  const p = PALETTE.strawberry;
  const cell = 54;
  c.fillStyle = p.paper;
  c.fillRect(0, 0, w, h);
  c.fillStyle = p.check;
  for (let x = 0; x < w; x += cell * 2) c.fillRect(x, 0, cell, h);
  for (let y = 0; y < h; y += cell * 2) c.fillRect(0, y, w, cell);
  c.fillStyle = p.cross;
  for (let x = 0; x < w; x += cell * 2) for (let y = 0; y < h; y += cell * 2) c.fillRect(x, y, cell, cell);
}

function frame(c: CanvasRenderingContext2D, theme: CardTheme, w: number, h: number): void {
  if (theme === 'strawberry') {
    const p = PALETTE.strawberry;
    gingham(c, w, h);
    // 둥근 크림색 종이와 연한 그림자
    c.save();
    c.shadowColor = 'rgba(167,68,101,.16)';
    c.shadowBlur = 28;
    c.shadowOffsetY = 8;
    c.fillStyle = p.paper;
    roundRect(c, 46, 46, w - 92, h - 92, 54);
    c.fill();
    c.restore();
    c.strokeStyle = p.edge;
    c.lineWidth = 3;
    roundRect(c, 46, 46, w - 92, h - 92, 54);
    c.stroke();
    // 얇은 분홍 스티치
    c.save();
    c.setLineDash([16, 12]);
    c.lineCap = 'round';
    c.lineWidth = 3;
    roundRect(c, 68, 68, w - 136, h - 136, 38);
    c.stroke();
    c.restore();
  } else {
    const p = PALETTE.cream;
    c.fillStyle = p.paper;
    c.fillRect(0, 0, w, h);
    // 꿀색 이중 테두리
    c.strokeStyle = p.edge;
    c.lineWidth = 8;
    roundRect(c, 34, 34, w - 68, h - 68, 44);
    c.stroke();
    c.lineWidth = 3;
    roundRect(c, 56, 56, w - 112, h - 112, 30);
    c.stroke();
    // 오른쪽 위에서 내려오는 보라색 리본 책갈피(끝은 V자)
    const bx = w - 208;
    const bw = 78;
    const bh = 232;
    c.save();
    c.shadowColor = 'rgba(89,68,56,.18)';
    c.shadowBlur = 14;
    c.shadowOffsetY = 5;
    c.fillStyle = p.ribbon;
    c.beginPath();
    c.moveTo(bx, 0);
    c.lineTo(bx + bw, 0);
    c.lineTo(bx + bw, bh);
    c.lineTo(bx + bw / 2, bh - 34);
    c.lineTo(bx, bh);
    c.closePath();
    c.fill();
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.45)';
    c.lineWidth = 2;
    c.setLineDash([8, 8]);
    c.beginPath();
    c.moveTo(bx + 12, 0);
    c.lineTo(bx + 12, bh - 30);
    c.moveTo(bx + bw - 12, 0);
    c.lineTo(bx + bw - 12, bh - 30);
    c.stroke();
    c.setLineDash([]);
  }
}

/** 카드를 그린다. 캔버스 크기는 비율에 맞춰 이 함수가 정한다. */
export function drawCard(canvas: HTMLCanvasElement, v: CardView): void {
  const { w, h } = CARD_SIZE[v.ratio];
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d')!;
  const p = PALETTE[v.theme];
  c.textBaseline = 'alphabetic';
  frame(c, v.theme, w, h);

  const M = 112; // 글과 그림의 바깥 여백(72px 이상)
  const tall = v.ratio === 'portrait';
  const hasMascot = !!v.mascot;
  const center = !hasMascot;
  const colW = hasMascot ? 520 : w - M * 2;
  const x0 = M;
  const tx = center ? w / 2 : x0;
  c.textAlign = center ? 'center' : 'left';

  // 머리말: 이름과 테마
  c.fillStyle = p.body;
  c.textAlign = 'left';
  c.font = `800 34px ${FONT}`;
  c.fillText('EngliSu', x0, M + 30);
  if (v.theme === 'strawberry') {
    c.textAlign = 'right';
    c.font = `700 28px ${FONT}`;
    c.globalAlpha = 0.8;
    c.fillText(v.themeName, w - M, M + 30);
    c.globalAlpha = 1;
  } else {
    c.font = `700 28px ${FONT}`;
    c.globalAlpha = 0.8;
    c.fillText(`· ${v.themeName}`, x0 + 150, M + 30);
    c.globalAlpha = 1;
  }
  c.textAlign = center ? 'center' : 'left';

  // 칭호·기록 묶음은 머리말과 한마디 사이의 가운데에 둔다. 먼저 높이를 재고(그리지 않는 캔버스), 그 다음에 그린다.
  const top = M + 70;
  const bottom = h - M - (v.line ? 70 : 0);
  const content = (c: CanvasRenderingContext2D, y0: number): number => {
    let y = y0;
    c.textAlign = center ? 'center' : 'left';
    if (v.title) {
    const bs = v.badge ? 104 : 0;
    const gap = v.badge ? 22 : 0;
    const maxW = (center ? w - M * 2 : w - M * 2 - (v.theme === 'cream' ? 120 : 0)) - bs - gap;
    let size = 50;
    c.font = `800 ${size}px ${FONT}`;
    let lines = wrap2((s) => c.measureText(s).width, v.title, maxW);
    while (size > 32 && lines.some((l) => c.measureText(l).width > maxW)) {
      size -= 2;
      c.font = `800 ${size}px ${FONT}`;
      lines = wrap2((s) => c.measureText(s).width, v.title, maxW);
    }
    const textW = Math.max(...lines.map((l) => c.measureText(l).width));
    const blockW = bs + gap + textW;
    const bx = center ? (w - blockW) / 2 : x0;
    const blockH = Math.max(bs, lines.length * size * 1.25);
    if (v.badge) c.drawImage(v.badge, bx, y + (blockH - bs) / 2, bs, bs);
    c.fillStyle = p.body;
    c.textAlign = 'left';
    lines.forEach((l, i) => c.fillText(l, bx + bs + gap, y + (blockH - lines.length * size * 1.25) / 2 + size * (1 + i * 1.25) - 4));
    c.textAlign = center ? 'center' : 'left';
    y += blockH + (tall ? 70 : 44);
  }

  // 기록: 첫 번째가 가장 크다. 하나만 남기면 더 키운다.
  const [hero, ...rest] = v.stats;
  if (hero) {
    const only = rest.length === 0;
    c.fillStyle = p.body;
    c.font = `700 ${only ? 44 : 38}px ${FONT}`;
    y += only ? 60 : 44;
    c.fillText(hero.label, tx, y);
    const value = num(hero.value);
    const unitSize = only ? 72 : 60;
    c.font = `800 ${unitSize}px ${FONT}`;
    const unitW = c.measureText(hero.unit).width + 14;
    const size = fit(c, value, colW - unitW, only ? 230 : 176, 84, 800);
    const vw = c.measureText(value).width;
    y += size * 0.92 + 8;
    const left = center ? (w - (vw + unitW)) / 2 : x0;
    c.textAlign = 'left';
    c.fillStyle = p.hero;
    c.fillText(value, left, y);
    c.font = `800 ${unitSize}px ${FONT}`;
    c.fillText(hero.unit, left + vw + 14, y);
    c.textAlign = center ? 'center' : 'left';
    y += tall ? 54 : 40;
  }
  // 작은 장식선
  c.fillStyle = v.theme === 'cream' ? PALETTE.cream.accent : PALETTE.strawberry.edge;
  if (rest.length) {
    const lw = 72;
    roundRect(c, center ? w / 2 - lw / 2 : x0, y - 14, lw, 6, 3);
    c.fill();
    y += tall ? 44 : 34;
  }
  for (const s of rest) {
    const text = `${num(s.value)}${s.unit}`;
    c.font = `700 36px ${FONT}`;
    c.fillStyle = p.body;
    if (center) {
      const lw = c.measureText(s.label + '  ').width;
      c.font = `800 44px ${FONT}`;
      const vw = c.measureText(text).width;
      const left = (w - (lw + vw)) / 2;
      c.textAlign = 'left';
      c.font = `700 36px ${FONT}`;
      c.fillText(s.label, left, y + 30);
      c.font = `800 44px ${FONT}`;
      c.fillStyle = p.hero;
      c.fillText(text, left + lw, y + 30);
      c.textAlign = 'center';
    } else {
      c.fillText(s.label, x0, y + 30);
      c.font = `800 44px ${FONT}`;
      c.fillStyle = p.hero;
      fit(c, text, colW - 250, 44, 30, 800);
      c.fillText(text, x0 + 250, y + 30);
    }
    y += tall ? 74 : 62;
  }
    return y;
  };
  const probe = document.createElement('canvas').getContext('2d')!;
  const contentH = content(probe, 0);
  const start = top + Math.max(0, (bottom - top - contentH) / 2);
  // 잉수: 오른쪽, 묶음의 가운데 높이에 맞춘다. 세로형에서는 그림을 키운다.
  if (v.mascot) {
    const ms = tall ? 500 : 440;
    const mx = w - M - ms + 36;
    const my = Math.min(Math.max(top, start + contentH / 2 - ms / 2 + (v.title ? 40 : 0)), bottom - ms);
    c.save();
    c.fillStyle = v.theme === 'strawberry' ? 'rgba(167,68,101,.12)' : 'rgba(89,68,56,.12)';
    c.beginPath();
    c.ellipse(mx + ms / 2, my + ms * 0.95, ms * 0.3, ms * 0.045, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.drawImage(v.mascot.img, v.mascot.sx, v.mascot.sy, v.mascot.sw, v.mascot.sh, mx, my, ms, ms);
  }
  content(c, start);

  // 잉수의 한마디: 아래쪽
  if (v.line) {
    const text = `“${v.line}”`;
    c.fillStyle = p.body;
    fit(c, text, w - M * 2, 40, 28, 700);
    c.textAlign = 'center';
    c.globalAlpha = 0.92;
    c.fillText(text, w / 2, h - M - 6);
    c.globalAlpha = 1;
  }
}

/** data URI 그림을 읽는다. 실패하면 null(그 그림 없이 그린다). */
export function loadImage(uri: string | undefined): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!uri) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = uri;
  });
}
