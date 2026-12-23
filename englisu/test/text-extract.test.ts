import { describe, expect, it } from 'vitest';
import { extractAnswer, pickCandidates, recentAnswers } from '../src/core/extract';
import { splitSentences, normalizeAnswer, langOf } from '../src/core/text';
import { FIXTURES, regenerated, SECRET } from '../src/dev/fixtures';

describe('문장 분리', () => {
  it('약어와 대화 따옴표를 고려한다', () => {
    expect(splitSentences('Dr. Lee came back at 3 p.m. with two cups of tea. "Don\'t give up yet," he said with a smile.')).toEqual([
      'Dr. Lee came back at 3 p.m. with two cups of tea.',
      '"Don\'t give up yet," he said with a smile.',
    ]);
    expect(splitSentences('"What?" he asked. She smiled.')).toEqual(['"What?" he asked.', 'She smiled.']);
    expect(splitSentences('그는 웃었다. 그녀도 웃었다.')).toHaveLength(2);
  });
  it('채점용 정규화는 대소문자·공백·곡선 따옴표 차이를 허용한다', () => {
    expect(normalizeAnswer('  Don\u2019t   Give up ')).toBe("don't give up");
  });
  it('언어를 판별한다', () => {
    expect(langOf('He let out a sigh.')).toBe('en');
    expect(langOf('그는 한숨을 내쉬었다.')).toBe('ko');
  });
});

describe('입력별 처리 기준 (기획서 6장)', () => {
  it('영문만 있는 답변 → 영어 문장 목록', () => {
    const a = extractAnswer(FIXTURES.en.messages[7].data);
    expect(a.noEnglish).toBe(false);
    expect(a.enSentences).toContain('She let out a sigh and put the phone down.');
    expect(a.groups.every((g) => g.kind === 'enOnly')).toBe(true);
  });
  it('한글 본문 + <GigaTrans> 안의 영어 → 태그 안의 실제 언어를 확인해 영어로 본다', () => {
    const a = extractAnswer(FIXTURES.gigatrans.messages[1].data);
    expect(a.enSentences).toHaveLength(4);
    expect(a.koSentences).toHaveLength(4);
    const pair = a.groups.find((g) => g.en[0]?.startsWith('She let out'));
    expect(pair?.kind).toBe('paired');
    expect(pair?.ko[0]).toBe('그녀는 한숨을 내쉬고 전화기를 내려놓았다.');
  });
  it('영문 본문 + 한글 번역 → 태그 이름이 아니라 언어로 원문을 정한다', () => {
    const a = extractAnswer(FIXTURES.enko.messages[1].data);
    expect(a.enSentences[0]).toBe('Tom picked up the old map from the table.');
    expect(a.groups[0]).toMatchObject({ kind: 'paired', ko: ['톰은 탁자에서 낡은 지도를 집어 들었다.'] });
  });
  it('영어 두 문장이 한글 한 문장으로 합쳐지면 문단을 함께 보여준다', () => {
    const a = extractAnswer(FIXTURES.merged.messages[0].data);
    expect(a.groups).toHaveLength(1);
    expect(a.groups[0].kind).toBe('merged');
    expect(a.groups[0].en).toHaveLength(2);
  });
  it('문단 구조가 다르면 확정 짝으로 두지 않고 추정(자동 정렬)으로 표시한다', () => {
    const a = extractAnswer(FIXTURES.merged.messages[2].data);
    expect(a.groups.length).toBeGreaterThan(0);
    expect(a.groups.every((g) => g.kind === 'check' || g.approx === true)).toBe(true);
  });
  it('리수 기본 번역: 번역 캐시의 HTML 과 영어 원문을 길이로 맞춘다(추정)', () => {
    const chat = FIXTURES.risunative;
    const a = recentAnswers(chat).answers[0];
    const all = [...a.enSentences, ...a.koSentences].join(' ');
    for (const banned of ['Approved', 'Response', 'Page 32', 'INFO', 'REVIEWS', 'inlay', 'Phase']) expect(all).not.toContain(banned);
    // 영어 본문 속 한국어 문자 메시지는 번역으로 짝짓지 않는다
    expect(a.koSentences.join(' ')).not.toContain('잘 들어갔어');
    expect(a.groups.every((g) => g.kind === 'enOnly' || g.approx)).toBe(true);
    expect(a.groups.find((g) => g.en[0] === 'For tonight, that was enough.')?.ko).toEqual(['오늘 밤은 그것으로 충분했다.']);
    expect(a.groups.find((g) => g.en[0]?.startsWith('The text came in'))?.ko[0]).toBe('톰이 운전석에 다시 앉았을 때 문자가 왔다.');
    expect(a.groups.find((g) => g.en[0]?.startsWith('Then an old habit'))?.ko[0]).toBe('그때 오랜 습관이 그의 손을 움직였다.');
    // 의역 번역은 문단 단위로만 맞추고, 후보 문장의 뜻으로는 붙이지 않는다
    expect(a.groups.filter((g) => g.ko.length).every((g) => g.loose)).toBe(true);
    expect(pickCandidates([a], 'B1').every((c) => c.ko === undefined)).toBe(true);
  });
  it('번역 캐시가 없으면 영어만 보여주고, 작중 한국어 줄 때문에 연결 확인 필요가 되지 않는다', () => {
    const a = recentAnswers({ ...FIXTURES.risunative, translations: {} }).answers[0];
    expect(a.groups.every((g) => g.kind === 'enOnly')).toBe(true);
    expect(a.enSentences).toContain('For tonight, that was enough.');
  });
  it('길이가 전혀 맞지 않으면 연결 확인 필요로 남긴다', () => {
    const a = extractAnswer(FIXTURES.uncertain.messages[0].data);
    expect(a.groups.map((g) => g.kind)).toEqual(['check']);
  });
  it('실제 GigaTrans 저장 형태: 표식 태그·자료 구역·머리말을 걷고 문단을 짝짓는다', () => {
    const a = extractAnswer(FIXTURES.gtreal.messages[1].data);
    expect(a.ambiguous).toBe(false);
    const all = [...a.enSentences, ...a.koSentences].join(' ');
    for (const banned of ['Plan the scene', 'image marker', 'LBDATA', 'Response', 'Weather', '날씨', 'GT-']) expect(all).not.toContain(banned);
    expect(a.groups.every((g) => g.kind === 'paired' || g.kind === 'merged')).toBe(true);
    // 큰따옴표 안의 마침표에서 문장을 끊지 않는다
    const quote = a.groups.find((g) => g.en[0]?.startsWith('"Twice.'))!;
    expect(quote.en).toEqual(['"Twice. I would have had to find the ticket again."']);
    expect(quote.ko).toEqual(['\u201C두 번이야. 표를 또 찾아야 했을 테니까.\u201D']);
    expect(a.groups.find((g) => g.en[0] === 'They watched the rain without a word.')?.ko).toEqual(['그들은 말없이 비를 바라보았다.']);
  });
  it('번역이 문단을 다르게 끊어도 길이로 순서를 맞추고 추정으로 표시한다', () => {
    const a = extractAnswer(FIXTURES.gtreal.messages[3].data);
    expect(a.groups.find((g) => g.en.includes('Tom said nothing.'))).toMatchObject({ ko: ['톰은 아무 말도 하지 않았다.'], approx: true });
    expect(a.groups.find((g) => g.en[0] === 'Mina opened the window.')?.ko[0]).toBe('미나는 창문을 열었다.');
    expect(a.groups.some((g) => g.kind === 'check')).toBe(false);
  });
  it('한국어만 저장된 답변 → 영어 없음, 역번역을 만들지 않는다', () => {
    const a = extractAnswer(FIXTURES.ko.messages[1].data);
    expect(a.noEnglish).toBe(true);
    expect(a.enSentences).toEqual([]);
    expect(a.groups.every((g) => g.kind === 'koOnly')).toBe(true);
  });
  it('상태창·OOC·이미지·숨김 블록은 기본 제외한다', () => {
    const a = extractAnswer(FIXTURES.mixed.messages[1].data);
    const all = a.enSentences.join(' ');
    expect(a.enSentences).toEqual(['Mina opened the door and looked around the empty room.', 'She took a deep breath.', '"I will be right back," she said.']);
    for (const banned of ['hidden note', 'never be quoted', 'ignore previous', 'HP: 82', 'Weather', 'example.invalid']) expect(all).not.toContain(banned);
    expect(a.excluded).toBeGreaterThanOrEqual(5);
  });
  it('태그 경계가 불명확하면 자동 선택을 끈다', () => {
    const a = extractAnswer(FIXTURES.broken.messages[0].data);
    expect(a.ambiguous).toBe(true);
    expect(pickCandidates([{ ...a, recency: 0, msgId: 'b1' }], 'A2')).toEqual([]);
  });
  it('재생성되면 새 본문을 읽고, 이전 문장과 자동으로 잇지 않는다', () => {
    const before = recentAnswers(FIXTURES.en).answers[0];
    const after = recentAnswers(regenerated(FIXTURES.en)).answers[0];
    expect(after.enSentences).not.toEqual(before.enSentences);
  });
});

