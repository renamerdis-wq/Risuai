/**
 * 플로팅 잉수의 표정과 대사(v0.5 4장). 전부 기기 안의 문구이고 AI 요청은 없다.
 * 채팅 내용을 보지 않으므로, 대화를 지켜봤다는 인상을 주는 말은 쓰지 않는다.
 */
import type { LocalDate } from '../core/types';

export interface FloatState {
  today: LocalDate;
  /** 0~23 */
  hour: number;
  /** 오늘 한 장 이상 완료했는지 */
  studied: boolean;
  /** 오늘의 도장을 받았는지 */
  goalMet: boolean;
  /** 오늘의 도장이 7개 연속의 일곱째인지 */
  week: boolean;
  /** 겨울 시즌인지 */
  winter: boolean;
  /** 오늘 '공부 빼고 다 잘해' 또는 '본말전도'를 해금했는지 */
  sidetracked: boolean;
  /** 장난 대사를 켰는지 */
  playful: boolean;
  /** 돌봄 상태(v0.6): 작은 배너에서는 얼굴과 자세, 눌렀을 때의 첫 대사만 바꾼다. 돌봄은 홈 서재에서 한다 */
  care?: { pose: string; line: string };
}

export type FloatMood = 'hungry' | 'reading' | 'reward' | 'complete' | 'sleep' | 'thinking' | 'wrong' | 'idle';
export interface FloatScript {
  mood: FloatMood;
  /** 누를 때마다 차례로 보여줄 대사 */
  lines: string[];
  /** 자동 말풍선을 띄워도 되는 상태인지(미완료이고 심야가 아닐 때만) */
  auto: boolean;
}

const md = (d: LocalDate) => d.slice(5);

/** 우선순위: 심야 → 달성 순간 → 기념일 → 시즌 → 평상시. (숨김은 이 함수 밖에서 가장 먼저 처리한다.) */
export function scriptFor(s: FloatState): FloatScript {
  const base0 = baseScript(s);
  // 심야가 가장 먼저다. 그다음 돌봄 상태가 얼굴·자세와 첫 대사를 바꾼다. 자동 말풍선의 한도(하루 1회)는 그대로 함께 쓴다.
  if (s.hour < 6 || !s.care || s.care.pose === 'normal') return base0;
  const mood: FloatMood = s.care.pose === 'asleep' || s.care.pose === 'curled' || s.care.pose === 'tired' ? 'sleep' : s.care.pose.startsWith('hungry') || s.care.pose === 'dirty' ? 'hungry' : s.care.pose === 'grin' ? 'idle' : 'thinking';
  return { mood, lines: s.care.line ? [s.care.line, ...base0.lines] : base0.lines, auto: base0.auto };
}

function baseScript(s: FloatState): FloatScript {
  if (s.hour < 6) return { mood: 'sleep', lines: ['난 먼저 잘게. 내일 또 만나자…'], auto: false };
  if (s.goalMet) {
    // 완료한 뒤에는 학습을 권하는 말을 하지 않는다.
    if (s.week) return { mood: 'complete', lines: ['일주일이나 나랑 놀아 줬어!', '도장 일곱 개, 반짝반짝해!'], auto: false };
    return { mood: 'reward', lines: ['냠냠… 오늘 도토리 맛있다!', '오늘 몫은 다 했어. 푹 쉬어!'], auto: false };
  }
  const urge = s.studied ? ['아까 그 문장, 이번엔 네가 채워 볼래?', '조금만 더 하면 오늘 도장이야!'] : ['잉잉… 오늘 한 문장만 같이 읽자!', '한 장이면 돼. 금방이야!'];
  const base: FloatMood = s.studied ? 'reading' : 'hungry';
  if (md(s.today) === '12-25') return { mood: 'idle', lines: ['메리 크리스마스! 오늘은 내가 선물이야!', ...urge], auto: true };
  if (md(s.today) === '12-31') return { mood: 'idle', lines: ['올해도 덕질하느라 수고했어.', ...urge], auto: true };
  if (md(s.today) === '01-01') return { mood: 'idle', lines: ['올해 첫 문장, 나랑 같이 읽을래?', ...urge.slice(1)], auto: true };
  if (s.sidetracked) return { mood: 'wrong', lines: ['나 영어 선생님으로 취직한 거 맞지…?', ...urge], auto: true };
  const lines = [...urge];
  if (s.winter) lines.splice(1, 0, '크리스마스 선물은 도토리로 부탁해!');
  // 장난 대사는 켠 사람에게만, 눌렀을 때 순환하는 대사 끝에 붙인다(자동으로는 내지 않는다).
  if (s.playful) lines.push('영어로 연애하면서 영어 공부는 언제 해?');
  return { mood: s.winter && !s.studied ? 'hungry' : base, lines, auto: true };
}
