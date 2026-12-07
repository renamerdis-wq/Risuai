//@name gt_crosscheck
//@display-name 🔎 입출력 대조 검수
//@api 3.0
//@version 1.1.0

// ============================================================
//  입출력 대조 검수 (GigaTrans 호환)
//
//  번역된 출력(한글)을 유저가 실제로 쓴 한글 입력과 대조해서
//  어긋난 부분(이름 표기, 호칭/말투, 유저 대사 되받아쓰기 등)만
//  "찾기 → 바꾸기" 목록으로 뽑아 주고, 확인한 것만 적용한다.
//
//  - 모델은 수정 목록(JSON)만 내놓으므로 출력 토큰이 적다.
//  - 적용 범위는 번역문 구간뿐. <GigaTrans>원문</GigaTrans>은 건드리지 않는다.
// ============================================================

const STORE_KEY = 'gtcc_settings_v1';
const TAG_OPEN = '<GigaTrans>';
const TAG_CLOSE = '</GigaTrans>';
const SEP_TAG = '<GT-SEP/>';
const CTRL_RE = /\n*<GT-CTRL[^/]*\/>/g;
const PROTECTED = ['Thoughts', 'Before_Response', 'memo', 'RP-Guide', 'Metatron', 'CMLS', 'WorldManager', 'Prototype', 'Fold'];
const HANGUL_RE = /[가-힣]/;

const DEFAULTS = {
  mode: 'otherAx',      // runLLMModel mode: otherAx | translate | submodel | model
  userCount: 1,         // 참조할 직전 유저 입력 개수
  autoRun: true,        // 창을 열면 바로 검수
  includeEnglish: false,// 영어 원문도 같이 보내기 (토큰↑, 정확도↑)
  userRegex: '',        // 유저 메시지에서 한글 원문만 뽑는 정규식 (선택)
  notes: '',            // 추가 지시 / 용어집
  theme: 'light',       // light | dark
};

const SYSTEM_PROMPT = `You are a consistency checker for Korean roleplay/fiction text.

[USER_INPUT] is what the user actually wrote, in Korean.
[OUTPUT_KO] is a Korean translation of an AI reply. That reply was written in English after reading an English translation of the user's input, and the translator never saw the user's Korean. So [OUTPUT_KO] can contradict the user's own wording.

Find ONLY the spots in [OUTPUT_KO] that are inconsistent with [USER_INPUT]:
- names, nicknames, place names, coined terms that are spelled or transliterated differently from the user's wording
- the user's own lines or actions that are quoted or echoed back with different wording
- forms of address and speech level (반말/존댓말, 호칭) that conflict with what the user established
- facts from the user's input that came out wrong (gender, numbers, relationships, who did what)

Do NOT polish style. Do NOT touch awkward sentences that do not conflict with the user's input. Do NOT invent problems.

Return ONLY a JSON array. No prose, no code fence. Each item:
{"find": "<substring copied verbatim from OUTPUT_KO, as short as possible while still unambiguous>", "replace": "<corrected text>", "reason": "<short reason in Korean>"}
If a changed word has a particle attached (은/는, 이/가, 을/를, 와/과, 로/으로), include the particle in both find and replace so it stays grammatical.
If nothing needs fixing, return [].`;

