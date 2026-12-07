//@name gt_crosscheck
//@display-name 🔎 입출력 대조 검수
//@api 3.0
//@version 1.0.0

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
let theme = {
  bgcolor: '#282a36', darkbg: '#21222c', borderc: '#6272a4', selected: '#44475a',
  draculared: '#ff5555', textcolor: '#f8f8f2', textcolor2: '#64748b', darkbutton: '#374151',
};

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
  showUser: false,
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
  st.showUser = !HANGUL_RE.test(st.userText);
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
    st.showUser = true;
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
//  UI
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

function css() {
  const c = theme;
  return `
*{box-sizing:border-box}
html,body{margin:0;height:100%;font-family:system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:${c.textcolor};font-size:14px;line-height:1.5}
.back{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}
.card{background:${c.bgcolor};border:1px solid ${c.borderc};border-radius:12px;width:100%;max-width:720px;max-height:100%;display:flex;flex-direction:column;overflow:hidden}
.head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid ${c.borderc};background:${c.darkbg}}
.head .title{font-weight:700;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.body{padding:12px;overflow:auto;display:flex;flex-direction:column;gap:10px}
.foot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid ${c.borderc};background:${c.darkbg};flex-wrap:wrap;align-items:center}
.foot .grow{flex:1;min-width:0;opacity:.75;font-size:12px}
button{font:inherit;color:${c.textcolor};background:${c.darkbutton};border:1px solid ${c.borderc};border-radius:8px;padding:6px 12px;cursor:pointer}
button:hover:not(:disabled){background:${c.selected}}
button:disabled{opacity:.4;cursor:default}
button.primary{background:#16a34a;border-color:#16a34a;color:#fff;font-weight:700}
button.primary:hover:not(:disabled){background:#15803d}
button.icon{padding:4px 9px}
button.link{background:none;border:none;padding:0;text-decoration:underline;opacity:.8}
input[type=text],textarea,select{font:inherit;color:${c.textcolor};background:${c.darkbg};border:1px solid ${c.borderc};border-radius:6px;padding:6px 8px;width:100%}
textarea{resize:vertical;min-height:70px}
.muted{opacity:.7;font-size:12px}
.note{white-space:pre-wrap;word-break:break-word;border:1px solid ${c.borderc};border-radius:8px;padding:10px;background:${c.darkbg}}
.note.err{border-color:${c.draculared}}
.item{border:1px solid ${c.borderc};border-radius:8px;padding:10px;display:flex;gap:10px;align-items:flex-start}
.item.off{opacity:.5}
.item .main{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
.item input[type=checkbox]{width:18px;height:18px;margin-top:2px;flex:none}
.ctx{white-space:pre-wrap;word-break:break-word}
del{background:rgba(255,85,85,.25);color:inherit;text-decoration:line-through;border-radius:3px;padding:0 2px}
ins{background:rgba(80,250,123,.25);color:inherit;text-decoration:none;border-radius:3px;padding:0 2px}
.row{display:flex;gap:8px;align-items:center}
.row label{flex:none;font-size:12px;opacity:.7}
.preview{white-space:pre-wrap;word-break:break-word;border:1px solid ${c.borderc};border-radius:8px;padding:10px;background:${c.darkbg};max-height:40vh;overflow:auto}
.field{display:flex;flex-direction:column;gap:4px}
.field>span{font-weight:600}
.check{display:flex;gap:8px;align-items:center}
.spin{width:18px;height:18px;border:3px solid ${c.borderc};border-top-color:${c.textcolor};border-radius:50%;animation:sp 0.8s linear infinite;flex:none}
@keyframes sp{to{transform:rotate(360deg)}}
@media (max-width:520px){.back{padding:0}.card{border-radius:0;height:100%;max-width:none;border:none}}
`;
}

function snippet(ed) {
  const text = st.region.text;
  const m = findMatches(text, ed.find)[0];
  if (!m) return h('div', { class: 'ctx' }, h('del', null, ed.find), ' → ', h('ins', null, ed.replace));
  const PAD = 28;
  const a = Math.max(0, m.s - PAD), b = Math.min(text.length, m.e + PAD);
  const flat = (s) => s.replace(/\s*\n\s*/g, ' ');
  return h('div', { class: 'ctx' },
    (a > 0 ? '…' : '') + flat(text.slice(a, m.s)),
    h('del', null, text.slice(m.s, m.e)),
    h('ins', null, ed.replace),
    flat(text.slice(m.e, b)) + (b < text.length ? '…' : ''));
}

function recount(ed) {
  ed.count = findMatches(st.region.text, ed.find).length;
  if (ed.count === 0) ed.on = false;
}

