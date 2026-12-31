/** (1.93.0) 간식 9종의 재생 순서가 전달받은 재생표(docs/snack-velvet/sequence.json)와 같고, 꼬질할 때는 얼룩을 그림 바로 위에 한 번만 얹는다 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { acornSteps, crackSteps, dustSteps, eatSteps, stepsMs, strainSteps } from '../src/ui/snack';
import { SNACK_ART } from '../src/ui/mascotAssets';

const seq: { id: string; ms: number; steps: { ms: number; layers: [string, number, boolean?][] }[] }[] = JSON.parse(readFileSync('docs/snack-velvet/sequence.json', 'utf8'));
const mine = (id: string) => (id === 'acorn' ? acornSteps() : id === 'walnut' ? [...strainSteps(), ...crackSteps()] : eatSteps(id));
const norm = (steps: { ms: number; layers: [string, number, boolean?][] }[]) => steps.map((s) => ({ ms: s.ms, layers: s.layers.map(([a, b, c]) => [a, b, !!c]) }));

describe('간식 9종', () => {
  it('아홉 가지 모두 재생표와 박자 · 겹치는 순서 · 칸이 같다', () => {
    expect(seq.map((x) => x.id)).toEqual(['acorn', 'sunflower', 'peanut', 'strawberry', 'apple', 'blueberry', 'walnut', 'chestnut', 'carrot']);
    for (const x of seq) {
      expect(norm(mine(x.id)), x.id).toEqual(norm(x.steps));
      expect(stepsMs(mine(x.id)), x.id).toBe(x.ms);
    }
  });
  it('꼬질할 때: 몸통 · 도토리 먹기 · 호두 깨기 바로 위에 같은 칸의 얼룩을 한 번 얹고, 먹이와 앞발은 그 위다. 박자는 그대로다', () => {
    for (const k of ['bodyMask', 'eatMask', 'walnutMask']) SNACK_ART[k] = 'data:,';
    for (const x of seq) {
      const clean = mine(x.id);
      const dusty = dustSteps(clean);
      expect(dusty.map((s) => s.ms)).toEqual(clean.map((s) => s.ms));
      dusty.forEach((s, i) => {
        const names = s.layers.map((l) => l[0]);
        for (const [base, mask] of [['body', 'bodyMask'], ['eat', 'eatMask'], ['walnut', 'walnutMask']]) {
          const at = names.indexOf(base);
          if (at < 0) { expect(names).not.toContain(mask); continue; }
          expect(names[at + 1], `${x.id} ${i}`).toBe(mask);
          expect(s.layers[at + 1][1]).toBe(s.layers[at][1]);
          expect(names.filter((n) => n === mask).length).toBe(1);
        }
        expect(s.layers.filter((l) => !/Mask$/.test(l[0]))).toEqual(clean[i].layers);
        if (names.includes('paws')) expect(names[names.length - 1]).toBe('paws');
      });
    }
    // 얼룩 그림이 없으면(그림 없이 빌드) 아무것도 얹지 않는다
    for (const k of ['bodyMask', 'eatMask', 'walnutMask']) delete SNACK_ART[k];
    expect(dustSteps(eatSteps('strawberry'))).toEqual(eatSteps('strawberry'));
  });
});