let settings = { ...DEFAULTS };
// ---------- state ----------
const st = {
  charIdx: -1, chatIdx: -1, msgIdx: -1,
  charMsgs: [],       // 검수 가능한(char) 메시지 인덱스들
  data: '',           // 대상 메시지 원본 data
  region: null,       // { start, end, text }  번역문 구간
  english: '',
  userText: '',
  edits: [],          // { find, replace, reason, on, count }
  phase: 'idle',      // idle | loading | review | done | error
  message: '',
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

// 켜진 수정들을 원본 구간에 한 번에 적용 (겹치면 목록에서 먼저 나온 쪽 우선)
function buildPlan(text, edits) {
  const hits = [];
  edits.forEach((ed, order) => {
    if (!ed.on || !ed.find || ed.find === ed.replace) return;
    for (const m of findMatches(text, ed.find)) hits.push({ ...m, order, replace: ed.replace });
  });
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
  st.edits = [];
  st.undo = null;
  st.showPreview = false;
}

async function openPanel() {
  st.runId++;
  st.showSettings = false;
  st.message = '';
  const loaded = await loadChat();
  if (!loaded) {
    st.phase = 'error';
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
  msgs.forEach((m, i) => { if (m && m.role === 'char' && (m.data || '').trim()) st.charMsgs.push(i); });
  if (st.charMsgs.length === 0) {
    st.phase = 'error';
    st.msgIdx = -1;
    st.message = '검수할 AI 메시지가 없어요.';
    render();
    await Risuai.showContainer('fullscreen');
    return;
  }
  selectMessage(msgs, st.charMsgs[st.charMsgs.length - 1]);
  st.phase = 'idle';
  render();
  await Risuai.showContainer('fullscreen');
  if (settings.autoRun && HANGUL_RE.test(st.userText)) runCheck();
}

async function moveMessage(delta) {
  const pos = st.charMsgs.indexOf(st.msgIdx) + delta;
  if (pos < 0 || pos >= st.charMsgs.length) return;
  st.runId++;
  const loaded = await loadChat();
  if (!loaded || loaded.charIdx !== st.charIdx || loaded.chatIdx !== st.chatIdx) return closePanel();
  const idx = st.charMsgs[pos];
  if (!loaded.chat.message[idx]) return;
  selectMessage(loaded.chat.message, idx);
  st.phase = 'idle';
  st.message = '';
  render();
}

async function runCheck() {
  const outputKo = cleanForModel(st.region.text);
  if (!outputKo) {
    st.phase = 'error';
    st.message = '이 메시지에는 검수할 번역문이 없어요.';
    return render();
  }
  if (!st.userText.trim()) {
    st.phase = 'error';
    st.message = '대조할 유저 입력이 비어 있어요. 아래 칸에 한글 원문을 넣고 다시 눌러 주세요.';
    return render();
  }
  const runId = ++st.runId;
  st.phase = 'loading';
  st.message = '';
  st.edits = [];
  render();

  let content = '[USER_INPUT]\n' + st.userText.trim() + '\n\n[OUTPUT_KO]\n' + outputKo;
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
    st.phase = 'error';
    st.message = '모델 요청 실패: ' + (res && typeof res.result === 'string' ? res.result : '알 수 없는 응답');
    return render();
  }
  const parsed = parseEdits(res.result);
  if (parsed === null) {
    st.phase = 'error';
    st.message = '모델 응답을 수정 목록으로 읽지 못했어요.\n\n' + res.result.slice(0, 600);
    return render();
  }
  st.edits = parsed.map(ed => {
    const count = findMatches(st.region.text, ed.find).length;
    return { ...ed, count, on: count > 0 };
  });
  st.phase = 'review';
  render();
}

async function applyEdits() {
  const plan = buildPlan(st.region.text, st.edits);
  if (plan.count === 0) return;
  const loaded = await loadChat();
  const cur = loaded && loaded.charIdx === st.charIdx && loaded.chatIdx === st.chatIdx
    ? loaded.chat.message[st.msgIdx] : null;
  if (!cur || (cur.data || '') !== st.data) {
    st.phase = 'error';
    st.message = '검수하는 사이에 메시지가 바뀌었어요. 아무것도 적용하지 않았어요. 창을 닫고 다시 검수해 주세요.';
    return render();
  }
  const next = st.data.slice(0, st.region.start) + plan.result + st.data.slice(st.region.end);
  loaded.chat.message[st.msgIdx].data = next;
  await Risuai.setChatToIndex(st.charIdx, st.chatIdx, loaded.chat);
  st.undo = { before: st.data, after: next };
  st.phase = 'done';
  st.message = plan.count + '곳을 수정했어요.';
  render();
}

async function undoApply() {
  if (!st.undo) return;
  const loaded = await loadChat();
  const cur = loaded && loaded.charIdx === st.charIdx && loaded.chatIdx === st.chatIdx
    ? loaded.chat.message[st.msgIdx] : null;
  if (!cur || (cur.data || '') !== st.undo.after) {
    st.message = '그 뒤로 메시지가 또 바뀌어서 되돌릴 수 없어요.';
    st.undo = null;
    return render();
  }
  loaded.chat.message[st.msgIdx].data = st.undo.before;
  await Risuai.setChatToIndex(st.charIdx, st.chatIdx, loaded.chat);
  st.undo = null;
  st.phase = 'review';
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
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  }
  return el;
}