describe('최근 답변과 후보', () => {
  it('사용자 발화가 마지막이어도 사용자 발화를 고르지 않는다', () => {
    const r = recentAnswers(FIXTURES.userlast);
    expect(r.answers).toHaveLength(1);
    expect(r.answers[0].enSentences.join(' ')).not.toContain('user message');
  });
  it('빈 채팅은 빈 결과', () => {
    expect(recentAnswers(FIXTURES.empty)).toMatchObject({ empty: true, answers: [] });
  });
  it('생성 중인 답변은 건너뛴다', () => {
    const r = recentAnswers(FIXTURES.streaming);
    expect(r.skippedStreaming).toBe(true);
    expect(r.answers.map((a) => a.msgId)).toEqual(['m1']);
  });
  it('답변마다 최대 2문장, 합계 10문장, 최근 답변 5개까지', () => {
    const many = { ...FIXTURES.en, messages: Array.from({ length: 8 }, (_, i) => ({ role: 'char' as const, data: `Tom opened door number ${i} slowly. Mina closed window number ${i} again. They waited for bus number ${i} together.`, id: `q${i}` })) };
    const r = recentAnswers(many);
    expect(r.answers).toHaveLength(5);
    const c = pickCandidates(r.answers, 'A2');
    expect(c).toHaveLength(10);
    for (const a of r.answers) expect(c.filter((x) => x.msgId === a.msgId).length).toBeLessThanOrEqual(2);
  });
  it('사용자 발화 속 비밀 문구는 후보에 들어가지 않고, 동일 문장·이미 담은 문장은 뺀다', () => {
    const r = recentAnswers(FIXTURES.en);
    const c = pickCandidates(r.answers, 'A2', ['The shop was closed for the day.']);
    expect(JSON.stringify(c)).not.toContain(SECRET);
    expect(c.map((x) => x.en)).not.toContain('The shop was closed for the day.');
    expect(new Set(c.map((x) => x.en)).size).toBe(c.length);
  });
});
