import { describe, expect, it } from 'vitest';
import { extractAnswer, koBySentence, pickCandidates, recentAnswers, type ChatSnapshot, type RawMessage } from '../src/core/extract';
import { scanAll } from '../src/core/lexicon';
import { rpIndex } from '../src/core/lexiconData';
import { attachExternal, cpmFor, parseCpmStore, yumiMark, yumiSource, YUMI_ARCHIVE_MAX } from '../src/core/extTrans';
import { pairedKo, suggestSenses } from '../src/core/senseHint';
import lex from '../src/data/lexicon/lexicon-300.json';

const entry = (id: string, source: string, t: string, extra: any = {}) => ({ id, source, rendered: source, t, at: 1, u: 0, ...extra });
const store = (e: Record<string, any>, v = 1) => JSON.stringify({ v, e });
const yumi = (id: string, ko: string) => `<!-- yumi-tr:v1:${id}:start -->\n${ko}\n<!-- yumi-tr:v1:${id}:end -->`;
const rec = (model: string, extra: any = {}) => JSON.stringify({ v: 1, model, status: 'done', translatedAt: 1, ...extra });
const char = (data: string, id?: string): RawMessage => ({ role: 'char', data, id });
const pickUp = (lex as any[]).find((e) => e.id === 'en.pick_up').senses.map((s: any) => s.id).filter((id: string) => !id.endsWith('unsure'));

async function read(messages: RawMessage[], scriptstate: any, rawExtra: Record<number, any> = {}) {
  const raws = messages.map((m, i) => ({ chatId: m.id, data: m.data, ...(rawExtra[i] || {}) }));
  await attachExternal(messages, raws, scriptstate);
  const chat: ChatSnapshot = { key: 'k', title: '', messages, streaming: false };
  return recentAnswers(chat, 10).answers;
}

