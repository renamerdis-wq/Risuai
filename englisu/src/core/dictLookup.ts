/**
 * 기기 안에서 사전 찾기(L19 1단계). 내장 사전(표현 · 낱말)과 이 방의 개인 사전만 본다.
 * 외부 요청 · 모델 호출 · 자동 저장이 없다. 찾는 것만으로는 복습 일정 · 목표 · 도토리 · 숙달 기록이 바뀌지 않는다.
 * 여러 뜻을 가진 낱말의 뜻을 이 문장의 정답이라고 단정하지 않는다(뜻을 그대로 보여 줄 뿐이다).
 */
import type { AppData } from './types';
import type { LexEntry, WordEntry } from './lexicon';
import { userSenses } from './lexUser';

export interface LookupSource {
  words: { byForm: Map<string, WordEntry[]> }[];
  phrases: LexEntry[];
}
export interface LookupHit {
  /** 사전 항목 ID(w.… · en.…) */
  id: string;
  /** 기본형(낱말) 또는 표현 */
  term: string;
  kind: 'word' | 'phrase';
  pos?: string;
  level?: string;
  /** 사전의 뜻(여러 뜻이면 모두) */
  senses: string[];
  /** (L31) 낱말의 품사별 풀이: senses 와 같은 순서의 품사(없으면 빈 값). 전체 조회에서는 형태 제약 없이 모두 보인다 */
  poses?: (string | undefined)[];
  /** (L31) 참고 설명 */
  notes?: string[];
  /** 이 방에서 내가 적거나 고른 뜻 */
  mine: string[];
}
export interface LookupResult {
  query: string;
  hits: LookupHit[];
  /** 사전에 없을 때: 철자가 한 글자 다른 낱말(기기 안에서 찾은 것) */
  near: string[];
  /** 사전에 없는 말에 이 방에서 적어 둔 뜻 */
  noted: string[];
}

/** 사전에서 찾을 만한 입력인지: 영문자 · 공백 · 하이픈 · 아포스트로피만, 1~4낱말, 40자 이하 */
export function isLookupQuery(q: string): boolean {
  const t = q.trim();
  return t.length >= 1 && t.length <= 40 && /^[A-Za-z][A-Za-z'’\- ]*$/.test(t) && t.split(/\s+/).length <= 4;
}

const norm = (q: string) => q.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
/** 사전에 없는 말에 뜻을 적어 둘 때 쓰는 ID(나중에 같은 낱말이 사전에 들어오면 이어진다) */
export const noteId = (q: string) => 'w.' + norm(q).replace(/ /g, '_');

function oneEditAway(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) (i++, j++);
    else {
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (a.length < b.length) j++;
      else if (a[i] === b[j + 1] && a[i + 1] === b[j]) (i += 2), (j += 2); // 자리 바꿈
      else (i++, j++);
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * 낱말이나 짧은 표현을 기기 사전에서 찾는다.
 * @param scope 이 방의 개인 사전 구분값(없으면 내가 적은 뜻은 보여 주지 않는다)
 */
export function lookupLocal(query: string, src: LookupSource, data: AppData, scope: string): LookupResult {
  const q = norm(query);
  const out: LookupResult = { query: q, hits: [], near: [], noted: [] };
  if (!isLookupQuery(q)) return out;
  const mine = (id: string) => (scope ? userSenses(data, id, scope).map((u) => u.ko) : []);
  const seen = new Set<string>();
  // 낱말: 활용형으로 찾는다(추천 난도 제한 없이).
  for (const ix of src.words)
    for (const e of ix.byForm.get(q) || []) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      // (L31) 품사별 풀이가 있으면 묶인 문구 대신 풀이를 하나씩 보인다(형태 제약은 문장 속 뜻 고르기에만 쓴다).
      const flat = e.senses.flatMap((s) => (s.options?.length ? s.options.map((o) => ({ ko: o.ko, pos: o.pos as string | undefined })) : [{ ko: s.ko, pos: undefined as string | undefined }]));
      const dict = flat.map((x) => x.ko);
      const notes = e.senses.map((s) => s.note || '').filter(Boolean);
      out.hits.push({ id: e.id, term: e.lemma, kind: 'word', pos: e.pos, level: e.level, senses: dict, poses: flat.some((x) => x.pos) ? flat.map((x) => x.pos) : undefined, notes: notes.length ? notes : undefined, mine: mine(e.id).filter((k) => !dict.includes(k)) });
    }
  // 표현: 보여 주는 이름이 같은 것(대소문자 무시). 문장 안의 패턴 찾기는 하지 않는다.
  for (const e of src.phrases) {
    if (e.display.toLowerCase() !== q || seen.has(e.id)) continue;
    seen.add(e.id);
    const dict = e.senses.filter((s) => !/unsure$/.test(s.id)).map((s) => s.ko);
    out.hits.push({ id: e.id, term: e.display, kind: 'phrase', level: e.senses.find((s) => s.levelHint)?.levelHint, senses: dict, mine: mine(e.id).filter((k) => !dict.includes(k)) });
  }
  if (!out.hits.length) {
    out.noted = mine(noteId(q));
    // 한 낱말이고 네 글자 이상일 때만 비슷한 철자를 찾는다(짧은 말은 엉뚱한 것이 많이 걸린다).
    if (!q.includes(' ') && q.length >= 4) {
      const near = new Set<string>();
      for (const ix of src.words) for (const f of ix.byForm.keys()) if (near.size < 3 && oneEditAway(q, f)) near.add(f);
      out.near = [...near];
    }
  }
  return out;
}
