//@name chat_merge
//@display-name 🧩 채팅 합치기
//@api 3.0
//@version 1.2.0

// ============================================================
//  채팅 합치기
//
//  채팅 두 개(앞 + 뒤)를 이어 붙여 새 채팅 하나로 만든다.
//  하나만 고르면 그 채팅의 고른 범위만 잘라 새 채팅으로 만든다 (앞부분 잘라내기).
//  - 고를 수 있는 것: 지금 캐릭터의 채팅, 또는 내보낸 채팅 파일(.json)
//  - 원본 채팅은 건드리지 않는다. 결과는 새 채팅으로 추가하거나 파일로 저장한다.
//  - 뒤 채팅의 앞부분이 앞 채팅의 끝부분과 똑같으면(이어 쓰려고 복사한 경우) 겹친 만큼 뺀다.
// ============================================================

const STORE_KEY = 'chat_merge_settings_v1';
const DEFAULTS = { theme: 'light' };
let settings = { ...DEFAULTS };

const st = {
  charIdx: -1,
  charName: '',
  chats: [],            // 지금 캐릭터의 채팅 목록 [{ index, name, count }]
  slots: [emptySlot(), emptySlot()],  // [앞, 뒤]
  dedupe: true,         // 겹치는 메시지 빼기
  base: 1,              // 노트·로어북·메모리·변수를 어느 쪽에서 가져올지 (0 앞 / 1 뒤)
  mergeLore: true,      // 채팅 로어북은 양쪽 것을 합치기
  name: '',
  nameTouched: false,
  busy: false,
  message: '',
  kind: '',
  added: null,          // 방금 추가한 채팅 { id } - 되돌리기용
};

function emptySlot() {
  return { source: '', chat: null, label: '', folders: [], from: '', to: '', fileChats: null, error: '' };
}

// ---------- 순수 로직 ----------

const uuid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => ((c === 'x' ? Math.random() * 16 : 8 + Math.random() * 4) | 0).toString(16)));

const clone = (v) => JSON.parse(JSON.stringify(v));

// 내보낸 파일에서 채팅들을 꺼낸다 (risuChat / risuAllChats)
function parseExport(text) {
  let json;
  try { json = JSON.parse(text); } catch (e) { throw new Error('JSON 파일이 아니에요.'); }
  const ok = (c) => c && Array.isArray(c.message);
  if (json && (json.type === 'risuChat' || json.type === 'risuAllChats')) {
    const chats = (Array.isArray(json.data) ? json.data : [json.data]).filter(ok);
    if (chats.length) return { chats, folders: Array.isArray(json.folders) ? json.folders : [] };
  }
  if (ok(json)) return { chats: [json], folders: [] };
  throw new Error('리스에서 내보낸 채팅 파일이 아니에요.');
}

// "3" 같은 입력을 1부터 세는 번호로. 비었거나 이상하면 기본값.
function pickNumber(text, fallback, max) {
  const n = parseInt(String(text || '').trim(), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, 1), Math.max(max, 1));
}

// 슬롯에서 실제로 쓸 메시지 구간
function sliceOf(slot) {
  const all = (slot.chat && slot.chat.message) || [];
  const from = pickNumber(slot.from, 1, all.length);
  const to = pickNumber(slot.to, all.length, all.length);
  return { from, to, msgs: to >= from ? all.slice(from - 1, to) : [] };
}

// 메시지에서 화면에 보이는 글만 남긴다 (추론 블럭, 영어 원문, 태그 제외)
function plainText(m) {
  return String((m && m.data) || '')
    .replace(/<(Thoughts|thinking|thought|analysis)>[\s\S]*?<\/\1>/g, ' ')
    .replace(/<GigaTrans>[\s\S]*?(<\/GigaTrans>|$)/g, ' ')
    .replace(/\[LBDATA START\][\s\S]*?\[LBDATA END\]/g, ' ')
    .replace(/<[^<>\n]*>/g, ' ');
}