describe('외부 번역기(L18): 컵케익', () => {
  it('메시지의 id 와 본문이 모두 같은 기록만 쓴다. 한영 한 문장 짝이 되어 뜻 추천에 쓸 수 있다(자동 선택은 없다)', async () => {
    const msgs = [char('Mina picked it up.', 'm1')];
    const [a] = await read(msgs, { $cpm_tr_v1: store({ k: entry('m1', 'Mina picked it up.', '미나는 그것을 집어 들었다.') }) });
    expect(msgs[0].ext).toEqual({ ko: '미나는 그것을 집어 들었다.', from: 'cpm' });
    expect([a.enSentences, a.koSentences]).toEqual([['Mina picked it up.'], ['미나는 그것을 집어 들었다.']]);
    const ko = pairedKo(a as any, 'Mina picked it up.');
    expect(ko).toBe('미나는 그것을 집어 들었다.');
    expect(suggestSenses({ exprId: 'en.pick_up', paired: true, ko, options: pickUp }).map((h) => h.id)).toEqual(['lift']);
  });
  it('chatId 가 없으면 index:순서 로 찾는다', async () => {
    const msgs: RawMessage[] = [{ role: 'user', data: 'hi' }, char('He stood up.')];
    await read(msgs, { $cpm_tr_v1: store({ k: entry('index:1', 'He stood up.', '그는 일어섰다.') }) });
    expect(msgs[1].ext?.ko).toBe('그는 일어섰다.');
  });
  it('같은 영어 문장이라도 메시지마다 제 번역을 쓴다', async () => {
    const msgs = [char('Mina picked it up.', 'm1'), char('Mina picked it up.', 'm2')];
    const ans = await read(msgs, { $cpm_tr_v1: store({ a: entry('m1', 'Mina picked it up.', '미나는 그것을 집어 들었다.'), b: entry('m2', 'Mina picked it up.', '미나는 전화를 받았다.') }) });
    const byId = Object.fromEntries(ans.map((a) => [a.msgId, pairedKo(a as any, 'Mina picked it up.')]));
    expect(byId).toEqual({ m1: '미나는 그것을 집어 들었다.', m2: '미나는 전화를 받았다.' });
  });
  it('원문 수정 · 스와이프 · 삭제 뒤 같은 자리 재사용: 본문이나 id 가 달라지면 예전 번역이 따라오지 않는다', async () => {
    const ss = { $cpm_tr_v1: store({ a: entry('m1', 'Mina picked it up.', '미나는 그것을 집어 들었다.'), s: entry('m1', 'Mina left it there.', '미나는 그것을 두고 갔다.', { swipe: { index: 0, base: 'x' } }) }) };
    for (const m of [char('Mina picked it up, slowly.', 'm1'), char('Mina picked it up.', 'm9'), char('Mina picked it up.')]) {
      const msgs = [m];
      await read(msgs, ss);
      expect(msgs[0].ext, m.data + m.id).toBeUndefined();
    }
    // 스와이프로 바뀐 본문에는 그 본문의 기록을 쓴다
    const sw = [char('Mina left it there.', 'm1')];
    await read(sw, ss);
    expect(sw[0].ext?.ko).toBe('미나는 그것을 두고 갔다.');
  });
  it('재번역: 다시 읽으면 새 번역을 쓴다', async () => {
    const one = [char('Mina picked it up.', 'm1')];
    await read(one, { $cpm_tr_v1: store({ a: entry('m1', 'Mina picked it up.', '미나는 그것을 들어 올렸다.', { at: 9 }) }) });
    expect(one[0].ext?.ko).toBe('미나는 그것을 들어 올렸다.');
  });
  it('깨진 JSON · 모르는 버전 · 깨진 항목 · 같은 메시지에 서로 다른 번역이 남은 경우에는 쓰지 않고, 다른 정상 답변은 그대로 처리한다', async () => {
    expect(parseCpmStore('{oops')).toBeNull();
    expect(parseCpmStore(store({}, 2))).toBeNull();
    expect(parseCpmStore(undefined)).toBeNull();
    const mixed = parseCpmStore(store({ bad: { id: 'm1', source: 'x' }, ok: entry('m2', 'He stood up.', '그는 일어섰다.') }));
    expect(mixed?.length).toBe(1);
    expect(cpmFor(parseCpmStore(store({ a: entry('m1', 'A b c.', '가.'), b: entry('m1', 'A b c.', '나.') })), { chatId: 'm1', data: 'A b c.' }, 0)).toBeUndefined();
    const msgs = [char('Mina picked it up.', 'm1'), char('He stood up.', 'm2')];
    const ans = await read(msgs, { $cpm_tr_v1: '{oops' });
    expect(msgs.every((m) => !m.ext)).toBe(true);
    expect(ans.map((a) => a.enSentences.length)).toEqual([1, 1]);
  });
  it('두 문장을 한 문장으로 옮긴 번역은 문장끼리 짝짓지 않는다(뜻 추천 없음). 번역 자체는 보여 줄 수 있다', async () => {
    const msgs = [char('The harbor was quiet tonight. Nobody picked up the phone.', 'm1')];
    const [a] = await read(msgs, { $cpm_tr_v1: store({ a: entry('m1', msgs[0].data, '오늘 밤 항구는 조용했고 아무도 전화를 받지 않았다.') }) });
    expect(a.koSentences).toEqual(['오늘 밤 항구는 조용했고 아무도 전화를 받지 않았다.']);
    expect(pairedKo(a as any, 'Nobody picked up the phone.')).toBeUndefined();
  });
  it('본문에 번역 태그가 이미 있으면 본문의 번역을 쓴다', async () => {
    const data = 'Mina picked it up.\n<GigaTrans>미나는 그것을 집어 들었다.</GigaTrans>';
    const msgs = [char(data, 'm1')];
    const [a] = await read(msgs, { $cpm_tr_v1: store({ a: entry('m1', data, '미나는 전화를 받았다.') }) });
    expect(a.koSentences).toEqual(['미나는 그것을 집어 들었다.']);
  });
  it('번역문의 숨은 추론 · HTML 은 기존 필터로 걸러 안전한 글만 남긴다', async () => {
    const msgs = [char('Mina picked it up.', 'm1')];
    const [a] = await read(msgs, { $cpm_tr_v1: store({ a: entry('m1', 'Mina picked it up.', '<Thoughts>비밀 추론</Thoughts><p>미나는 <b>그것을</b> 집어 들었다.</p><script>alert(1)</script>') }) });
    expect(a.koSentences.join(' ')).toBe('미나는 그것을 집어 들었다.');
  });
});

