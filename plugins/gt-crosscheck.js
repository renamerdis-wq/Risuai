//@name gt_crosscheck
//@display-name 🔎 입출력 대조 검수
//@api 3.0
//@version 1.9.2

// ============================================================
//  입출력 대조 검수 (GigaTrans 호환)
//
//  번역된 출력(한글)을 유저가 실제로 쓴 한글 입력과 대조해서
//  어긋난 부분을 "찾기 → 바꾸기" 목록으로 보여 주고, 확인한 것만 적용한다.
//
//  1) 따옴표·문자 대조 (기본, 모델 호출 없음)
//     "대사"뿐 아니라 문자 줄(• message from 이름: …, >> …, << …)의 본문도 같은 방식으로 본다.
//     유저 메시지의  한글 "대사" ↔ <GigaTrans> 안의 영어 "대사" 를 짝짓고,
//     AI 원문(영어)에서 같은 영어 대사를 찾아 그 자리의 한글 번역을
//     유저가 쓴 원래 대사로 되돌리자고 제안한다.
//     카드마다 방향을 뒤집어, 반대로 유저 입력을 출력 번역에 맞출 수도 있다.
//  2) AI 검수 (선택)
//     이름 표기·호칭·말투처럼 따옴표 밖의 어긋남은 보조 모델에게 물어본다.
//     모델은 수정 목록(JSON)만 내놓으므로 출력 토큰이 적다.
//
//  - 적용 범위는 번역문 구간뿐. <GigaTrans>원문</GigaTrans>은 건드리지 않는다.
// ============================================================

const STORE_KEY = 'gtcc_settings_v1';
const TAG_OPEN = '<GigaTrans>';
const TAG_CLOSE = '</GigaTrans>';
const SEP_TAG = '<GT-SEP/>';
const CTRL_RE = /\n*<GT-CTRL[^/]*\/>/g;
const PROTECTED = ['Thoughts', 'thinking', 'thought', 'analysis', 'Before_Response', 'memo', 'RP-Guide', 'Metatron', 'CMLS', 'WorldManager', 'Prototype', 'Fold'];

const DEFAULTS = {
  mode: 'otherAx',      // runLLMModel mode: otherAx | translate | submodel | model
  userCount: 1,         // 참조할 직전 유저 입력 개수
  autoLLM: false,       // 창을 열 때 AI 검수도 바로 실행
  includeEnglish: false,// 영어 원문도 같이 보내기 (토큰↑, 정확도↑)
  userRegex: '',        // 유저 메시지에서 한글 원문만 뽑는 정규식 (선택)
  notes: '',            // 추가 지시 / 용어집
  theme: 'light',       // light | dark | pastel | pasteldark | mint | midnight
};

const SYSTEM_PROMPT = `You are a consistency checker for translated roleplay/fiction text.

[USER_INPUT] is what the user actually wrote, in their own language (for example Korean, Japanese or Chinese).
[OUTPUT_TRANSLATED] is a translation, into that same language, of an AI reply. That reply was written in English after reading an English translation of the user's input, and the translator never saw the user's original wording. So [OUTPUT_TRANSLATED] can contradict the user's own wording.

Find ONLY the spots in [OUTPUT_TRANSLATED] that are inconsistent with [USER_INPUT]:
- names, nicknames, place names, coined terms that are spelled or transliterated differently from the user's wording
- the user's own lines or actions that are quoted or echoed back with different wording
- forms of address and speech level (politeness register, honorifics) that conflict with what the user established
- facts from the user's input that came out wrong (gender, numbers, relationships, who did what)

Do NOT polish style. Do NOT touch awkward sentences that do not conflict with the user's input. Do NOT invent problems.

Return ONLY a JSON array. No prose, no code fence. Each item:
{"find": "<substring copied verbatim from OUTPUT_TRANSLATED, as short as possible while still unambiguous>", "replace": "<corrected text>", "reason": "<short reason, written in the language of USER_INPUT>"}
If a changed word has a grammatical particle or ending attached, include it in both find and replace so the sentence stays grammatical.
If nothing needs fixing, return [].`;

let settings = { ...DEFAULTS };
// ---------- state ----------
const st = {
  charIdx: -1, chatIdx: -1, msgIdx: -1,
  charMsgs: [],       // 검수 가능한(char) 메시지 인덱스들
  msgInfo: {},        // { 인덱스: { title, diff } }  목록에 보여 줄 장 제목과 따옴표 차이 개수
  data: '',           // 대상 메시지 원본 data
  region: null,       // { start, end, text }  번역문 구간
  english: '',
  userText: '',
  edits: [],          // { find, replace, reason, on, count, src, range?, en? }
  quote: null,        // 따옴표 대조 통계
  users: {},          // 대조에 쓴 유저 메시지 원본 { 인덱스: data }
  phase: 'review',    // review | done | error
  busy: false,        // AI 검수 요청 중
  message: '',
  kind: '',           // '' | error | success
  showSettings: false,
  showPreview: false,
  undo: null,
  runId: 0,
};

// ============================================================
//  텍스트 처리
// ============================================================

function locateRegion(data) {
  const gs = data.indexOf(TAG_OPEN);
  const ge = gs >= 0 ? data.indexOf(TAG_CLOSE, gs) : -1;
  if (gs >= 0 && ge >= 0) {
    const sep = data.lastIndexOf(SEP_TAG, gs);
    const start = sep >= 0 ? sep + SEP_TAG.length : 0;
    return {
      start, end: gs,
      text: data.slice(start, gs),
      english: data.slice(gs + TAG_OPEN.length, ge).trim(),
    };
  }
  return { start: 0, end: data.length, text: data, english: '' };
}

// 모델에게 보낼 때만 쓰는 정리 (적용은 원본 구간에 그대로 한다)
function cleanForModel(text) {
  let t = text;
  for (const tag of PROTECTED) {
    t = t.replace(new RegExp('<' + tag + '>[\\s\\S]*?</' + tag + '>', 'g'), '');
  }
  t = t.replace(/<details class="hidden-story">[\s\S]*?<\/details>/g, '');
  t = t.replace(/(?:---\s*)?\[LBDATA START\][\s\S]*?\[LBDATA END\](?:\s*---)?/g, '');
  t = t.replace(/\{\{(?:inlay|inlayed|inlayeddata|asset_prompt|img|image|emotion)::[^}]*\}\}/g, '');
  t = t.replace(/<GigaTrans>[\s\S]*?<\/GigaTrans>/g, '');
  t = t.replace(CTRL_RE, '').replace(/<GT-SEP\/>/g, '');
  return t.replace(/\n{3,}/g, '\n\n').trim();
}

function extractUserText(data) {
  const src = data || '';
  if (settings.userRegex) {
    try {
      const re = new RegExp(settings.userRegex, 'g');
      const out = [];
      let m;
      while ((m = re.exec(src)) !== null) {
        out.push(m[1] !== undefined ? m[1] : m[0]);
        if (m[0] === '') re.lastIndex++;
      }
      if (out.length) return out.join('\n').trim();
    } catch (e) {
      console.log('[대조검수] 유저 입력 정규식 오류: ' + e.message);
    }
  }
  return cleanForModel(src);
}

