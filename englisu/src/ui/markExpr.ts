/** 문장 안의 표현을 칠한다. 갈라진 표현(L21)은 핵심만 칠하고 사이의 목적어는 그대로 둔다. */
import { h } from './dom';
import { splitOf } from '../core/splitExpr';

export function markExpr(en: string, start: number, end: number, exprId?: string): (string | HTMLElement)[] {
  const split = splitOf(exprId, en, start, end);
  if (!split) return [en.slice(0, start), h('mark', en.slice(start, end)), en.slice(end)];
  const out: (string | HTMLElement)[] = [en.slice(0, start)];
  split.cores.forEach((c, i) => {
    out.push(h('mark.core', en.slice(c.start, c.end)));
    const next = split.cores[i + 1];
    if (next) out.push(en.slice(c.end, next.start));
  });
  out.push(en.slice(end));
  return out;
}