describe('외부 번역기(L18): 유미', () => {
  it('표식 안의 표시문과 완료된 기록의 원문을 짝짓는다. 본문은 번역문이라 영어는 기록에서 읽는다', async () => {
    const msgs = [char(yumi('aa11', '미나는 그것을 집어 들었다.'), 'y1')];
    const [a] = await read(msgs, { '$__yumi_tr.aa11': rec('Mina picked it up.') }, { 0: { __yumi_tr: 'aa11' } });
    expect(msgs[0].ext).toEqual({ en: 'Mina picked it up.', ko: '미나는 그것을 집어 들었다.', from: 'yumi' });
    expect([a.enSentences, a.koSentences, a.noEnglish]).toEqual([['Mina picked it up.'], ['미나는 그것을 집어 들었다.'], false]);
    expect(suggestSenses({ exprId: 'en.pick_up', paired: true, ko: pairedKo(a as any, 'Mina picked it up.'), options: pickUp }).map((h) => h.id)).toEqual(['lift']);
  });
  it('표식 밖의 글은 번역에 넣지 않는다', async () => {
    const msgs = [char('머리말입니다.\n' + yumi('aa11', '미나는 그것을 집어 들었다.') + '\n꼬리말입니다.', 'y1')];
    const [a] = await read(msgs, { '$__yumi_tr.aa11': rec('Mina picked it up.') });
    expect(a.koSentences).toEqual(['미나는 그것을 집어 들었다.']);
  });
  it('실패 · 부분 번역 · 모르는 버전 · 깨진 JSON · 기록 없음 · 표식이 여럿 · ID 불일치면 짝짓지 않고 그 답변을 건너뛴다', async () => {
    const data = yumi('aa11', '미나는 그것을 집어 들었다.');
    for (const ss of [
      { '$__yumi_tr.aa11': JSON.stringify({ v: 1, model: 'Mina picked it up.', status: 'error', translatedAt: 1 }) },
      { '$__yumi_tr.aa11': rec('Mina picked it up.', { segments: [{ source: 'a', display: 'b', status: 'error', kind: 'translatable' }] }) },
      { '$__yumi_tr.aa11': JSON.stringify({ v: 2, model: 'Mina picked it up.', status: 'done', translatedAt: 1 }) },
      { '$__yumi_tr.aa11': '{oops' },
      {},
    ]) {
      const msgs = [char(data, 'y1'), char('He stood up.', 'n1')];
      const ans = await read(msgs, ss);
      // 번역문만 남은 답변은 건너뛰고, 다음 정상 답변은 그대로 처리한다
      expect([msgs[0].ext, msgs[0].noSource, ans.map((a) => a.msgId)]).toEqual([undefined, true, ['n1']]);
    }
    expect(yumiMark(data + '\n' + yumi('bb22', '둘째'))).toBe('bad');
    expect(yumiMark('<!-- yumi-tr:v1:aa11:start -->한쪽만')).toBe('bad');
    expect(yumiMark('<!-- yumi-tr:v1:aa11:start -->가<!-- yumi-tr:v1:zz99:end -->')).toBe('bad');
    expect(yumiMark(data, 'other')).toBe('bad');
    expect(yumiMark('Plain English.')).toBe('none');
  });
  it('보관 형태: u: 는 그대로 읽고, z: 는 gzip+base64 를 풀어 읽는다. 너무 크거나 풀 수 없으면 쓰지 않는다', async () => {
    expect(await yumiSource('u:' + rec('The clock broke down.'))).toBe('The clock broke down.');
    const gz = await (async () => {
      const stream = new Blob([rec('He stood up.')]).stream().pipeThrough(new CompressionStream('gzip'));
      const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
      return btoa(String.fromCodePoint(...bytes));
    })();
    expect(await yumiSource('z:' + gz)).toBe('He stood up.');
    expect(await yumiSource('z:not-base64!!')).toBeUndefined();
    expect(await yumiSource('z:' + 'A'.repeat(YUMI_ARCHIVE_MAX))).toBeUndefined();
  });
  it('유미 표식이 있는 메시지에는 컵케익 기록을 섞지 않는다', async () => {
    const data = yumi('aa11', '미나는 그것을 집어 들었다.');
    const msgs = [char(data, 'y1')];
    await read(msgs, { '$__yumi_tr.aa11': rec('Mina picked it up.'), $cpm_tr_v1: store({ a: entry('y1', data, 'Mina lifted it. (다른 번역)') }) });
    expect(msgs[0].ext?.from).toBe('yumi');
  });
});

