/** 학습용 번역의 표식 자리(찌삐삐 2.4.0 검수): 추천 · 뜻 확인 · 퀴즈가 모두 studyKoOf 하나를 쓴다 */
import { describe, expect, it } from 'vitest';
import { studyKoOf, validateResponse } from '../src/core/analysis';
import { validateSenseCheck, validateStudy } from '../src/core/senseCheck';

const mark = (raw: string, en = 'He was on his way there.') => { const r = studyKoOf(raw, en); return r ? (r.start === undefined ? `${r.ko}|-` : `${r.ko}|${r.ko.slice(r.start, r.end)}@${r.start}`) : null; };

describe('표식의 자리', () => {
  it('반복 음절: 표식이 있던 그 자리를 가리킨다(앞의 같은 글자가 아니라)', () => {
    expect(mark('그가 [[가]]는 길이었다.')).toBe('그가 가는 길이었다.|가@3');
    expect(mark('[[가]]는 길에 그가 가게에 갔다.')).toBe('가는 길에 그가 가게에 갔다.|가@0');
    expect(mark('그는 그 길을 [[그]]대로 갔다.')).toBe('그는 그 길을 그대로 갔다.|그@8');
  });
  it('공백 정리: 여러 칸 · 줄바꿈 · 표식 안쪽의 공백이 있어도 자리가 맞는다', () => {
    expect(mark('그가   손을  [[내밀고  있었다]].')).toBe('그가 손을 내밀고 있었다.|내밀고 있었다@6');
    expect(mark('그가 손을 [[ 내밀고 있었다 ]].')).toBe('그가 손을 내밀고 있었다 .|내밀고 있었다@6');
    expect(mark('  그가\n[[가]]는 길이었다.  ')).toBe('그가 가는 길이었다.|가@3');
    expect(mark('그가[[가]]는 길이었다.')).toBe('그가가는 길이었다.|가@2');
  });
  it('인용부호: 양끝의 따옴표를 떼어도 자리가 맞고, 글 안의 따옴표는 그대로다', () => {
    expect(mark('"그가 [[가]]는 길이었다."')).toBe('그가 가는 길이었다.|가@3');
    expect(mark('“[[도대체]] 절 어디로 데려가시는 거예요?”', 'Where could you possibly be taking me?')).toBe('도대체 절 어디로 데려가시는 거예요?|도대체@0');
    expect(mark('그가 “[[가]]자”고 했다.')).toBe('그가 “가자”고 했다.|가@4');
  });
  it('정상 활용형 · 조사 한 글자: 글자면 그대로 쓴다(길이로 빼지 않는다)', () => {
    expect(mark('그녀는 목에 목도리를 [[둘렀다]].', 'She wound the scarf around her neck.')).toBe('그녀는 목에 목도리를 둘렀다.|둘렀다@12');
    expect(mark('나는 [[톱]]을 봤다.', 'I saw a saw.')).toBe('나는 톱을 봤다.|톱@3');
    expect(mark('그는 책[[을]] 집었다.', 'He picked up the book.')).toBe('그는 책을 집었다.|을@4');
  });
  it('문장부호만 고른 표식: 글은 그대로 두고 강조만 뺀다', () => {
    expect(mark('그는 책을 집었다[[.]]', 'He picked up the book.')).toBe('그는 책을 집었다.|-');
    expect(mark('그는 책을 집었다[[ … ]]', 'He picked up the book.')).toBe('그는 책을 집었다 …|-');
    expect(mark('그는 [[—]] 갔다.', 'He went.')).toBe('그는 — 갔다.|-');
  });
  it('다중 표식 · 어긋난 표식 · 빈 표식 · 글 전체를 감싼 표식: 글만 남긴다', () => {
    expect(mark('그는 [[포기]][[했다]].', 'He gave up.')).toBe('그는 포기했다.|-');
    expect(mark('그는 ]]포기[[했다.', 'He gave up.')).toBe('그는 포기했다.|-');
    expect(mark('그는 [[포기했다.', 'He gave up.')).toBe('그는 포기했다.|-');
    expect(mark('그는 [[]]포기했다.', 'He gave up.')).toBe('그는 포기했다.|-');
    expect(mark('[[그는 포기했다.]]', 'He gave up.')).toBe('그는 포기했다.|-');
  });
  it('번역이 아닌 글은 여전히 쓰지 않는다', () => {
    expect(mark('He gave up.', 'He gave up.')).toBeNull();
    expect(mark('', 'He gave up.')).toBeNull();
  });
});

describe('세 경로가 같은 검사를 쓴다', () => {
  const en = 'He was on his way there.';
  it('추천', () => {
    const one = (study: string) => (validateResponse('recommend', JSON.stringify([{ sentenceId: 's1', quote: 'on his way', meaningKo: '가는 길에', studyTranslationKo: study }]), [{ n: 's1', en }], { study: true } as any)[0] as any)?.studyKo;
    expect(one('그가 [[가]]는 길이었다.')).toEqual({ ko: '그가 가는 길이었다.', start: 3, end: 4 });
    expect(one('그가 가는 길이었다[[.]]')).toEqual({ ko: '그가 가는 길이었다.' });
  });
  it('뜻 확인', () => {
    expect(validateSenseCheck('{"fit":1,"ko":"가는 길에","studyKo":"그가 [[가]]는 길이었다."}', ['가는 길에'], { study: true, en }).study).toEqual({ ko: '그가 가는 길이었다.', start: 3, end: 4 });
    expect(validateSenseCheck('{"fit":1,"ko":"가는 길에","studyKo":"그가 가는 길이었다[[.]]"}', ['가는 길에'], { study: true, en }).study).toEqual({ ko: '그가 가는 길이었다.' });
  });
  it('퀴즈의 따로 받기', () => {
    expect(validateStudy('{"studyKo":"그가 [[가]]는 길이었다."}', en)).toEqual({ ko: '그가 가는 길이었다.', start: 3, end: 4 });
    expect(validateStudy('{"studyKo":"그가 가는 길이었다[[.]]"}', en)).toEqual({ ko: '그가 가는 길이었다.' });
  });
});