function collectUserText(messages, msgIdx) {
  const picked = [];
  for (let i = msgIdx - 1; i >= 0 && picked.length < settings.userCount; i--) {
    const m = messages[i];
    if (m && m.role === 'user') {
      const t = extractUserText(m.data);
      if (t) picked.unshift(t);
    }
  }
  return picked.join('\n\n---\n\n');
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 구간 안에서 find 위치를 전부 찾는다. 정확히 안 맞으면 공백 차이만 허용해서 다시.
function findMatches(text, find) {
  const out = [];
  if (!find) return out;
  let i = text.indexOf(find);
  while (i >= 0) {
    out.push({ s: i, e: i + find.length });
    i = text.indexOf(find, i + find.length);
  }
  if (out.length === 0 && /\s/.test(find.trim())) {
    const re = new RegExp(find.trim().split(/\s+/).map(escapeRe).join('\\s+'), 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
      out.push({ s: m.index, e: m.index + m[0].length });
      if (m[0] === '') re.lastIndex++;
    }
  }
  return out;
}

// 수정 하나가 구간 안에서 건드리는 위치들. 따옴표 대조는 위치가 고정(range)이다.
function editHits(text, ed) {
  if (ed.range) return text.slice(ed.range.s, ed.range.e) === ed.find ? [ed.range] : [];
  return findMatches(text, ed.find);
}

// ---------- 따옴표 대조 (모델 호출 없음) ----------

// 추론 블럭 등은 같은 길이의 공백으로 가려서, 위치는 그대로 두고 따옴표만 안 잡히게 한다
function maskBlocks(text) {
  let t = text;
  const blank = (m) => ' '.repeat(m.length);
  for (const tag of PROTECTED) {
    t = t.replace(new RegExp('<' + tag + '>[\\s\\S]*?</' + tag + '>', 'g'), blank);
  }
  t = t.replace(/<details class="hidden-story">[\s\S]*?<\/details>/g, blank);
  t = t.replace(/\[LBDATA START\][\s\S]*?\[LBDATA END\]/g, blank);
  return t.replace(/<[^<>\n]*>/g, blank);
}

// 대조 단위: "따옴표 대사", 문자(SMS) 줄의 본문, 속말·강조('작은따옴표' / *기울임*).
//   • message from 이름: 본문 [시각]   /   • message sent by 이름: 본문 [시각]
//   • 이름가 보낸 메시지: 본문 [시각]
//   >> [이름]: 본문   /   >> 본문   /   << [이름]: 본문   /   << 본문
// 문자 줄은 본문만 잡는다. 모델이 뒤에 붙인 시각(오전 5:18)은 건드리지 않는다.
const SMS_TIME = '(?:[ \\t]+(?:(?:오[전후]|AM|PM)?[ \\t]*\\d{1,2}:\\d{2}|\\d{1,2}:\\d{2}[ \\t]*(?:오[전후]|AM|PM)?))?';
const SMS_PATTERNS = [
  '^([ \\t]*•[ \\t]*message[ \\t]+(?:from|sent by)[ \\t]+[^:\\n]+:[ \\t]*)(\\S.*?)' + SMS_TIME + '[ \\t]*$',
  '^([ \\t]*•[^\\n:]*?[가이][ \\t]*보낸 메시지:[ \\t]*)(\\S.*?)' + SMS_TIME + '[ \\t]*$',
  '^([ \\t]*(?:>>|<<)[ \\t]+(?:\\[[^\\]\\n]*\\]:[ \\t]*)?)(\\S.*?)[ \\t]*$',
];

function getQuotes(text) {
  const sms = [], lines = [];
  for (const src of SMS_PATTERNS) {
    const re = new RegExp(src, 'gim');
    let m;
    while ((m = re.exec(text)) !== null) {
      const s = m.index + m[1].length;
      if (lines.some(l => m.index < l.e && m.index + m[0].length > l.s)) continue;
      lines.push({ s: m.index, e: m.index + m[0].length });
      sms.push({ s, e: s + m[2].length, open: '', close: '', inner: m[2], kind: 'sms' });
    }
  }
  // 따옴표 종류: "…" “…” 「…」 『…』. 「 」 안에 든 『 』는 바깥 것 하나로 본다.
  const out = [];
  const QUOTE_PATTERNS = [/(["“])([^"“”\n]+)(["”])/g, /(「)([^「」\n]+)(」)/g, /(『)([^『』\n]+)(』)/g];
  for (const re of QUOTE_PATTERNS) {
    let m;
    while ((m = re.exec(text)) !== null) {
      const s = m.index, e = m.index + m[0].length;
      // 문자 줄 안의 따옴표는 문자 본문에 포함되므로 따로 잡지 않는다
      if (lines.some(l => s >= l.s && s < l.e)) continue;
      if (out.some(q => s < q.e && e > q.s)) continue;
      out.push({ s, e, open: m[1], close: m[3], inner: m[2], kind: 'quote' });
    }
  }
  // 속말·강조: *기울임* 과 '작은따옴표' ‘…’. 큰따옴표 대사 안에 든 것은 대사에 포함되므로 따로 잡지 않는다.
  // 영어의 don't, Bokja's 같은 아포스트로피는 따옴표로 보지 않는다. *'…'* 처럼 겹쳐 쓴 것은 하나로 본다.
  const ASIDE_PATTERNS = [
    /(?<![*\p{L}\p{N}\\])(\*)(?![\s*])([^*\n]+?)(?<![\s*])(\*)(?![*\p{L}\p{N}])/gu,
    /(?<![\p{L}\p{N}])(')(?!\s)((?:[^'\n]|'(?=\p{L}))+?)(?<!\s)(')(?![\p{L}\p{N}])/gu,
    /(‘)(?!\s)((?:[^‘’\n]|’(?=\p{L}))+?)(?<!\s)(’)(?!\p{L})/gu,
  ];
  for (const re of ASIDE_PATTERNS) {
    let m;
    while ((m = re.exec(text)) !== null) {
      const s = m.index, e = m.index + m[0].length;
      if (lines.some(l => s >= l.s && s < l.e)) continue;
      if (out.some(q => s < q.e && e > q.s)) continue;
      let open = m[1], close = m[3], inner = m[2];
      const wrap = /^(['‘])([\s\S]+)(['’])$/.exec(inner);
      if (open === '*' && wrap) { open += wrap[1]; inner = wrap[2]; close = wrap[3] + close; }
      out.push({ s, e, open, close, inner, kind: 'aside' });
    }
  }
  return out.concat(sms).sort((a, b) => a.s - b.s);
}

function paragraphsOf(text) {
  const out = [];
  const re = /\n[ \t]*\n/g;
  let pos = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (text.slice(pos, m.index).trim()) out.push({ s: pos, e: m.index });
    pos = m.index + m[0].length;
  }
  if (text.slice(pos).trim()) out.push({ s: pos, e: text.length });
  return out;
}

// 한글 쪽과 영어 쪽 단위를 순서로 짝짓는다. link[영어 번호] = 한글 번호 (못 지으면 -1)
// 따옴표는 따옴표끼리, 문자는 문자끼리 따로 센다.
function pairQuotes(koText, enText) {
  const ko = getQuotes(koText), en = getQuotes(enText);
  const link = en.map(() => -1);
  const loose = new Set(); // 느슨한 짝짓기로 추정한 영어 번호
  const kp = paragraphsOf(koText), ep = paragraphsOf(enText);
  for (const kind of ['quote', 'sms', 'aside']) {
    const pick = (list) => list.map((q, i) => (q.kind === kind ? i : -1)).filter(i => i >= 0);
    const ki = pick(ko), ei = pick(en);
    if (ki.length === ei.length) {
      ei.forEach((e, x) => { link[e] = ki[x]; });
      continue;
    }
    // 개수가 다르면 문단끼리 맞춰 보고, 문단 안에서 개수가 같은 곳만 짝짓는다.
    // 문단 수도 다르면(영어 원문에 초안이 한 번 더 들어간 경우 등) 짧은 쪽을 긴 쪽 위에서 밀어 보며
    // 문단별 개수가 가장 잘 맞는 자리를 고른다. 같은 점수면 뒤쪽(최종본)을 쓴다.
    const inPara = (list, idx, p) => idx.filter(i => list[i].s >= p.s && list[i].s < p.e);
    const kc = kp.map(p => inPara(ko, ki, p)), ec = ep.map(p => inPara(en, ei, p));
    const n = Math.min(kp.length, ep.length), slack = Math.abs(kp.length - ep.length);
    if (n === 0) continue;
    let bestOff = -1, bestScore = -1;
    for (let off = 0; off <= slack; off++) {
      let score = 0;
      for (let x = 0; x < n; x++) {
        const a = kc[kp.length > ep.length ? x + off : x], b = ec[ep.length > kp.length ? x + off : x];
        if (a.length === b.length) score++;
      }
      if (score >= bestScore) { bestScore = score; bestOff = off; }
    }
    if (slack > 0 && bestScore < n * 0.8) { alignLoose(ko, en, ki, ei, koText.length, enText.length, link, loose); continue; }
    for (let x = 0; x < n; x++) {
      const a = kc[kp.length > ep.length ? x + bestOff : x], b = ec[ep.length > kp.length ? x + bestOff : x];
      if (a.length === b.length) b.forEach((e, y) => { link[e] = a[y]; });
    }
  }
  return { ko, en, link, loose };
}

// 개수도 문단도 안 맞을 때(번역이 문단을 다시 나누거나 대사를 합친 경우)의 마지막 수단.
// 순서를 지키면서 "글 안에서의 상대 위치 · 끝 문장부호 · 길이 비율"이 비슷한 것끼리 짝짓는다.
function alignLoose(ko, en, ki, ei, koLen, enLen, link, loose) {
  if (!ki.length || !ei.length) return;
  const endMark = (t) => { const m = t.replace(/[\s"'”’」』)\]]+$/, '').slice(-1); return /[?？]/.test(m) ? '?' : /[!！]/.test(m) ? '!' : '.'; };
  const ratio = ei.reduce((a, i) => a + en[i].inner.length, 0) / Math.max(1, ki.reduce((a, i) => a + ko[i].inner.length, 0));
  const score = (k, e) => {
    const drift = Math.abs(ko[k].s / koLen - en[e].s / enLen);
    const len = Math.min(1, Math.abs(Math.log((en[e].inner.length + 2) / ((ko[k].inner.length + 2) * ratio))));
    return 1 - drift * 3 + (endMark(ko[k].inner) === endMark(en[e].inner) ? 0.6 : -0.6) - len * 0.5;
  };
  const K = ki.length, E = ei.length;
  const best = Array.from({ length: K + 1 }, () => new Float64Array(E + 1));
  const from = Array.from({ length: K + 1 }, () => new Uint8Array(E + 1));
  for (let a = 1; a <= K; a++) for (let b = 1; b <= E; b++) {
    const sc = score(ki[a - 1], ei[b - 1]);
    let v = best[a - 1][b], f = 1;
    if (best[a][b - 1] > v) { v = best[a][b - 1]; f = 2; }
    if (sc > 0 && best[a - 1][b - 1] + sc > v) { v = best[a - 1][b - 1] + sc; f = 3; }
    best[a][b] = v; from[a][b] = f;
  }
  for (let a = K, b = E; a > 0 && b > 0;) {
    const f = from[a][b];
    if (f === 3) { link[ei[b - 1]] = ki[a - 1]; loose.add(ei[b - 1]); a--; b--; } else if (f === 1) a--; else b--;
  }
}

const normEn = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
// 글자와 숫자만 남긴다 (한글·가나·한자 등 모든 문자)
const normKo = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '');

// 글자 2개 묶음(bigram) 기준 유사도 0~1
function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const grams = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2);
    grams.set(g, (grams.get(g) || 0) + 1);
  }
  let hit = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const n = grams.get(g) || 0;
    if (n > 0) { hit++; grams.set(g, n - 1); }
  }
  return (2 * hit) / (a.length + b.length - 2);
}