describe('외부 번역기(L18): 기존 동작', () => {
  it('외부 기록이 없으면 번역 태그 · 리수 기본 번역 · 무번역 처리가 그대로다', async () => {
    const giga = 'Tom picked up the old map from the table.\n<GigaTrans>톰은 탁자에서 낡은 지도를 집어 들었다.</GigaTrans>';
    for (const ss of [undefined, {}, { other: 'x' }]) {
      const msgs = [char(giga, 'g1'), char('Plain English only here.', 'g2')];
      const ans = await read(msgs, ss);
      expect(ans.map((a) => a.koSentences.length)).toEqual([0, 1].reverse().map((n) => n).reverse());
      expect(JSON.stringify(ans)).toBe(JSON.stringify(recentAnswers({ key: 'k', title: '', messages: [char(giga, 'g1'), char('Plain English only here.', 'g2')], streaming: false }, 10).answers));
    }
    const cache = extractAnswer('Tom sat down again.', undefined, '<p>톰은 다시 앉았다.</p>');
    expect(cache.koSentences).toEqual(['톰은 다시 앉았다.']);
  });
  it('읽기 전용: 채팅 기록과 scriptstate 를 바꾸지 않는다', async () => {
    const ss = { $cpm_tr_v1: store({ a: entry('m1', 'Mina picked it up.', '미나는 그것을 집어 들었다.') }), '$__yumi_tr.aa11': rec('He stood up.') };
    const raws = [{ chatId: 'm1', data: 'Mina picked it up.' }, { chatId: 'y1', data: yumi('aa11', '그는 일어섰다.'), __yumi_tr: 'aa11' }];
    const before = JSON.stringify([ss, raws]);
    await attachExternal(raws.map((r) => char(r.data, r.chatId)), raws, ss);
    expect(JSON.stringify([ss, raws])).toBe(before);
  });
});