function viewEdits() {
  const box = h('div', { style: 'display:flex;flex-direction:column;gap:8px' });
  if (st.edits.length === 0) {
    box.appendChild(h('div', { class: 'note' }, '유저 입력과 어긋난 부분을 찾지 못했어요. ✓'));
  }
  st.edits.forEach((ed, i) => {
    const manual = !!ed.manual;
    const status = ed.count === 0
      ? (ed.find ? '출력에서 못 찾음' : '찾을 말을 입력하세요')
      : (ed.count > 1 ? ed.count + '곳 모두 바뀜' : '1곳');
    box.appendChild(h('div', { class: 'item' + (ed.on ? '' : ' off') },
      h('input', {
        type: 'checkbox', checked: ed.on, disabled: ed.count === 0,
        onchange: (e) => { ed.on = e.target.checked; render(); },
      }),
      h('div', { class: 'main' },
        manual ? null : snippet(ed),
        manual ? h('div', { class: 'row' },
          h('label', null, '찾기'),
          h('input', {
            type: 'text', value: ed.find, placeholder: '찾을 말',
            onchange: (e) => { ed.find = e.target.value; recount(ed); ed.on = ed.count > 0; render(); },
          })) : null,
        h('div', { class: 'row' },
          h('label', null, '바꾸기'),
          h('input', {
            type: 'text', value: ed.replace, placeholder: '바꿀 말',
            onchange: (e) => { ed.replace = e.target.value; render(); },
          })),
        h('div', { class: 'muted' }, status + (ed.reason ? ' · ' + ed.reason : ''))),
      manual ? h('button', {
        class: 'icon', title: '삭제',
        onclick: () => { st.edits.splice(i, 1); render(); },
      }, '✕') : null));
  });
  box.appendChild(h('div', { class: 'row' },
    h('button', {
      onclick: () => {
        st.edits.push({ find: '', replace: '', reason: '직접 추가', on: false, count: 0, manual: true });
        render();
      },
    }, '＋ 직접 추가'),
    h('button', { onclick: () => { st.showPreview = !st.showPreview; render(); } },
      st.showPreview ? '전체 미리보기 닫기' : '전체 미리보기')));
  if (st.showPreview) {
    const plan = buildPlan(st.region.text, st.edits);
    box.appendChild(h('div', { class: 'preview' },
      plan.segs.map(s => s.t === 'same' ? s.text : h(s.t, null, s.text))));
  }
  return box;
}

function viewUser() {
  return h('div', { class: 'field' },
    h('div', { class: 'row' },
      h('span', { style: 'font-weight:600;flex:1' }, '대조할 유저 입력'),
      h('button', { class: 'link', onclick: () => { st.showUser = !st.showUser; render(); } },
        st.showUser ? '접기' : '보기/고치기')),
    st.showUser ? h('textarea', {
      value: st.userText, rows: 5,
      placeholder: '유저 메시지에서 한글을 찾지 못했어요. 한글 원문을 여기에 붙여 넣으세요.',
      onchange: (e) => { st.userText = e.target.value; },
    }) : h('div', { class: 'muted', style: 'white-space:nowrap;overflow:hidden;text-overflow:ellipsis' },
      st.userText.replace(/\s+/g, ' ').slice(0, 120) || '(비어 있음)'));
}

function viewSettings() {
  const field = (label, control, hint) => h('label', { class: 'field' },
    h('span', null, label), control, hint ? h('div', { class: 'muted' }, hint) : null);
  const modes = [
    ['otherAx', '보조 모델 (기타)'],
    ['translate', '보조 모델 (번역)'],
    ['submodel', '보조 모델'],
    ['model', '메인 모델'],
  ];
  return h('div', { style: 'display:flex;flex-direction:column;gap:12px' },
    field('검수에 쓸 모델',
      h('select', { onchange: (e) => { settings.mode = e.target.value; saveSettings(); } },
        modes.map(([v, t]) => h('option', { value: v, selected: settings.mode === v }, t))),
      '리스 설정의 "보조 모델 분리"를 켰다면 항목별 모델이, 아니면 보조 모델이 쓰여요.'),
    field('참조할 유저 입력 개수',
      h('select', { onchange: (e) => { settings.userCount = Number(e.target.value); saveSettings(); } },
        [1, 2, 3, 5].map(n => h('option', { value: String(n), selected: settings.userCount === n }, '직전 ' + n + '개'))),
      '많을수록 예전 턴의 표기까지 대조하지만 입력 토큰이 늘어요.'),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: settings.autoRun, onchange: (e) => { settings.autoRun = e.target.checked; saveSettings(); } }),
      h('span', null, '창을 열면 바로 검수 시작')),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: settings.includeEnglish, onchange: (e) => { settings.includeEnglish = e.target.checked; saveSettings(); } }),
      h('span', null, '영어 원문도 같이 보내기 (토큰 더 씀)')),
    field('추가 지시 / 용어집',
      h('textarea', {
        value: settings.notes, rows: 4, placeholder: '예) 준범은 도엽에게 항상 반말. "Lena Lions"는 "레나 라이온즈".',
        onchange: (e) => { settings.notes = e.target.value; saveSettings(); },
      })),
    field('유저 입력 추출 정규식 (선택)',
      h('input', {
        type: 'text', value: settings.userRegex, placeholder: '예) <KO>([\\s\\S]*?)</KO>',
        onchange: (e) => { settings.userRegex = e.target.value; saveSettings(); },
      }),
      '유저 메시지에 한글 원문과 영어 번역이 같이 저장돼 있을 때, 한글 부분만 뽑는 정규식. 괄호 그룹이 있으면 그 안만 써요.'));
}

