import { describe, expect, it } from 'vitest';
import { DUET_FRIENDS, DUET_MS, duetLines } from '../src/ui/duet';

describe('딸기 한 알, 두 입', () => {
  it('친구 여섯 종의 차례가 시안과 같고, 대사는 시간 순서이며 9.4초 안에 있다', () => {
    expect(DUET_FRIENDS).toEqual(['friend.hedge', 'friend.lamb', 'friend.bunny', 'friend.cat', 'friend.retriever', 'friend.maltipoo']);
    for (let j = 0; j < 6; j++) {
      const l = duetLines(j);
      expect(l[0]).toEqual([0, '반쪽은 네 거야!']);
      expect(l[l.length - 1]).toEqual([6.85, '우리 둘 다 딸기 코야!']);
      expect(l.map((x) => x[0])).toEqual([...l.map((x) => x[0])].sort((a, b) => a - b));
      expect(l.every((x) => x[0] * 1000 < DUET_MS && x[1].length > 0)).toBe(true);
    }
    expect(duetLines(3).map((x) => x[1])).toEqual(['반쪽은 네 거야!', '킁킁…', '살짝, 냠!', '우리 둘 다 딸기 코야!']);
  });
  it('대사에 고정된 이름이 없다', () => {
    const all = [0, 1, 2, 3, 4, 5].flatMap((j) => duetLines(j).map((x) => x[1])).join(' ');
    for (const name of ['밤송이', '몽실이', '모찌', '까망이', '누렁이', '솜솜이']) expect(all).not.toContain(name);
  });
});