function quoteEdits(messages, msgIdx, regionText, english) {
  const stats = { total: 0, same: 0, diff: 0, noEcho: 0, unplaced: 0, noEnglish: false };
  const userPairs = [];
  const users = {};
  let seen = 0;
  for (let i = msgIdx - 1; i >= 0 && seen < settings.userCount; i--) {
    const m = messages[i];
    if (!m || m.role !== 'user') continue;
    seen++;
    const r = locateRegion(m.data || '');
    if (!r.english) continue;
    const p = pairQuotes(maskBlocks(r.text), r.english);
    const pairs = [];
    users[i] = m.data || '';
    p.link.forEach((k, e) => {
      if (k < 0) return;
      const q = p.ko[k];
      pairs.push({ ko: q.inner, en: p.en[e].inner, kind: q.kind, idx: i, s: r.start + q.s, e: r.start + q.e, open: q.open, close: q.close });
    });
    userPairs.unshift(...pairs);
  }
  stats.total = userPairs.length;
  if (!english || userPairs.length === 0) {
    stats.noEnglish = !english || seen === 0 || userPairs.length === 0;
    return { edits: [], stats, users, cands: [] };
  }

  const cp = pairQuotes(maskBlocks(regionText), english);
  const enNorm = cp.en.map(q => normEn(q.inner));
  const usedEn = new Set(), usedKo = new Set(cp.link.filter(k => k >= 0));
  const edits = [];
  for (const up of userPairs) {
    const target = normEn(up.en);
    if (!target) { stats.noEcho++; continue; }
    // 1) AI 원문에서 같은 영어 대사 찾기
    // 같은 영어가 여러 번 나오면(초안 + 최종본) 한글 위치를 아는 쪽을 먼저 고른다
    // 모델이 유저 대사를 *이탤릭*으로 되새기기도 해서(또는 그 반대), 같은 종류에서 못 찾으면 대사↔속말도 본다. 문자는 섞지 않는다.
    const kindOk = (i, cross) => cross
      ? cp.en[i].kind !== up.kind && cp.en[i].kind !== 'sms' && up.kind !== 'sms'
      : cp.en[i].kind === up.kind;
    const exact = (linked, cross) => enNorm.findIndex((n, i) => !usedEn.has(i) && kindOk(i, cross) && n === target && (!linked || cp.link[i] >= 0));
    const fuzzy = (cross) => {
      let best = -1, bs = 0;
      enNorm.forEach((n, i) => {
        if (usedEn.has(i) || !kindOk(i, cross)) return;
        const sc = similarity(n, target);
        if (sc > bs || (sc === bs && sc > 0 && cp.link[i] >= 0 && cp.link[best] < 0)) { bs = sc; best = i; }
      });
      return bs >= 0.85 ? [best, bs] : [-1, 0];
    };
    let score = 1;
    let j = exact(true, false);
    if (j < 0) j = exact(false, false);
    if (j < 0) j = exact(true, true);
    if (j < 0) j = exact(false, true);
    if (j < 0 && target.length >= 12) {
      [j, score] = fuzzy(false);
      if (j < 0) [j, score] = fuzzy(true);
      if (j < 0) score = 1;
    }
    if (j < 0) { stats.noEcho++; continue; }
    usedEn.add(j);
    const outKind = cp.en[j].kind;
    // 2) 그 대사의 한글 번역 위치 찾기
    let k = cp.link[j];
    if (k < 0) {
      let best = 0.4;
      const want = normKo(up.ko);
      cp.ko.forEach((q, i) => {
        if (usedKo.has(i) || q.kind !== outKind) return;
        const sc = similarity(normKo(q.inner), want);
        if (sc >= best) { best = sc; k = i; }
      });
      if (k >= 0) usedKo.add(k);
    }
    const kindName = up.kind === 'sms' ? '유저 문자' : up.kind === 'aside' ? '유저 속말·강조' : '유저 대사';
    const pick = { ko: up.ko, open: up.open, close: up.close, kind: up.kind };
    const uFind = users[up.idx].slice(up.s, up.e);
    if (k < 0) {
      // 자리를 못 찾은 것도 카드로 남겨서, 출력의 대사 목록에서 직접 고를 수 있게 한다
      stats.unplaced++;
      edits.push({
        src: 'quote', range: null, find: '', replace: up.ko, reason: kindName, en: up.en, on: false, count: 0,
        dir: 'out', u: { idx: up.idx, s: up.s, e: up.e, find: uFind, replace: uFind }, pick, need: true,
      });
      continue;
    }
    const q = cp.ko[k];
    if (q.inner === up.ko) { stats.same++; continue; }
    stats.diff++;
    const notes = [kindName];
    if (outKind !== up.kind) notes.push(outKind === 'aside' ? '출력에서는 *속말*로 되새김' : '출력에서는 대사로 나옴');
    if (normKo(q.inner) === normKo(up.ko)) notes.push('문장부호만 다름');
    if (score < 1) notes.push('영어 ' + Math.round(score * 100) + '% 유사');
    edits.push({
      src: 'quote', range: { s: q.s, e: q.e },
      find: regionText.slice(q.s, q.e), replace: q.open + up.ko + q.close,
      reason: notes.join(' · '), en: up.en, on: true, count: 1,
      // 반대 방향(유저 입력을 출력 번역으로)에 쓰는 유저 메시지 쪽 위치
      dir: 'out',
      u: { idx: up.idx, s: up.s, e: up.e, find: uFind, replace: up.open + q.inner + up.close },
      pick, est: cp.loose.has(j),
    });
  }
  const at = (ed) => (ed.range ? ed.range.s : Infinity);
  edits.sort((a, b) => at(a) - at(b));
  // 손으로 자리를 고를 때 쓰는 출력 쪽 대사·문자 목록
  const cands = cp.ko.map(q => ({ s: q.s, e: q.e, inner: q.inner, open: q.open, close: q.close, kind: q.kind }));
  return { edits, stats, users, cands };
}

// 메시지의 장 제목: 첫 마크다운/HTML 제목 줄. "제N장 / Chapter N / N화" 꼴을 우선하고 없으면 첫 문장 앞부분.
function chapterTitle(regionText) {
  let t = regionText;
  for (const tag of PROTECTED) {
    t = t.replace(new RegExp('<' + tag + '>[\\s\\S]*?</' + tag + '>', 'g'), ' ');
  }
  t = t.replace(/```[\s\S]*?```/g, ' ').slice(0, 20000);
  const tidy = (x) => x.replace(/<[^>]*>/g, '').replace(/\{\{[^}]*\}\}/g, ' ').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim();
  const found = [];
  const md = /(^|\n)[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t#]*(?=\n|$)/g;
  const html = /<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/gi;
  let m;
  while ((m = md.exec(t)) !== null) found.push({ i: m.index, t: tidy(m[2]) });
  while ((m = html.exec(t)) !== null) found.push({ i: m.index, t: tidy(m[1]) });
  found.sort((a, b) => a.i - b.i);
  const chapterLike = /^(chapter|ch\.?|episode|ep\.?)\s*\d+|^제?\s*\d+\s*(장|화)|^第\s*[\d一二三四五六七八九十百千]+\s*[章話话回節节]/i;
  const labelOnly = /^(response|reply|answer|output|assistant|narrative|story|text|body|응답|답변|출력|출력문|본문|서술|이야기|내용|결과)\s*[:：]?$/i;
  const pick = found.find(f => chapterLike.test(f.t)) || found.find(f => f.t && !labelOnly.test(f.t));
  if (pick && pick.t.length <= 60) return pick.t;
  const first = tidy(t.replace(/<GT-[^>]*>/g, ' '));
  return first ? first.slice(0, 24) + (first.length > 24 ? '…' : '') : '';
}

function quoteSummary() {
  const q = st.quote;
  if (!q) return '';
  if (q.noEnglish) return '따옴표 대조를 건너뛰었습니다. 유저 메시지나 이 메시지에 <GigaTrans> 영어 원문(또는 따옴표 대사)이 없습니다. 필요하면 AI 검수를 쓰세요.';
  const parts = ['유저 대사·문자 ' + q.total + '개 대조: 다르게 번역됨 ' + q.diff + '개, 일치 ' + q.same + '개'];
  if (q.noEcho) parts.push('출력에 안 나옴 ' + q.noEcho + '개');
  if (q.unplaced) parts.push('위치 못 찾음 ' + q.unplaced + '개(카드에서 자리를 직접 고를 수 있어요)');
  return parts.join(', ') + '.';
}

