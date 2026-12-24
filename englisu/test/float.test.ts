import { describe, expect, it } from 'vitest';
import { scriptFor, type FloatState } from '../src/float/lines';

const base: FloatState = { today: '2026-06-10', hour: 14, studied: false, goalMet: false, week: false, winter: false, sidetracked: false, playful: false };
const s = (over: Partial<FloatState>) => scriptFor({ ...base, ...over });

describe('플로팅 잉수의 표정과 대사', () => {
  it('학습 전에는 배고픈 잉수, 도중에는 읽는 잉수', () => {
    expect(s({})).toMatchObject({ mood: 'hungry', auto: true });
    expect(s({}).lines[0]).toBe('잉잉… 오늘 한 문장만 같이 읽자!');
    expect(s({ studied: true })).toMatchObject({ mood: 'reading' });
  });
  it('우선순위: 심야 → 달성 순간 → 기념일 → 시즌 → 평상시', () => {
    expect(s({ hour: 3, goalMet: true, today: '2026-12-25' }).mood).toBe('sleep');
    expect(s({ goalMet: true, week: true, today: '2026-12-25' }).mood).toBe('complete');
    expect(s({ goalMet: true, today: '2026-12-25' }).mood).toBe('reward');
    expect(s({ today: '2026-12-25', winter: true }).lines[0]).toBe('메리 크리스마스! 오늘은 내가 선물이야!');
    expect(s({ today: '2026-12-31', winter: true }).lines[0]).toBe('올해도 덕질하느라 수고했어.');
    expect(s({ today: '2027-01-01', winter: true }).lines[0]).toBe('올해 첫 문장, 나랑 같이 읽을래?');
    expect(s({ today: '2026-12-20', winter: true }).lines).toContain('크리스마스 선물은 도토리로 부탁해!');
  });
  it('완료한 뒤와 심야에는 학습을 권하지 않고 자동 말풍선도 없다', () => {
    for (const st of [s({ goalMet: true }), s({ goalMet: true, week: true }), s({ hour: 2 })]) {
      expect(st.auto).toBe(false);
      expect(st.lines.join(' ')).not.toMatch(/읽자|채워 볼래|금방이야|조금만 더/);
    }
  });
  it('장난 대사는 켠 사람에게만, 순환 대사의 끝에 붙는다(자동 말풍선의 첫 대사가 아니다)', () => {
    expect(s({}).lines.join()).not.toContain('연애');
    const p = s({ playful: true });
    expect(p.lines[p.lines.length - 1]).toBe('영어로 연애하면서 영어 공부는 언제 해?');
    expect(p.lines[0]).not.toContain('연애');
  });
  it('공부 빼고 다 잘해·본말전도를 해금한 날의 대사', () => {
    expect(s({ sidetracked: true })).toMatchObject({ mood: 'wrong' });
    expect(s({ sidetracked: true }).lines[0]).toBe('나 영어 선생님으로 취직한 거 맞지…?');
  });
});