const CSS = `
:root { color-scheme: light; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
* { box-sizing: border-box; }
html, body { height: 100%; }
body { margin: 0; background: #f7f7f4; color: #242424; }
.app { height: 100%; display: grid; grid-template-rows: auto 1fr; }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 16px 20px; border-bottom: 1px solid #d7d7d0; background: #ffffff; }
h1 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.headerActions { display: flex; align-items: center; gap: 8px; flex: none; }
.headBtn { width: 36px; height: 36px; padding: 0; font-size: 16px; line-height: 1; }
.msgNo { min-width: 36px; text-align: center; color: #62625b; font-size: 13px; font-weight: 700; }
main { display: grid; grid-template-columns: minmax(320px, 420px) 1fr; min-height: 0; }
.panel { padding: 18px; border-right: 1px solid #d7d7d0; background: #fbfbf8; overflow: auto; }
.results { padding: 18px; overflow: auto; }
label { display: block; margin: 0 0 6px; font-size: 13px; font-weight: 650; }
input[type="text"], textarea, select { width: 100%; height: 38px; border: 1px solid #bdbdb5; border-radius: 6px; padding: 0 10px; background: #ffffff; color: #242424; font-size: 14px; font-family: inherit; }
textarea { display: block; height: auto; min-height: 38px; padding: 8px 10px; line-height: 1.45; resize: vertical; overflow: auto; }
.hint { margin: 5px 0 0; color: #62625b; font-size: 12px; line-height: 1.4; }
.field { margin-bottom: 14px; }
.checks { display: flex; flex-direction: column; gap: 8px; margin: 12px 0 16px; }
.check { display: inline-flex; align-items: center; gap: 7px; margin: 0; font-size: 13px; font-weight: 500; }
.actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.actions .wide { grid-column: 1 / -1; }
.viewActions { display: grid; grid-template-columns: 1fr; gap: 8px; margin: 14px 0; }
button { min-height: 36px; padding: 0 10px; border: 1px solid #b9b9b0; border-radius: 6px; background: #ffffff; color: #242424; font-weight: 650; font-family: inherit; font-size: 13px; cursor: pointer; }
button:disabled { opacity: 0.45; cursor: default; }
button.primary { border-color: #315f72; background: #315f72; color: #ffffff; }
button.danger { border-color: #9b5a4d; color: #8d3f33; }
.status { margin-top: 14px; min-height: 34px; padding: 9px 10px; border: 1px solid #d2d2c9; border-radius: 6px; background: #ffffff; color: #4a4a45; font-size: 13px; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; }
.status.error { border-color: #d0a19a; color: #8d3f33; }
.status.success { border-color: #9ab78d; color: #356a2f; }
.resultHead { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.resultHead h2 { margin: 0; font-size: 15px; }
#matchCount { color: #5d5d56; font-size: 13px; }
#matchList { display: grid; gap: 8px; }
.match { width: 100%; min-height: 64px; padding: 10px 12px; text-align: left; background: #ffffff; border: 1px solid #d0d0c8; border-radius: 6px; }
.match.active { border-color: #315f72; box-shadow: 0 0 0 2px rgba(49, 95, 114, 0.16); }
.match.off { opacity: 0.55; }
.metaRow { display: flex; align-items: center; gap: 8px; margin-bottom: 5px; }
.metaRow .check { flex: 1; min-width: 0; color: #62625b; font-size: 12px; font-weight: 700; }
.metaRow button { min-height: 26px; padding: 0 8px; }
.meta { display: block; margin-bottom: 5px; color: #62625b; font-size: 12px; font-weight: 700; }
.snippet { display: block; overflow-wrap: anywhere; white-space: pre-wrap; font-size: 13px; line-height: 1.45; font-weight: 500; user-select: text; }
.editRow { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 8px; margin-top: 8px; }
.editRow span { color: #62625b; font-size: 12px; font-weight: 700; }
del { padding: 0 2px; border-radius: 3px; background: #ffd9d3; color: inherit; }
ins { padding: 0 2px; border-radius: 3px; background: #d5efc9; color: inherit; text-decoration: none; }
.empty { padding: 20px; border: 1px dashed #c9c9c0; border-radius: 6px; color: #66665f; text-align: center; background: #ffffff; }
@media (max-width: 760px) {
  .app { height: auto; min-height: 100%; }
  main { grid-template-columns: 1fr; }
  .panel { border-right: 0; border-bottom: 1px solid #d7d7d0; overflow: visible; }
  .results { overflow: visible; }
  header { padding: 12px 14px; }
}
body[data-theme="dark"] { color-scheme: dark; background: #1c1d1d; color: #f1f1ed; }
body[data-theme="dark"] header, body[data-theme="dark"] .panel, body[data-theme="dark"] .match, body[data-theme="dark"] .empty,
body[data-theme="dark"] .status, body[data-theme="dark"] input[type="text"], body[data-theme="dark"] textarea,
body[data-theme="dark"] select, body[data-theme="dark"] button { background: #252626; color: #f1f1ed; border-color: #464743; }
body[data-theme="dark"] button.primary { background: #3f7488; border-color: #3f7488; }
body[data-theme="dark"] button.danger { border-color: #9b5a4d; color: #ffb4a8; }
body[data-theme="dark"] .match.active { border-color: #3f7488; }
body[data-theme="dark"] .status.error { border-color: #9b5a4d; color: #ffb4a8; }
body[data-theme="dark"] .status.success { border-color: #698b5b; color: #bde6ad; }
body[data-theme="dark"] .hint, body[data-theme="dark"] .meta, body[data-theme="dark"] .msgNo, body[data-theme="dark"] #matchCount,
body[data-theme="dark"] .metaRow .check, body[data-theme="dark"] .editRow span { color: #b7b7ae; }
body[data-theme="dark"] del { background: #6b3029; }
body[data-theme="dark"] ins { background: #33562a; }
`;

