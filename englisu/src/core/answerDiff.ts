/**
 * 오답에서 어디가 다른지 보여 주는 비교 줄(기기에서만 계산한다. 채점 결과는 바꾸지 않는다).
 * - 내가 쓴 단어 가운데 맞는 것은 그대로, 빠진 자리는 ＋, 필요 없는 단어는 취소선, 순서·철자는 따로 알린다.
 * - 정답의 글자는 드러내지 않는다(빠진 단어가 무엇인지, 첫 글자·길이도 알려 주지 않는다). 힌트로 세지 않는다.
 * - 반복되는 단어처럼 위치가 모호하면 단정하지 않고 확실한 범위만 말한다. 말할 것이 없으면 undefined.
 */
import { normalizeAnswer } from './text';

export type DiffKind = 'ok' | 'miss' | 'extra' | 'swap' | 'spell';
export interface DiffTok {
  kind: DiffKind;
  /** 내가 쓴 단어(miss 에는 없다) */
  text?: string;
}
export interface AnswerDiff {
  tokens: DiffTok[];
  /** 색 없이도 읽을 수 있는 한 문장 */
  line: string;
}

const NUM = ['', '한', '두', '세', '네', '다섯', '여섯'];
const count = (n: number) => `${NUM[n] || n} 단어`;
/** 영어 단어 뒤의 은/는: 끝소리를 알 수 없으니 끝 글자가 모음이면 '는', 아니면 '은' */
const topic = (w: string) => w + (/[aeiouy]$/i.test(w) ? '는' : '은');

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : Infinity);
  return d[a.length][b.length];
}
const nearWord = (a: string, b: string) => a !== b && Math.max(a.length, b.length) >= 4 && editDistance(a, b) <= (Math.max(a.length, b.length) >= 7 ? 2 : 1);

/** 자리 말: 맨 앞 · 맨 뒤 · N번째 */
const place = (i: number, total: number) => (i === 0 ? '맨 앞에' : i >= total - 1 ? '맨 뒤에' : `${NUM[i + 1] || i + 1} 번째 자리에`);

export function diffAnswer(input: string, target: string): AnswerDiff | undefined {
  // 문장부호는 비교하지 않는다(끝의 마침표·쉼표·따옴표 때문에 다르다고 하지 않는다).
  const words = (v: string) => normalizeAnswer(v).split(' ').map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  const a = words(input);
  const t = words(target);
  if (!a.length || t.length < 2 || a.join(' ') === t.join(' ')) return undefined;
  const dup = (w: string[]) => new Set(w).size !== w.length;
  const sameBag = a.length === t.length && [...a].sort().join(' ') === [...t].sort().join(' ');

  // 순서만 다른 경우
  if (sameBag) {
    if (dup(t)) return { tokens: [], line: '단어의 순서를 다시 살펴볼까요?' };
    const off = a.map((w, i) => (w === t[i] ? -1 : i)).filter((i) => i >= 0);
    if (off.length === 2 && off[1] === off[0] + 1) {
      const tokens: DiffTok[] = [];
      a.forEach((w, i) => {
        if (i === off[0]) tokens.push({ kind: 'swap' }); // 바뀐 두 단어 바로 앞에 표시한다
        tokens.push({ kind: 'ok', text: w });
      });
      const where = off[1] === a.length - 1 ? '마지막 두 단어' : off[0] === 0 ? '처음 두 단어' : `${NUM[off[0] + 1] || off[0] + 1}번째와 ${NUM[off[1] + 1] || off[1] + 1}번째 단어`;
      return { tokens, line: `${where}의 순서를 바꿔 볼까요?` };
    }
    return { tokens: [], line: '단어의 순서를 다시 살펴볼까요?' };
  }
  // 반복되는 단어가 있으면 어느 것이 맞은 것인지 단정할 수 없다.
  if (dup(t) || dup(a)) return { tokens: [], line: a.length < t.length ? `${count(t.length - a.length)}가 더 필요해요. 어디에 들어갈지 살펴볼까요?` : a.length > t.length ? '필요 없는 단어가 있는지 살펴볼까요?' : '단어를 다시 살펴볼까요?' };

  // 가장 긴 공통 순서를 맞춘다.
  const L = Array.from({ length: a.length + 1 }, () => Array(t.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = t.length - 1; j >= 0; j--) L[i][j] = a[i] === t[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  if (!L[0][0] && !a.some((w) => t.some((x) => nearWord(w, x)))) return undefined; // 겹치는 것이 없으면 위치를 말할 수 없다
  type Op = { k: 'ok' | 'miss' | 'extra'; w: string; ti: number };
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < t.length) {
    if (i < a.length && j < t.length && a[i] === t[j]) ops.push({ k: 'ok', w: a[i++], ti: j++ });
    else if (j < t.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) ops.push({ k: 'miss', w: t[j], ti: j++ });
    else ops.push({ k: 'extra', w: a[i++], ti: j });
  }
  // 같은 자리에서 하나씩 바뀐 것: 철자가 가까우면 철자, 아니면 그 단어를 바꾸라고만 한다.
  const tokens: DiffTok[] = [];
  const said: string[] = [];
  const misses: number[] = [];
  const extras: string[] = [];
  for (let k = 0; k < ops.length; k++) {
    const o = ops[k];
    const n = ops[k + 1];
    const pair = n && ((o.k === 'miss' && n.k === 'extra') || (o.k === 'extra' && n.k === 'miss')) ? (o.k === 'extra' ? [o, n] : [n, o]) : undefined;
    if (pair) {
      const [ex, mi] = pair;
      if (nearWord(ex.w, mi.w)) {
        tokens.push({ kind: 'spell', text: ex.w });
        said.push(`${mi.ti === t.length - 1 ? '마지막' : mi.ti === 0 ? '첫' : (NUM[mi.ti + 1] || mi.ti + 1) + ' 번째'} 단어의 철자를 살펴볼까요?`);
      } else {
        tokens.push({ kind: 'extra', text: ex.w });
        said.push(`${topic(ex.w)} 다른 단어로 바꿔 볼까요?`);
      }
      k++;
      continue;
    }
    if (o.k === 'ok') tokens.push({ kind: 'ok', text: o.w });
    else if (o.k === 'miss') {
      tokens.push({ kind: 'miss' });
      misses.push(o.ti);
    } else {
      tokens.push({ kind: 'extra', text: o.w });
      extras.push(o.w);
    }
  }
  if (misses.length) {
    const together = misses.every((m, x) => x === 0 || m === misses[x - 1] + 1);
    said.unshift(together ? `${place(misses[0], t.length - (misses.length - 1))} ${count(misses.length)}가 빠졌어요.` : `${count(misses.length)}가 빠졌어요. ＋ 자리를 살펴볼까요?`);
  }
  if (extras.length) said.push(extras.length === 1 ? `${topic(extras[0])} 빼고 다시 써 볼까요?` : '필요 없는 단어를 빼고 다시 써 볼까요?');
  if (!said.length) return undefined;
  return { tokens, line: said.join(' ') };
}
