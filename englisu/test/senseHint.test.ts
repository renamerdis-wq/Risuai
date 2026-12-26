import { describe, expect, it } from 'vitest';
import { extractAnswer } from '../src/core/extract';
import { pairedKo, SENSE_CUES, suggestSenses } from '../src/core/senseHint';
import lex from '../src/data/lexicon/lexicon-300.json';

const optionsOf = (exprId: string) => (lex as any[]).find((e) => e.id === exprId).senses.map((s: any) => s.id).filter((id: string) => !id.endsWith('unsure'));

describe('기존 번역으로 뜻 고르기 돕기(L14)', () => {
  it('단서의 뜻 ID는 모두 사전에 있다(네 표현 열두 뜻)', () => {
    let n = 0;
    for (const [exprId, cues] of Object.entries(SENSE_CUES)) for (const id of Object.keys(cues)) (expect(optionsOf(exprId), exprId + ' ' + id).toContain(id), n++);
    expect(n).toBe(12);
  });
  it('찌삐삐의 규칙 시험 26건', () => {
    const rows: Record<string, [string | undefined, string, boolean?, string?][]> = {
      pick_up: [
        ['봉투를 집어 들었다.', 'lift'], ['카드를 집어들고 웃었다.', 'lift'], ['전화를 받았어요.', 'phone'], ['신호를 감지했다.', 'detect'], ['차에 태워 줬다.', 'ride'], ['바람이 거세졌다.', 'strengthen'],
        ['전화를 받았다.', '', false], ['전화를 받으려다 말았다.', ''], ['전화기를 보았다.', ''], ['눈을 들었다.', ''], ['종이를 주웠다.', ''], ['장비를 집어 들고 신호를 감지했다.', 'lift detect'],
        ['전화를 받았다.', 'lift phone', true, 'lift'], [undefined, ''], ['집어 들었다.', 'lift', true, 'lift'], ['그는 집어 들썩였다.', ''], ['준비가 거세졌다.', ''],
      ],
      break_down: [['시계가 고장 났다.', 'fail'], ['시계를 분해했다.', 'dismantle'], ['고장 없이 돌아갔다.', '']],
      run_into: [['우연히 만났다.', 'main'], ['물이 흘러들었다.', 'flow']],
      light_up: [['눈빛이 환해졌다.', 'brighten'], ['불이 켜졌어요.', 'glow'], ['화면을 밝혔다.', 'screen']],
      turn_down: [['소리를 줄였다.', '']],
    };
    let n = 0;
    for (const [key, list] of Object.entries(rows)) {
      const exprId = 'en.' + key;
      for (const [ko, want, paired = true, previous] of list) {
        const r = suggestSenses({ exprId, ko, paired, previous, options: optionsOf(exprId) });
        expect(r.map((x) => x.id).join(' '), String(ko)).toBe(want);
        for (const x of r) {
          expect(x.previous).toBe(previous === x.id);
          expect(x.translation).toBe(!(want === 'lift phone' && x.id === 'lift'));
        }
        n++;
      }
    }
    expect(n).toBe(26);
  });
  it('짝이 확실한 한 문장 번역만 쓴다: 같은 영어 문장이 두 번 나오거나 문단으로 합쳐 옮긴 경우는 쓰지 않는다', () => {
    const one = extractAnswer('Tom picked up the old map from the table. He could not figure out where the river was.\n<GigaTrans>톰은 탁자에서 낡은 지도를 집어 들었다. 그는 강이 어디 있는지 알아낼 수 없었다.</GigaTrans>');
    expect(pairedKo(one as any, 'Tom picked up the old map from the table.')).toBe('톰은 탁자에서 낡은 지도를 집어 들었다.');
    const merged = extractAnswer('The shop was closed for the day. Mina stared at the sign for a moment.\n<GigaTrans>가게가 문을 닫아서 미나는 잠시 간판을 바라보았다.</GigaTrans>');
    expect(pairedKo(merged as any, 'The shop was closed for the day.')).toBeUndefined();
    const twice = extractAnswer('He picked it up. She laughed. He picked it up.\n<GigaTrans>그는 그것을 집어 들었다. 그녀는 웃었다. 그는 전화를 받았다.</GigaTrans>');
    expect(pairedKo(twice as any, 'He picked it up.')).toBeUndefined();
    expect(pairedKo(undefined, 'x')).toBeUndefined();
  });
});
