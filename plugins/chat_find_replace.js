//@name chat_find_replace
//@display-name 찾기/바꾸기·정리
//@api 3.0
//@version 1.3.0

(async () => {
  const api = globalThis.Risuai || globalThis.risuai;
  if (!api) {
    console.log("Risuai API was not found.");
    return;
  }

  const state = {
    chat: null,
    charIndex: -1,
    chatIndex: -1,
    messagePath: [],
    messages: [],
    matches: [],
    currentMatch: 0,
    theme: "light",
    showAllPreview: false,
    fullTextMessages: new Set(),
    mode: "chat",
    lore: [],
    loreMatches: new Map(),
    loreCurrent: null,
    drafts: new Map(),
    tidy: null,
    tidyTarget: "chat",
    tidyOpen: new Set(["strip"]),
    tidyItems: [],
    tidyInput: "",
  };

  const foldLimit = 900;
  const searchDebounceMs = 300;
  const maxRenderedSearchResults = 80;
  let searchTimer = null;
  const textKeys = ["data", "content", "message", "text", "value"];
  const arrayKeys = ["message", "messages", "chat", "chats", "data", "history", "items"];

  const escapeHtml = (value) =>
    String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const clone = (value) => JSON.parse(JSON.stringify(value));

  function getByPath(root, path) {
    return path.reduce((target, key) => (target == null ? undefined : target[key]), root);
  }

  function scoreMessageArray(value) {
    if (!Array.isArray(value) || value.length === 0) return 0;
    let score = 0;

    for (const item of value.slice(0, 30)) {
      if (typeof item === "string") {
        score += item.length > 0 ? 1 : 0;
        continue;
      }

      if (!item || typeof item !== "object") continue;
      if ("role" in item) score += 2;
      if ("time" in item || "sendTime" in item || "date" in item) score += 1;

      for (const key of textKeys) {
        if (typeof item[key] === "string") score += 4;
      }
    }

    return score;
  }

  function findMessageArray(root) {
    if (Array.isArray(root)) return { path: [], messages: root };
    if (root && Array.isArray(root.message)) return { path: ["message"], messages: root.message };

    const queue = [{ value: root, path: [], depth: 0 }];
    let best = null;

    while (queue.length) {
      const item = queue.shift();
      if (!item || !item.value || typeof item.value !== "object" || item.depth > 4) continue;

      const keys = Object.keys(item.value);
      const orderedKeys = [
        ...arrayKeys.filter((key) => keys.includes(key)),
        ...keys.filter((key) => !arrayKeys.includes(key)),
      ];

      for (const key of orderedKeys) {
        const child = item.value[key];
        const path = [...item.path, key];
        const score = scoreMessageArray(child);

        if (score > 0 && (!best || score > best.score)) {
          best = { path, messages: child, score };
        }

        if (child && typeof child === "object" && !Array.isArray(child)) {
          queue.push({ value: child, path, depth: item.depth + 1 });
        }
      }
    }

    return best ? { path: best.path, messages: best.messages } : null;
  }

  function getMessageTextRef(message) {
    if (typeof message === "string") return { key: null, value: message };
    if (!message || typeof message !== "object") return null;

    for (const key of textKeys) {
      if (typeof message[key] === "string") return { key, value: message[key] };
    }

    return null;
  }

  function getRole(message) {
    if (!message || typeof message !== "object") return "unknown";
    const raw = String(message.role || message.type || "").toLowerCase();
    if (raw.includes("user")) return "user";
    if (raw.includes("char") || raw.includes("assistant") || raw.includes("bot")) return "assistant";
    if (raw.includes("system")) return "system";
    return "unknown";
  }

  function roleLabel(role) {
    if (role === "user") return "사용자";
    if (role === "assistant") return "캐릭터";
    return "";
  }

  function buildMatcher(findText, options) {
    if (!findText) return null;

    // 줄바꿈이 포함된 문단도 찾을 수 있게: 줄 단위로 쪼갠 뒤
    // 줄바꿈 개수(\n / \n\n / \r\n)와 줄 끝 공백 차이는 무시하고 매칭한다.
    const lines = findText.replace(/\r\n?/g, "\n").split(/\n+/);
    const escaped = lines
      .map((line, index) => (index < lines.length - 1 ? line.replace(/[ \t]+$/, "") : line))
      .map((line) => line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("(?:[ \\t]*\\r?\\n)+");
    const flags = options.caseSensitive ? "g" : "gi";
    return new RegExp(escaped, flags);
  }

  function roleAllowed(role, options) {
    if (role === "user") return options.includeUser;
    if (role === "assistant") return options.includeAssistant;
    return false;
  }

  function collectMatches(findText, options) {
    const matcher = buildMatcher(findText, options);
    if (!matcher) return [];
    const range = readRange();
    if (range.error) throw new Error(range.error);
    if (range.empty) return [];

    const matches = [];
    state.messages.slice(range.startIndex, range.endIndex).forEach((message, offset) => {
      const messageIndex = range.startIndex + offset;
      const role = getRole(message);
      if (!roleAllowed(role, options)) return;

      const textRef = getMessageTextRef(message);
      if (!textRef) return;

      let match;
      const ranges = [];
      matcher.lastIndex = 0;
      while ((match = matcher.exec(textRef.value)) !== null) {
        ranges.push({
          start: match.index,
          end: match.index + match[0].length,
        });

        if (match[0].length === 0) matcher.lastIndex += 1;
      }

      if (ranges.length) {
        matches.push({
          messageIndex,
          role,
          ranges,
          count: ranges.length,
        });
      }
    });

    return matches;
  }

  function highlightRanges(text, ranges) {
    let html = "";
    let cursor = 0;

    for (const range of ranges) {
      html += escapeHtml(text.slice(cursor, range.start));
      html += `<mark>${escapeHtml(text.slice(range.start, range.end))}</mark>`;
      cursor = range.end;
    }

    html += escapeHtml(text.slice(cursor));
    return html;
  }

  function buildSearchExcerpt(text, ranges, contextSize = 80) {
    if (!ranges.length) return escapeHtml(text);

    const windows = ranges
      .map((range) => ({
        start: Math.max(0, range.start - contextSize),
        end: Math.min(text.length, range.end + contextSize),
      }))
      .sort((a, b) => a.start - b.start);

    const merged = [];
    for (const window of windows) {
      const prev = merged[merged.length - 1];
      if (prev && window.start <= prev.end + 12) {
        prev.end = Math.max(prev.end, window.end);
      } else {
        merged.push({ ...window });
      }
    }

    return merged
      .map((window) => {
        const visibleRanges = ranges
          .filter((range) => range.end > window.start && range.start < window.end)
          .map((range) => ({
            start: Math.max(range.start, window.start) - window.start,
            end: Math.min(range.end, window.end) - window.start,
          }));
        const prefix = window.start > 0 ? "... " : "";
        const suffix = window.end < text.length ? " ..." : "";
        return prefix + highlightRanges(text.slice(window.start, window.end), visibleRanges) + suffix;
      })
      .join("\n\n");
  }

  function renderSnippet(html, plainText) {
    const shouldFold = String(plainText).length > foldLimit;
    const foldedClass = shouldFold ? " folded" : "";
    const button = shouldFold ? '<button class="foldToggle" type="button">더 보기</button>' : "";
    return `<span class="snippet${foldedClass}">${html}</span>${button}`;
  }

  function bindFoldToggles(root) {
    root.querySelectorAll(".foldToggle").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const snippet = button.previousElementSibling;
        const expanded = snippet.classList.toggle("expanded");
        snippet.classList.toggle("folded", !expanded);
        button.textContent = expanded ? "접기" : "더 보기";
      });
    });
  }

  function countOccurrences(text, findText, options) {
    const matcher = buildMatcher(findText, options);
    if (!matcher) return 0;

    let count = 0;
    let match;
    matcher.lastIndex = 0;
    while ((match = matcher.exec(text)) !== null) {
      count += 1;
      if (match[0].length === 0) matcher.lastIndex += 1;
    }

    return count;
  }

  async function refreshChat() {
    state.charIndex = await api.getCurrentCharacterIndex();
    state.chatIndex = await api.getCurrentChatIndex();
    state.chat = await api.getChatFromIndex(state.charIndex, state.chatIndex);

    const found = findMessageArray(state.chat);
    if (!found) throw new Error("현재 채팅에서 메시지 목록을 찾지 못했습니다.");

    state.messagePath = found.path;
    state.messages = found.messages;
    return state.messages.length;
  }

  async function saveChat(nextChat, summary) {
    await api.pluginStorage.setItem("lastBackup", {
      savedAt: new Date().toISOString(),
      charIndex: state.charIndex,
      chatIndex: state.chatIndex,
      chat: state.chat,
      summary,
    });

    await api.setChatToIndex(state.charIndex, state.chatIndex, nextChat);
    state.chat = nextChat;
    state.messages = getByPath(nextChat, state.messagePath);
  }

  function readOptions() {
    return {
      caseSensitive: document.getElementById("caseSensitive").checked,
      includeUser: document.getElementById("includeUser").checked,
      includeAssistant: document.getElementById("includeAssistant").checked,
    };
  }

  function readRange() {
    const startRaw = document.getElementById("rangeStart").value.trim();
    const endRaw = document.getElementById("rangeEnd").value.trim();

    if (!startRaw && !endRaw) {
      return {
        active: false,
        start: 1,
        end: state.messages.length,
        startIndex: 0,
        endIndex: state.messages.length,
      };
    }

    let start = Number.parseInt(startRaw || "1", 10);
    let end = Number.parseInt(endRaw || startRaw, 10);

    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return { active: true, error: "범위는 숫자로 입력하세요." };
    }

    if (start > end) [start, end] = [end, start];

    const clampedStart = Math.max(1, start);
    const clampedEnd = Math.min(state.messages.length, end);

    if (!state.messages.length || clampedStart > state.messages.length || clampedEnd < 1) {
      return {
        active: true,
        empty: true,
        start: clampedStart,
        end: clampedEnd,
        startIndex: 0,
        endIndex: 0,
      };
    }

    return {
      active: true,
      start: clampedStart,
      end: clampedEnd,
      startIndex: clampedStart - 1,
      endIndex: clampedEnd,
    };
  }

  function autoSize(element) {
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight + 2, 240)}px`;
  }

  function renderStatus(message, kind = "info") {
    const status = document.getElementById("status");
    status.className = `status ${kind}`;
    status.textContent = message;
  }

  function applyTheme() {
    document.body.dataset.theme = state.theme;
    const themeBtn = document.getElementById("themeBtn");
    if (themeBtn) {
      themeBtn.textContent = state.theme === "dark" ? "☀️" : "🌙";
      themeBtn.title = state.theme === "dark" ? "라이트 모드로 변경" : "다크 모드로 변경";
    }
  }

  async function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    applyTheme();
    await api.pluginStorage.setItem("theme", state.theme);
  }

  function renderMatches() {
    const list = document.getElementById("matchList");
    const count = document.getElementById("matchCount");
    const title = document.getElementById("resultTitle");
    const findText = document.getElementById("findText").value;

    if (!findText) {
      const range = readRange();
      title.textContent = range.active ? "범위 보기" : state.showAllPreview ? "전체 채팅" : "최근 채팅";

      if (range.error) {
        count.textContent = `전체 ${state.messages.length}개`;
        list.innerHTML = `<div class="empty">${escapeHtml(range.error)}</div>`;
        return;
      }

      if (!state.messages.length) {
        count.textContent = "0개 메시지";
        list.innerHTML = '<div class="empty">현재 채팅에 메시지가 없습니다.</div>';
        return;
      }

      if (range.empty) {
        count.textContent = `전체 ${state.messages.length}개`;
        list.innerHTML = '<div class="empty">해당 범위에 메시지가 없습니다.</div>';
        return;
      }

      const options = readOptions();
      const allRoleMessages = state.messages
        .map((message, messageIndex) => ({ message, messageIndex, role: getRole(message) }))
        .filter((item) => roleAllowed(item.role, options));

      const rangeMessages = range.active
        ? state.messages
            .slice(range.startIndex, range.endIndex)
            .map((message, messageIndex) => ({ message, messageIndex, role: getRole(message) }))
            .map((item) => ({ ...item, messageIndex: item.messageIndex + range.startIndex }))
            .filter((item) => roleAllowed(item.role, options))
        : state.showAllPreview
          ? allRoleMessages
          : allRoleMessages.slice(-20);

      count.textContent = range.active
        ? `${range.start}-${range.end}번 / 전체 ${state.messages.length}개`
        : state.showAllPreview
          ? `전체 ${rangeMessages.length}개 / 원본 ${state.messages.length}개`
          : `최근 ${rangeMessages.length}개 / 선택 역할 ${allRoleMessages.length}개`;
      if (!rangeMessages.length) {
        list.innerHTML = '<div class="empty">해당 범위에 표시할 사용자/캐릭터 메시지가 없습니다.</div>';
        return;
      }

      list.innerHTML = rangeMessages
        .map(({ message, messageIndex, role }) => {
          const textRef = getMessageTextRef(message);
          const text = textRef ? textRef.value : "";
          return `
            <div class="match" data-chat-message="${messageIndex}">
              <span class="meta">#${messageIndex + 1} - ${roleLabel(role)}</span>
              ${renderSnippet(escapeHtml(text || "(empty)"), text || "(empty)")}
            </div>
          `;
        })
        .join("");
      bindFoldToggles(list);
      return;
    }

    title.textContent = "검색 결과";
    const totalHits = state.matches.reduce((sum, match) => sum + match.count, 0);
    count.textContent = `${state.matches.length}개 메시지 / ${totalHits}개 일치`;

    if (!state.matches.length) {
      list.innerHTML = '<div class="empty">검색 결과가 없습니다.</div>';
      return;
    }

    const visibleMatches = state.matches.slice(0, maxRenderedSearchResults);
    list.innerHTML = state.matches
      .slice(0, maxRenderedSearchResults)
      .map((match, visibleIndex) => {
        const textRef = getMessageTextRef(state.messages[match.messageIndex]);
        const text = textRef ? textRef.value : "";
        const active = visibleIndex === state.currentMatch ? " active" : "";
        const countLabel = match.count > 1 ? ` · ${match.count}개 일치` : "";
        const fullTextOpen = state.fullTextMessages.has(match.messageIndex);
        const resultHtml = fullTextOpen ? highlightRanges(text, match.ranges) : buildSearchExcerpt(text, match.ranges);
        const resultText = fullTextOpen ? "" : resultHtml.replace(/<[^>]+>/g, "");
        const fullTextLabel = fullTextOpen ? "부분 보기" : "전문 보기";

        return `
          <div class="match${active}" data-match="${visibleIndex}">
            <span class="meta">#${match.messageIndex + 1} - ${roleLabel(match.role)}${countLabel}</span>
            ${renderSnippet(resultHtml, resultText)}
            <button class="fullTextToggle" type="button" data-full-match="${match.messageIndex}">${fullTextLabel}</button>
          </div>
        `;
      })
      .join("");

    if (state.matches.length > visibleMatches.length) {
      list.innerHTML += `<div class="empty">모바일 성능을 위해 ${visibleMatches.length}개까지만 먼저 표시했습니다. 범위를 좁히면 나머지도 더 빨리 찾을 수 있습니다.</div>`;
    }

    list.querySelectorAll("[data-match]").forEach((button) => {
      button.addEventListener("click", () => {
        state.currentMatch = Number(button.dataset.match);
        renderMatches();
      });
    });

    list.querySelectorAll(".fullTextToggle").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const messageIndex = Number(button.dataset.fullMatch);
        if (state.fullTextMessages.has(messageIndex)) {
          state.fullTextMessages.delete(messageIndex);
        } else {
          state.fullTextMessages.add(messageIndex);
        }
        renderMatches();
      });
    });

    bindFoldToggles(list);
  }

  async function runSearch() {
    if (searchTimer) {
      clearTimeout(searchTimer);
      searchTimer = null;
    }

    if (state.mode === "lore") {
      runLoreSearch();
      return;
    }
    if (state.mode === "tidy") {
      runTidy();
      return;
    }

    const findText = document.getElementById("findText").value;
    const options = readOptions();
    if (findText) state.showAllPreview = false;

    if (!findText) {
      state.matches = [];
      renderMatches();
      renderStatus("찾을 단어를 입력하거나 채팅 범위를 입력하세요.");
      return;
    }

    try {
      state.matches = collectMatches(findText, options);
      state.currentMatch = Math.min(state.currentMatch, Math.max(0, state.matches.length - 1));
      renderMatches();
      renderStatus(`현재 채팅의 메시지 ${state.messages.length}개를 검색했습니다.`);
    } catch (error) {
      state.matches = [];
      renderMatches();
      renderStatus(`검색 오류: ${error.message}`, "error");
    }
  }

  function scheduleSearch() {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchTimer = null;
      runSearch();
    }, searchDebounceMs);
  }

  async function replaceCurrent() {
    const replaceText = document.getElementById("replaceText").value;
    const match = state.matches[state.currentMatch];

    if (!match) {
      renderStatus("바꿀 검색 결과가 선택되지 않았습니다.", "error");
      return;
    }

    const nextChat = clone(state.chat);
    const nextMessages = getByPath(nextChat, state.messagePath);
    const nextMessage = nextMessages[match.messageIndex];
    const textRef = getMessageTextRef(nextMessage);

    if (!textRef) {
      renderStatus("선택한 메시지의 텍스트를 읽지 못했습니다.", "error");
      return;
    }

    const firstRange = match.ranges && match.ranges[0];
    if (!firstRange) {
      renderStatus("선택한 메시지에 바꿀 항목이 없습니다.", "error");
      return;
    }

    const nextText = textRef.value.slice(0, firstRange.start) + replaceText + textRef.value.slice(firstRange.end);
    if (textRef.key === null) nextMessages[match.messageIndex] = nextText;
    else nextMessage[textRef.key] = nextText;

    await saveChat(nextChat, "replace current");
    await refreshChat();
    await runSearch();
    renderStatus("선택한 항목 1개를 바꿨습니다.", "success");
  }

  async function replaceAll() {
    const findText = document.getElementById("findText").value;
    const replaceText = document.getElementById("replaceText").value;
    const options = readOptions();

    if (!findText) {
      renderStatus("찾을 단어를 먼저 입력하세요.", "error");
      return;
    }

    const range = readRange();
    if (range.error) {
      renderStatus(range.error, "error");
      return;
    }
    if (range.empty) {
      renderStatus("해당 범위에 바꿀 항목이 없습니다.", "error");
      return;
    }

    const matcher = buildMatcher(findText, options);
    const nextChat = clone(state.chat);
    const nextMessages = getByPath(nextChat, state.messagePath);
    let replacements = 0;
    let changedMessages = 0;

    nextMessages.slice(range.startIndex, range.endIndex).forEach((message, offset) => {
      const messageIndex = range.startIndex + offset;
      const role = getRole(message);
      if (!roleAllowed(role, options)) return;

      const textRef = getMessageTextRef(message);
      if (!textRef) return;

      const foundCount = countOccurrences(textRef.value, findText, options);
      if (!foundCount) return;

      replacements += foundCount;
      changedMessages += 1;
      matcher.lastIndex = 0;

      const nextText = textRef.value.replace(matcher, () => replaceText);
      if (textRef.key === null) nextMessages[messageIndex] = nextText;
      else message[textRef.key] = nextText;
    });

    if (!replacements) {
      renderStatus("바꿀 항목이 없습니다.", "error");
      return;
    }

    await saveChat(nextChat, `replace all: ${replacements}`);
    await refreshChat();
    await runSearch();
    renderStatus(`${changedMessages}개 메시지에서 ${replacements}개 항목을 바꿨습니다.`, "success");
  }

  async function undoLast() {
    if (state.drafts.size) {
      renderStatus("수정 중인 로어북 항목을 먼저 저장하거나 취소하세요.", "error");
      return;
    }

    const backup = await api.pluginStorage.getItem("lastBackup");
    const isLore = backup && backup.kind === "lore";
    if (!backup || (!isLore && !backup.chat)) {
      renderStatus("되돌릴 백업이 없습니다.", "error");
      return;
    }

    const sameChar = backup.charIndex === state.charIndex;
    const sameChat = sameChar && backup.chatIndex === state.chatIndex;

    if (isLore) {
      if (!sameChar || (backup.chatLore && !sameChat)) {
        renderStatus("마지막 백업이 현재 캐릭터/채팅의 백업이 아닙니다.", "error");
        return;
      }
      if (backup.charLore) {
        const char = await api.getCharacterFromIndex(state.charIndex);
        char.globalLore = backup.charLore;
        await api.setCharacterToIndex(state.charIndex, char);
      }
      if (backup.chatLore) {
        const chat = await api.getChatFromIndex(state.charIndex, state.chatIndex);
        chat.localLore = backup.chatLore;
        await api.setChatToIndex(state.charIndex, state.chatIndex, chat);
      }
    } else {
      if (!sameChat) {
        renderStatus("마지막 백업이 현재 채팅의 백업이 아닙니다.", "error");
        return;
      }
      await api.setChatToIndex(state.charIndex, state.chatIndex, backup.chat);
    }

    await api.pluginStorage.removeItem("lastBackup");
    await refreshAll();
    await runSearch();
    renderStatus(isLore ? "마지막 로어북 바꾸기를 되돌렸습니다." : "마지막 바꾸기를 되돌렸습니다.", "success");
  }

  function showFullPreview() {
    state.showAllPreview = true;
    state.matches = [];
    document.getElementById("findText").value = "";
    autoSize(document.getElementById("findText"));
    document.getElementById("rangeStart").value = "";
    document.getElementById("rangeEnd").value = "";
    renderMatches();
    renderStatus("전체 채팅을 표시했습니다.");
  }

  function showRecentPreview() {
    state.showAllPreview = false;
    state.matches = [];
    document.getElementById("findText").value = "";
    autoSize(document.getElementById("findText"));
    document.getElementById("rangeStart").value = "";
    document.getElementById("rangeEnd").value = "";
    renderMatches();
    renderStatus("최근 20개 채팅을 표시했습니다.");
  }

  // ───────────── 마크다운 정리 엔진 ─────────────
  const tidyDefaults = {
    bold: true, boldMode: "all", italic: true, italicMode: "line", hr: true, quote: false,
    trail: true, trailMode: "keep2", paren: false, parenMode: "nonEn",
    listSpace: true, headSpace: true, indent: false, indentMode: "sp2",
    tagSpace: false, tagSpaceMode: "basic", tagCase: false, tagCaseMode: "title",
    lineConv: false, lineFrom: "bracket", lineTo: "h3", closeAdd: false, closeRemove: false,
    headNum: true, headEnd: false, headTop: false, headTopLevel: "3",
    headAdd: false, headAddN: "1", headSub: false, headSubN: "1",
    headRows: [
      { on: false, from: "all", to: "x" },
      { on: false, from: "1", to: "tag" },
      { on: false, from: "4", to: "bracket" },
      { on: false, from: "4", to: "num" },
      { on: false, from: "4", to: "star" },
    ],
    blankSyntax: false, blankAbove: false, blankAboveN: "1", blankBelow: false, blankCollapse: false,
    paraToList: false, listHead: false, listHeadMarker: "num", listHeadN: "1",
    listRows: [
      { on: false, from: "star", to: "num" },
      { on: false, from: "num", to: "star" },
      { on: false, from: "num", to: "roman" },
      { on: false, from: "roman", to: "num" },
      { on: false, from: "star", to: "dash" },
      { on: false, from: "dash", to: "star" },
    ],
  };

  const clampInt = (value, min, max) => Math.min(max, Math.max(min, Number.parseInt(value, 10) || min));
  const normalizeNewlines = (text) => String(text).replace(/\r\n?/g, "\n");
  const HEAD_LINE = /^(#{1,6})[ \t]+(.*)$/;
  const ANY_HEAD = /^(#+)[ \t]+(.*)$/;
  const LIST_LINE = /^[ \t]*(?:[*+-]|\d+\.|[IVXLCDM]+\.)[ \t]+\S/;
  const SOLO_LINE = /^[ \t]*(?:\[[^\[\]\n]+\]|<\/?[^<>\n]+>)[ \t]*$/;
  const LIST_TYPES = {
    star: "\\*", dash: "-", plus: "\\+", bullets: "[*+-]", num: "\\d+\\.", roman: "[IVXLCDM]+\\.",
    all: "(?:[*+-]|\\d+\\.|[IVXLCDM]+\\.)",
  };
  const HTML_TAGS = new Set(
    "a abbr address area article aside audio b base bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark math menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup svg table tbody td template textarea tfoot th thead time title tr track u ul var video wbr center font".split(" ")
  );
  const mapLines = (text, fn) => text.split("\n").map(fn).join("\n");
  const isBlank = (line) => line.trim() === "";

  function toRoman(number) {
    const table = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
    let rest = number;
    let out = "";
    for (const [value, symbol] of table) {
      while (rest >= value) {
        out += symbol;
        rest -= value;
      }
    }
    return out;
  }

  function mapHeaders(text, fn) {
    return mapLines(text, (line) => {
      const match = HEAD_LINE.exec(line);
      return match ? fn(match[1].length, match[2]) : line;
    });
  }

  // 사이트와 같이 6개를 넘겨도 그대로 두고, 0개 이하면 일반 글이 된다.
  const headLine = (level, text) => (level <= 0 ? text : "#".repeat(level) + " " + text);

  function convertHeaders(text, from, to) {
    let counter = 0;
    return mapLines(text, (line) => {
      const match = ANY_HEAD.exec(line);
      const level = match ? match[1].length : 0;
      const hit = match && (from === "all" || (from === "six" ? level >= 6 : level === Number(from)));
      if (!hit) {
        if (!isBlank(line)) counter = 0;
        return line;
      }
      const body = match[2];
      if (to === "x") return body;
      if (to === "tag") return "<" + body + ">";
      if (to === "bracket") return "[" + body + "]";
      if (to === "bold") return "**" + body + "**";
      if (to === "italic") return "*" + body + "*";
      if (to === "num") return ++counter + ". " + body;
      if (to === "star") return "* " + body;
      if (to === "dash") return "- " + body;
      return headLine(Number(to.slice(1)), body);
    });
  }

  function convertList(text, from, to) {
    if (!LIST_TYPES[from]) return text;
    const pattern = new RegExp("^([ \\t]*)" + LIST_TYPES[from] + "([ \\t]+)(.*)$");
    const counters = new Map();
    return mapLines(text, (line) => {
      const match = pattern.exec(line);
      if (!match) {
        if (ANY_HEAD.test(line)) counters.clear();
        return line;
      }
      if (to === "x") return match[1] + match[3];
      if (to === "br") return "\n" + match[1] + match[3];
      const indent = match[1].length;
      for (const key of [...counters.keys()]) if (key > indent) counters.delete(key);
      const n = (counters.get(indent) || 0) + 1;
      counters.set(indent, n);
      const marker = to === "star" ? "*" : to === "dash" ? "-" : to === "plus" ? "+" : to === "roman" ? toRoman(n) + "." : n + ".";
      return match[1] + marker + match[2] + match[3];
    });
  }

  function tidyText(source, o) {
    let t = normalizeNewlines(source);

    // 1. 서식 제거
    if (o.bold) {
      if (o.boldMode === "first") {
        t = t.replace(/^([ \t]*(?:(?:[*+-]|\d+\.|>)[ \t]+)*)(\*\*|__)(?![\s*_])([^\n]*?[^\s*_])\2/gm, "$1$3");
      } else {
        t = t.replace(/\*\*(?![\s*])([^\n]*?[^\s*])\*\*/g, "$1");
        t = t.replace(/(?<![A-Za-z0-9_])__(?![\s_])([^\n]*?[^\s_])__(?![A-Za-z0-9_])/g, "$1");
      }
    }
    if (o.italic) {
      const mode = o.italicMode;
      const all = mode === "all";
      const limit = mode === "s0" ? 0 : mode === "s1" ? 1 : mode === "s2" ? 2 : Infinity;
      const star = all ? "(?:(?!\\n[ \\t]*\\n)[^*])*?" : "[^*\\n]*?";
      const under = all ? "(?:(?!\\n[ \\t]*\\n)[^_])*?" : "[^_\\n]*?";
      const strip = (whole, inner) => ((inner.match(/[ \t]/g) || []).length <= limit ? inner : whole);
      t = t.replace(new RegExp("(?<![*\\\\])\\*(?![\\s*])(" + star + "[^\\s*])\\*(?!\\*)", "g"), strip);
      t = t.replace(new RegExp("(?<![A-Za-z0-9_\\\\])_(?![\\s_])(" + under + "[^\\s_])_(?![A-Za-z0-9_])", "g"), strip);
    }
    if (o.hr) {
      // 줄 끝의 ---, *** (3개 이상)와 그 앞뒤 줄바꿈을 빈 줄 하나로 바꾼다.
      t = t.replace(/\n*(?:-{3,}|\*{3,})[ \t]*(?:\n+|$)/g, (whole, offset, full) =>
        offset === 0 ? "" : offset + whole.length === full.length ? "\n" : "\n\n"
      );
    }
    if (o.quote) t = t.replace(/^[ \t]*>[ \t]?/gm, "");
    if (o.trail) {
      t = t.replace(/[ \t]+$/gm, (space) => (o.trailMode === "keep2" && space.length >= 2 ? "  " : ""));
    }
    if (o.paren) {
      t = t.replace(/[ \t]*[(（]([^()（）\n]*)[)）]/g, (whole, inner) => {
        const hit = o.parenMode === "all" ? true : o.parenMode === "link" ? /https?:\/\//i.test(inner) : /[^\x00-\x7F]/.test(inner);
        return hit ? "" : whole;
      });
    }

    // 2. 서식 정돈
    if (o.listSpace) t = t.replace(/^([ \t]*)([*+-]|\d+\.|[IVXLCDM]+\.)[ \t]{2,}(?=\S)/gm, "$1$2 ");
    if (o.headSpace) {
      t = t.replace(/^(#{1,6})[ \t]+(\S.*)$/gm, (whole, hashes, rest) => hashes + " " + rest.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/, ""));
    }
    if (o.indent) {
      const units = { sp2: "  ", sp4: "    ", tab: "\t", x: "" };
      const unit = o.indentMode in units ? units[o.indentMode] : "  ";
      t = t.replace(/^[ \t]+(?=\S)/gm, (lead) => unit.repeat(lead.length));
    }
    if (o.tagSpace || o.tagCase) {
      const fixName = (input) => {
        let name = input;
        if (o.tagSpace) {
          name = name.replace(/[ \t]+/g, "_");
          if (o.tagSpaceMode === "camel") name = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2");
        }
        if (o.tagCase) {
          if (o.tagCaseMode === "lower") name = name.toLowerCase();
          else name = name.toLowerCase().replace(/(^|[ \t_-])([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
        }
        return name;
      };
      t = t.replace(/<(\/?)([^\s<>\/!?="'][^<>\/="'\n]*)>/g, (whole, slash, rawName) => "<" + slash + fixName(rawName.trim()) + ">");
    }

    // 3. 행 서식
    if (o.lineConv) {
      const patterns = {
        bracket: [/^[ \t]*\[([^\[\]\n]+)\][ \t]*$/],
        tag: [/^[ \t]*<([^<>\/\n]+)>[ \t]*$/],
        bold: [/^[ \t]*(\*\*|__)(?![*_])(.+?)\1[ \t]*$/],
        italic: [/^[ \t]*([*_])(?![*_\s])(.+?)\1[ \t]*$/],
      };
      patterns.both = patterns.bracket.concat(patterns.tag);
      const list = patterns[o.lineFrom] || patterns.bracket;
      t = mapLines(t, (line) => {
        let match = null;
        for (const pattern of list) {
          match = pattern.exec(line);
          if (match) break;
        }
        if (!match) return line;
        const body = match[match.length - 1].trim();
        if (o.lineTo === "tag") return "<" + body + ">";
        if (o.lineTo === "bracket") return "[" + body + "]";
        if (o.lineTo === "bold") return "**" + body + "**";
        if (o.lineTo === "italic") return "*" + body + "*";
        if (o.lineTo === "x") return body;
        return headLine(Number(o.lineTo.slice(1)), body);
      });
    }
    if (o.closeAdd) {
      const openPattern = /^[ \t]*<([^<>\/\n="']+)>/;
      const lines = t.split("\n");
      const out = [];
      let pending = null;
      lines.forEach((line, index) => {
        const match = openPattern.exec(line);
        if (match) {
          if (pending) {
            out.push("</" + pending + ">");
            pending = null;
          }
          const name = match[1].trim();
          const closing = "</" + name + ">";
          if (!lines.slice(index).some((later) => later.includes(closing))) pending = name;
        }
        out.push(line);
      });
      if (pending) out.push("</" + pending + ">");
      t = out.join("\n");
    }
    if (o.closeRemove) {
      const out = [];
      t.split("\n").forEach((line) => {
        const next = line.replace(/[ \t]*<\/([^<>\n]*)>/g, (whole, name) => (HTML_TAGS.has(name.trim().toLowerCase()) ? whole : ""));
        if (next === line || !isBlank(next)) out.push(next);
      });
      t = out.join("\n");
    }

    // 4. 헤더
    if (o.headNum) t = mapHeaders(t, (level, body) => headLine(level, body.replace(/^(?:\d+\.(?:\d+\.?)*|[IVXLCDMivxlcdm]+\.)[ \t]+/, "")));
    if (o.headEnd) t = mapHeaders(t, (level, body) => headLine(level, body.replace(/[:.]+[ \t]*$/, "")));
    if (o.headTop) {
      let top = 7;
      mapHeaders(t, (level, body) => {
        top = Math.min(top, level);
        return body;
      });
      if (top <= 6) {
        const shift = clampInt(o.headTopLevel, 1, 4) - top;
        t = mapHeaders(t, (level, body) => headLine(level + shift, body));
      }
    }
    if (o.headAdd) t = mapHeaders(t, (level, body) => headLine(level + clampInt(o.headAddN, 1, 9), body));
    if (o.headSub) t = mapHeaders(t, (level, body) => headLine(level - clampInt(o.headSubN, 1, 9), body));

    // 5. 헤더 변환
    (o.headRows || []).forEach((row) => {
      if (row && row.on) t = convertHeaders(t, row.from, row.to);
    });

    // 6. 여백
    const isBlock = (line) => HEAD_LINE.test(line) || SOLO_LINE.test(line);
    if (o.blankSyntax) {
      const out = [];
      t.split("\n").forEach((line) => {
        const prev = out.length ? out[out.length - 1] : "";
        if (out.length && !isBlank(line) && !isBlank(prev) && (isBlock(line) || isBlock(prev))) out.push("");
        out.push(line);
      });
      t = out.join("\n");
    }
    if (o.blankAbove) {
      const count = clampInt(o.blankAboveN, 1, 9);
      const out = [];
      let seen = false;
      t.split("\n").forEach((line) => {
        if (HEAD_LINE.test(line) && seen) {
          for (let k = 0; k < count; k += 1) out.push("");
        }
        if (!isBlank(line)) seen = true;
        out.push(line);
      });
      t = out.join("\n");
    }
    if (o.blankBelow) {
      const out = [];
      let afterBlock = false;
      t.split("\n").forEach((line) => {
        if (afterBlock && isBlank(line)) return;
        afterBlock = isBlock(line);
        out.push(line);
      });
      t = out.join("\n");
    }
    if (o.blankCollapse) t = t.replace(/\n(?:[ \t]*\n){2,}/g, "\n\n");

    // 7. 목록
    if (o.paraToList) {
      let active = false;
      t = mapLines(t, (line) => {
        if (HEAD_LINE.test(line)) {
          active = true;
          return line;
        }
        if (!active || isBlank(line)) return line;
        if (LIST_LINE.test(line)) {
          active = false;
          return line;
        }
        return "* " + line.replace(/^[ \t]+/, "");
      });
    }
    if (o.listHead && LIST_TYPES[o.listHeadMarker]) {
      const pattern = new RegExp("^" + LIST_TYPES[o.listHeadMarker] + "[ \\t]+\\S");
      const prefix = "#".repeat(clampInt(o.listHeadN, 1, 9)) + " ";
      t = mapLines(t, (line) => (pattern.test(line) ? prefix + line : line));
    }

    // 8. 목록 변환
    (o.listRows || []).forEach((row) => {
      if (row && row.on) t = convertList(t, row.from, row.to);
    });

    return t;
  }

  function mergeTidy(saved) {
    const merged = clone(tidyDefaults);
    if (!saved || typeof saved !== "object") return merged;
    for (const key of Object.keys(tidyDefaults)) {
      const base = tidyDefaults[key];
      const value = saved[key];
      if (Array.isArray(base)) {
        if (Array.isArray(value) && value.length && value.length <= 20) {
          merged[key] = value
            .filter((row) => row && typeof row.from === "string" && typeof row.to === "string")
            .map((row) => ({ on: !!row.on, from: row.from, to: row.to }));
          if (!merged[key].length) merged[key] = clone(base);
        }
      } else if (typeof value === typeof base) merged[key] = value;
    }
    return merged;
  }

  // ───────────── 마크다운 정리 UI ─────────────
  const H_OPTS = [1, 2, 3, 4, 5, 6].map((n) => [String(n), "H" + n]);
  const HN_OPTS = [1, 2, 3, 4, 5, 6].map((n) => ["h" + n, "H" + n]);
  const SHAPE_OPTS = [["bracket", "[ ]"], ["tag", "< >"], ["bold", "**볼드**"], ["italic", "*이탤릭*"]];
  const HEAD_TO_OPTS = [["x", "X (기호 제거)"], ["tag", "< >"], ["bracket", "[ ]"], ["num", "1."], ["star", "*"], ["dash", "-"], ["bold", "**볼드**"], ["italic", "*이탤릭*"]].concat(HN_OPTS);
  const LIST_OPTS = [["star", "*"], ["dash", "-"], ["plus", "+"], ["num", "1."], ["roman", "I."]];

  const tidyGroups = [
    {
      id: "strip", title: "서식 제거", items: [
        { k: "bold", label: "**볼드** 제거 (**, __)", warn: true, sel: ["boldMode", [["all", "All"], ["first", "첫 부분만"]]] },
        { k: "italic", label: "*이탤릭* 제거 (*, _)", warn: true, sel: ["italicMode", [["s0", "공백 X"], ["s1", "최대 1"], ["s2", "최대 2"], ["line", "행"], ["all", "All"]]] },
        { k: "hr", label: "가로줄 제거 (---, ***)" },
        { k: "quote", label: "인용 제거 (>)" },
        { k: "trail", label: "후행 공백 제거", warn: true, sel: ["trailMode", [["keep2", "2개 유지"], ["all", "All"]]] },
        { k: "paren", label: "() 제거", warn: true, sel: ["parenMode", [["nonEn", "영문 외"], ["link", "링크"], ["all", "All"]]] },
      ],
    },
    {
      id: "fix", title: "서식 정돈", items: [
        { k: "listSpace", label: "목록 공백 수정 (*, -, 1., I. 등)" },
        { k: "headSpace", label: "#헤더 공백 정리" },
        { k: "indent", label: "들여쓰기 변환", sel: ["indentMode", [["sp2", "공백 2"], ["sp4", "공백 4"], ["tab", "Tab"], ["x", "X"]]] },
        { k: "tagSpace", label: "< > 공백을 _로", warn: true, sel: ["tagSpaceMode", [["basic", "기본"], ["camel", "카멜케이스"]]] },
        { k: "tagCase", label: "< > 글자 서식", warn: true, sel: ["tagCaseMode", [["title", "첫글자 대문자"], ["lower", "소문자화"]]] },
      ],
    },
    {
      id: "line", title: "행 서식", items: [
        { k: "lineConv", pair: ["lineFrom", SHAPE_OPTS.concat([["both", "[ ] + < >"]]), "lineTo", HN_OPTS.concat(SHAPE_OPTS, [["x", "X (기호 제거)"]])] },
        { k: "closeAdd", label: "</> 빠진 닫는 태그 추가" },
        { k: "closeRemove", label: "</> 닫는 태그 제거" },
      ],
    },
    {
      id: "head", title: "헤더", items: [
        { k: "headNum", label: "헤더에서 1. / I. 제거" },
        { k: "headEnd", label: "헤더 끝의 : / . 제거" },
        { k: "headTop", label: "최상위 헤더 레벨 조정", sel: ["headTopLevel", H_OPTS.slice(0, 4)] },
        { k: "headAdd", label: "헤더에 # 추가", num: "headAddN" },
        { k: "headSub", label: "헤더에서 # 제거", num: "headSubN" },
      ],
    },
    { id: "headConv", title: "헤더 변환", rows: ["headRows", [["all", "⚠ All"]].concat(H_OPTS, [["six", "H6 이상"]]), HEAD_TO_OPTS] },
    {
      id: "space", title: "여백", items: [
        { k: "blankSyntax", label: "문법용 빈 줄 확보" },
        { k: "blankAbove", label: "헤더 위 빈 줄 추가", num: "blankAboveN" },
        { k: "blankBelow", label: "헤더 아래 빈 줄 제거" },
        { k: "blankCollapse", label: "2개 이상의 빈 줄 제거" },
      ],
    },
    {
      id: "list", title: "목록", items: [
        { k: "paraToList", label: "헤더 아래 일반 글을 목록으로" },
        { k: "listHead", label: "목록 앞 #헤더 추가", sel: ["listHeadMarker", [["all", "모든 목록"], ["star", "*"], ["dash", "-"], ["plus", "+"], ["bullets", "기호 목록"], ["num", "1."], ["roman", "I."]]], num: "listHeadN" },
      ],
    },
    { id: "listConv", title: "목록 변환", rows: ["listRows", LIST_OPTS.concat([["bullets", "목록형"]]), LIST_OPTS.concat([["x", "⚠ X"], ["br", "⚠ 줄 바꿈"]])] },
  ];

  function selectHtml(attr, value, options) {
    const body = options
      .map(([key, label]) => `<option value="${escapeHtml(key)}"${key === value ? " selected" : ""}>${escapeHtml(label)}</option>`)
      .join("");
    return `<select ${attr}>${body}</select>`;
  }

  function tidyItemHtml(item) {
    const o = state.tidy;
    const checked = o[item.k] ? " checked" : "";
    const on = o[item.k] ? " on" : "";
    if (item.pair) {
      const [fromKey, fromOpts, toKey, toOpts] = item.pair;
      return `<div class="optRow pairRow${on}"><input type="checkbox" data-opt="${item.k}"${checked} />${selectHtml(`data-opt="${fromKey}"`, o[fromKey], fromOpts)}<span class="arrow">→</span>${selectHtml(`data-opt="${toKey}"`, o[toKey], toOpts)}</div>`;
    }
    const warn = item.warn ? ' <span class="warn" title="되돌릴 수 없는 변환">⚠</span>' : "";
    let extra = "";
    if (item.sel) extra += selectHtml(`data-opt="${item.sel[0]}"`, o[item.sel[0]], item.sel[1]);
    if (item.num) extra += `<input type="text" class="num" inputmode="numeric" data-opt="${item.num}" value="${escapeHtml(o[item.num])}" />`;
    return `<div class="optRow${on}"><label class="check"><input type="checkbox" data-opt="${item.k}"${checked} /><span>${escapeHtml(item.label)}${warn}</span></label>${extra}</div>`;
  }

  function tidyGroupHtml(group) {
    const o = state.tidy;
    let body;
    let onCount;
    let total;
    if (group.rows) {
      const [key, fromOpts, toOpts] = group.rows;
      const rows = o[key];
      onCount = rows.filter((row) => row.on).length;
      total = rows.length;
      body =
        rows
          .map(
            (row, index) =>
              `<div class="optRow pairRow${row.on ? " on" : ""}"><input type="checkbox" data-row="${key}:${index}:on"${row.on ? " checked" : ""} />${selectHtml(`data-row="${key}:${index}:from"`, row.from, fromOpts)}<span class="arrow">→</span>${selectHtml(`data-row="${key}:${index}:to"`, row.to, toOpts)}</div>`
          )
          .join("") +
        `<div class="rowTools"><span>${rows.length}/20행</span><button type="button" data-rowdel="${key}">− 제거</button><button type="button" data-rowadd="${key}">＋ 추가</button></div>`;
    } else {
      onCount = group.items.filter((item) => o[item.k]).length;
      total = group.items.length;
      body = group.items.map(tidyItemHtml).join("");
    }
    const open = state.tidyOpen.has(group.id) ? " open" : "";
    return `<details class="grp" data-g="${group.id}"${open}><summary><span>${group.title}</span><span class="cnt${onCount ? " has" : ""}">${onCount}/${total}</span></summary>${body}</details>`;
  }

  function tidyChanged() {
    renderTidyOptions();
    Promise.resolve(api.pluginStorage.setItem("tidyOptions", state.tidy)).catch(() => {});
    scheduleSearch();
  }

  function renderTidyOptions() {
    const box = document.getElementById("tidyOptions");
    if (!box) return;
    box.innerHTML = tidyGroups.map(tidyGroupHtml).join("");

    box.querySelectorAll("details").forEach((details) => {
      details.addEventListener("toggle", () => {
        if (details.open) state.tidyOpen.add(details.dataset.g);
        else state.tidyOpen.delete(details.dataset.g);
      });
    });
    box.querySelectorAll("[data-opt]").forEach((element) => {
      element.addEventListener("change", () => {
        state.tidy[element.dataset.opt] = element.type === "checkbox" ? element.checked : element.value;
        tidyChanged();
      });
    });
    box.querySelectorAll("[data-row]").forEach((element) => {
      element.addEventListener("change", () => {
        const [key, index, field] = element.dataset.row.split(":");
        state.tidy[key][Number(index)][field] = element.type === "checkbox" ? element.checked : element.value;
        tidyChanged();
      });
    });
    box.querySelectorAll("[data-rowadd]").forEach((button) => {
      button.addEventListener("click", () => {
        const group = tidyGroups.find((candidate) => candidate.rows && candidate.rows[0] === button.dataset.rowadd);
        const rows = state.tidy[button.dataset.rowadd];
        if (rows.length >= 20) return;
        rows.push({ on: false, from: group.rows[1][0][0], to: group.rows[2][0][0] });
        tidyChanged();
      });
    });
    box.querySelectorAll("[data-rowdel]").forEach((button) => {
      button.addEventListener("click", () => {
        const rows = state.tidy[button.dataset.rowdel];
        if (rows.length <= 1) return;
        rows.pop();
        tidyChanged();
      });
    });
  }

  function lineDiff(before, after) {
    const a = before.split("\n");
    const b = after.split("\n");
    const n = a.length;
    const m = b.length;
    if (n * m > 400000) return { html: escapeHtml(after), text: after };

    const show = (line) => (line === "" ? "⏎" : escapeHtml(line.replace(/[ \t]+$/, (space) => "·".repeat(space.length))));
    const dp = [];
    for (let i = 0; i <= n; i += 1) dp.push(new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i -= 1) {
      for (let j = m - 1; j >= 0; j -= 1) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }

    const parts = [];
    let i = 0;
    let j = 0;
    let skipped = false;
    while (i < n || j < m) {
      if (i < n && j < m && a[i] === b[j]) {
        if (!skipped) parts.push('<span class="gap">⋯</span>');
        skipped = true;
        i += 1;
        j += 1;
      } else if (i < n && (j === m || dp[i + 1][j] >= dp[i][j + 1])) {
        parts.push(`<span class="del">− ${show(a[i])}</span>`);
        skipped = false;
        i += 1;
      } else {
        parts.push(`<span class="add">＋ ${show(b[j])}</span>`);
        skipped = false;
        j += 1;
      }
    }
    const html = parts.join("\n");
    return { html, text: html.replace(/<[^>]+>/g, "") };
  }

  function collectTidy() {
    const items = [];
    if (state.tidyTarget === "chat") {
      const range = readRange();
      if (range.error) throw new Error(range.error);
      if (range.empty) return items;
      const options = readOptions();
      state.messages.slice(range.startIndex, range.endIndex).forEach((message, offset) => {
        const messageIndex = range.startIndex + offset;
        const role = getRole(message);
        if (!roleAllowed(role, options)) return;
        const textRef = getMessageTextRef(message);
        if (!textRef) return;
        const before = normalizeNewlines(textRef.value);
        const after = tidyText(before, state.tidy);
        if (after !== before) items.push({ label: `#${messageIndex + 1} - ${roleLabel(role)}`, messageIndex, before, after });
      });
    } else if (state.tidyTarget === "lore") {
      const options = readLoreOptions();
      state.lore.forEach((item) => {
        if (!loreSourceAllowed(item.source, options) || typeof item.entry.content !== "string") return;
        const before = normalizeNewlines(item.entry.content);
        const after = tidyText(before, state.tidy);
        if (after === before) return;
        const where = item.source === "char" ? "캐릭터" : "채팅";
        items.push({ label: `${where} 로어북 #${item.index + 1} · ${item.entry.comment || "(이름 없음)"}`, before, after });
      });
    }
    return items;
  }

  async function copyText(text, fallbackElement) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      try {
        fallbackElement.focus();
        fallbackElement.select();
        return document.execCommand("copy");
      } catch (inner) {
        return false;
      }
    }
  }

  function renderTidy() {
    const list = document.getElementById("matchList");
    const count = document.getElementById("matchCount");
    const title = document.getElementById("resultTitle");

    if (state.tidyTarget === "text") {
      title.textContent = "직접 입력 정리";
      if (!document.getElementById("tidyIn")) {
        list.innerHTML = `
          <div class="match">
            <span class="meta">입력</span>
            <textarea id="tidyIn" class="big" spellcheck="false" placeholder="정리할 글을 붙여넣으세요."></textarea>
          </div>
          <div class="match">
            <span class="meta">결과</span>
            <textarea id="tidyOut" class="big" spellcheck="false" readonly></textarea>
            <button class="fullTextToggle" type="button" id="tidyCopyBtn">📋 결과 복사</button>
            <button class="fullTextToggle" type="button" id="tidyUpBtn">↑ 결과를 입력으로</button>
          </div>
        `;
        const input = document.getElementById("tidyIn");
        const output = document.getElementById("tidyOut");
        input.value = state.tidyInput;
        input.addEventListener("input", () => {
          state.tidyInput = input.value;
          scheduleSearch();
        });
        document.getElementById("tidyCopyBtn").addEventListener("click", async () => {
          const ok = await copyText(output.value, output);
          renderStatus(ok ? "결과를 복사했습니다." : "복사하지 못했습니다. 결과 칸을 길게 눌러 직접 복사하세요.", ok ? "success" : "error");
        });
        document.getElementById("tidyUpBtn").addEventListener("click", () => {
          state.tidyInput = output.value;
          input.value = output.value;
          runSearch();
        });
      }
      const before = normalizeNewlines(state.tidyInput);
      const after = tidyText(before, state.tidy);
      document.getElementById("tidyOut").value = after;
      count.textContent = !before ? "" : after === before ? "변화 없음" : "정리됨";
      return;
    }

    title.textContent = "정리 미리보기";
    const items = state.tidyItems;
    count.textContent = `${items.length}개 바뀜`;
    if (!items.length) {
      list.innerHTML = '<div class="empty">지금 옵션으로 바뀌는 항목이 없습니다.</div>';
      return;
    }

    list.innerHTML = items
      .slice(0, maxRenderedSearchResults)
      .map((item) => {
        const diff = lineDiff(item.before, item.after);
        return `<div class="match"><span class="meta">${escapeHtml(item.label)}</span>${renderSnippet(diff.html, diff.text)}</div>`;
      })
      .join("");
    if (items.length > maxRenderedSearchResults) {
      list.innerHTML += `<div class="empty">미리보기는 ${maxRenderedSearchResults}개까지만 표시했습니다. 적용은 ${items.length}개 전부에 됩니다.</div>`;
    }
    bindFoldToggles(list);
  }

  function runTidy() {
    try {
      state.tidyItems = collectTidy();
      renderTidy();
      if (state.tidyTarget === "text") renderStatus("글을 붙여넣으면 바로 정리 결과가 보입니다. 저장되는 것은 없어요.");
      else renderStatus(`지금 옵션으로 ${state.tidyItems.length}개가 바뀝니다. 미리보기를 확인하고 '정리 적용'을 누르세요.`);
    } catch (error) {
      state.tidyItems = [];
      renderTidy();
      renderStatus(`정리 오류: ${error.message}`, "error");
    }
  }

  async function applyTidy() {
    if (state.tidyTarget === "chat") {
      const items = collectTidy();
      if (!items.length) {
        renderStatus("바뀌는 메시지가 없습니다.", "error");
        return;
      }
      const nextChat = clone(state.chat);
      const nextMessages = getByPath(nextChat, state.messagePath);
      items.forEach((item) => {
        const message = nextMessages[item.messageIndex];
        const textRef = getMessageTextRef(message);
        if (!textRef) return;
        if (textRef.key === null) nextMessages[item.messageIndex] = item.after;
        else message[textRef.key] = item.after;
      });
      await saveChat(nextChat, `tidy: ${items.length}`);
      await refreshChat();
      await runSearch();
      renderStatus(`메시지 ${items.length}개를 정리했습니다.`, "success");
      return;
    }

    if (state.tidyTarget === "lore") {
      if (loreBusy()) return;
      const options = readLoreOptions();
      let changed = 0;
      await writeLore((source, lore) => {
        if (!loreSourceAllowed(source, options)) return false;
        let dirty = false;
        lore.forEach((entry) => {
          if (!entry || typeof entry !== "object" || entry.mode === "folder" || typeof entry.content !== "string") return;
          const before = normalizeNewlines(entry.content);
          const after = tidyText(before, state.tidy);
          if (after === before) return;
          entry.content = after;
          changed += 1;
          dirty = true;
        });
        return dirty;
      }, `lore tidy: ${changed}`);
      if (!changed) {
        renderStatus("바뀌는 로어북 항목이 없습니다.", "error");
        return;
      }
      await refreshAll();
      await runSearch();
      renderStatus(`로어북 ${changed}개 항목을 정리했습니다.`, "success");
    }
  }

  function resetTidy() {
    state.tidy = clone(tidyDefaults);
    tidyChanged();
    renderStatus("정리 옵션을 기본값으로 되돌렸습니다.");
  }

  function updateVisibility() {
    const tokens = [state.mode];
    if (state.mode === "tidy") tokens.push(`tidy-${state.tidyTarget}`);
    document.querySelectorAll("[data-show]").forEach((element) => {
      element.hidden = !element.dataset.show.split(" ").some((token) => tokens.includes(token));
    });
  }

  // ───────────── 로어북 ─────────────
  const loreFieldOrder = ["comment", "key", "secondkey", "content"];
  const isChecked = (id) => document.getElementById(id).checked;

  function findRanges(matcher, text) {
    const ranges = [];
    let match;
    matcher.lastIndex = 0;
    while ((match = matcher.exec(text)) !== null) {
      ranges.push({ start: match.index, end: match.index + match[0].length });
      if (match[0].length === 0) matcher.lastIndex += 1;
    }
    return ranges;
  }

  function readLoreOptions() {
    const fields = [];
    if (isChecked("loreName")) fields.push("comment");
    if (isChecked("loreKey")) fields.push("key", "secondkey");
    if (isChecked("loreContent")) fields.push("content");
    return {
      caseSensitive: isChecked("caseSensitive"),
      includeChar: isChecked("loreChar"),
      includeChat: isChecked("loreChat"),
      fields,
    };
  }

  function loreSourceAllowed(source, options) {
    return source === "char" ? options.includeChar : options.includeChat;
  }

  async function refreshLore() {
    state.charIndex = await api.getCurrentCharacterIndex();
    state.chatIndex = await api.getCurrentChatIndex();
    const char = await api.getCharacterFromIndex(state.charIndex);
    const chat = await api.getChatFromIndex(state.charIndex, state.chatIndex);
    const list = [];
    const push = (source, lore) => {
      (Array.isArray(lore) ? lore : []).forEach((entry, index) => {
        if (!entry || typeof entry !== "object" || entry.mode === "folder") return;
        list.push({ uid: `${source}:${index}`, source, index, entry });
      });
    };
    push("char", char && char.globalLore);
    push("chat", chat && chat.localLore);
    state.lore = list;
    return list.length;
  }

  // mutator(source, loreArray) => 바뀌었으면 true. 저장 직전에 최신 데이터를 다시 읽어서 로어북 배열만 교체한다.
  async function writeLore(mutator, summary) {
    const char = await api.getCharacterFromIndex(state.charIndex);
    const chat = await api.getChatFromIndex(state.charIndex, state.chatIndex);
    const charLore = clone((char && char.globalLore) || []);
    const chatLore = clone((chat && chat.localLore) || []);
    const charChanged = char ? !!mutator("char", charLore) : false;
    const chatChanged = chat ? !!mutator("chat", chatLore) : false;
    if (!charChanged && !chatChanged) return false;

    await api.pluginStorage.setItem("lastBackup", {
      kind: "lore",
      savedAt: new Date().toISOString(),
      charIndex: state.charIndex,
      chatIndex: state.chatIndex,
      charLore: charChanged ? char.globalLore || [] : null,
      chatLore: chatChanged ? chat.localLore || [] : null,
      summary,
    });

    if (charChanged) {
      char.globalLore = charLore;
      await api.setCharacterToIndex(state.charIndex, char);
    }
    if (chatChanged) {
      const freshChat = charChanged ? await api.getChatFromIndex(state.charIndex, state.chatIndex) : chat;
      freshChat.localLore = chatLore;
      await api.setChatToIndex(state.charIndex, state.chatIndex, freshChat);
    }
    return true;
  }

  async function refreshAll() {
    try {
      await refreshChat();
    } catch (error) {
      state.chat = null;
      state.messages = [];
    }
    await refreshLore();
  }

  function runLoreSearch() {
    const findText = document.getElementById("findText").value;
    const options = readLoreOptions();
    state.loreMatches = new Map();

    if (findText) {
      const matcher = buildMatcher(findText, options);
      for (const item of state.lore) {
        if (!loreSourceAllowed(item.source, options)) continue;
        const fields = {};
        let count = 0;
        for (const field of options.fields) {
          const value = item.entry[field];
          if (typeof value !== "string") continue;
          const ranges = findRanges(matcher, value);
          if (ranges.length) {
            fields[field] = ranges;
            count += ranges.length;
          }
        }
        if (count) state.loreMatches.set(item.uid, { fields, count });
      }
      if (!state.loreMatches.has(state.loreCurrent)) {
        state.loreCurrent = state.loreMatches.size ? state.loreMatches.keys().next().value : null;
      }
    }

    renderLore();
    renderStatus(
      findText
        ? `로어북 ${state.lore.length}개 항목을 검색했습니다.`
        : `로어북 ${state.lore.length}개 항목을 불러왔습니다. '수정'을 눌러 바로 고칠 수 있어요.`
    );
  }

  function renderLoreCard(item, searching) {
    const { entry, uid, source, index } = item;
    const match = state.loreMatches.get(uid);
    const fields = match ? match.fields : {};
    const text = (field) => (typeof entry[field] === "string" ? entry[field] : "");
    const hl = (field) => (fields[field] ? highlightRanges(text(field), fields[field]) : escapeHtml(text(field)));
    const active = searching && uid === state.loreCurrent ? " active" : "";
    const badges = [
      `<span class="badge ${source}">${source === "char" ? "캐릭터" : "채팅"}</span>`,
      entry.alwaysActive ? '<span class="badge">항상 활성</span>' : "",
      match ? `<span class="badge hit">${match.count}개 일치</span>` : "",
    ].join("");
    const name = text("comment") ? hl("comment") : "(이름 없음)";
    const head = `<span class="meta">${badges}<span class="loreName">#${index + 1} · ${name}</span></span>`;
    const draft = state.drafts.get(uid);

    if (draft) {
      const second =
        "secondkey" in draft
          ? `<label>보조 키</label><input type="text" data-f="secondkey" autocomplete="off" value="${escapeHtml(draft.secondkey)}" />`
          : "";
      return `
        <div class="match lore editing${active}" data-lore="${uid}">
          ${head}
          <div class="editor">
            <label>이름</label>
            <input type="text" data-f="comment" autocomplete="off" value="${escapeHtml(draft.comment)}" />
            <label>활성화 키 (쉼표로 구분)</label>
            <input type="text" data-f="key" autocomplete="off" value="${escapeHtml(draft.key)}" />
            ${second}
            <label>내용</label>
            <textarea data-f="content" spellcheck="false">${escapeHtml(draft.content)}</textarea>
            <div class="editorActions">
              <button class="primary" type="button" data-act="save">저장</button>
              <button type="button" data-act="cancel">취소</button>
            </div>
          </div>
        </div>
      `;
    }

    const keyParts = [];
    if (text("key")) keyParts.push(hl("key"));
    if (text("secondkey")) keyParts.push(hl("secondkey"));
    const keys = keyParts.length ? `<span class="loreKeys">🔑 ${keyParts.join(" ＋ ")}</span>` : "";
    const content = text("content");
    let bodyHtml;
    let bodyText;
    if (fields.content) {
      bodyHtml = buildSearchExcerpt(content, fields.content);
      bodyText = bodyHtml.replace(/<[^>]+>/g, "");
    } else {
      bodyHtml = escapeHtml(content || "(내용 없음)");
      bodyText = content;
    }

    return `
      <div class="match lore${active}" data-lore="${uid}">
        ${head}
        ${keys}
        ${renderSnippet(bodyHtml, bodyText)}
        <button class="fullTextToggle" type="button" data-act="edit">✏️ 수정</button>
      </div>
    `;
  }

  function renderLore() {
    const list = document.getElementById("matchList");
    const count = document.getElementById("matchCount");
    const title = document.getElementById("resultTitle");
    const findText = document.getElementById("findText").value;
    const options = readLoreOptions();
    const searching = !!findText;

    const scoped = state.lore.filter((item) => loreSourceAllowed(item.source, options));
    const visible = searching ? scoped.filter((item) => state.loreMatches.has(item.uid)) : scoped;

    title.textContent = searching ? "로어북 검색 결과" : "로어북 목록";
    if (searching) {
      let hits = 0;
      visible.forEach((item) => (hits += state.loreMatches.get(item.uid).count));
      count.textContent = `${visible.length}개 항목 / ${hits}개 일치`;
    } else {
      count.textContent = `${visible.length}개 항목`;
    }

    if (!visible.length) {
      const message = searching ? "검색 결과가 없습니다." : "표시할 로어북 항목이 없습니다.";
      list.innerHTML = `<div class="empty">${message}</div>`;
      return;
    }

    list.innerHTML = visible.map((item) => renderLoreCard(item, searching)).join("");

    list.querySelectorAll("[data-lore]").forEach((card) => {
      const uid = card.dataset.lore;

      card.addEventListener("click", (event) => {
        if (event.target.closest("button, input, textarea")) return;
        if (!searching || uid === state.loreCurrent) return;
        state.loreCurrent = uid;
        list.querySelectorAll(".match.active").forEach((element) => element.classList.remove("active"));
        card.classList.add("active");
      });

      card.querySelectorAll("[data-f]").forEach((input) => {
        input.addEventListener("input", () => {
          const draft = state.drafts.get(uid);
          if (draft) draft[input.dataset.f] = input.value;
        });
      });

      card.querySelectorAll("[data-act]").forEach((button) => {
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          const action = button.dataset.act;
          if (action === "edit") startLoreEdit(uid);
          else if (action === "cancel") {
            state.drafts.delete(uid);
            renderLore();
          } else if (action === "save") saveLoreEdit(uid);
        });
      });
    });

    bindFoldToggles(list);
  }

  function startLoreEdit(uid) {
    const item = state.lore.find((candidate) => candidate.uid === uid);
    if (!item) return;
    const entry = item.entry;
    const str = (value) => (typeof value === "string" ? value : "");
    const draft = { comment: str(entry.comment), key: str(entry.key), content: str(entry.content) };
    if (entry.selective || str(entry.secondkey)) draft.secondkey = str(entry.secondkey);
    state.drafts.set(uid, draft);
    renderLore();
    const card = document.querySelector(`[data-lore="${uid}"] textarea`);
    if (card) card.focus({ preventScroll: true });
  }

  function isStale(target, item) {
    return !target || target.content !== item.entry.content || target.comment !== item.entry.comment;
  }

  async function saveLoreEdit(uid) {
    const item = state.lore.find((candidate) => candidate.uid === uid);
    const draft = state.drafts.get(uid);
    if (!item || !draft) return;

    try {
      let stale = false;
      const changed = await writeLore((source, lore) => {
        if (source !== item.source) return false;
        const target = lore[item.index];
        if (isStale(target, item)) {
          stale = true;
          return false;
        }
        let dirty = false;
        for (const field of loreFieldOrder) {
          if (!(field in draft) || target[field] === draft[field]) continue;
          target[field] = draft[field];
          if (field === "key" || field === "secondkey") delete target.loreCache;
          dirty = true;
        }
        return dirty;
      }, "lore edit");

      if (stale) {
        renderStatus("로어북이 밖에서 바뀌었습니다. 창을 닫았다가 다시 열어주세요.", "error");
        return;
      }

      state.drafts.delete(uid);
      await refreshAll();
      runLoreSearch();
      renderStatus(changed ? "로어북 항목을 저장했습니다." : "바뀐 내용이 없습니다.", changed ? "success" : "info");
    } catch (error) {
      renderStatus(`저장 오류: ${error.message}`, "error");
    }
  }

  function loreBusy() {
    if (!state.drafts.size) return false;
    renderStatus("수정 중인 로어북 항목을 먼저 저장하거나 취소하세요.", "error");
    return true;
  }

  async function loreReplaceCurrent() {
    if (loreBusy()) return;
    const findText = document.getElementById("findText").value;
    const replaceText = document.getElementById("replaceText").value;
    const options = readLoreOptions();
    const item = state.lore.find((candidate) => candidate.uid === state.loreCurrent);

    if (!findText || !item || !state.loreMatches.has(item.uid)) {
      renderStatus("바꿀 검색 결과가 선택되지 않았습니다.", "error");
      return;
    }

    const matcher = buildMatcher(findText, options);
    const single = new RegExp(matcher.source, matcher.flags.replace("g", ""));
    let stale = false;

    const changed = await writeLore((source, lore) => {
      if (source !== item.source) return false;
      const target = lore[item.index];
      if (isStale(target, item)) {
        stale = true;
        return false;
      }
      for (const field of loreFieldOrder) {
        if (!options.fields.includes(field) || typeof target[field] !== "string") continue;
        if (!single.test(target[field])) continue;
        target[field] = target[field].replace(single, () => replaceText);
        if (field === "key" || field === "secondkey") delete target.loreCache;
        return true;
      }
      return false;
    }, "lore replace current");

    if (stale) {
      renderStatus("로어북이 밖에서 바뀌었습니다. 창을 닫았다가 다시 열어주세요.", "error");
      return;
    }

    await refreshAll();
    runLoreSearch();
    if (changed) renderStatus("선택한 로어북 항목에서 1개를 바꿨습니다.", "success");
    else renderStatus("바꿀 항목이 없습니다.", "error");
  }

  async function loreReplaceAll() {
    if (loreBusy()) return;
    const findText = document.getElementById("findText").value;
    const replaceText = document.getElementById("replaceText").value;
    const options = readLoreOptions();

    if (!findText) {
      renderStatus("찾을 단어를 먼저 입력하세요.", "error");
      return;
    }
    if (!options.fields.length) {
      renderStatus("이름/키/내용 중 하나 이상을 선택하세요.", "error");
      return;
    }

    const matcher = buildMatcher(findText, options);
    let replacements = 0;
    let changedEntries = 0;

    await writeLore((source, lore) => {
      if (!loreSourceAllowed(source, options)) return false;
      let dirty = false;
      lore.forEach((entry) => {
        if (!entry || typeof entry !== "object" || entry.mode === "folder") return;
        let hit = false;
        for (const field of options.fields) {
          const value = entry[field];
          if (typeof value !== "string") continue;
          const found = findRanges(matcher, value).length;
          if (!found) continue;
          matcher.lastIndex = 0;
          entry[field] = value.replace(matcher, () => replaceText);
          if (field === "key" || field === "secondkey") delete entry.loreCache;
          replacements += found;
          hit = true;
        }
        if (hit) {
          changedEntries += 1;
          dirty = true;
        }
      });
      return dirty;
    }, `lore replace all: ${replacements}`);

    if (!replacements) {
      renderStatus("바꿀 항목이 없습니다.", "error");
      return;
    }

    await refreshAll();
    runLoreSearch();
    renderStatus(`로어북 ${changedEntries}개 항목에서 ${replacements}개를 바꿨습니다.`, "success");
  }

  function setMode(mode) {
    if (state.mode === "lore" && mode !== "lore" && loreBusy()) return;
    state.mode = mode;
    document.body.dataset.mode = mode;
    updateVisibility();
    if (mode === "tidy") renderTidyOptions();
    document.querySelectorAll("[data-tab]").forEach((tab) => {
      tab.classList.toggle("on", tab.dataset.tab === mode);
    });
    runSearch();
  }

  const guard = (fn) => async () => {
    try {
      await fn();
    } catch (error) {
      renderStatus(`오류: ${error.message}`, "error");
    }
  };

  function renderUI() {
    document.body.innerHTML = `
      <style>
        :root {
          font-family: "Suit", "Pretendard", "Noto Sans KR", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        body {
          color-scheme: light;
          --bgc: #fff9f5;
          --bg: linear-gradient(180deg, #fff9f5 0%, #f5f0ff 100%);
          --head: linear-gradient(135deg, #ffd4e5 0%, #d4c5f9 50%, #c8e6ff 100%);
          --surface: linear-gradient(135deg, #fff9f5 0%, #fffef9 100%);
          --surfaceFocus: linear-gradient(135deg, #fff9f5 0%, #f5f0ff 100%);
          --soft: linear-gradient(135deg, #fff9f5 0%, #f5f0ff 100%);
          --pink: linear-gradient(135deg, #ffcae1 0%, #ffa6d2 100%);
          --lav: linear-gradient(135deg, #d9cbfa 0%, #bba9ea 100%);
          --text: #6b5b7f;
          --text2: #8f7ba3;
          --text3: #b09bc4;
          --border: #ffd4e5;
          --border2: #d4c5f9;
          --gloss: rgba(255, 255, 255, 0.55);
          --pinkSolid: #ffb3d9;
          --grid: rgba(255, 179, 217, 0.15);
          --mark: rgba(255, 153, 204, 0.5);
          --markFg: #c0408a;
          --danger: #e56b96;
          --ok: #5fae84;
          --sunken: 0 2px 8px rgba(255, 179, 217, 0.15), inset 0 2px 15px rgba(255, 255, 255, 0.7);
          --sunkenFocus: 0 4px 16px rgba(212, 197, 249, 0.3), inset 0 2px 25px rgba(255, 255, 255, 0.8);
          --raisedPink: 0 4px 12px rgba(255, 179, 217, 0.35), inset 0 -2px 10px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.55);
          --raisedLav: 0 4px 12px rgba(212, 197, 249, 0.35), inset 0 -2px 10px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.55);
          --pressed: 0 1px 4px rgba(255, 179, 217, 0.3), inset 0 2px 8px rgba(160, 110, 170, 0.18);
          --card: 0 4px 14px rgba(255, 179, 217, 0.18), inset 0 2px 15px rgba(255, 255, 255, 0.7);
          --btnText: 0 1px 3px rgba(150, 90, 150, 0.35);
        }
        body[data-theme="dark"] {
          color-scheme: dark;
          --bgc: #231d2e;
          --bg: linear-gradient(180deg, #261e2f 0%, #201d32 100%);
          --head: linear-gradient(135deg, #99567f 0%, #6b579b 50%, #4a6798 100%);
          --surface: linear-gradient(135deg, #322a40 0%, #2c2639 100%);
          --surfaceFocus: linear-gradient(135deg, #352b43 0%, #312b47 100%);
          --soft: linear-gradient(135deg, #3a3049 0%, #342d4a 100%);
          --pink: linear-gradient(135deg, #e592bd 0%, #c96b9e 100%);
          --lav: linear-gradient(135deg, #a996de 0%, #8672c4 100%);
          --text: #f3eaf9;
          --text2: #c6b8da;
          --text3: #9d90b3;
          --border: #553d62;
          --border2: #5b4c80;
          --gloss: rgba(255, 255, 255, 0.18);
          --pinkSolid: #e592bd;
          --grid: rgba(229, 146, 189, 0.09);
          --mark: rgba(229, 146, 189, 0.55);
          --markFg: #ffe6f2;
          --danger: #ffa3c0;
          --ok: #a4e0c2;
          --sunken: 0 2px 8px rgba(0, 0, 0, 0.25), inset 0 2px 10px rgba(0, 0, 0, 0.22), inset 0 -1px 0 rgba(255, 255, 255, 0.06);
          --sunkenFocus: 0 4px 16px rgba(169, 150, 222, 0.3), inset 0 2px 10px rgba(0, 0, 0, 0.2);
          --raisedPink: 0 4px 12px rgba(0, 0, 0, 0.35), inset 0 -2px 10px rgba(255, 255, 255, 0.16), inset 0 2px 3px rgba(255, 255, 255, 0.3);
          --raisedLav: 0 4px 12px rgba(0, 0, 0, 0.35), inset 0 -2px 10px rgba(255, 255, 255, 0.14), inset 0 2px 3px rgba(255, 255, 255, 0.28);
          --pressed: 0 1px 3px rgba(0, 0, 0, 0.4), inset 0 2px 8px rgba(0, 0, 0, 0.35);
          --card: 0 6px 16px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 2px 14px rgba(255, 255, 255, 0.03);
          --btnText: 0 1px 3px rgba(40, 20, 50, 0.5);
        }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb {
          background: linear-gradient(135deg, var(--border) 0%, var(--border2) 100%); border-radius: 6px;
          box-shadow: inset 1px 1px var(--gloss);
        }
        body { margin: 0; min-height: 100vh; background: var(--bgc) var(--bg); color: var(--text); }
        .app { min-height: 100vh; display: grid; grid-template-rows: auto 1fr; }
        header {
          display: flex; align-items: center; justify-content: space-between; gap: 16px;
          padding: 14px 18px; background: var(--head); border-bottom: 2px solid var(--gloss);
          box-shadow: 0 4px 16px rgba(255, 179, 217, 0.3), inset 0 -3px 12px rgba(255, 255, 255, 0.35);
        }
        h1 { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: 0; color: #ffffff; text-shadow: 0 2px 4px rgba(107, 91, 127, 0.3); }
        .headerActions { display: flex; align-items: center; gap: 8px; }
        button {
          min-height: 42px; padding: 0 12px; border: 2px solid var(--gloss); border-radius: 16px; background: var(--lav);
          color: #ffffff; font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
          box-shadow: var(--raisedLav); text-shadow: var(--btnText);
          transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
        }
        button:hover { transform: translateY(-2px); filter: saturate(1.12); }
        button:active { transform: translateY(1px); box-shadow: var(--pressed); filter: none; }
        button.primary { background: var(--pink); box-shadow: var(--raisedPink); }
        button.danger, .foldToggle, .fullTextToggle {
          border-color: var(--border); background: var(--soft); color: var(--text2); text-shadow: none;
          box-shadow: 0 2px 8px rgba(255, 179, 217, 0.15), inset 0 2px 12px var(--gloss);
        }
        button.danger { color: var(--danger); }
        .themeToggle, .close {
          width: 40px; height: 40px; min-height: 40px; padding: 0; border-radius: 14px; font-size: 17px; line-height: 1;
          background: rgba(255, 255, 255, 0.35); border-color: rgba(255, 255, 255, 0.75);
          box-shadow: 0 3px 10px rgba(160, 120, 190, 0.25), inset 0 -2px 8px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.6);
        }
        main { display: grid; grid-template-columns: minmax(320px, 420px) 1fr; min-height: 0; }
        .panel { padding: 16px; border-right: 2px solid var(--border); overflow: auto; box-shadow: inset 8px 0 30px rgba(255, 255, 255, 0.12); }
        .results {
          padding: 16px; overflow: auto;
          background-image: linear-gradient(var(--grid) 1px, transparent 1px), linear-gradient(90deg, var(--grid) 1px, transparent 1px);
          background-size: 20px 20px; background-position: -1px -1px;
        }
        .tabs {
          display: grid; grid-template-columns: 1fr 1fr; margin-bottom: 16px; overflow: hidden;
          border: 2px solid var(--border); border-radius: 18px; background: var(--surface); box-shadow: var(--sunken);
        }
        .tabs button {
          min-height: 42px; border: 0; border-radius: 0; background: transparent; color: var(--text3);
          font-size: 14px; box-shadow: none; text-shadow: none;
        }
        .tabs button:hover { transform: none; }
        .tabs button.on { background: var(--pink); color: #ffffff; text-shadow: var(--btnText); box-shadow: inset 0 -2px 8px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.5); }
        label { display: block; margin: 0 0 6px 4px; font-size: 13px; font-weight: 700; color: var(--text); }
        input[type="text"], textarea {
          width: 100%; height: 44px; border: 2px solid var(--border); border-radius: 18px;
          padding: 0 16px; background: var(--surface); color: var(--text); font-size: 14px; outline: none;
          box-shadow: var(--sunken); transition: border-color 0.3s ease, box-shadow 0.3s ease;
        }
        input[type="text"]:focus, textarea:focus { border-color: var(--border2); background: var(--surfaceFocus); box-shadow: var(--sunkenFocus); }
        input::placeholder { color: var(--text3); font-style: italic; }
        textarea {
          display: block; min-height: 44px; max-height: 240px; padding: 11px 16px;
          line-height: 1.45; font-family: inherit; resize: vertical; overflow: auto;
        }
        input[type="checkbox"] {
          -webkit-appearance: none; appearance: none; width: 20px; height: 20px; margin: 0; flex-shrink: 0; cursor: pointer;
          border: 2px solid var(--border); border-radius: 8px; background: var(--surface);
          box-shadow: 0 2px 6px rgba(255, 179, 217, 0.15), inset 0 2px 8px var(--gloss); transition: all 0.2s ease;
        }
        input[type="checkbox"]:checked {
          border-color: var(--pinkSolid);
          background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-7' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 12px no-repeat, var(--pink);
          box-shadow: 0 2px 8px rgba(255, 179, 217, 0.3), inset 0 -1px 6px rgba(255, 255, 255, 0.5);
        }
        .hint { margin: 6px 0 0 4px; color: var(--text3); font-size: 12px; font-style: italic; }
        .field { margin-bottom: 14px; }
        .labelRow { display: flex; align-items: center; justify-content: space-between; margin: 0 4px 6px 4px; }
        .labelRow label { margin: 0; }
        button.clearBtn {
          display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; min-width: 0; min-height: 0; padding: 0;
          border: 1.5px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text3);
          box-shadow: 0 2px 6px rgba(255, 179, 217, 0.15), inset 0 2px 6px var(--gloss); text-shadow: none; cursor: pointer;
        }
        button.clearBtn:hover { color: var(--pinkSolid); border-color: var(--pinkSolid); transform: none; }
        button.clearBtn:active { transform: scale(0.94); }
        .rangeField { margin-top: 14px; }
        .rangeInputs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .checks { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 14px; margin: 14px 0 4px; }
        .check { display: inline-flex; align-items: center; gap: 7px; margin: 0; font-size: 13px; font-weight: 500; white-space: nowrap; cursor: pointer; }
        .checkTitle { flex-basis: 100%; margin: 0 0 -2px 4px; color: var(--text2); font-size: 12px; font-weight: 700; }
        .checkTitle::before { content: "✿ "; color: var(--border2); }
        .actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
        .actions .wide { grid-column: 1 / -1; }
        .viewActions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 4px; }
        .status {
          margin-top: 14px; min-height: 40px; padding: 10px 14px; border: 2px dashed var(--border2);
          border-radius: 16px; background: var(--soft); color: var(--text2); font-size: 13px; line-height: 1.4;
          box-shadow: inset 0 2px 12px var(--gloss);
        }
        .status.error { border-color: var(--danger); color: var(--danger); }
        .status.success { border-color: var(--ok); color: var(--ok); }
        .resultHead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 2px 4px 12px; }
        .resultHead h2 { margin: 0; font-size: 16px; font-weight: 800; text-shadow: 0 2px 4px rgba(255, 179, 217, 0.2); }
        .resultHead h2::before { content: "✧ "; color: var(--pinkSolid); }
        #matchCount { color: var(--text3); font-size: 12px; font-style: italic; text-align: right; }
        #matchList { display: grid; gap: 12px; }
        .match {
          width: 100%; min-height: 64px; padding: 14px 16px; text-align: left;
          background: var(--surface); border: 2px solid var(--border); border-radius: 18px;
          box-shadow: var(--card); cursor: text; user-select: text;
        }
        .match.active { border-color: var(--pinkSolid); box-shadow: 0 0 0 3px rgba(255, 179, 217, 0.35), var(--card); }
        .meta { display: block; margin-bottom: 6px; color: var(--text2); font-size: 12px; font-weight: 700; overflow-wrap: anywhere; }
        .snippet { display: block; overflow-wrap: anywhere; white-space: pre-wrap; font-size: 13px; line-height: 1.7; font-weight: 500; cursor: text; user-select: text; }
        .snippet.folded { max-height: 180px; overflow: hidden; border-bottom: 2px dashed var(--border); }
        .snippet.expanded { max-height: none; overflow: visible; border-bottom: 0; }
        .foldToggle, .fullTextToggle { margin: 10px 6px 0 0; min-height: 32px; padding: 0 14px; border-radius: 999px; font-size: 12px; }
        mark {
          padding: 0 3px; border-radius: 4px; color: var(--markFg); font-weight: 800;
          background: linear-gradient(180deg, transparent 45%, var(--mark) 45%);
        }
        .empty {
          padding: 22px; border: 2px dashed var(--border); border-radius: 18px;
          color: var(--text3); font-size: 13px; text-align: center; background: var(--surface); box-shadow: var(--sunken);
        }
        .badge {
          display: inline-block; margin: 0 6px 4px 0; padding: 3px 10px; border-radius: 999px; border: 1.5px solid var(--gloss);
          background: var(--lav); color: #ffffff; font-size: 11px; font-weight: 700; text-shadow: var(--btnText);
          box-shadow: 0 2px 6px rgba(212, 197, 249, 0.3), inset 0 -1px 5px rgba(255, 255, 255, 0.5);
        }
        .badge.chat, .badge.hit { background: var(--pink); box-shadow: 0 2px 6px rgba(255, 179, 217, 0.3), inset 0 -1px 5px rgba(255, 255, 255, 0.5); }
        .loreName { color: var(--text); font-size: 13px; }
        .loreKeys { display: block; margin-bottom: 6px; color: var(--text2); font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
        .editor label { margin-top: 10px; font-size: 12px; color: var(--text2); }
        .editor textarea { height: 280px; max-height: 70vh; line-height: 1.6; }
        .editorActions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 14px; }
        [hidden] { display: none !important; }
        .tabs { grid-template-columns: repeat(3, 1fr); }
        .tabs button { padding: 0 4px; font-size: 13px; }
        .undoRow { display: grid; margin-top: 10px; }
        .tidyActions { margin-top: 12px; }
        select {
          height: 36px; max-width: 100%; border: 2px solid var(--border); border-radius: 12px; padding: 0 8px;
          background: var(--surface); color: var(--text); font-family: inherit; font-size: 13px; font-weight: 600;
          box-shadow: var(--sunken); outline: none;
        }
        select:focus { border-color: var(--border2); }
        #tidyTarget { width: 100%; height: 44px; border-radius: 18px; padding: 0 12px; font-size: 14px; }
        details.grp {
          margin-bottom: 10px; overflow: hidden; border: 2px solid var(--border); border-radius: 18px;
          background: var(--surface); box-shadow: var(--card);
        }
        details.grp > summary {
          display: flex; align-items: center; justify-content: space-between; padding: 12px 16px;
          font-size: 14px; font-weight: 800; cursor: pointer; list-style: none; user-select: none;
        }
        details.grp > summary::-webkit-details-marker { display: none; }
        details.grp > summary > span:first-child::before { content: "▸ "; color: var(--pinkSolid); }
        details.grp[open] > summary > span:first-child::before { content: "▾ "; }
        details.grp[open] > summary { background: var(--soft); border-bottom: 2px dashed var(--border); }
        .cnt { color: var(--text3); font-size: 12px; font-weight: 700; }
        .cnt.has { color: var(--markFg); }
        .optRow {
          display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 52px;
          padding: 8px 14px; border-top: 1px solid var(--grid); opacity: 0.6;
        }
        .optRow.on { opacity: 1; }
        .optRow .check { flex: 1; min-width: 0; white-space: normal; }
        .optRow select { flex: 0 0 auto; max-width: 46%; }
        .pairRow select { flex: 1; min-width: 0; max-width: none; text-align: center; text-align-last: center; }
        .arrow { color: var(--text3); font-weight: 800; }
        input.num { flex: 0 0 auto; width: 54px; height: 36px; padding: 0 6px; border-radius: 12px; text-align: center; }
        .warn { color: #eaa23c; }
        .rowTools { display: flex; align-items: center; gap: 8px; padding: 10px 14px; border-top: 1px solid var(--grid); color: var(--text3); font-size: 12px; }
        .rowTools span { flex: 1; }
        .rowTools button { min-height: 30px; padding: 0 12px; border-radius: 999px; font-size: 12px; }
        textarea.big { height: 260px; max-height: 70vh; font-size: 13px; line-height: 1.6; }
        .del { color: var(--danger); text-decoration: line-through; opacity: 0.85; }
        .add { color: var(--ok); font-weight: 700; }
        .gap { color: var(--text3); }
        @media (max-width: 760px) {
          main { grid-template-columns: 1fr; }
          .panel { border-right: 0; border-bottom: 2px solid var(--border); overflow: visible; }
          .results { overflow: visible; }
        }
      </style>

      <div class="app">
        <header>
          <h1>🔍 찾기 / 바꾸기</h1>
          <div class="headerActions">
            <button class="themeToggle" id="themeBtn" title="다크 모드로 변경">🌙</button>
            <button class="close" id="closeBtn" title="닫기">✕</button>
          </div>
        </header>
        <main>
          <section class="panel">
            <div class="tabs">
              <button type="button" data-tab="chat" class="on">💬 채팅</button>
              <button type="button" data-tab="lore">📖 로어북</button>
              <button type="button" data-tab="tidy">🧹 정리</button>
            </div>
            <div data-show="chat lore">
              <div class="field">
                <div class="labelRow"><label for="findText">찾을 단어</label><button type="button" class="clearBtn" data-clear="findText" title="찾을 단어 지우기" aria-label="찾을 단어 지우기"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/></svg></button></div>
                <textarea id="findText" rows="1" autocomplete="off" spellcheck="false"></textarea>
              </div>
              <div class="field">
                <div class="labelRow"><label for="replaceText">바꿀 단어</label><button type="button" class="clearBtn" data-clear="replaceText" title="바꿀 단어 지우기" aria-label="바꿀 단어 지우기"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/></svg></button></div>
                <textarea id="replaceText" rows="1" autocomplete="off" spellcheck="false"></textarea>
                <p class="hint">여러 줄(문단)도 그대로 붙여넣을 수 있어요.</p>
              </div>
              <div class="actions">
                <button id="replaceCurrentBtn">하나 바꾸기</button>
                <button id="replaceAllBtn" class="primary">모두 바꾸기</button>
              </div>
            </div>
            <div data-show="tidy">
              <div class="field">
                <label for="tidyTarget">정리할 대상</label>
                <select id="tidyTarget">
                  <option value="chat">💬 채팅 메시지</option>
                  <option value="lore">📖 로어북 내용</option>
                  <option value="text">📝 직접 입력 (붙여넣기)</option>
                </select>
              </div>
              <div id="tidyOptions"></div>
              <p class="hint">옵션은 위에서부터 순서대로 실행돼요. ⚠ 표시는 다른 옵션으로 되돌릴 수 없는 변환이에요.</p>
              <div class="actions tidyActions">
                <button id="tidyResetBtn">옵션 초기화</button>
                <button id="tidyApplyBtn" class="primary" data-show="tidy-chat tidy-lore">정리 적용</button>
              </div>
            </div>
            <div class="undoRow" data-show="chat lore tidy-chat tidy-lore">
              <button id="undoBtn" class="danger">↩ 되돌리기</button>
            </div>
            <div class="field rangeField" data-show="chat tidy-chat">
              <label>채팅 범위</label>
              <div class="rangeInputs">
                <input id="rangeStart" type="text" inputmode="numeric" autocomplete="off" placeholder="시작" />
                <input id="rangeEnd" type="text" inputmode="numeric" autocomplete="off" placeholder="끝" />
              </div>
            </div>
            <div class="viewActions" data-show="chat">
              <button id="fullPreviewBtn">전체 보기</button>
              <button id="recentPreviewBtn">최근 20개 보기</button>
            </div>
            <div class="checks" data-show="chat lore tidy-chat">
              <label class="check" data-show="chat lore"><input id="caseSensitive" type="checkbox" /> 대소문자 구분</label>
              <label class="check" data-show="chat tidy-chat"><input id="includeUser" type="checkbox" checked /> 사용자</label>
              <label class="check" data-show="chat tidy-chat"><input id="includeAssistant" type="checkbox" checked /> 캐릭터</label>
            </div>
            <div class="checks" data-show="lore tidy-lore">
              <span class="checkTitle">어느 로어북</span>
              <label class="check"><input id="loreChar" type="checkbox" checked /> 캐릭터 로어북</label>
              <label class="check"><input id="loreChat" type="checkbox" checked /> 채팅 로어북</label>
            </div>
            <div class="checks" data-show="lore">
              <span class="checkTitle">어디에서 찾고 바꿀지</span>
              <label class="check"><input id="loreName" type="checkbox" checked /> 이름</label>
              <label class="check"><input id="loreKey" type="checkbox" checked /> 활성화 키</label>
              <label class="check"><input id="loreContent" type="checkbox" checked /> 내용</label>
            </div>
            <div id="status" class="status">불러오는 중입니다.</div>
          </section>
          <section class="results">
            <div class="resultHead">
              <h2 id="resultTitle">현재 채팅</h2>
              <span id="matchCount"></span>
            </div>
            <div id="matchList"></div>
          </section>
        </main>
      </div>
    `;

    const inLore = () => state.mode === "lore";
    document.getElementById("closeBtn").addEventListener("click", () => api.hideContainer());
    document.getElementById("themeBtn").addEventListener("click", toggleTheme);
    document.getElementById("replaceCurrentBtn").addEventListener(
      "click",
      guard(() => (inLore() ? loreReplaceCurrent() : replaceCurrent()))
    );
    document.getElementById("replaceAllBtn").addEventListener(
      "click",
      guard(() => (inLore() ? loreReplaceAll() : replaceAll()))
    );
    document.getElementById("undoBtn").addEventListener("click", guard(undoLast));
    document.getElementById("fullPreviewBtn").addEventListener("click", showFullPreview);
    document.getElementById("recentPreviewBtn").addEventListener("click", showRecentPreview);
    document.getElementById("findText").addEventListener("input", scheduleSearch);
    document.querySelectorAll("[data-clear]").forEach((button) => {
      button.addEventListener("click", () => {
        const field = document.getElementById(button.dataset.clear);
        if (!field) return;
        field.value = "";
        autoSize(field);
        field.focus();
        scheduleSearch();
      });
    });
    document.querySelectorAll("[data-tab]").forEach((tab) => {
      tab.addEventListener("click", () => setMode(tab.dataset.tab));
    });
    ["findText", "replaceText"].forEach((id) => {
      const element = document.getElementById(id);
      element.addEventListener("input", () => autoSize(element));
    });
    ["rangeStart", "rangeEnd"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => {
        state.showAllPreview = false;
        if (state.mode === "tidy" || document.getElementById("findText").value) scheduleSearch();
        else renderMatches();
      });
    });
    document.getElementById("tidyTarget").value = state.tidyTarget;
    document.getElementById("tidyTarget").addEventListener("change", (event) => {
      state.tidyTarget = event.target.value;
      updateVisibility();
      runSearch();
    });
    document.getElementById("tidyApplyBtn").addEventListener("click", guard(applyTidy));
    document.getElementById("tidyResetBtn").addEventListener("click", resetTidy);

    ["caseSensitive", "includeUser", "includeAssistant", "loreChar", "loreChat", "loreName", "loreKey", "loreContent"].forEach(
      (id) => {
        document.getElementById(id).addEventListener("change", scheduleSearch);
      }
    );
  }

  async function openUI() {
    try {
      const granted = await api.requestPluginPermission("db");
      if (!granted) {
        console.log("Database permission was denied.");
        return;
      }

      state.tidy = mergeTidy(await api.pluginStorage.getItem("tidyOptions"));
      const savedTheme = await api.pluginStorage.getItem("theme");
      state.theme = savedTheme === "dark" ? "dark" : "light";
      state.mode = "chat";
      state.matches = [];
      state.drafts = new Map();
      state.loreMatches = new Map();
      renderUI();
      applyTheme();
      document.body.dataset.mode = state.mode;
      updateVisibility();
      await api.showContainer("fullscreen");
      await refreshAll();
      await runSearch();
      renderStatus(`현재 채팅을 불러왔습니다. 메시지 ${state.messages.length}개 · 로어북 ${state.lore.length}개.`);
      document.getElementById("findText").focus();
    } catch (error) {
      renderStatus(error.message, "error");
    }
  }

  await api.registerButton(
    {
      name: "찾기/바꾸기",
      icon: "🔍️",
      iconType: "html",
      location: "chat",
    },
    openUI
  );

  console.log("Chat Find & Replace loaded.");
})();