function snippet(ed) {
  const text = st.region.text;
  const m = findMatches(text, ed.find)[0];
  if (!m) return h('span', { class: 'snippet' }, h('del', null, ed.find || '…'), ' → ', h('ins', null, ed.replace || '…'));
  const PAD = 60;
  const a = Math.max(0, m.s - PAD), b = Math.min(text.length, m.e + PAD);
  return h('span', { class: 'snippet' },
    (a > 0 ? '... ' : '') + text.slice(a, m.s).replace(/^\s+/, ''),
    h('del', null, text.slice(m.s, m.e)),
    h('ins', null, ed.replace),
    text.slice(m.e, b).replace(/\s+$/, '') + (b < text.length ? ' ...' : ''));
}

function recount(ed) {
  ed.count = findMatches(st.region.text, ed.find).length;
  if (ed.count === 0) ed.on = false;
}

function editCard(ed, i) {
  const status = ed.count === 0
    ? (ed.find ? '출력에서 못 찾음' : '찾을 말을 입력하세요')
    : (ed.count > 1 ? ed.count + '곳 모두 바뀜' : '1곳');
  return h('div', { class: 'match' + (ed.on ? ' active' : ' off') },
    h('div', { class: 'metaRow' },
      h('label', { class: 'check' },
        h('input', {
          type: 'checkbox', checked: ed.on, disabled: ed.count === 0,
          onchange: (e) => { ed.on = e.target.checked; render(); },
        }),
        '#' + (i + 1) + ' - ' + (ed.reason || '수정') + ' · ' + status),
      ed.manual ? h('button', { title: '삭제', onclick: () => { st.edits.splice(i, 1); render(); } }, 'x') : null),
    snippet(ed),
    ed.manual ? h('div', { class: 'editRow' },
      h('span', null, '찾기'),
      h('input', {
        type: 'text', value: ed.find, placeholder: '찾을 단어',
        onchange: (e) => { ed.find = e.target.value; recount(ed); ed.on = ed.count > 0; render(); },
      })) : null,
    h('div', { class: 'editRow' },
      h('span', null, '바꾸기'),
      h('input', {
        type: 'text', value: ed.replace, placeholder: '바꿀 단어',
        onchange: (e) => { ed.replace = e.target.value; render(); },
      })));
}

