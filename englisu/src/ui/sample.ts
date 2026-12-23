import type { AppData, Card, Sentence } from '../core/types';

/** 첫 실행용 가상 예문. 채팅 접근이나 모델 설정 없이 한 장을 끝까지 풀 수 있다. */
export const SAMPLE_WORK = '잉글리수 예문';
const EN = 'He let out a sigh and put the phone down.';

export function ensureSample(data: AppData, at: string): Card {
  let s = data.sentences.find((x) => x.sample);
  if (!s) {
    s = { id: 's_sample', en: EN, ko: '그는 한숨을 내쉬고 전화기를 내려놓았다.', koSource: 'existing', link: 'confirmed', work: SAMPLE_WORK, savedAt: at, sample: true } satisfies Sentence;
    data.sentences.push(s);
  }
  let c = data.cards.find((x) => x.sentenceId === s!.id);
  if (!c) {
    const start = EN.indexOf('let out a sigh');
    c = {
      id: 'c_sample',
      sentenceId: s.id,
      start,
      end: start + 'let out a sigh'.length,
      answer: 'let out a sigh',
      meaningKo: '한숨을 내쉬다',
      hintKo: '뒤에 오는 a sigh가 단서예요. 한숨을 내쉬는 동작을 떠올려 보세요.',
      usageKo: '여기서 let out은 소리를 내는 동작을 나타내요. sigh와 함께 쓰는 동사를 덩어리로 기억해요.',
      register: 'neutral',
      choice: { start, end: start + 'let out'.length, correct: 'let out', options: ['let out', 'put down', 'picked up'] },
      alternates: ['gave a sigh', 'heaved a sigh'],
      source: 'sample',
      active: true,
      known: false,
      createdAt: at,
      srs: { stage: -1 },
    };
    data.cards.push(c);
  }
  return c;
}
