// L41 기획 검토용: 추천 요청에 번역을 함께 받는 경우와, 지금처럼 문장마다 따로 번역을 요청하는 경우의 글자 수 비교(모의. 실제 모델 호출 없음).
// npx vite-node eval/l41-cost.ts
import { buildRequest, buildTranslateRequest } from '../src/core/analysis';

// 지어낸 문장(짧음 · 보통 · 긺)
const SHORT = 'He turned off the light.';
const MID = 'She went straight to the door and stood there as though nothing had happened.';
const LONG = 'By the time the last of the lanterns had guttered out along the harbor wall, he had only just begun to understand how much of the evening he had spent pretending not to notice the letter folded beneath her glass.';
const len = (m: { content: string }[]) => m.reduce((a, x) => a + x.content.length, 0);
// 한국어 번역 길이는 영어 글자 수의 약 0.55배로 어림한다(내장 예문 220장의 비율로 잰 값을 아래에서 다시 계산한다)
import examples from '../src/data/examples.json';
const ratio = (examples as any[]).reduce((a, e) => a + e.ko.length, 0) / (examples as any[]).reduce((a, e) => a + e.en.length, 0);
// 추천 한 건의 응답 길이(지금 형식의 지어낸 예)
const REC = JSON.stringify({ n: 's1', quote: 'went straight to', meaningKo: '곧장 ~로 가다', reasonKo: '망설임 없이 바로 향하는 동작을 나타내요.', estLevel: 'B1', register: 'neutral' });
console.log('한국어/영어 글자 비율(내장 예문 220장):', ratio.toFixed(2), '· 추천 한 건의 응답 길이(예):', REC.length);
const EXTRA_INSTR = 220; // 번역을 함께 달라는 지시문과 대상 ID 목록의 어림(문장당 ID 약 6자 포함)
const row = (name: string, ens: string[]) => {
  const sent = ens.map((en, i) => ({ n: 's' + (i + 1), en }));
  const req = len(buildRequest('recommend', sent as any, 'B1', false));
  const recs = Math.min(3, ens.length); // 추천은 최대 3개로 본다
  const outNow = 2 + recs * (REC.length + 1);
  const trOut = ens.slice(0, recs).reduce((a, en) => a + Math.round(en.length * ratio) + 22, 0); // 추천이 나온 문장만 번역(문장당 {"n":"s1","ko":""} 22자)
  const sepReq = ens.slice(0, recs).reduce((a, en) => a + len(buildTranslateRequest(en)), 0);
  const sepOut = ens.slice(0, recs).reduce((a, en) => a + Math.round(en.length * ratio), 0);
  console.log([name, `요청 ${req}자`, `응답(지금) ~${outNow}자`, `함께 번역: 요청 +${EXTRA_INSTR + ens.length * 6}자 · 응답 +${trOut}자(응답 ${Math.round((trOut / outNow) * 100)}% 증가) · 호출 1회`, `따로 번역(지금): 호출 +${recs}회 · 요청 +${sepReq}자 · 응답 +${sepOut}자`].join(' | '));
};
row('1문장(보통)', [MID]);
row('3문장(보통)', [MID, MID, MID]);
row('9문장(보통)', Array(9).fill(MID));
row('3문장(짧음)', [SHORT, SHORT, SHORT]);
row('3문장(긺)', [LONG, LONG, LONG]);
row('9문장(긺)', Array(9).fill(LONG));

// 실제로 구현한 요청의 증가분(지시문과 번호 목록): 어림(220자 + 문장당 6자)과 견준다
for (const n of [1, 3, 9]) {
  const sent = Array.from({ length: n }, (_, i) => ({ n: 's' + (i + 1), en: MID }));
  const before = len(buildRequest('recommend', sent as any, 'B1', false));
  const after = len(buildRequest('recommend', sent as any, 'B1', false, false, sent.map((s) => s.n)));
  console.log(`구현한 요청의 증가분 · ${n}문장: +${after - before}자`);
}