function viewPanel(plan) {
  const hasMsg = st.msgIdx >= 0;
  const busy = st.phase === 'loading';
  const defaults = {
    idle: '직전 유저 입력과 번역문을 대조합니다. "검수 시작"을 누르세요.',
    loading: '유저 입력과 대조하는 중입니다...',
    review: plan && plan.count > 0 ? '체크한 수정 ' + plan.count + '곳이 바뀝니다. 확인 후 적용하세요.' : '적용할 수정이 없습니다.',
  };
  const kind = st.phase === 'error' ? ' error' : st.phase === 'done' ? ' success' : '';
  return h('section', { class: 'panel' },
    h('div', { class: 'field' },
      h('label', null, '대조할 유저 입력'),
      h('textarea', {
        value: st.userText, rows: 6, spellcheck: false, disabled: !hasMsg,
        placeholder: '유저 메시지에서 한글을 찾지 못했어요. 한글 원문을 여기에 붙여넣으세요.',
        onchange: (e) => { st.userText = e.target.value; },
      }),
      h('p', { class: 'hint' }, '직전 유저 메시지에서 가져왔어요. 고친 뒤 다시 검수할 수 있어요.')),
    h('div', { class: 'actions' },
      h('button', { class: st.phase === 'review' ? '' : 'primary', disabled: !hasMsg || busy || st.phase === 'done', onclick: runCheck },
        st.phase === 'idle' ? '검수 시작' : '다시 검수'),
      h('button', { class: st.phase === 'review' ? 'primary' : '', disabled: !plan || plan.count === 0, onclick: applyEdits }, '선택 적용'),
      h('button', { class: 'danger wide', disabled: !st.undo, onclick: undoApply }, '되돌리기')),
    h('div', { class: 'viewActions' },
      h('button', {
        disabled: st.phase !== 'review',
        onclick: () => {
          st.edits.push({ find: '', replace: '', reason: '직접 추가', on: false, count: 0, manual: true });
          render();
        },
      }, '수정 직접 추가'),
      h('button', { disabled: st.phase !== 'review', onclick: () => { st.showPreview = !st.showPreview; render(); } },
        st.showPreview ? '수정 목록 보기' : '전체 미리보기')),
    h('div', { class: 'status' + kind }, st.message || defaults[st.phase] || ''));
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
    field('검수에 쓸 모델',
      h('select', { onchange: (e) => { settings.mode = e.target.value; saveSettings(); } },
        modes.map(([v, t]) => h('option', { value: v, selected: settings.mode === v }, t))),
      '리스 설정에서 보조 모델을 항목별로 나눴다면 그 모델이, 아니면 보조 모델이 쓰여요.'),
    field('참조할 유저 입력 개수',
      h('select', { onchange: (e) => { settings.userCount = Number(e.target.value); saveSettings(); } },
        [1, 2, 3, 5].map(n => h('option', { value: String(n), selected: settings.userCount === n }, '직전 ' + n + '개'))),
      '많을수록 예전 턴의 표기까지 대조하지만 입력 토큰이 늘어요.'),
    h('div', { class: 'checks' },
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: settings.autoRun, onchange: (e) => { settings.autoRun = e.target.checked; saveSettings(); } }),
        '창을 열면 바로 검수 시작'),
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
      '유저 메시지에 한글 원문과 영어 번역이 같이 저장돼 있을 때 한글만 뽑는 정규식. 괄호 그룹이 있으면 그 안만 써요.'),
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
  } else if (st.phase === 'loading') {
    list = [whole(cleanForModel(st.region.text)), h('div', { class: 'empty' }, '대조하는 중입니다...')];
  } else if (st.phase === 'review' && st.showPreview) {
    title = '전체 미리보기';
    count = plan.count + '곳 수정';
    list = whole(plan.segs.map(s => s.t === 'same' ? s.text : h(s.t, null, s.text)));
  } else if (st.phase === 'review') {
    title = '수정 제안';
    count = st.edits.length + '개 제안 / ' + plan.count + '곳 적용 예정';
    list = st.edits.length
      ? st.edits.map(editCard)
      : h('div', { class: 'empty' }, '유저 입력과 어긋난 부분을 찾지 못했습니다.');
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
  const busy = st.phase === 'loading';
  const plan = st.phase === 'review' ? buildPlan(st.region.text, st.edits) : null;
  const dark = settings.theme === 'dark';

  const header = h('header', null,
    h('h1', null, st.showSettings ? '대조 검수 설정' : '입출력 대조 검수'),
    h('div', { class: 'headerActions' },
      !st.showSettings && st.msgIdx >= 0 ? [
        h('button', { class: 'headBtn', title: '이전 캐릭터 메시지', disabled: pos <= 0 || busy, onclick: () => moveMessage(-1) }, '‹'),
        h('span', { class: 'msgNo' }, '#' + (st.msgIdx + 1)),
        h('button', { class: 'headBtn', title: '다음 캐릭터 메시지', disabled: pos >= st.charMsgs.length - 1 || busy, onclick: () => moveMessage(1) }, '›'),
      ] : null,
      h('button', { class: 'headBtn', title: '설정', onclick: () => { st.showSettings = !st.showSettings; render(); } }, '⚙️'),
      h('button', {
        class: 'headBtn', title: dark ? '라이트 모드로 변경' : '다크 모드로 변경',
        onclick: () => { settings.theme = dark ? 'light' : 'dark'; saveSettings(); render(); },
      }, dark ? '☀️' : '🌙'),
      h('button', { class: 'headBtn', title: '닫기', onclick: closePanel }, 'x')));

  const keep = ['.panel', '.results'].map(q => { const el = document.querySelector(q); return el ? el.scrollTop : 0; });
  document.body.dataset.theme = dark ? 'dark' : 'light';
  document.body.replaceChildren(
    h('style', null, CSS),
    h('div', { class: 'app' }, header,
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