// 켜진 수정들을 원본 구간에 한 번에 적용 (겹치면 목록에서 먼저 나온 쪽 우선)
function buildPlan(text, edits) {
  const hits = [];
  edits.forEach((ed, order) => {
    if (!ed.on || !ed.find || ed.find === ed.replace) return;
    for (const m of editHits(text, ed)) hits.push({ s: m.s, e: m.e, order, replace: ed.replace });
  });
  return applyHits(text, hits);
}

function applyHits(text, hits) {
  hits.sort((a, b) => a.s - b.s || a.order - b.order);
  const kept = [];
  let last = 0;
  for (const h of hits) {
    if (h.s < last) continue;
    kept.push(h);
    last = h.e;
  }
  const segs = [];
  let pos = 0;
  for (const h of kept) {
    if (h.s > pos) segs.push({ t: 'same', text: text.slice(pos, h.s) });
    segs.push({ t: 'del', text: text.slice(h.s, h.e) });
    segs.push({ t: 'ins', text: h.replace });
    pos = h.e;
  }
  if (pos < text.length) segs.push({ t: 'same', text: text.slice(pos) });
  const result = segs.filter(s => s.t !== 'del').map(s => s.text).join('');
  return { segs, result, count: kept.length };
}

// 방향이 '입력 고치기'인 수정이 아직 유효한지 (유저 메시지의 그 자리가 그대로인지)
function inputEditValid(ed) {
  if (!ed.u) return false;
  const data = st.users[ed.u.idx];
  return typeof data === 'string' && data.slice(ed.u.s, ed.u.e) === ed.u.find;
}

// 출력(번역문) 쪽 수정 + 유저 입력 쪽 수정을 한꺼번에 계산
function fullPlan() {
  const out = buildPlan(st.region.text, st.edits.filter(ed => ed.dir !== 'in'));
  const byMsg = new Map();
  st.edits.forEach((ed, order) => {
    if (!ed.on || ed.dir !== 'in' || !inputEditValid(ed) || ed.u.replace === ed.u.find) return;
    if (!byMsg.has(ed.u.idx)) byMsg.set(ed.u.idx, []);
    byMsg.get(ed.u.idx).push({ s: ed.u.s, e: ed.u.e, order, replace: ed.u.replace });
  });
  const users = [...byMsg.entries()]
    .map(([idx, hits]) => ({ idx, ...applyHits(st.users[idx], hits) }))
    .sort((a, b) => a.idx - b.idx);
  return { out, users, count: out.count + users.reduce((n, u) => n + u.count, 0) };
}