// 메시지를 알아볼 수 있는 짧은 이름: 장 제목이 있으면 그것, 없으면 첫 문장 앞부분
function msgTitle(m) {
  const text = plainText(m);
  const heads = [];
  const re = /(^|\n)[ \t]{0,3}#{1,6}[ \t]+(.+?)[ \t#]*(?=\n|$)/g;
  let x;
  while ((x = re.exec(text)) !== null) heads.push(x[2].replace(/[*_~`]/g, '').trim());
  const chapter = heads.find(t => /^(chapter|ch\.?|episode|ep\.?)\s*\d+|^제?\s*\d+\s*(장|화)|^第/i.test(t));
  if (chapter) return chapter.length > 34 ? chapter.slice(0, 34) + '…' : chapter;
  const flat = text.replace(/(^|\n)[ \t]{0,3}#{1,6}[^\n]*/g, ' ').replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim();
  if (!flat) return heads[0] || '(내용 없음)';
  return flat.length > 26 ? flat.slice(0, 26) + '…' : flat;
}

const msgLabel = (m, n) => '#' + n + ' ' + (m.role === 'user' ? '사용자' : '캐릭터') + ' · ' + msgTitle(m);

// 범위를 한 칸씩 움직인다. which: 'from' | 'to'
function nudge(slot, which, delta) {
  const cur = sliceOf(slot);
  const total = slot.chat.message.length;
  if (which === 'to') slot.to = String(Math.min(Math.max(cur.to + delta, cur.from), total));
  else slot.from = String(Math.min(Math.max(cur.from + delta, 1), cur.to));
}

const sameMsg = (a, b) => a.role === b.role && (a.data || '') === (b.data || '');

// 뒤 채팅의 앞 k개가 앞 채팅의 끝 k개와 같으면 그 k (가장 큰 것)
function overlapSize(a, b) {
  for (let k = Math.min(a.length, b.length); k > 0; k--) {
    let same = true;
    for (let i = 0; i < k && same; i++) same = sameMsg(a[a.length - k + i], b[i]);
    if (same) return k;
  }
  return 0;
}

// 합친 결과를 만든다. 원본 객체는 건드리지 않는다.
function buildMerged(slotA, slotB, opt) {
  const a = sliceOf(slotA), b = sliceOf(slotB);
  const overlap = opt.dedupe ? overlapSize(a.msgs, b.msgs) : 0;
  const tail = b.msgs.slice(overlap);
  const messages = clone(a.msgs);
  const seen = new Set(messages.map(m => m.chatId).filter(Boolean));
  const idMap = {};   // 뒤 채팅에서 chatId가 겹쳐 새로 준 것
  let renamed = 0;
  for (const m of clone(tail)) {
    if (m.chatId && seen.has(m.chatId)) { const id = uuid(); idMap[m.chatId] = id; m.chatId = id; renamed++; }
    if (m.chatId) seen.add(m.chatId);
    messages.push(m);
  }

  const baseChat = opt.base === 0 ? slotA.chat : slotB.chat;
  const otherChat = opt.base === 0 ? slotB.chat : slotA.chat;
  const chat = clone(baseChat);
  chat.message = messages;
  chat.id = uuid();
  chat.name = opt.name || ((slotA.chat.name || '앞') + ' + ' + (slotB.chat.name || '뒤'));
  chat.isStreaming = false;
  // 첫 메시지(퍼스트 메시지) 선택은 이야기가 시작된 앞 채팅 것을 따른다
  chat.fmIndex = slotA.chat.fmIndex ?? -1;
  delete chat.folderId;

  // 채팅 로어북: 같은 이름·내용은 한 번만
  let loreAdded = 0;
  if (opt.mergeLore) {
    const key = (l) => JSON.stringify([l && l.comment, l && l.key, l && l.content]);
    const lore = Array.isArray(chat.localLore) ? chat.localLore : [];
    const have = new Set(lore.map(key));
    for (const l of (Array.isArray(otherChat.localLore) ? otherChat.localLore : [])) {
      if (have.has(key(l))) continue;
      have.add(key(l)); lore.push(clone(l)); loreAdded++;
    }
    chat.localLore = lore;
  }

  // 책갈피: 남아 있는 메시지를 가리키는 것만, 양쪽 것을 합친다
  const marks = [], markNames = {};
  const addMarks = (c, map) => {
    for (const id of (Array.isArray(c.bookmarks) ? c.bookmarks : [])) {
      const now = map[id] || id;
      if (!seen.has(now) || marks.includes(now)) continue;
      marks.push(now);
      if (c.bookmarkNames && c.bookmarkNames[id]) markNames[now] = c.bookmarkNames[id];
    }
  };
  addMarks(slotA.chat, {});
  addMarks(slotB.chat, idMap);
  chat.bookmarks = marks;
  chat.bookmarkNames = markNames;

  // 메시지 번호에 묶인 GigaTrans 진행 표시는 번호가 바뀌면 엉뚱한 메시지를 가리키므로 뺀다
  let stateDropped = 0;
  if (opt.dropState !== false && chat.scriptstate && typeof chat.scriptstate === 'object') {
    for (const k of Object.keys(chat.scriptstate)) {
      if (/^\$__gt_busy(_ts)?_\d+$/.test(k)) { delete chat.scriptstate[k]; stateDropped++; }
    }
  }

  const memory = ['hypaV3Data', 'hypaV2Data', 'supaMemoryData'].filter(k => {
    const v = otherChat[k];
    if (!v) return false;
    if (typeof v === 'string') return v.length > 0;
    return (Array.isArray(v.summaries) && v.summaries.length > 0) || (Array.isArray(v.chunks) && v.chunks.length > 0) || (Array.isArray(v.mainChunks) && v.mainChunks.length > 0);
  });

  return {
    chat,
    info: { a, b, overlap, countA: a.msgs.length, countB: tail.length, total: messages.length, renamed, loreAdded, stateDropped, otherMemory: memory.length > 0 },
  };
}

// ---------- 불러오기 / 저장 ----------

async function loadCharacter() {
  const charIdx = await Risuai.getCurrentCharacterIndex();
  if (typeof charIdx !== 'number' || charIdx < 0) return null;
  const char = await Risuai.getCharacterFromIndex(charIdx);
  if (!char || !Array.isArray(char.chats)) return null;
  return { charIdx, char };
}

async function openPanel() {
  st.message = ''; st.kind = ''; st.added = null; st.busy = false;
  st.slots = [emptySlot(), emptySlot()];
  st.name = ''; st.nameTouched = false;
  let loaded = null;
  try {
    const granted = await Risuai.requestPluginPermission('db');
    if (granted) loaded = await loadCharacter();
  } catch (e) {
    console.log('[채팅 합치기] 불러오기 실패: ' + e.message);
  }
  if (loaded) {
    st.charIdx = loaded.charIdx;
    st.charName = loaded.char.name || '';
    st.chats = loaded.char.chats.map((c, index) => ({ index, name: (c && c.name) || ('채팅 ' + (index + 1)), count: c && Array.isArray(c.message) ? c.message.length : 0 }));
  } else {
    st.charIdx = -1; st.charName = ''; st.chats = [];
    st.kind = 'error';
    st.message = '열려 있는 캐릭터를 찾지 못했어요. 파일 두 개를 골라 합친 뒤 파일로 저장할 수는 있어요.';
  }
  render();
  await Risuai.showContainer('fullscreen');
}

async function pickChat(n, index) {
  const slot = st.slots[n];
  Object.assign(slot, emptySlot());
  if (index < 0) return render();
  try {
    const chat = await Risuai.getChatFromIndex(st.charIdx, index);
    if (!chat || !Array.isArray(chat.message)) throw new Error('채팅을 읽지 못했어요.');
    slot.source = 'chat:' + index;
    slot.chat = chat;
    slot.label = chat.name || ('채팅 ' + (index + 1));
  } catch (e) {
    slot.error = e.message;
  }
  st.message = ''; st.kind = '';
  render();
}

async function pickFile(n, file) {
  const slot = st.slots[n];
  Object.assign(slot, emptySlot());
  if (!file) return render();
  try {
    const parsed = parseExport(await file.text());
    slot.source = 'file';
    slot.fileName = file.name;
    slot.fileChats = parsed.chats;
    slot.folders = parsed.folders;
    slot.chat = parsed.chats[0];
    slot.label = parsed.chats[0].name || file.name;
  } catch (e) {
    slot.error = e.message;
  }
  st.message = ''; st.kind = '';
  render();
}

// 고른 채팅 수: 2개면 합치기, 1개면 그 채팅의 고른 범위만 잘라 새 채팅으로
const chosen = () => st.slots.filter(s => s.chat);
const singleSlot = () => (chosen().length === 1 ? chosen()[0] : null);

function ready() {
  return chosen().length > 0 && !st.busy;
}

function currentName() {
  if (st.nameTouched) return st.name;
  const [a, b] = st.slots;
  if (a.chat && b.chat) return (a.chat.name || '앞') + ' + ' + (b.chat.name || '뒤');
  const one = singleSlot();
  return one ? (one.chat.name || '채팅') + ' (잘라냄)' : '';
}

function mergedNow() {
  const one = singleSlot();
  if (one) {
    // 한 채팅만: 고른 범위만 남긴다. 앞에서부터 그대로면 메시지 번호가 안 밀리므로 변수도 그대로 둔다.
    const blank = Object.assign(emptySlot(), { chat: { message: [], name: '', localLore: [] } });
    const r = buildMerged(one, blank, { dedupe: false, base: 0, mergeLore: false, name: currentName().trim(), dropState: sliceOf(one).from > 1 });
    r.info.single = true;
    r.info.slotIndex = st.slots.indexOf(one);
    return r;
  }
  return buildMerged(st.slots[0], st.slots[1], { dedupe: st.dedupe, base: st.base, mergeLore: st.mergeLore, name: currentName().trim() });
}

// 채팅을 넣거나 빼서 번호가 밀렸을 때 목록과 고른 채팅 번호를 맞춘다
function shiftChatList(char, delta) {
  st.chats = char.chats.map((c, index) => ({ index, name: (c && c.name) || ('채팅 ' + (index + 1)), count: c && Array.isArray(c.message) ? c.message.length : 0 }));
  for (const slot of st.slots) {
    if (slot.source.startsWith('chat:')) slot.source = 'chat:' + (Number(slot.source.slice(5)) + delta);
  }
}

async function addAsNewChat() {
  if (!ready() || st.charIdx < 0) return;
  st.busy = true; render();
  try {
    const { chat, info } = mergedNow();
    if (info.total === 0) throw new Error('담을 메시지가 없어요.');
    // 캐릭터를 방금 상태로 다시 읽어서 맨 앞에 넣는다. 리스는 목록 맨 앞이 가장 최신 채팅이다.
    // 번호가 한 칸씩 밀리므로, 지금 열려 있는 채팅이 그대로 열려 있게 chatPage도 한 칸 민다.
    const loaded = await loadCharacter();
    if (!loaded || loaded.charIdx !== st.charIdx) throw new Error('그사이 다른 캐릭터로 바뀌었어요. 창을 닫고 다시 열어 주세요.');
    chat.lastDate = Date.now();
    loaded.char.chats.unshift(chat);
    if (typeof loaded.char.chatPage === 'number') loaded.char.chatPage += 1;
    await Risuai.setCharacterToIndex(st.charIdx, loaded.char);
    st.added = { id: chat.id };
    shiftChatList(loaded.char, 1);
    st.kind = 'success';
    st.message = '"' + chat.name + '" 채팅을 목록 맨 위(최신)에 추가했어요 (메시지 ' + info.total + '개). 원본 채팅은 그대로예요.\n지금 열린 채팅은 그대로 두었으니, 채팅 목록에서 골라 열어 보세요.';
  } catch (e) {
    st.kind = 'error';
    st.message = '추가하지 못했어요: ' + e.message;
  }
  st.busy = false; render();
}

async function undoAdd() {
  if (!st.added || st.busy) return;
  st.busy = true; render();
  try {
    const loaded = await loadCharacter();
    if (!loaded || loaded.charIdx !== st.charIdx) throw new Error('그사이 다른 캐릭터로 바뀌었어요.');
    const at = loaded.char.chats.findIndex(c => c && c.id === st.added.id);
    if (at < 0) throw new Error('추가한 채팅을 찾지 못했어요.');
    if (loaded.char.chatPage === at) throw new Error('그 채팅이 지금 열려 있어요. 다른 채팅을 연 뒤 다시 누르거나, 채팅 목록에서 직접 지워 주세요.');
    loaded.char.chats.splice(at, 1);
    if (typeof loaded.char.chatPage === 'number' && loaded.char.chatPage > at) loaded.char.chatPage -= 1;
    await Risuai.setCharacterToIndex(st.charIdx, loaded.char);
    shiftChatList(loaded.char, at === 0 ? -1 : 0);
    st.added = null;
    st.kind = '';
    st.message = '추가한 채팅을 지웠어요.';
  } catch (e) {
    st.kind = 'error';
    st.message = '되돌리지 못했어요: ' + e.message;
  }
  st.busy = false; render();
}

function saveAsFile() {
  if (!ready()) return;
  try {
    const { chat, info } = mergedNow();
    if (info.total === 0) throw new Error('담을 메시지가 없어요.');
    const text = JSON.stringify({ type: 'risuChat', ver: 2, data: chat, folders: [] });
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = ((st.charName ? st.charName + '_' : '') + chat.name + '_merged').replace(/[<>:"/\\|?*.,]/g, '') + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    st.kind = 'success';
    st.message = '파일로 저장했어요 (메시지 ' + info.total + '개). 리스의 채팅 불러오기로 넣을 수 있어요.\n파일 이름이 "download"처럼 나오면 끝에 .json 을 붙여 주세요. 리스는 .json 파일만 불러옵니다.';
  } catch (e) {
    st.kind = 'error';
    st.message = '저장하지 못했어요: ' + e.message;
  }
  render();
}

async function saveSettings() {
  try {
    await Risuai.pluginStorage.setItem(STORE_KEY, JSON.stringify(settings));
  } catch (e) {
    console.log('[채팅 합치기] 설정 저장 실패: ' + e.message);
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

const EXTRA_CSS = `
.slot { margin-bottom: 14px; padding: 12px 14px; border: var(--bw) solid var(--border); border-radius: var(--radius-card); background: var(--card); }
.slot h3 { margin: 0 0 8px; font-size: 13px; }
.slot .row { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; }
.slot .range { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 8px; align-items: center; margin-top: 8px; color: var(--text2); font-size: 12px; font-weight: 700; }
.fileBtn { display: inline-flex; align-items: center; justify-content: center; min-height: 38px; margin: 0; padding: 0 12px; border: 1px solid var(--btn2-border); border-radius: var(--radius); background: var(--btn2); color: var(--btn2-text); box-shadow: var(--btn2-glow); font-size: 13px; font-weight: 650; cursor: pointer; white-space: nowrap; }
.fileBtn input { display: none; }
.swap { display: grid; margin: -4px 0 10px; }
.err { color: var(--err-text); }
.seam { margin: 10px 0; border-top: 2px dashed var(--border2); text-align: center; }
.seam span { position: relative; top: -10px; padding: 0 10px; background: var(--card); color: var(--text2); font-size: 12px; font-weight: 700; }
.who { display: inline-block; margin-right: 6px; padding: 1px 8px; border-radius: 999px; background: var(--ins); font-size: 11px; font-weight: 700; }
.who.b { background: var(--del); }
.msgLine { margin: 6px 0; }
.nudge { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 8px 0; color: var(--text2); font-size: 12px; font-weight: 700; }
.nudge button { min-height: 30px; padding: 0 10px; }
.hint a { color: inherit; font-weight: 700; }
ul.facts { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.7; }
`;

function slotView(n) {
  const slot = st.slots[n];
  const title = n === 0 ? '① 앞에 올 채팅' : '② 뒤에 붙일 채팅';
  const total = slot.chat ? slot.chat.message.length : 0;
  const chatValue = slot.source.startsWith('chat:') ? slot.source.slice(5) : '-1';
  const kids = [h('h3', null, title)];
  kids.push(h('div', { class: 'row' },
    h('select', { disabled: st.busy || st.chats.length === 0, onchange: (e) => pickChat(n, Number(e.target.value)) },
      h('option', { value: '-1', selected: chatValue === '-1' }, slot.source === 'file' ? '(파일에서 불러옴)' : (st.chats.length ? '이 캐릭터의 채팅에서 고르기…' : '(캐릭터 채팅 없음)')),
      st.chats.map(c => h('option', { value: String(c.index), selected: chatValue === String(c.index) }, c.name + '  · ' + c.count + '개'))),
    h('label', { class: 'fileBtn', title: '리스에서 내보낸 채팅 파일(.json)' }, '📂 파일',
      h('input', { type: 'file', accept: '.json,application/json', onchange: (e) => pickFile(n, e.target.files && e.target.files[0]) }))));
  if (slot.error) kids.push(h('p', { class: 'hint err' }, slot.error));
  if (slot.source === 'file' && slot.fileChats && slot.fileChats.length > 1) {
    kids.push(h('div', { class: 'field', style: 'margin: 8px 0 0' },
      h('select', { onchange: (e) => { slot.chat = slot.fileChats[Number(e.target.value)]; slot.label = slot.chat.name || slot.fileName; slot.from = ''; slot.to = ''; render(); } },
        slot.fileChats.map((c, i) => h('option', { value: String(i), selected: c === slot.chat }, (c.name || '채팅 ' + (i + 1)) + '  · ' + c.message.length + '개')))));
  }
  if (slot.chat) {
    kids.push(h('p', { class: 'hint' }, (slot.source === 'file' ? '파일 ' + slot.fileName + ' · ' : '') + '"' + slot.label + '" · 메시지 ' + total + '개'));
    const cur = sliceOf(slot);
    const pick = (which, value) => h('select', {
      title: which === 'from' ? '여기부터 쓰기' : '여기까지 쓰기',
      onchange: (e) => {
        const v = Number(e.target.value);
        if (which === 'from') { slot.from = String(v); if (v > cur.to) slot.to = String(v); }
        else { slot.to = String(v); if (v < cur.from) slot.from = String(v); }
        render();
      },
    }, slot.chat.message.map((m, i) => h('option', { value: String(i + 1), selected: i + 1 === value }, msgLabel(m, i + 1))));
    kids.push(h('div', { class: 'range' }, h('span', null, '여기부터'), pick('from', cur.from)));
    kids.push(h('div', { class: 'range' }, h('span', null, '여기까지'), pick('to', cur.to)));
    if (cur.from !== 1 || cur.to !== total) {
      kids.push(h('p', { class: 'hint' }, (cur.to - cur.from + 1) + '개만 씁니다. ',
        h('a', { href: '#', onclick: (e) => { e.preventDefault(); slot.from = ''; slot.to = ''; render(); } }, '전체로 되돌리기')));
    }
  }
  return h('div', { class: 'slot' }, kids);
}

function viewPanel(merged) {
  const canAdd = ready() && st.charIdx >= 0 && merged && merged.info.total > 0;
  let status = st.message;
  const one = singleSlot();
  if (!status) status = one ? '채팅을 하나만 골랐어요. 고른 범위만 담은 새 채팅을 만듭니다. 합치려면 다른 칸도 골라 주세요.' : ready() ? '오른쪽에서 이어 붙는 자리를 확인하고 추가하세요.' : '합칠 채팅 두 개를 고르세요. 하나만 고르면 그 채팅의 일부만 잘라 새 채팅으로 만들 수 있어요.';
  return h('section', { class: 'panel' },
    slotView(0),
    h('div', { class: 'swap' },
      h('button', { disabled: st.busy, title: '앞뒤 바꾸기', onclick: () => { st.slots.reverse(); render(); } }, '⇅ 앞뒤 바꾸기')),
    slotView(1),
    h('div', { class: 'field' },
      h('label', null, '새 채팅 이름'),
      h('input', { type: 'text', value: currentName(), placeholder: '앞 + 뒤', onchange: (e) => { st.name = e.target.value; st.nameTouched = true; render(); } })),
    one ? null : h('div', { class: 'field' },
      h('label', null, '노트·메모리·변수는 어느 쪽 것을 쓸까요'),
      h('select', { onchange: (e) => { st.base = Number(e.target.value); render(); } },
        h('option', { value: '1', selected: st.base === 1 }, '② 뒤 채팅 (최신 상태)'),
        h('option', { value: '0', selected: st.base === 0 }, '① 앞 채팅')),
      h('p', { class: 'hint' }, '작가 노트, 하이파/수파 메모리, 스크립트 변수, 모듈, 페르소나 연결은 한쪽 것만 가져옵니다.')),
    one ? null : h('div', { class: 'checks' },
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: st.dedupe, onchange: (e) => { st.dedupe = e.target.checked; render(); } }),
        '겹치는 메시지는 한 번만 (뒤 채팅 앞부분 = 앞 채팅 끝부분)'),
      h('label', { class: 'check' },
        h('input', { type: 'checkbox', checked: st.mergeLore, onchange: (e) => { st.mergeLore = e.target.checked; render(); } }),
        '채팅 로어북은 양쪽 것을 합치기')),
    h('div', { class: 'actions' },
      h('button', { class: 'primary wide', disabled: !canAdd, onclick: addAsNewChat }, st.busy ? '처리 중...' : '새 채팅으로 추가'),
      h('button', { disabled: !ready() || !merged || merged.info.total === 0, onclick: saveAsFile }, '파일로 저장'),
      h('button', { class: 'danger', disabled: !st.added || st.busy, onclick: undoAdd }, '추가 되돌리기')),
    h('div', { class: 'status' + (st.kind ? ' ' + st.kind : '') }, status));
}

function msgLine(m, n, side) {
  const text = plainText(m).replace(/(^|\n)[ \t]*#{1,6}[ \t]*(response)?[ \t]*(?=\n|$)/gi, '$1').replace(/\n{3,}/g, '\n\n').trim();
  const short = text.length > 160 ? text.slice(0, 160) + ' …' : text;
  return h('div', { class: 'msgLine' },
    h('span', { class: 'who' + (side ? ' b' : '') }, (side ? '②' : '①') + ' #' + n + ' ' + (m.role === 'user' ? '사용자' : '캐릭터')),
    h('span', { class: 'snippet', style: 'display:inline' }, short || '(내용 없음)'));
}

// 한 채팅만 골랐을 때: 남는 범위의 처음과 끝을 보여 주고 한 칸씩 조절
function viewSingle(merged) {
  const { info, chat } = merged;
  const slot = st.slots[info.slotIndex];
  const total = slot.chat.message.length;
  const cut = total - info.total;
  const facts = ['#' + info.a.from + '~#' + info.a.to + ' 를 남깁니다 (' + info.total + '개)'];
  if (info.a.from > 1) facts.push('앞에서 ' + (info.a.from - 1) + '개를 잘라냄');
  if (info.a.to < total) facts.push('뒤에서 ' + (total - info.a.to) + '개를 잘라냄');
  if (cut === 0) facts.push('아직 자른 곳이 없어요. 왼쪽의 "여기부터 / 여기까지"나 아래 버튼으로 범위를 정하세요.');
  if (chat.bookmarks.length) facts.push('책갈피 ' + chat.bookmarks.length + '개 유지');
  if (info.stateDropped) facts.push('메시지 번호에 묶인 GigaTrans 진행 표시 ' + info.stateDropped + '개는 뺌');
  const head = info.a.msgs.slice(0, 2), tail = info.a.msgs.slice(-2);
  const edge = (title, label, which, lines, startNo, canUp, canDown) => h('div', { class: 'match' },
    h('span', { class: 'meta' }, title),
    h('div', { class: 'nudge' }, label,
      h('button', { disabled: !canUp, onclick: () => { nudge(slot, which, -1); render(); } }, '▲ 하나 앞으로'),
      h('button', { disabled: !canDown, onclick: () => { nudge(slot, which, 1); render(); } }, '▼ 하나 뒤로')),
    lines.map((m, i) => msgLine(m, startNo + i, info.slotIndex)));
  return h('section', { class: 'results' },
    h('div', { class: 'resultHead' }, h('h2', null, '잘라낸 결과'), h('span', { id: 'matchCount' }, '메시지 ' + info.total + '개')),
    h('div', { id: 'matchList' },
      h('div', { class: 'match' }, h('span', { class: 'meta' }, '"' + chat.name + '"'), h('ul', { class: 'facts' }, facts.map(f => h('li', null, f)))),
      edge('새 채팅의 시작', '여기부터:', 'from', head, info.a.from, info.a.from > 1, info.a.from < info.a.to),
      edge('새 채팅의 끝', '여기까지:', 'to', tail, info.a.to - tail.length + 1, info.a.to > info.a.from, info.a.to < total)));
}

function viewResults(merged) {
  if (!merged) {
    return h('section', { class: 'results' },
      h('div', { class: 'resultHead' }, h('h2', null, '합친 결과'), h('span', { id: 'matchCount' }, '')),
      h('div', { class: 'empty' }, '왼쪽에서 채팅 두 개를 고르면 여기에 미리보기가 나와요.'));
  }
  const { info, chat } = merged;
  if (info.single) return viewSingle(merged);
  const facts = [
    '① 앞 채팅에서 ' + info.countA + '개 (#' + info.a.from + '~#' + info.a.to + ')',
    '② 뒤 채팅에서 ' + info.countB + '개' + (info.overlap ? ' · 겹쳐서 뺀 것 ' + info.overlap + '개' : ''),
  ];
  if (info.loreAdded) facts.push('채팅 로어북 ' + info.loreAdded + '개를 다른 쪽에서 가져옴');
  if (chat.bookmarks.length) facts.push('책갈피 ' + chat.bookmarks.length + '개 유지');
  if (info.renamed) facts.push('메시지 ID가 겹친 ' + info.renamed + '개는 새 ID를 줌');
  if (info.stateDropped) facts.push('메시지 번호에 묶인 GigaTrans 진행 표시 ' + info.stateDropped + '개는 뺌');
  if (info.otherMemory) facts.push('⚠ ' + (st.base === 1 ? '① 앞' : '② 뒤') + ' 채팅의 메모리 요약은 가져오지 않아요. 필요하면 합친 뒤 다시 요약하세요.');
  const tailA = info.a.msgs.slice(-3);
  const headB = info.b.msgs.slice(info.overlap, info.overlap + 3);
  const seam = h('div', { class: 'match' },
    h('span', { class: 'meta' }, '이어 붙는 자리 — 앞 채팅의 마지막 3개와 뒤 채팅의 처음 3개'),
    tailA.length ? tailA.map((m, i) => msgLine(m, info.a.to - tailA.length + 1 + i, 0)) : h('p', { class: 'hint' }, '① 앞 채팅에서 가져올 메시지가 없어요.'),
    h('div', { class: 'nudge' }, '① 앞 채팅을 어디까지:',
      h('button', { disabled: info.a.to <= info.a.from, title: '앞 채팅의 마지막 메시지 하나를 뺍니다', onclick: () => { nudge(st.slots[0], 'to', -1); render(); } }, '▲ 하나 덜'),
      h('button', { disabled: info.a.to >= st.slots[0].chat.message.length, title: '앞 채팅에서 하나 더 가져옵니다', onclick: () => { nudge(st.slots[0], 'to', 1); render(); } }, '▼ 하나 더')),
    h('div', { class: 'seam' }, h('span', null, '여기서 이어짐')),
    h('div', { class: 'nudge' }, '② 뒤 채팅을 어디부터:',
      h('button', { disabled: info.b.from <= 1, title: '뒤 채팅에서 하나 앞 메시지부터 시작합니다', onclick: () => { nudge(st.slots[1], 'from', -1); render(); } }, '▲ 하나 앞부터'),
      h('button', { disabled: info.b.from >= info.b.to, title: '뒤 채팅의 첫 메시지 하나를 뺍니다', onclick: () => { nudge(st.slots[1], 'from', 1); render(); } }, '▼ 하나 뒤부터')),
    headB.length ? headB.map((m, i) => msgLine(m, info.b.from + info.overlap + i, 1)) : h('p', { class: 'hint' }, '② 뒤 채팅에서 새로 붙는 메시지가 없어요.'));
  return h('section', { class: 'results' },
    h('div', { class: 'resultHead' }, h('h2', null, '합친 결과'), h('span', { id: 'matchCount' }, '메시지 ' + info.total + '개')),
    h('div', { id: 'matchList' },
      h('div', { class: 'match' }, h('span', { class: 'meta' }, '"' + chat.name + '"'), h('ul', { class: 'facts' }, facts.map(f => h('li', null, f)))),
      seam));
}

function render() {
  if (!THEMES[settings.theme]) settings.theme = 'light';
  let merged = null;
  if (chosen().length > 0) {
    try { merged = mergedNow(); } catch (e) { st.kind = 'error'; st.message = '미리보기를 만들지 못했어요: ' + e.message; }
  }
  const header = h('header', null,
    h('h1', null, '채팅 합치기' + (st.charName ? ' · ' + st.charName : '')),
    h('div', { class: 'headerActions' },
      h('button', {
        class: 'themeBtn', title: '테마 바꾸기 (' + THEME_ORDER.map(k => THEMES[k].label).join(' → ') + ')',
        onclick: () => {
          settings.theme = THEME_ORDER[(THEME_ORDER.indexOf(settings.theme) + 1) % THEME_ORDER.length];
          saveSettings();
          render();
        },
      }, '🎨', h('span', { class: 'lbl' }, ' ' + THEMES[settings.theme].label)),
      h('button', { class: 'headBtn', title: '닫기', onclick: () => Risuai.hideContainer() }, 'x')));
  const keep = ['.panel', '.results'].map(q => { const el = document.querySelector(q); return el ? el.scrollTop : 0; });
  document.body.replaceChildren(
    h('style', null, themeCss() + CSS + EXTRA_CSS),
    h('div', { class: 'app noNav' }, header, h('main', null, viewPanel(merged), viewResults(merged))));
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
    console.log('[채팅 합치기] 설정 불러오기 실패: ' + e.message);
  }
  await Risuai.registerButton({ name: '채팅 합치기', icon: '🧩', iconType: 'html', location: 'chat' }, async () => {
    await openPanel();
  });
  console.log('[채팅 합치기] 준비 완료');
} catch (error) {
  console.log('[채팅 합치기] 초기화 오류: ' + error.message);
}