describe('외부 번역기(L18): 독립 검수에서 나온 세 가지(찌삐삐, 1.48.1)', () => {
  const EN = 'Mina picked it up from the desk.';
  const A = '미나는 책상에서 그것을 집어 들었다.';
  const B = '미나는 책상에서 물건을 들어 올렸다.';
  it('① 숨긴 HTML(hidden · display:none · visibility:hidden · aria-hidden)의 글은 번역 · 뜻 추천에 들어가지 않는다. 겹친 태그와 속성 순서가 달라도', async () => {
    for (const t of [
      '<span hidden>전화를 받았다 </span>미나는 물건을 들었다.',
      '<div hidden="">전화를 받았다</div>미나는 물건을 들었다.',
      '<span style="color:red; display : none">전화를 받았다 </span>미나는 물건을 들었다.',
      "<span class='x' style='visibility:hidden'>전화를 받았다 </span>미나는 물건을 들었다.",
      '<span aria-hidden="true">전화를 받았다 </span>미나는 물건을 들었다.',
      '<div hidden><div>전화를 <b>받았다</b></div><div>또 받았다</div></div>미나는 물건을 들었다.',
      '<p>미나는 물건을 들었다.</p><span hidden>전화를 받았다',
    ]) {
      const msgs = [char(EN, 'm1')];
      const [a] = await read(msgs, { $cpm_tr_v1: store({ a: entry('m1', EN, t) }) });
      expect(a.koSentences, t).toEqual(['미나는 물건을 들었다.']);
      const ko = pairedKo(a as any, EN);
      expect(suggestSenses({ exprId: 'en.pick_up', paired: !!ko, ko, options: pickUp }).map((h) => h.id), t).toEqual([]);
    }
    // 본문에 숨긴 글이 있어도 영어 문장으로 읽지 않는다
    const body = extractAnswer('<span hidden>She picked up the phone.</span>Mina looked at the desk.');
    expect(body.enSentences).toEqual(['Mina looked at the desk.']);
    // 숨기지 않은 글은 그대로다
    expect(extractAnswer('Tom sat down.', undefined, '<p class="hidden-ish">톰은 앉았다.</p>').koSentences).toEqual(['톰은 앉았다.']);
  });
  it('② 한 답변 안에서 같은 영어 문장의 번역이 갈리면 어느 번역도 확정값으로 붙이지 않는다. 다른 메시지끼리는 제 번역을 쓴다', async () => {
    const same = EN + ' ' + EN;
    const one = await read([char(same, 'c')], { $cpm_tr_v1: store({ a: entry('c', same, A + ' ' + B) }) });
    expect(one[0].groups.map((g) => g.ko[0])).toEqual([A, B]); // 한영 보기에는 자리마다 제 번역이 그대로 보인다
    expect(koBySentence(one[0]).has(EN)).toBe(false);
    expect(pairedKo(one[0] as any, EN)).toBeUndefined();
    expect(scanAll(one, rpIndex(), { level: 'B1' }).confirm.map((m) => m.ko)).toEqual([undefined]);
    expect(pickCandidates(one, 'B1').map((m) => m.ko)).toEqual([undefined]);
    // 번역이 같으면 그대로 쓴다
    const agree = await read([char(same, 'c')], { $cpm_tr_v1: store({ a: entry('c', same, A + ' ' + A) }) });
    expect(koBySentence(agree[0]).get(EN)?.ko).toBe(A);
    // 다른 메시지끼리
    const two = await read([char(EN, 'a'), char(EN, 'b')], { $cpm_tr_v1: store({ a: entry('a', EN, A), b: entry('b', EN, B) }) });
    expect(Object.fromEntries(two.map((x) => [x.msgId, scanAll([x], rpIndex(), { level: 'B1' }).confirm[0]?.ko]))).toEqual({ a: A, b: B });
  });
  it('③ 길이로 추정해 맞춘 짝(approx)은 뜻 추천에 쓰지 않고, 후보에는 추정 표시가 붙는다', async () => {
    const src = EN + ' She walked away.';
    const [a] = await read([char(src, 'd')], { $cpm_tr_v1: store({ a: entry('d', src, A + '\n\n그녀는 걸어갔다.') }) });
    expect(a.groups.every((g) => g.kind === 'paired' && g.approx)).toBe(true);
    expect(pairedKo(a as any, EN)).toBeUndefined();
    expect(koBySentence(a).get(EN)).toEqual({ ko: A, approx: true });
    const found = scanAll([a], rpIndex(), { level: 'B1' });
    expect([...found.picks, ...found.confirm].find((m) => m.match.exprId === 'en.pick_up')).toMatchObject({ ko: A, approx: true });
    expect([...found.picks, ...found.confirm].every((m) => m.approx === true)).toBe(true);
    expect(pickCandidates([a], 'B1').every((c) => c.approx === true)).toBe(true);
    // 문장 수가 같아 차례로 맞춘 짝은 확정이다
    const [b] = await read([char(src, 'e')], { $cpm_tr_v1: store({ a: entry('e', src, A + ' 그녀는 걸어갔다.') }) });
    expect(pairedKo(b as any, EN)).toBe(A);
    const sure = scanAll([b], rpIndex(), { level: 'B1' });
    expect([...sure.picks, ...sure.confirm].every((m) => m.approx === undefined && !!m.ko)).toBe(true);
  });
  it('긴 채팅: 기록을 id 로 묶어 찾는다(5,000개도 한 번에 읽는다)', async () => {
    const n = 5000;
    const msgs = Array.from({ length: n }, (_, i) => char(EN, String(i)));
    const ss = { $cpm_tr_v1: store(Object.fromEntries(msgs.map((m, i) => [String(i), entry(m.id!, EN, A)]))) };
    const t0 = performance.now();
    await attachExternal(msgs, msgs.map((m) => ({ chatId: m.id, data: m.data })), ss);
    expect(msgs.every((m) => m.ext?.ko === A)).toBe(true);
    expect(performance.now() - t0).toBeLessThan(1500);
  });
});