function render() {
  const pos = st.charMsgs.indexOf(st.msgIdx);
  const hasMsg = st.msgIdx >= 0;
  const plan = st.phase === 'review' ? buildPlan(st.region.text, st.edits) : null;

  const body = h('div', { class: 'body' });
  if (st.showSettings) {
    body.appendChild(viewSettings());
  } else {
    if (hasMsg) body.appendChild(viewUser());
    if (st.message) body.appendChild(h('div', { class: 'note' + (st.phase === 'error' ? ' err' : '') }, st.message));
    if (st.phase === 'loading') {
      body.appendChild(h('div', { class: 'row', style: 'padding:16px 4px' },
        h('div', { class: 'spin' }), h('span', null, '유저 입력과 대조하는 중…')));
    }
    if (st.phase === 'idle' && hasMsg) {
      body.appendChild(h('div', { class: 'preview' }, cleanForModel(st.region.text) || '(번역문 없음)'));
    }
    if (st.phase === 'review') body.appendChild(viewEdits());
  }

  const foot = h('div', { class: 'foot' });
  if (st.showSettings) {
    foot.appendChild(h('div', { class: 'grow' }, '설정은 바꾸는 즉시 저장돼요.'));
    foot.appendChild(h('button', { class: 'primary', onclick: () => { if (st.msgIdx < 0) return closePanel(); st.showSettings = false; render(); } }, st.msgIdx < 0 ? '닫기' : '돌아가기'));
  } else {
    foot.appendChild(h('div', { class: 'grow' },
      plan ? (plan.count > 0 ? plan.count + '곳이 바뀝니다' : '적용할 수정이 없어요') : ''));
    if (st.phase === 'done' && st.undo) foot.appendChild(h('button', { onclick: undoApply }, '되돌리기'));
    if (hasMsg && st.phase !== 'loading' && st.phase !== 'done') {
      foot.appendChild(h('button', { onclick: runCheck }, st.phase === 'idle' ? '검수 시작' : '다시 검수'));
    }
    if (st.phase === 'review') {
      foot.appendChild(h('button', { class: 'primary', disabled: !plan || plan.count === 0, onclick: applyEdits }, '선택한 수정 적용'));
    }
    foot.appendChild(h('button', { onclick: closePanel }, st.phase === 'done' ? '닫기' : '취소'));
  }

  const card = h('div', { class: 'card', onclick: (e) => e.stopPropagation() },
    h('div', { class: 'head' },
      h('div', { class: 'title' }, st.showSettings ? '🔎 대조 검수 설정' : '🔎 입출력 대조 검수'),
      !st.showSettings && hasMsg ? [
        h('button', { class: 'icon', title: '이전 AI 메시지', disabled: pos <= 0 || st.phase === 'loading', onclick: () => moveMessage(-1) }, '◀'),
        h('span', { class: 'muted' }, '#' + (st.msgIdx + 1)),
        h('button', { class: 'icon', title: '다음 AI 메시지', disabled: pos >= st.charMsgs.length - 1 || st.phase === 'loading', onclick: () => moveMessage(1) }, '▶'),
      ] : null,
      h('button', { class: 'icon', title: '설정', onclick: () => { st.showSettings = !st.showSettings; render(); } }, '⚙'),
      h('button', { class: 'icon', title: '닫기', onclick: closePanel }, '✕')),
    body, foot);

  const scroll = document.querySelector('.body');
  const top = scroll ? scroll.scrollTop : 0;
  document.body.replaceChildren(h('style', null, css()), h('div', { class: 'back', onclick: closePanel }, card));
  const now = document.querySelector('.body');
  if (now) now.scrollTop = top;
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

  const refreshTheme = async () => {
    try {
      const cs = await Risuai.getColorScheme();
      if (cs && cs.scheme) theme = { ...theme, ...cs.scheme };
    } catch { /* 기본 색 유지 */ }
  };

  await Risuai.registerButton({
    name: '입출력 대조 검수',
    icon: '🔎',
    iconType: 'html',
    location: 'chat',
  }, async () => {
    await refreshTheme();
    await openPanel();
  });

  await Risuai.registerSetting('입출력 대조 검수', async () => {
    await refreshTheme();
    st.showSettings = true;
    render();
    await Risuai.showContainer('fullscreen');
  }, '🔎', 'html');

  console.log('[대조검수] 준비 완료');
} catch (error) {
  console.log('[대조검수] 초기화 오류: ' + error.message);
}
