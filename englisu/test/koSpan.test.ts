/**
 * (1.92.0) 낱말 카드의 한국어 뜻 강조: 전달받은 검수 132건(docs/context-k38)의 결과와 한 건씩 같아야 한다.
 * 검수 자료는 ZIP 안에 있다(번들에 넣지 않는다). 풀어 읽지 못하면 건너뛴다.
 */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { koGlossSpan, koMeaningSpan } from '../src/core/koSpan';

const read = (name: string): string => {
  try {
    return execFileSync('python3', ['-I', '-c', `import zipfile,sys;sys.stdout.write(zipfile.ZipFile('docs/context-k38/Context-K38.zip').read('${name}').decode('utf-8'))`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  } catch {
    return '';
  }
};
const saved: { version: string; set: string; i: string; g: string; k: string; a: number; hit: [number, number] | null; res: string }[] = JSON.parse(read('korean.json') || '[]').filter((x: any) => x.version === 'guard');

describe('한국어 뜻 강조(K38 + 오강조 방지)', () => {
  it('검수 132건: 구간이 전달받은 결과와 한 건씩 같다(정확 60 · 정상 생략 66 · 보류 6 · 오강조 0)', () => {
    expect(saved.length).toBe(132);
    const tally: Record<string, number> = {};
    for (const row of saved) {
      const hit = koGlossSpan(row.g, row.k, row.i);
      expect(hit, `${row.g} / ${row.k}`).toEqual(row.hit);
      tally[row.res] = (tally[row.res] || 0) + 1;
    }
    expect(tally).toEqual({ ok: 60, skip: 66, miss: 6 });
  });
  it('동음이의는 근거가 있을 때만 칠한다: 주먹 한 방 · 팔 물건 · 유일한 바람은 칠하지 않는다', () => {
    const at = (g: string, k: string, id: string) => { const h = koGlossSpan(g, k, id); return h ? k.slice(h[0], h[1]) : null; };
    expect(at('방', '그는 주먹 한 방에 쓰러졌다.', 'w.room')).toBeNull();
    expect(at('팔', '시장에 팔 물건을 챙겼다.', 'w.arm')).toBeNull();
    expect(at('바람', '그것이 그녀의 유일한 바람이었다.', 'w.wind')).toBeNull();
    expect(at('방', '방에는 볕이 잘 들었다.', 'w.room')).toBe('방');
    expect(at('팔', '칼끝이 팔을 스쳤다.', 'w.arm')).toBe('팔');
    expect(at('바람', '바람이 창을 두드렸다.', 'w.wind')).toBe('바람');
  });
  it('여러 갈래의 뜻: 찾은 자리가 하나일 때만 칠하고, 번역문을 바꾸지 않는다', () => {
    const ko = '그녀는 목도리를 목에 감았다.';
    const h = koMeaningSpan('감다, 두르다', ko, 'w.wind');
    expect(h && ko.slice(h[0], h[1])).toBe('감았다');
    expect(koMeaningSpan('', ko, 'w.wind')).toBeUndefined();
    expect(koMeaningSpan('감다', '', 'w.wind')).toBeUndefined();
  });
});