function parseEdits(raw) {
  let t = String(raw || '').replace(/```(?:json)?/gi, '').trim();
  const tryParse = (s) => { try { return JSON.parse(s); } catch { return undefined; } };
  let arr;
  const a = t.indexOf('['), b = t.lastIndexOf(']');
  if (a >= 0 && b > a) arr = tryParse(t.slice(a, b + 1));
  if (!Array.isArray(arr)) {
    // 배열이 깨졌으면(대사 속 따옴표를 이스케이프 안 한 경우가 흔함) 키 기준으로 느슨하게 건진다
    arr = [];
    const un = (s) => s.replace(/\\n/g, '\n').replace(/\\(["\\/])/g, '$1');
    const re = /"find"\s*:\s*"([\s\S]*?)"\s*,\s*"replace"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"reason"\s*:\s*"([\s\S]*?)"\s*)?\}/g;
    let m;
    while ((m = re.exec(t)) !== null) {
      arr.push({ find: un(m[1]), replace: un(m[2]), reason: un(m[3] || '') });
    }
    if (arr.length === 0 && !/\[\s*\]/.test(t)) return null;
  }
  const out = [];
  for (const o of arr) {
    if (!o || typeof o !== 'object') continue;
    const find = typeof o.find === 'string' ? o.find : (typeof o.before === 'string' ? o.before : '');
    const replace = typeof o.replace === 'string' ? o.replace : (typeof o.after === 'string' ? o.after : null);
    if (!find || replace === null || find === replace) continue;
    out.push({ find, replace, reason: typeof o.reason === 'string' ? o.reason : '' });
  }
  return out;
}

// ============================================================
//  채팅 접근
// ============================================================

async function loadChat() {
  const charIdx = await Risuai.getCurrentCharacterIndex();
  if (typeof charIdx !== 'number' || charIdx < 0) return null;
  const chatIdx = await Risuai.getCurrentChatIndex();
  const chat = await Risuai.getChatFromIndex(charIdx, chatIdx);
  if (!chat || !Array.isArray(chat.message)) return null;
  return { charIdx, chatIdx, chat };
}

function selectMessage(messages, msgIdx) {
  const m = messages[msgIdx];
  st.msgIdx = msgIdx;
  st.data = m.data || '';
  const r = locateRegion(st.data);
  st.region = { start: r.start, end: r.end, text: r.text };
  st.english = r.english;
  st.userText = collectUserText(messages, msgIdx);
  const q = quoteEdits(messages, msgIdx, r.text, r.english);
  st.edits = q.edits;
  st.quote = q.stats;
  st.users = q.users;
  st.cands = q.cands;
  if (st.msgInfo[msgIdx]) st.msgInfo[msgIdx].diff = q.edits.length;
  st.undo = null;
  st.showPreview = false;
  st.busy = false;
  st.phase = 'review';
  st.message = '';
  st.kind = '';
}

async function openPanel() {
  st.runId++;
  st.showSettings = false;
  st.message = '';
  const loaded = await loadChat();
  if (!loaded) {
    st.phase = 'error';
    st.kind = 'error';
    st.msgIdx = -1;
    st.charMsgs = [];
    st.message = '열려 있는 채팅을 찾지 못했어요. 캐릭터 채팅 화면에서 다시 눌러 주세요.';
    render();
    await Risuai.showContainer('fullscreen');
    return;
  }
  st.charIdx = loaded.charIdx;
  st.chatIdx = loaded.chatIdx;
  const msgs = loaded.chat.message;
  st.charMsgs = [];
  st.msgInfo = {};
  msgs.forEach((m, i) => {
    if (!m || m.role !== 'char' || !(m.data || '').trim()) return;
    st.charMsgs.push(i);
    const r = locateRegion(m.data);
    st.msgInfo[i] = { title: chapterTitle(r.text), diff: quoteEdits(msgs, i, r.text, r.english).edits.length };
  });
  if (st.charMsgs.length === 0) {
    st.phase = 'error';
    st.kind = 'error';
    st.msgIdx = -1;
    st.message = '검수할 AI 메시지가 없어요.';
    render();
    await Risuai.showContainer('fullscreen');
    return;
  }
  selectMessage(msgs, st.charMsgs[st.charMsgs.length - 1]);
  render();
  await Risuai.showContainer('fullscreen');
  if (settings.autoLLM && st.userText.trim()) runCheck();
}

async function gotoMessage(idx) {
  if (idx === st.msgIdx || !st.charMsgs.includes(idx)) return;
  st.runId++;
  const loaded = await loadChat();
  if (!loaded || loaded.charIdx !== st.charIdx || loaded.chatIdx !== st.chatIdx) return closePanel();
  if (!loaded.chat.message[idx]) return;
  selectMessage(loaded.chat.message, idx);
  render();
}

function moveMessage(delta) {
  const pos = st.charMsgs.indexOf(st.msgIdx) + delta;
  if (pos >= 0 && pos < st.charMsgs.length) return gotoMessage(st.charMsgs[pos]);
}

// AI 검수 (선택): 따옴표 밖의 어긋남을 보조 모델에게 묻는다. 따옴표/직접 추가 항목은 그대로 둔다.
async function runCheck() {
  const fail = (msg) => { st.busy = false; st.message = msg; st.kind = 'error'; render(); };
  const outputKo = cleanForModel(st.region.text);
  if (!outputKo) return fail('이 메시지에는 검수할 번역문이 없어요.');
  if (!st.userText.trim()) return fail('대조할 유저 입력이 비어 있어요. 위 칸에 원문을 넣고 다시 눌러 주세요.');

  const runId = ++st.runId;
  st.busy = true;
  st.message = '';
  st.kind = '';
  render();

  let content = '[USER_INPUT]\n' + st.userText.trim() + '\n\n[OUTPUT_TRANSLATED]\n' + outputKo;
  if (settings.includeEnglish && st.english) {
    content += '\n\n[OUTPUT_EN_ORIGINAL] (reference only, do not quote from it)\n' + cleanForModel(st.english);
  }
  if (settings.notes.trim()) content += '\n\n[NOTES]\n' + settings.notes.trim();

  let res;
  try {
    res = await Risuai.runLLMModel({
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content },
      ],
      mode: settings.mode,
      allowPlugins: true,
    });
  } catch (e) {
    res = { type: 'fail', result: e && e.message ? e.message : String(e) };
  }
  if (runId !== st.runId) return;

  if (!res || res.type !== 'success' || typeof res.result !== 'string') {
    return fail('모델 요청 실패: ' + (res && typeof res.result === 'string' ? res.result : '알 수 없는 응답'));
  }
  const parsed = parseEdits(res.result);
  if (parsed === null) return fail('모델 응답을 수정 목록으로 읽지 못했어요.\n\n' + res.result.slice(0, 600));

  const ai = parsed.map(ed => {
    const count = findMatches(st.region.text, ed.find).length;
    return { ...ed, src: 'ai', reason: 'AI · ' + (ed.reason || '수정'), count, on: count > 0 };
  });
  st.edits = st.edits.filter(ed => ed.src !== 'ai').concat(ai);
  st.busy = false;
  st.message = 'AI 검수 완료: 제안 ' + ai.length + '개를 목록에 추가했습니다.';
  render();
}

async function applyEdits() {
  const plan = fullPlan();
  if (plan.count === 0) return;
  const loaded = await loadChat();
  const msgs = loaded && loaded.charIdx === st.charIdx && loaded.chatIdx === st.chatIdx ? loaded.chat.message : null;
  const unchanged = (idx, data) => msgs[idx] && (msgs[idx].data || '') === data;
  if (!msgs || !unchanged(st.msgIdx, st.data) || !plan.users.every(u => unchanged(u.idx, st.users[u.idx]))) {
    st.kind = 'error';
    st.message = '검수하는 사이에 메시지가 바뀌었어요. 아무것도 적용하지 않았어요. 창을 닫고 다시 열어 주세요.';
    return render();
  }
  const changes = [];
  const next = st.data.slice(0, st.region.start) + plan.out.result + st.data.slice(st.region.end);
  if (plan.out.count > 0) changes.push({ idx: st.msgIdx, before: st.data, after: next });
  for (const u of plan.users) changes.push({ idx: u.idx, before: st.users[u.idx], after: u.result });
  for (const c of changes) msgs[c.idx].data = c.after;
  await Risuai.setChatToIndex(st.charIdx, st.chatIdx, loaded.chat);
  st.undo = { changes, after: next };
  st.phase = 'done';
  st.kind = 'success';
  const inCount = plan.users.reduce((n, u) => n + u.count, 0);
  st.message = '출력 ' + plan.out.count + '곳' + (inCount ? ', 내 입력 ' + inCount + '곳' : '') + '을 수정했어요.';
  render();
}

async function undoApply() {
  if (!st.undo) return;
  const loaded = await loadChat();
  const msgs = loaded && loaded.charIdx === st.charIdx && loaded.chatIdx === st.chatIdx ? loaded.chat.message : null;
  if (!msgs || !st.undo.changes.every(c => msgs[c.idx] && (msgs[c.idx].data || '') === c.after)) {
    st.message = '그 뒤로 메시지가 또 바뀌어서 되돌릴 수 없어요.';
    st.undo = null;
    return render();
  }
  for (const c of st.undo.changes) msgs[c.idx].data = c.before;
  await Risuai.setChatToIndex(st.charIdx, st.chatIdx, loaded.chat);
  st.undo = null;
  st.phase = 'review';
  st.kind = '';
  st.message = '되돌렸어요.';
  render();
}

async function closePanel() {
  st.runId++;
  await Risuai.hideContainer();
}

async function saveSettings() {
  try {
    await Risuai.pluginStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.log('[대조검수] 설정 저장 실패: ' + e.message);
  }
}

// ============================================================
//  UI  (채팅 찾기/바꾸기 플러그인과 같은 디자인)
// ============================================================

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  }
  return el;
}

// 테마: 색은 전부 CSS 변수. 테마는 변수 묶음만 바꾼다.
const FONT_BASE = 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const FONT_PASTEL = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Noto Sans KR", "Helvetica Neue", Arial, sans-serif';
const THEMES = {
  light: {
    label: '라이트',
    vars: {
      '--scheme': 'light', '--font': FONT_BASE, '--radius': '6px', '--grid': 'none',
      '--bg': '#f7f7f4', '--head': '#ffffff', '--panel': '#fbfbf8', '--card': '#ffffff', '--input': '#ffffff',
      '--border': '#d7d7d0', '--border2': '#b9b9b0', '--head-border': '1px solid #d7d7d0',
      '--text': '#242424', '--text2': '#62625b',
      '--btn': '#ffffff', '--btn-text': '#242424',
      '--accent': '#315f72', '--accent-border': '#315f72', '--accent-text': '#ffffff', '--accent-glow': 'none',
      '--danger-border': '#9b5a4d', '--danger-text': '#8d3f33',
      '--err-border': '#d0a19a', '--err-text': '#8d3f33', '--ok-border': '#9ab78d', '--ok-text': '#356a2f',
      '--active-border': '#315f72', '--ring': '0 0 0 2px rgba(49, 95, 114, 0.16)',
      '--del': '#ffd9d3', '--ins': '#d5efc9',
      '--head-text': 'inherit', '--head-shadow': 'none', '--hbtn': '#ffffff', '--hbtn-border': '1px solid #c8c8bf', '--hbtn-text': '#242424', '--hbtn-glow': 'none',
      '--btn2': '#ffffff', '--btn2-text': '#242424', '--btn2-border': '#b9b9b0', '--btn2-glow': 'none', '--status-style': 'solid', '--radius-card': '6px', '--bw': '1px',
    },
  },
  dark: {
    label: '다크',
    vars: {
      '--scheme': 'dark', '--font': FONT_BASE, '--radius': '6px', '--grid': 'none',
      '--bg': '#1c1d1d', '--head': '#252626', '--panel': '#252626', '--card': '#252626', '--input': '#252626',
      '--border': '#464743', '--border2': '#464743', '--head-border': '1px solid #464743',
      '--text': '#f1f1ed', '--text2': '#b7b7ae',
      '--btn': '#252626', '--btn-text': '#f1f1ed',
      '--accent': '#3f7488', '--accent-border': '#3f7488', '--accent-text': '#ffffff', '--accent-glow': 'none',
      '--danger-border': '#9b5a4d', '--danger-text': '#ffb4a8',
      '--err-border': '#9b5a4d', '--err-text': '#ffb4a8', '--ok-border': '#698b5b', '--ok-text': '#bde6ad',
      '--active-border': '#3f7488', '--ring': '0 0 0 2px rgba(63, 116, 136, 0.3)',
      '--del': '#6b3029', '--ins': '#33562a',
      '--head-text': 'inherit', '--head-shadow': 'none', '--hbtn': '#252626', '--hbtn-border': '1px solid #464743', '--hbtn-text': '#f1f1ed', '--hbtn-glow': 'none',
      '--btn2': '#252626', '--btn2-text': '#f1f1ed', '--btn2-border': '#464743', '--btn2-glow': 'none', '--status-style': 'solid', '--radius-card': '6px', '--bw': '1px',
    },
  },
  pastel: {
    label: '솜사탕',
    vars: {
      '--scheme': 'light', '--font': FONT_PASTEL, '--radius': '18px',
      '--grid': 'linear-gradient(rgba(255, 179, 217, 0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 179, 217, 0.15) 1px, transparent 1px)',
      '--bg': '#fffef9', '--head': 'linear-gradient(90deg, #f9cfe3 0%, #d9c8f7 50%, #c6dbff 100%)', '--panel': '#fff9f5', '--card': '#ffffff', '--input': '#fffef9',
      '--border': '#ffd4e5', '--border2': '#ffd4e5', '--head-border': '0',
      '--text': '#6b5b7f', '--text2': '#8f7ba3',
      '--btn': '#ffffff', '--btn-text': '#6b5b7f',
      '--accent': 'linear-gradient(135deg, #ff9fcf 0%, #ee7fb6 100%)', '--accent-border': '#f08fc0', '--accent-text': '#ffffff',
      '--accent-glow': '0 4px 12px rgba(255,179,217,.35), inset 0 -2px 8px rgba(255,255,255,.55)',
      '--danger-border': '#ffb3d9', '--danger-text': '#b8336a',
      '--err-border': '#ffb3d9', '--err-text': '#b8336a', '--ok-border': '#a5e3ba', '--ok-text': '#356a2f',
      '--active-border': '#ffb3d9', '--ring': '0 4px 12px rgba(255, 179, 217, 0.30)',
      '--del': 'rgba(255, 153, 204, .35)', '--ins': '#d4f4dd',
      '--head-text': '#ffffff', '--head-shadow': '0 1px 3px rgba(150, 110, 190, .55)',
      '--hbtn': 'rgba(255,255,255,.55)', '--hbtn-border': '2px solid rgba(255,255,255,.85)', '--hbtn-text': '#8f7ba3', '--hbtn-glow': '0 4px 12px rgba(180,150,230,.25)',
      '--btn2': 'linear-gradient(135deg, #d9cbfa 0%, #bfa9ee 100%)', '--btn2-text': '#ffffff', '--btn2-border': '#cdbcf5',
      '--btn2-glow': '0 4px 12px rgba(197,179,240,.35), inset 0 -2px 8px rgba(255,255,255,.45)',
      '--status-style': 'dashed', '--radius-card': '22px', '--bw': '2px',
    },
  },
  pasteldark: {
    label: '솜사탕 다크',
    vars: {
      '--scheme': 'dark', '--font': FONT_PASTEL, '--radius': '18px',
      '--grid': 'linear-gradient(rgba(255, 179, 217, 0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 179, 217, 0.10) 1px, transparent 1px)',
      '--bg': '#1e1a26', '--head': 'linear-gradient(90deg, #8d4f81 0%, #6c579f 55%, #4f6ba6 100%)', '--panel': '#241e30', '--card': '#2a2338', '--input': '#171320',
      '--border': '#5a3a55', '--border2': '#4a3a5e', '--head-border': '0',
      '--text': '#f3eaf8', '--text2': '#cdb9dc',
      '--btn': '#2a2338', '--btn-text': '#f3eaf8',
      '--accent': 'linear-gradient(135deg, #ff99cc 0%, #e06aa8 100%)', '--accent-border': '#ff99cc', '--accent-text': '#ffffff',
      '--accent-glow': '0 4px 12px rgba(255,153,204,.35), inset 0 -2px 8px rgba(255,255,255,.22)',
      '--danger-border': '#ff99cc', '--danger-text': '#ffb3d9',
      '--err-border': '#ff99cc', '--err-text': '#ffb3d9', '--ok-border': '#7ed7a0', '--ok-text': '#a8f0c0',
      '--active-border': '#ff99cc', '--ring': '0 4px 12px rgba(255, 153, 204, 0.22)',
      '--del': '#5a2a40', '--ins': '#2f5a3f',
      '--head-text': '#ffffff', '--head-shadow': '0 1px 3px rgba(0, 0, 0, .35)',
      '--hbtn': 'rgba(255,255,255,.24)', '--hbtn-border': '2px solid rgba(255,255,255,.45)', '--hbtn-text': '#ffffff', '--hbtn-glow': '0 4px 12px rgba(0,0,0,.25)',
      '--btn2': 'linear-gradient(135deg, #a996e6 0%, #8672cf 100%)', '--btn2-text': '#ffffff', '--btn2-border': '#a996e6',
      '--btn2-glow': '0 4px 12px rgba(143,122,216,.35), inset 0 -2px 8px rgba(255,255,255,.2)',
      '--status-style': 'dashed', '--radius-card': '22px', '--bw': '2px',
    },
  },
  mint: {
    label: '민트 소다',
    vars: {
      '--scheme': "light",
      '--font': FONT_PASTEL,
      '--radius': "18px",
      '--head-border': "0",
      '--status-style': "dashed",
      '--radius-card': "22px",
      '--bw': "2px",
      '--btn': "#ffffff",
      '--card': "#ffffff",
      '--accent-text': "#ffffff",
      '--btn2-text': "#ffffff",
      '--head-text': "#ffffff",
      '--hbtn': "rgba(255,255,255,.55)",
      '--hbtn-border': "2px solid rgba(255,255,255,.85)",
      '--ok-border': "#a5e3ba",
      '--ok-text': "#356a2f",
      '--ins': "#d4f4dd",
      '--grid': "linear-gradient(rgba(150, 220, 200, 0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(150, 220, 200, 0.18) 1px, transparent 1px)",
      '--bg': "#fafffc",
      '--head': "linear-gradient(90deg, #b5ecd9 0%, #bfe9ee 50%, #fdf0b8 100%)",
      '--panel': "#f2fcf8",
      '--input': "#fafffc",
      '--border': "#c9efe2",
      '--border2': "#c9efe2",
      '--text': "#46695f",
      '--text2': "#6f9488",
      '--btn-text': "#46695f",
      '--accent': "linear-gradient(135deg, #5fcfae 0%, #3eb391 100%)",
      '--accent-border': "#4fc1a0",
      '--accent-glow': "0 4px 12px rgba(110,210,180,.38), inset 0 -2px 8px rgba(255,255,255,.5)",
      '--danger-border': "#ffb9c2",
      '--danger-text': "#b0485a",
      '--err-border': "#ffb9c2",
      '--err-text': "#b0485a",
      '--active-border': "#8fdcc5",
      '--ring': "0 4px 12px rgba(143, 220, 197, 0.36)",
      '--del': "rgba(255, 160, 175, .38)",
      '--head-shadow': "0 1px 3px rgba(60, 140, 120, .6)",
      '--hbtn-text': "#6f9488",
      '--hbtn-glow': "0 4px 12px rgba(110,200,175,.25)",
      '--btn2': "linear-gradient(135deg, #8fd0ec 0%, #62b4d9 100%)",
      '--btn2-border': "#79c2e3",
      '--btn2-glow': "0 4px 12px rgba(130,200,235,.35), inset 0 -2px 8px rgba(255,255,255,.45)",
    },
  },
  midnight: {
    label: '미드나잇 네이비',
    vars: {
      '--font': FONT_BASE,
      '--radius': "10px",
      '--grid': "none",
      '--head-border': "0",
      '--status-style': "solid",
      '--radius-card': "12px",
      '--bw': "1px",
      '--scheme': "dark",
      '--bg': "#0e1422",
      '--head': "linear-gradient(90deg, #0b1020 0%, #1c2a4a 100%)",
      '--panel': "#131b2d",
      '--card': "#182238",
      '--input': "#0b111d",
      '--border': "#2a3754",
      '--border2': "#3a4a6c",
      '--text': "#e9ecf4",
      '--text2': "#9eabc6",
      '--btn': "#182238",
      '--btn-text': "#e9ecf4",
      '--accent': "linear-gradient(135deg, #d9bb7a 0%, #b8944c 100%)",
      '--accent-border': "#c8a45c",
      '--accent-text': "#1a1408",
      '--accent-glow': "0 2px 10px rgba(200, 164, 92, .25)",
      '--danger-border': "#a8626a",
      '--danger-text': "#f2b3b8",
      '--err-border': "#a8626a",
      '--err-text': "#f2b3b8",
      '--ok-border': "#5f9480",
      '--ok-text': "#b5e3cf",
      '--active-border': "#c8a45c",
      '--ring': "0 0 0 2px rgba(200, 164, 92, .28)",
      '--del': "#5a2630",
      '--ins': "#1f4a3c",
      '--head-text': "#e6cf9a",
      '--head-shadow': "none",
      '--hbtn': "rgba(230, 207, 154, .08)",
      '--hbtn-border': "1px solid rgba(230, 207, 154, .40)",
      '--hbtn-text': "#e6cf9a",
      '--hbtn-glow': "none",
      '--btn2': "#24345a",
      '--btn2-text': "#e9ecf4",
      '--btn2-border': "#3a4f80",
      '--btn2-glow': "none",
    },
  },
};
const THEME_ORDER = ['light', 'dark', 'pastel', 'pasteldark', 'mint', 'midnight'];

function themeCss() {
  const t = THEMES[settings.theme] || THEMES.light;
  return ':root{' + Object.entries(t.vars).map(([k, v]) => k + ':' + v + ';').join('') + '}';
}

const CSS = `
:root { color-scheme: var(--scheme); font-family: var(--font); }
* { box-sizing: border-box; }
html, body { height: 100%; }
body { margin: 0; background: var(--bg); color: var(--text); }
.app { height: 100%; display: grid; grid-template-rows: auto auto 1fr; grid-template-columns: minmax(0, 1fr); }
.app.noNav { grid-template-rows: auto 1fr; }
nav { display: flex; align-items: center; gap: 8px; padding: 8px 18px; border-bottom: 1px solid var(--border); background: var(--panel); }
nav select { flex: 1; min-width: 0; font-weight: 650; }
.navBtn { flex: none; width: 38px; height: 38px; padding: 0; font-size: 18px; line-height: 1; }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 20px; border-bottom: var(--head-border); background: var(--head); }
h1 { flex: 1; min-width: 0; margin: 0; color: var(--head-text); text-shadow: var(--head-shadow); font-size: 18px; font-weight: 700; letter-spacing: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.headerActions { display: flex; align-items: center; gap: 8px; flex: none; }
header button { background: var(--hbtn); border: var(--hbtn-border); color: var(--hbtn-text); box-shadow: var(--hbtn-glow); border-radius: min(var(--radius), 14px); }
.headBtn { width: 36px; height: 36px; padding: 0; font-size: 16px; line-height: 1; }
.themeBtn { height: 36px; font-size: 12px; white-space: nowrap; }
main { display: grid; grid-template-columns: minmax(320px, 420px) 1fr; min-height: 0; }
.panel { padding: 18px; border-right: 1px solid var(--border); background: var(--panel); overflow: auto; }
.results { padding: 18px; overflow: auto; background-image: var(--grid); background-size: 20px 20px; }
label { display: block; margin: 0 0 6px; font-size: 13px; font-weight: 650; }
input[type="text"], textarea, select { width: 100%; height: 38px; border: var(--bw) solid var(--border2); border-radius: var(--radius); padding: 0 10px; background: var(--input); color: var(--text); font-size: 14px; font-family: inherit; }
textarea { display: block; height: auto; min-height: 38px; padding: 8px 10px; line-height: 1.45; resize: vertical; overflow: auto; }
input[type="checkbox"] { accent-color: var(--accent-border); }
.hint { margin: 5px 0 0; color: var(--text2); font-size: 12px; line-height: 1.4; }
.field { margin-bottom: 14px; }
.checks { display: flex; flex-direction: column; gap: 8px; margin: 12px 0 16px; }
.check { display: inline-flex; align-items: center; gap: 7px; margin: 0; font-size: 13px; font-weight: 500; }
.actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.actions .wide { grid-column: 1 / -1; }
.viewActions { display: grid; grid-template-columns: 1fr; gap: 8px; margin: 14px 0; }
button { min-height: 36px; padding: 0 10px; border: 1px solid var(--border2); border-radius: var(--radius); background: var(--btn); color: var(--btn-text); font-weight: 650; font-family: inherit; font-size: 13px; cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
button.primary { border-color: var(--accent-border); background: var(--accent); color: var(--accent-text); box-shadow: var(--accent-glow); }
button.danger { border-color: var(--danger-border); color: var(--danger-text); }
.actions button:not(.primary):not(.danger), .viewActions button:not(.primary) { background: var(--btn2); color: var(--btn2-text); border-color: var(--btn2-border); box-shadow: var(--btn2-glow); }
.status { margin-top: 14px; min-height: 34px; padding: 9px 12px; border: var(--bw) var(--status-style) var(--border2); border-radius: var(--radius); background: var(--card); color: var(--text2); font-size: 13px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; }
.status.error { border-style: solid; border-color: var(--err-border); color: var(--err-text); }
.status.success { border-color: var(--ok-border); color: var(--ok-text); }
.resultHead { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.resultHead h2 { margin: 0; font-size: 15px; }
#matchCount { color: var(--text2); font-size: 13px; }
#matchList { display: grid; gap: 8px; }
.match { width: 100%; min-height: 64px; padding: 12px 14px; text-align: left; background: var(--card); border: var(--bw) solid var(--border); border-radius: var(--radius-card); }
.match.active { border-color: var(--active-border); box-shadow: var(--ring); }
.match.off { opacity: 0.55; }
.metaRow { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
.metaRow .check { flex: 1; min-width: 0; color: var(--text2); font-size: 12px; font-weight: 700; }
.metaRow button { min-height: 26px; padding: 0 8px; }
.meta { display: block; margin-bottom: 5px; color: var(--text2); font-size: 12px; font-weight: 700; }
.snippet { display: block; overflow-wrap: anywhere; white-space: pre-wrap; font-size: 13px; line-height: 1.45; font-weight: 500; user-select: text; }
.editRow { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 8px; margin-top: 8px; }
.editRow span { color: var(--text2); font-size: 12px; font-weight: 700; }
del { padding: 0 2px; border-radius: 3px; background: var(--del); color: inherit; }
ins { padding: 0 2px; border-radius: 3px; background: var(--ins); color: inherit; text-decoration: none; }
.empty { padding: 20px; border: 1px dashed var(--border2); border-radius: var(--radius); color: var(--text2); text-align: center; background: var(--card); }
@media (max-width: 760px) {
  .app { height: auto; min-height: 100%; }
  main { grid-template-columns: minmax(0, 1fr); }
  .panel { border-right: 0; border-bottom: 1px solid var(--border); overflow: visible; }
  .results { overflow: visible; }
  header { padding: 10px 12px; gap: 8px; }
  h1 { font-size: 16px; }
  .headerActions { gap: 4px; }
  .headBtn { width: 32px; height: 32px; min-height: 32px; }
  .themeBtn { height: 32px; min-height: 32px; padding: 0 8px; }
  .themeBtn .lbl { display: none; }
  nav { padding: 8px 12px; }
}
`;

function snippet(ed) {
  const toInput = ed.dir === 'in';
  const text = toInput ? (st.users[ed.u.idx] || '') : st.region.text;
  const m = toInput ? (inputEditValid(ed) ? ed.u : null) : editHits(text, ed)[0];
  const repl = toInput ? ed.u.replace : ed.replace;
  if (!m) return h('span', { class: 'snippet' }, h('del', null, ed.find || '…'), ' → ', h('ins', null, repl || '…'));
  const PAD = 60;
  const a = Math.max(0, m.s - PAD), b = Math.min(text.length, m.e + PAD);
  const tidy = (t) => t.replace(/<GigaTrans>[\s\S]*$/, '');
  return h('span', { class: 'snippet' },
    (a > 0 ? '... ' : '') + text.slice(a, m.s).replace(/^\s+/, ''),
    h('del', null, text.slice(m.s, m.e)),
    h('ins', null, repl),
    tidy(text.slice(m.e, b)).replace(/\s+$/, '') + (b < text.length ? ' ...' : ''));
}

function recount(ed) {
  ed.count = editHits(st.region.text, ed).length;
  if (ed.count === 0) ed.on = false;
}

// 수정 제안을 출력의 n번째 대사·문자 자리에 손으로 맞춘다
function placeEdit(ed, n) {
  const q = st.cands[n];
  if (!q || !ed.pick) return;
  ed.range = { s: q.s, e: q.e };
  ed.find = st.region.text.slice(q.s, q.e);
  ed.replace = q.open + ed.pick.ko + q.close;
  ed.u.replace = ed.pick.open + q.inner + ed.pick.close;
  ed.need = false; ed.est = false; ed.picking = false; ed.placed = true;
  ed.dir = 'out';
  recount(ed);
  ed.on = ed.count > 0 && ed.find !== ed.replace;
}

function placePicker(ed) {
  const short = (t) => (t.length > 34 ? t.slice(0, 34) + '…' : t);
  const cur = ed.range ? st.cands.findIndex(q => q.s === ed.range.s && q.e === ed.range.e) : -1;
  let n = 0;
  const opts = [h('option', { value: '-1', selected: cur < 0 }, '출력에서 이 대사의 자리 고르기…')];
  st.cands.forEach((q, i) => {
    if (q.kind !== ed.pick.kind) return;
    n++;
    opts.push(h('option', { value: String(i), selected: i === cur }, n + '번째 · ' + short(q.inner)));
  });
  return h('div', { class: 'editRow' },
    h('span', null, '자리'),
    h('select', { onchange: (e) => { const v = Number(e.target.value); if (v >= 0) { placeEdit(ed, v); render(); } } }, opts));
}

function editCard(ed, i) {
  const tag = ed.need ? ' · 위치 못 찾음' : ed.est ? ' · 위치 추정 · 확인 필요' : ed.placed ? ' · 자리 직접 지정' : '';
  const status = ed.need ? '자리를 골라 주세요' : ed.count === 0
    ? (ed.find ? '출력에서 못 찾음' : '찾을 말을 입력하세요')
    : (ed.count > 1 ? ed.count + '곳 모두 바뀜' : '1곳');
  return h('div', { class: 'match' + (ed.on ? ' active' : ed.need ? '' : ' off') },
    h('div', { class: 'metaRow' },
      h('label', { class: 'check' },
        h('input', {
          type: 'checkbox', checked: ed.on, disabled: ed.count === 0,
          onchange: (e) => { ed.on = e.target.checked; render(); },
        }),
        '#' + (i + 1) + ' - ' + (ed.reason || '수정') + tag + ' · ' + status),
      ed.pick && !ed.need && !ed.est && !ed.picking ? h('button', { title: '출력의 다른 대사 자리로 옮기기', onclick: () => { ed.picking = true; render(); } }, '자리 바꾸기') : null,
      ed.u && !ed.need ? h('button', {
        title: '고칠 쪽 바꾸기: 출력 번역 ↔ 내 입력',
        onclick: () => { ed.dir = ed.dir === 'in' ? 'out' : 'in'; render(); },
      }, ed.dir === 'in' ? '⇄ 내 입력을 고침' : '⇄ 출력을 고침') : null,
      ed.manual ? h('button', { title: '삭제', onclick: () => { st.edits.splice(i, 1); render(); } }, 'x') : null),
    ed.need ? h('span', { class: 'snippet' }, '내 대사: ', h('ins', null, ed.pick.open + ed.pick.ko + ed.pick.close)) : snippet(ed),
    ed.pick && (ed.need || ed.est || ed.picking) ? placePicker(ed) : null,
    ed.dir === 'in' ? h('p', { class: 'hint' }, '유저 메시지 #' + (ed.u.idx + 1) + '의 대사를 출력 번역에 맞춥니다. 영어 원문은 그대로 둡니다.') : null,
    ed.en ? h('p', { class: 'hint' }, '영어: ' + ed.en) : null,
    ed.manual ? h('div', { class: 'editRow' },
      h('span', null, '찾기'),
      h('input', {
        type: 'text', value: ed.find, placeholder: '찾을 단어',
        onchange: (e) => { ed.find = e.target.value; recount(ed); ed.on = ed.count > 0; render(); },
      })) : null,
    ed.need ? null : h('div', { class: 'editRow' },
      h('span', null, '바꾸기'),
      h('input', {
        type: 'text', value: ed.dir === 'in' ? ed.u.replace : ed.replace, placeholder: '바꿀 단어',
        onchange: (e) => { if (ed.dir === 'in') ed.u.replace = e.target.value; else ed.replace = e.target.value; render(); },
      })));
}

function viewPanel(plan) {
  const hasMsg = st.msgIdx >= 0;
  const review = st.phase === 'review';
  let status = st.message;
  if (!status && st.busy) status = 'AI가 유저 입력과 대조하는 중입니다...';
  if (!status && review) {
    status = quoteSummary() + (plan && plan.count > 0 ? '\n체크한 수정 ' + plan.count + '곳이 바뀝니다. 확인 후 적용하세요.' : '');
  }
  const kind = st.kind ? ' ' + st.kind : '';
  return h('section', { class: 'panel' },
    h('div', { class: 'field' },
      h('label', null, '대조할 유저 입력'),
      h('textarea', {
        value: st.userText, rows: 6, spellcheck: false, disabled: !hasMsg,
        placeholder: '유저 메시지에서 원문을 찾지 못했어요. 원문을 여기에 붙여넣으세요.',
        onchange: (e) => { st.userText = e.target.value; },
      }),
      h('p', { class: 'hint' }, 'AI 검수에만 쓰여요. 따옴표 대조는 채팅에 저장된 유저 메시지를 그대로 봅니다.')),
    h('div', { class: 'actions' },
      h('button', { disabled: !hasMsg || !review || st.busy, onclick: runCheck },
        st.busy ? 'AI 검수 중...' : 'AI 검수 (선택)'),
      h('button', { class: 'primary', disabled: !plan || plan.count === 0 || st.busy, onclick: applyEdits }, '선택 적용'),
      h('button', { class: 'danger wide', disabled: !st.undo, onclick: undoApply }, '되돌리기')),
    h('div', { class: 'viewActions' },
      h('button', {
        disabled: !review,
        onclick: () => {
          st.edits.push({ find: '', replace: '', reason: '직접 추가', on: false, count: 0, manual: true, src: 'manual' });
          render();
        },
      }, '수정 직접 추가'),
      h('button', { disabled: !review, onclick: () => { st.showPreview = !st.showPreview; render(); } },
        st.showPreview ? '수정 목록 보기' : '전체 미리보기')),
    h('div', { class: 'status' + kind }, status || ''));
}

function viewSettingsPanel() {
  const field = (label, control, hint) => h('div', { class: 'field' },
    h('label', null, label), control, hint ? h('p', { class: 'hint' }, hint) : null);
  const modes = [
    ['otherAx', '보조 모델 (기타)'],
    ['translate', '보조 모델 (번역)'],
    ['submodel', '보조 모델'],
    ['model', '메인 모델'],
  ];
  return h('section', { class: 'panel' },
    field('AI 검수에 쓸 모델',
      h('select', { onchange: (e) => { settings.mode = e.target.value; saveSettings(); } },
        modes.map(([v, t]) => h('option', { value: v, selected: settings.mode === v }, t))),
      '리스 설정에서 보조 모델을 항목별로 나눴다면 그 모델이, 아니면 보조 모델이 쓰여요.'),
    field('참조할 유저 입력 개수',
      h('select', { onchange: (e) => { settings.userCount = Number(e.target.value); saveSettings(); } },
        [1, 2, 3, 5].map(n => h('option', { value: String(n), selected: settings.userCount === n }, '직전 ' + n + '개'))),
      '따옴표 대조와 AI 검수 모두에 적용돼요. 많을수록 예전 턴의 대사까지 대조합니다.'),
    h('div', { class: 'checks' },
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: settings.autoLLM, onchange: (e) => { settings.autoLLM = e.target.checked; saveSettings(); } }),
        '창을 열 때 AI 검수도 바로 실행 (토큰 사용)'),
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: settings.includeEnglish, onchange: (e) => { settings.includeEnglish = e.target.checked; saveSettings(); } }),
        '영어 원문도 같이 보내기 (토큰 더 씀)')),
    field('추가 지시 / 용어집',
      h('textarea', {
        value: settings.notes, rows: 4, placeholder: '예) A는 B에게 항상 반말. "Lena Lions"는 "레나 라이온즈".',
        onchange: (e) => { settings.notes = e.target.value; saveSettings(); },
      })),
    field('유저 입력 추출 정규식 (선택)',
      h('input', {
        type: 'text', value: settings.userRegex, placeholder: '예) <KO>([\\s\\S]*?)</KO>',
        onchange: (e) => { settings.userRegex = e.target.value; saveSettings(); },
      }),
      '유저 메시지에 원문과 영어 번역이 같이 저장돼 있을 때 원문만 뽑는 정규식. 괄호 그룹이 있으면 그 안만 써요.'),
    h('div', { class: 'viewActions' },
      h('button', { class: 'primary', onclick: () => { if (st.msgIdx < 0) return closePanel(); st.showSettings = false; render(); } },
        st.msgIdx < 0 ? '닫기' : '돌아가기')),
    h('div', { class: 'status' }, '설정은 바꾸는 즉시 저장됩니다.'));
}

function viewResults(plan) {
  let title = '번역문', count = '', list;
  const whole = (text) => h('div', { class: 'match' },
    h('span', { class: 'meta' }, '#' + (st.msgIdx + 1) + ' - 캐릭터'),
    h('span', { class: 'snippet' }, text));
  if (st.msgIdx < 0) {
    list = h('div', { class: 'empty' }, '채팅 화면에서 열면 여기에 번역문이 표시됩니다.');
  } else if (st.phase === 'review' && st.showPreview) {
    title = '전체 미리보기';
    count = plan.count + '곳 수정';
    const marks = (segs) => segs.map(s => s.t === 'same' ? s.text.replace(/<GigaTrans>[\s\S]*$/, '') : h(s.t, null, s.text));
    list = [
      plan.users.map(u => h('div', { class: 'match' },
        h('span', { class: 'meta' }, '#' + (u.idx + 1) + ' - 사용자 (내 입력)'),
        h('span', { class: 'snippet' }, marks(u.segs)))),
      whole(marks(plan.out.segs)),
    ];
  } else if (st.phase === 'review') {
    title = '수정 제안';
    count = st.edits.length + '개 제안 / ' + plan.count + '곳 적용 예정';
    list = [
      st.edits.length ? st.edits.map(editCard) : h('div', { class: 'empty' }, '바꿀 곳을 찾지 못했습니다.'),
      st.busy ? h('div', { class: 'empty' }, 'AI가 대조하는 중입니다...') : null,
    ];
  } else if (st.phase === 'done' && st.undo) {
    title = '적용 결과';
    list = whole(cleanForModel(locateRegion(st.undo.after).text));
  } else {
    list = whole(cleanForModel(st.region.text) || '(번역문 없음)');
  }
  return h('section', { class: 'results' },
    h('div', { class: 'resultHead' }, h('h2', null, title), h('span', { id: 'matchCount' }, count)),
    h('div', { id: 'matchList' }, list));
}

function render() {
  const pos = st.charMsgs.indexOf(st.msgIdx);
  const busy = st.busy;
  const plan = st.phase === 'review' ? fullPlan() : null;
  if (!THEMES[settings.theme]) settings.theme = 'light';

  const header = h('header', null,
    h('h1', null, st.showSettings ? '대조 검수 설정' : '입출력 대조 검수'),
    h('div', { class: 'headerActions' },
      h('button', { class: 'headBtn', title: '설정', onclick: () => { st.showSettings = !st.showSettings; render(); } }, '⚙️'),
      h('button', {
        class: 'themeBtn', title: '테마 바꾸기 (' + THEME_ORDER.map(k => THEMES[k].label).join(' → ') + ')',
        onclick: () => {
          settings.theme = THEME_ORDER[(THEME_ORDER.indexOf(settings.theme) + 1) % THEME_ORDER.length];
          saveSettings();
          render();
        },
      }, '🎨', h('span', { class: 'lbl' }, ' ' + THEMES[settings.theme].label)),
      h('button', { class: 'headBtn', title: '닫기', onclick: closePanel }, 'x')));

  const label = (idx) => {
    const info = st.msgInfo[idx] || {};
    return '#' + (idx + 1) + (info.title ? '  ' + info.title : '') + (info.diff ? '  · 다른 곳 ' + info.diff : '');
  };
  const nav = !st.showSettings && st.msgIdx >= 0 ? h('nav', null,
    h('button', { class: 'navBtn', title: '이전 캐릭터 메시지', disabled: pos <= 0 || busy, onclick: () => moveMessage(-1) }, '‹'),
    h('select', { title: '검수할 메시지 고르기', disabled: busy, onchange: (e) => gotoMessage(Number(e.target.value)) },
      st.charMsgs.map(idx => h('option', { value: String(idx), selected: idx === st.msgIdx }, label(idx)))),
    h('button', { class: 'navBtn', title: '다음 캐릭터 메시지', disabled: pos >= st.charMsgs.length - 1 || busy, onclick: () => moveMessage(1) }, '›')) : null;

  const keep = ['.panel', '.results'].map(q => { const el = document.querySelector(q); return el ? el.scrollTop : 0; });
  document.body.replaceChildren(
    h('style', null, themeCss() + CSS),
    h('div', { class: 'app' + (nav ? '' : ' noNav') }, header, nav,
      h('main', null, st.showSettings ? viewSettingsPanel() : viewPanel(plan), viewResults(plan))));
  ['.panel', '.results'].forEach((q, i) => { const el = document.querySelector(q); if (el) el.scrollTop = keep[i]; });
}

// ============================================================
//  초기화
// ============================================================

try {
  try {
    const saved = await Risuai.pluginStorage.getItem(STORE_KEY);
    if (saved) settings = { ...DEFAULTS, ...JSON.parse(saved) };
  } catch (e) {
    console.log('[대조검수] 설정 불러오기 실패: ' + e.message);
  }

  await Risuai.registerButton({
    name: '입출력 대조 검수',
    icon: '🔎',
    iconType: 'html',
    location: 'chat',
  }, async () => {
    await openPanel();
  });

  await Risuai.registerSetting('입출력 대조 검수', async () => {
    st.showSettings = true;
    render();
    await Risuai.showContainer('fullscreen');
  }, '🔎', 'html');

  console.log('[대조검수] 준비 완료');
} catch (error) {
  console.log('[대조검수] 초기화 오류: ' + error.message);
}
