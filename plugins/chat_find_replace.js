//@name chat_find_replace
//@display-name 찾기/바꾸기·정리·대조
//@api 3.0
//@version 1.5.1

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
    theme: "pastel",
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
    patchInput: "",
    patchScope: "auto",
    patchPairs: [],
    patchOff: new Set(),
    patchOn: new Set(),
    patchWide: new Set(),
    patchAmbiguous: false,
    patchPlan: null,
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
    // 되돌리기용 백업은 바뀐 메시지만 담는다. (채팅 전체를 매번 저장소에 쓰면 느리고 세이브가 불어난다)
    const before = state.messages || [];
    const after = getByPath(nextChat, state.messagePath) || [];
    const backup = {
      savedAt: new Date().toISOString(),
      charIndex: state.charIndex,
      chatIndex: state.chatIndex,
      summary,
    };
    if (before.length === after.length) {
      backup.path = state.messagePath;
      backup.count = before.length;
      backup.msgs = [];
      before.forEach((message, index) => {
        if (JSON.stringify(message) !== JSON.stringify(after[index])) backup.msgs.push({ i: index, old: message, now: after[index] });
      });
    } else {
      backup.chat = state.chat;
    }
    await api.pluginStorage.setItem("lastBackup", backup);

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
    // 결과(성공·오류)와 "처리 중"은 스크롤 위치와 상관없이 보이도록 토스트로도 띄운다
    if (kind !== "info" || message === BUSY_TEXT) showToast(message, kind);
  }

  const BUSY_TEXT = "처리 중…";
  let toastTimer = null;
  function showToast(message, kind = "info") {
    let toast = document.getElementById("toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.addEventListener("click", hideToast);
      document.body.appendChild(toast);
    }
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = null;
    toast.className = `toast ${kind} show`;
    toast.textContent = message;
    // 처리 중 토스트는 끝날 때까지 남고, 결과는 잠시 뒤 사라진다 (오류는 조금 더 오래)
    if (message !== BUSY_TEXT) toastTimer = setTimeout(hideToast, kind === "error" ? 5000 : 3000);
  }
  function hideToast() {
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = null;
    const toast = document.getElementById("toast");
    if (toast) toast.classList.remove("show");
  }

  // 테마 6종. 찾기/바꾸기 쪽은 body[data-theme], 대조 탭은 같은 이름의 테마를 따로 그린다.
  const THEME_LIST = [
    ["light", "라이트"], ["dark", "다크"], ["pastel", "솜사탕"], ["pasteldark", "솜사탕 다크"], ["mint", "민트 소다"], ["midnight", "미드나잇 네이비"],
  ];
  const themeName = (id) => (THEME_LIST.find(([key]) => key === id) || THEME_LIST[2])[1];

  function applyTheme() {
    document.body.dataset.theme = state.theme;
    const themeBtn = document.getElementById("themeBtn");
    if (themeBtn) themeBtn.title = `테마: ${themeName(state.theme)} (누르면 다음 테마)`;
    if (cross) cross.setTheme(state.theme);
  }

  async function toggleTheme() {
    const at = THEME_LIST.findIndex(([key]) => key === state.theme);
    state.theme = THEME_LIST[(at + 1) % THEME_LIST.length][0];
    applyTheme();
    if (state.mode !== "cross") renderStatus(`테마: ${themeName(state.theme)}`);
    await api.pluginStorage.setItem("theme2", state.theme);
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
    if (state.mode === "patch") {
      runPatch();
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
    if (!backup || (!isLore && !backup.chat && !backup.msgs)) {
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
      if (backup.msgs) {
        const chat = await api.getChatFromIndex(state.charIndex, state.chatIndex);
        const messages = getByPath(chat, backup.path);
        const same = Array.isArray(messages) && messages.length === backup.count &&
          backup.msgs.every((item) => JSON.stringify(messages[item.i]) === JSON.stringify(item.now));
        if (!same) {
          renderStatus("바꾼 뒤에 채팅이 달라져서 되돌릴 수 없습니다.", "error");
          return;
        }
        backup.msgs.forEach((item) => { messages[item.i] = item.old; });
        await api.setChatToIndex(state.charIndex, state.chatIndex, chat);
      } else {
        await api.setChatToIndex(state.charIndex, state.chatIndex, backup.chat);
      }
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
            <div class="labelRow"><span class="meta" style="margin:0">입력</span><button type="button" class="clearBtn" id="tidyClearBtn" title="입력 내용 지우기" aria-label="입력 내용 지우기"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/></svg></button></div>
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
        document.getElementById("tidyClearBtn").addEventListener("click", () => {
          state.tidyInput = "";
          input.value = "";
          input.focus();
          runSearch();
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
      await runSearch();
      renderStatus(`로어북 ${changed}개 항목을 정리했습니다.`, "success");
    }
  }

  function resetTidy() {
    state.tidy = clone(tidyDefaults);
    tidyChanged();
    renderStatus("정리 옵션을 기본값으로 되돌렸습니다.");
  }

  // ───────────── 붙여넣기 (수정 목록 한꺼번에 적용) ─────────────
  // "한글 원문 / 한글 수정 / 영어 원문 / 영어 수정" 이나 "🇰🇷 원문 / 🇰🇷 수정문" 처럼 적힌 글을 붙여넣으면
  // 원문→수정 짝을 읽어서 채팅에서 찾아 바꾼다. 코드블록(```)이 있으면 그 안의 글만 쓴다.
  const PATCH_LANG = "(?:(🇰🇷|🇺🇸|🇬🇧)\\s*)?(한글|한국어|국문|영어|영문|korean|english|ko|kr|en)?";
  const PATCH_NAME = "\\s*(?:상태창\\s*)?(원문|수정)(?:문|본|안)?";
  const PATCH_PURE = new RegExp(`^${PATCH_LANG}${PATCH_NAME}\\s*[:：]?$`, "iu");
  const PATCH_INLINE = new RegExp(`^${PATCH_LANG}${PATCH_NAME}[\\s*_\`]*[:：][\\s*_\`]*(\\S.*)$`, "iu");
  const PATCH_HEAD = /^(?:(\d{1,3})[.)]|([①-⑳㉑-㉟❶-❿]))\s*(\S.*)$/u;
  const PATCH_SEP = /^\s*(?:[-*_=─━—]\s*){3,}$/;
  const PATCH_KEEP = /^[\s*_>()[\]-]*(?:🇰🇷|🇺🇸|🇬🇧)?\s*(?:한글|한국어|영어|영문)?\s*(?:원문\s*(?:그대로\s*)?유지|수정\s*(?:불필요|없음|사항\s*없음)|변경\s*(?:없음|불필요)|해당\s*없음|원문과\s*동일|동일|없음)[\s.!)*_]*$/u;
  const PATCH_COPY_JUNK = /^(?:text|plaintext|txt|markdown|md|코드\s*복사|복사|copy(?:\s*code)?)$/i;

  const patchBare = (line) => line.trim().replace(/^(?:[>#•·-]\s*)+/u, "").replace(/^[*_`\s]+/, "");
  const patchLang = (flag, word) => {
    if (flag) return flag === "🇰🇷" ? "ko" : "en";
    if (!word) return "";
    return /^(?:한|국|ko|kr)/i.test(word) ? "ko" : "en";
  };

  function patchLabel(line) {
    const bare = patchBare(line);
    const pure = bare.length <= 40 ? PATCH_PURE.exec(bare.replace(/[*_`\s]+$/, "")) : null;
    if (pure) return { lang: patchLang(pure[1], pure[2]), kind: pure[3], inline: "" };
    const inline = PATCH_INLINE.exec(bare);
    if (inline) return { lang: patchLang(inline[1], inline[2]), kind: inline[3], inline: inline[4].trim() };
    return null;
  }

  function patchHead(line) {
    const head = PATCH_HEAD.exec(patchBare(line).replace(/[*_`\s]+$/, ""));
    if (!head) return "";
    return head[1] ? `${head[1]}. ${head[3]}` : `${head[2]} ${head[3]}`;
  }

  const patchStop = (line) => !!patchHead(line) || PATCH_SEP.test(line) || /^\s*#{1,6}\s+\S/.test(line) || PATCH_KEEP.test(line);

  // 수정문 뒤에 붙은 설명·감상처럼 보이는 문단인지 (코드블록 없이 붙여넣은 글에서만 쓴다)
  function patchNoteLike(block, lang) {
    const bare = block.trim();
    if (lang === "en") return /[가-힣]/.test(bare);
    if (/^[“"「『‘'[(*]/.test(bare)) return false;
    if (/ㅋㅋ|ㅎㅎ|ㅠㅠ|ㅜㅜ/.test(bare) || /\p{Extended_Pictographic}/u.test(bare)) return true;
    if (/^(?:영어|영문|한글|한국어|원문|수정|번역|전체|동일|위와|참고|※|→|두 군데|세 군데|이하|나머지)/.test(bare)) return true;
    if (!bare.includes("\n") && bare.length <= 24 && /(?:수정|교정)$/.test(bare)) return true;
    return /치환|수정하면|수정했|수정 ?범위|고쳤|원문 유지|그대로 (?:둬|두면|둠)|정상[!.]?$|\d+\s*장|번역투|오역/.test(bare);
  }

  // ── 상태창: [Time: … | Loc: … | …] ──
  const STATUS_RE = /\[\s*Time\s*:[^\]]*\]/g;

  function parseStatus(text) {
    const bare = String(text).trim();
    if (!/^\[\s*Time\s*:[\s\S]*\]$/.test(bare) || bare.slice(1, -1).includes("]")) return null;
    const keys = [];
    const map = {};
    bare.slice(1, -1).split("|").forEach((piece) => {
      const field = /^\s*([A-Za-z가-힣][A-Za-z가-힣 ]{0,19}?)\s*:\s*([\s\S]*)$/.exec(piece);
      if (field) {
        keys.push(field[1].toLowerCase());
        map[field[1].toLowerCase()] = field[2].trim();
      } else if (keys.length) {
        map[keys[keys.length - 1]] += ` | ${piece.trim()}`;
      }
    });
    return keys.length >= 3 ? { keys, map } : null;
  }

  const statusStart = (text) => /^\[\s*Time\s*:/.test(String(text).trim());

  // 24/12/26 과 26/12/24 처럼 날짜 자리만 바뀐 것은 같은 값으로 본다
  function statusValue(key, value) {
    const flat = value.replace(/\s+/g, " ").trim();
    if (key !== "time") return flat;
    const date = /(\d{2,4})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{1,2})/.exec(flat);
    if (!date) return flat;
    const day = [date[1], date[2], date[3]].map((part) => Number(part) % 100).sort((a, b) => a - b).join("-");
    const clock = /(\d{1,2}:\d{2})/.exec(flat.slice(date.index + date[0].length));
    return `${day} ${clock ? clock[1] : ""}`;
  }

  function statusSimilarity(a, b) {
    let same = 0;
    a.keys.forEach((key) => {
      if (key in b.map && statusValue(key, a.map[key]) === statusValue(key, b.map[key])) same += 1;
    });
    return same;
  }

  const sameKeys = (a, b) => a.keys.length === b.keys.length && a.keys.every((key) => key in b.map);

  // 메시지 안의 상태창들. <GigaTrans> 안쪽은 영어, 바깥은 한글로 본다.
  function statusesIn(text) {
    const english = [];
    const tag = /<GigaTrans>[\s\S]*?(?:<\/GigaTrans>|$)/g;
    let hit;
    while ((hit = tag.exec(text)) !== null) english.push([hit.index, hit.index + hit[0].length]);
    const found = [];
    STATUS_RE.lastIndex = 0;
    while ((hit = STATUS_RE.exec(text)) !== null) {
      const parsed = parseStatus(hit[0]);
      if (!parsed) continue;
      const start = hit.index;
      let lang;
      if (english.length) lang = english.some(([from, to]) => start >= from && start < to) ? "en" : "ko";
      else lang = /[가-힣]/.test(hit[0]) ? "ko" : "en";
      found.push({ start, end: start + hit[0].length, text: hit[0], parsed, lang });
    }
    return found;
  }

  function parsePatch(raw, wide = state.patchWide) {
    const lines = normalizeNewlines(raw).split("\n").map((line) => line.replace(/[ \t]+$/, ""));

    // 1) 줄을 라벨 / 코드블록 / 그냥 줄로 나눈다
    const items = [];
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const fence = /^\s*(`{3,}|~{3,})\s*[\w+#.-]*\s*$/.exec(line);
      if (fence) {
        const close = new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`);
        const body = [];
        let closed = false;
        index += 1;
        for (; index < lines.length; index += 1) {
          if (close.test(lines[index])) {
            closed = true;
            break;
          }
          body.push(lines[index]);
        }
        items.push({ type: "code", text: body.join("\n"), closed });
        continue;
      }
      const label = patchLabel(line);
      if (label) items.push({ type: "label", ...label });
      else items.push({ type: "line", text: line });
    }

    // 2) 라벨마다 딸린 내용을 모은다
    const groups = [];
    let intro = [];
    items.forEach((item) => {
      if (item.type === "label") groups.push({ label: item, lines: [], code: null });
      else if (!groups.length) {
        if (item.type === "line") intro.push(item.text);
      } else {
        const group = groups[groups.length - 1];
        if (item.type === "code") {
          if (!group.code) group.code = item;
        } else group.lines.push(item.text);
      }
    });

    const plainBodies = groups.filter((group) => !group.code && !group.label.inline).map((group) => group.lines.join("\n").trim());
    const blankSeparated = plainBodies.some((body) => body.includes("\n\n"))
      || lines.filter((line) => line === "").length > lines.length / 4;
    const blocks = (text) => (blankSeparated ? text.split(/\n\s*\n/) : text.split("\n")).filter((block) => block.trim());
    const joiner = blankSeparated ? "\n\n" : "\n";
    const clean = (groupLines) => {
      const copy = groupLines.slice();
      while (copy.length && !copy[0].trim()) copy.shift();
      // 마크다운이 벗겨진 채 복사되면 코드블록의 언어 이름("text")이나 "코드 복사"가 한 줄로 남는다
      if (copy.length > 1 && PATCH_COPY_JUNK.test(copy[0].trim())) copy.shift();
      return copy;
    };

    const pairs = [];
    // 언어마다 수정문을 기다리는 원문은 하나만 둔다. (수정이 빠진 원문이 다음 수정문과 잘못 짝지어지지 않게)
    const pending = { ko: [], en: [], "": [] };
    let title = "";
    const readTitle = (noteLines) => {
      noteLines.forEach((line) => {
        const head = patchHead(line);
        if (!head && !PATCH_SEP.test(line) && !/^\s*#{1,6}\s+\S/.test(line)) return;
        if (head) title = head;
        // 새 항목이 시작되면 수정문을 못 만난 원문은 버린다 (원문만 있고 수정이 없으면 건드리지 않는다)
        pending.ko = [];
        pending.en = [];
        pending[""] = [];
      });
    };
    readTitle(intro);

    groups.forEach((group) => {
      const { label } = group;
      const coded = !!group.code;
      const plain = clean(group.lines);

      if (label.kind === "원문") {
        let find = null;
        if (label.inline) find = label.inline;
        else if (coded) find = group.code.closed ? group.code.text.trim() : null;
        else find = plain.join("\n").trim();
        pending[label.lang] = [{ find: find || null, title, lang: label.lang }];
        if (coded || label.inline) readTitle(group.lines);
        return;
      }

      // 수정: 같은 언어의 가장 오래 기다린 원문과 짝짓는다
      let queue = pending[label.lang];
      if (!queue.length) queue = label.lang ? pending[""] : (pending.ko.length ? pending.ko : pending.en);
      let origin = queue.length ? queue.shift() : null;

      let replace = null;
      let rest = [];
      let note = group.lines;
      if (label.inline) replace = label.inline;
      else if (coded) replace = group.code.closed ? group.code.text.trim() : null;
      else {
        const kept = [];
        for (const line of plain) {
          if (patchStop(line)) break;
          kept.push(line);
        }
        const paragraphs = blocks(kept.join("\n").trim());
        const lang = label.lang || (origin && origin.lang) || "";
        let take = 0;
        while (take < paragraphs.length && !patchNoteLike(paragraphs[take], lang)) take += 1;
        rest = paragraphs.slice(take);
        const wideKey = origin && origin.find ? origin.find : "";
        if (wide && wideKey && wide.has(wideKey)) take = paragraphs.length;
        replace = paragraphs.slice(0, take).map((block) => block.trim()).join(joiner);
        note = plain.slice(kept.length).concat(rest);
      }
      const pairTitle = origin ? origin.title : title;
      readTitle(note);

      if (!replace || PATCH_KEEP.test(replace)) return;
      const lang = label.lang || (origin && origin.lang) || "";
      const isStatus = statusStart(replace);
      // 상태창 수정본인데 기다리던 원문이 상태창이 아니면, 그 원문은 수정이 빠진 것으로 보고 버린다
      if (isStatus && origin && !(origin.find && statusStart(origin.find))) origin = null;
      if (!origin) {
        // 원문 없이 수정본만 온 것은 상태창일 때만 받는다
        if (!isStatus) return;
        pairs.push({ title: pairTitle, lang: lang || (/[가-힣]/.test(replace) ? "ko" : "en"), find: "", replace, status: true, broken: !parseStatus(replace), rest: [] });
        return;
      }
      if (!origin.find || origin.find === replace) return;
      if (isStatus && statusStart(origin.find)) {
        pairs.push({ title: pairTitle, lang: lang || (/[가-힣]/.test(replace) ? "ko" : "en"), find: origin.find, replace, status: true, broken: !parseStatus(replace), rest: [] });
        return;
      }
      pairs.push({ title: pairTitle, lang, find: origin.find, replace, rest: coded || label.inline ? [] : rest });
    });
    return pairs;
  }

  const PATCH_DQ = "\"“”„‟＂";
  const PATCH_SQ = "'‘’‚‛′`";
  // 따옴표 모양, 줄바꿈·공백 개수, 말줄임표, *강조* 표시가 조금 달라도 같은 글로 본다
  function patchPattern(find) {
    let source = "";
    const text = find.trim().replace(/\.{3}/g, "…");
    for (const part of text.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        source += "\\s+";
        continue;
      }
      for (const char of part) {
        if (PATCH_DQ.includes(char)) source += `[${PATCH_DQ}]`;
        else if (PATCH_SQ.includes(char)) source += `[${PATCH_SQ}]`;
        else if (char === "…") source += "(?:…|\\.{3})";
        else if (char === "*") source += "\\*?";
        else source += char.replace(/[.*+?^${}()|[\]\\\/-]/g, "\\$&");
      }
    }
    return new RegExp(source, "gu");
  }

  function patchRanges(text, find) {
    const needle = find.trim();
    if (!needle) return { ranges: [], loose: false };
    const ranges = [];
    let at = text.indexOf(needle);
    while (at >= 0) {
      ranges.push({ start: at, end: at + needle.length });
      at = text.indexOf(needle, at + needle.length);
    }
    if (ranges.length) return { ranges, loose: false };
    let found = [];
    try {
      found = findRanges(patchPattern(needle), text).filter((range) => range.end > range.start);
    } catch (error) {
      found = [];
    }
    return { ranges: found, loose: found.length > 0 };
  }

  // 번역 태그나 인레이가 걸린 자리는, 바꾼 뒤에도 똑같이 남을 때만 건드린다
  const patchTags = (text) => (text.match(/<\/?GigaTrans>|<GT-[A-Z]+\s*\/?>|<\/?Thoughts>|\{\{(?:inlay|inlayed|inlayeddata)::[^}]*\}\}/g) || []).join("\u0001");

  function patchTargets() {
    const all = state.messages.map((message, index) => ({ index, ref: getMessageTextRef(message), role: getRole(message) }))
      .filter((item) => item.ref);
    if (state.patchScope === "range") {
      const range = readRange();
      if (range.error) throw new Error(range.error);
      if (range.empty) return [];
      return all.filter((item) => item.index >= range.startIndex && item.index < range.endIndex);
    }
    if (state.patchScope === "last") {
      const chars = all.filter((item) => item.role !== "user");
      return chars.slice(-1);
    }
    // auto: 원문(또는 이미 바뀐 수정문)이 가장 많이 들어 있는 메시지 하나. 같으면 최신 쪽.
    const texts = state.patchPairs.filter((pair) => !pair.status);
    const statuses = state.patchPairs.filter((pair) => pair.status && !pair.broken).map((pair) => ({ pair, parsed: parseStatus(pair.replace) }));
    let best = null;
    let bestScore = 0;
    const statusScores = [];
    all.forEach((item) => {
      let score = 0;
      texts.forEach((pair) => {
        if (patchRanges(item.ref.value, pair.find).ranges.length) score += 1;
        else if (item.ref.value.includes(pair.replace)) score += 1;
      });
      if (score > 0 && score >= bestScore) {
        best = item;
        bestScore = score;
      }
      if (statuses.length) {
        const here = statusesIn(item.ref.value);
        let similar = 0;
        statuses.forEach(({ pair, parsed }) => {
          const scores = here.filter((status) => status.lang === pair.lang).map((status) => statusSimilarity(parsed, status.parsed));
          if (scores.length) similar += Math.max(...scores);
        });
        statusScores.push({ item, similar });
      }
    });
    if (best) return [best];
    // 상태창 수정본만 붙여넣은 경우: 기존 상태창과 가장 많이 겹치는 메시지. 비기면 고르지 않는다.
    const top = Math.max(0, ...statusScores.map((entry) => entry.similar));
    const winners = statusScores.filter((entry) => entry.similar === top);
    state.patchAmbiguous = statuses.length > 0 && (top < 2 || winners.length !== 1);
    return top >= 2 && winners.length === 1 ? [winners[0].item] : [];
  }

  const patchKey = (pair) => (pair.status ? `status:${pair.lang}\u0000${pair.replace}` : `${pair.find}\u0000${pair.replace}`);
  const patchOn = (pair, info) => (info.optIn ? state.patchOn.has(patchKey(pair)) : !state.patchOff.has(patchKey(pair)));

  function planPatch() {
    const pairs = state.patchPairs;
    const info = pairs.map(() => ({ count: 0, overlap: 0, loose: false, done: 0, blocked: 0, optIn: false, warn: "", before: "" }));
    state.patchAmbiguous = false;
    const targets = pairs.length ? patchTargets() : [];

    // 상태창은 메시지를 통틀어 자리를 하나만 정한다
    const statusSpot = new Map();
    pairs.forEach((pair, pairIndex) => {
      if (!pair.status) return;
      const entry = info[pairIndex];
      if (pair.broken) {
        entry.warn = "상태창이 불완전해요";
        return;
      }
      const parsed = parseStatus(pair.replace);
      const spots = [];
      targets.forEach((target) => {
        statusesIn(target.ref.value).forEach((status) => {
          if (status.lang === pair.lang) spots.push({ target, status, similar: statusSimilarity(parsed, status.parsed) });
        });
      });
      if (!spots.length) {
        entry.warn = targets.length ? `${pair.lang === "en" ? "영어" : "한글"} 상태창이 없어요` : "";
        return;
      }
      let spot = spots[0];
      if (spots.length > 1) {
        const top = Math.max(...spots.map((candidate) => candidate.similar));
        const winners = spots.filter((candidate) => candidate.similar === top);
        if (winners.length !== 1 || top < 2) {
          entry.warn = "바꿀 상태창이 여러 개라 모호해요";
          return;
        }
        spot = winners[0];
        entry.optIn = true;
        entry.warn = `#${spot.target.index + 1} 메시지 · 확인 필요`;
      }
      entry.before = spot.status.text;
      if (spot.status.text.trim() === pair.replace.trim()) {
        entry.done = 1;
        entry.warn = "";
        return;
      }
      if (!sameKeys(parsed, spot.status.parsed)) {
        entry.optIn = true;
        entry.warn = "항목 구성이 기존과 달라요 · 확인 필요";
      }
      statusSpot.set(pairIndex, spot);
    });

    const changes = [];
    targets.forEach((target) => {
      const text = target.ref.value;
      const taken = [];
      const take = (pairIndex, range, replace) => {
        // 앞선 수정이 이미 잡은 자리와 겹치면 건너뛴다
        if (taken.some((other) => range.start < other.end && other.start < range.end)) {
          info[pairIndex].overlap += 1;
          return;
        }
        info[pairIndex].count += 1;
        if (patchOn(pairs[pairIndex], info[pairIndex])) taken.push({ ...range, replace });
        else taken.push({ ...range, skip: true });
      };
      pairs.forEach((pair, pairIndex) => {
        if (pair.status) {
          const spot = statusSpot.get(pairIndex);
          if (spot && spot.target === target) take(pairIndex, { start: spot.status.start, end: spot.status.end }, pair.replace.trim());
          return;
        }
        const found = patchRanges(text, pair.find);
        if (!found.ranges.length) {
          if (text.includes(pair.replace)) info[pairIndex].done += 1;
          return;
        }
        found.ranges.forEach((range) => {
          if (patchTags(text.slice(range.start, range.end)) !== patchTags(pair.replace)) {
            info[pairIndex].blocked += 1;
            return;
          }
          if (found.loose) info[pairIndex].loose = true;
          take(pairIndex, range, pair.replace);
        });
      });
      const edits = taken.filter((range) => !range.skip).sort((a, b) => a.start - b.start);
      if (!edits.length) return;
      let after = "";
      let cursor = 0;
      edits.forEach((edit) => {
        after += text.slice(cursor, edit.start) + edit.replace;
        cursor = edit.end;
      });
      after += text.slice(cursor);
      if (after !== text) changes.push({ messageIndex: target.index, after, edits: edits.length });
    });
    return { info, targets: targets.map((target) => target.index), changes };
  }

  function runPatch() {
    try {
      state.patchPairs = parsePatch(state.patchInput);
      state.patchPlan = planPatch();
    } catch (error) {
      state.patchPlan = { info: state.patchPairs.map(() => ({ count: 0, overlap: 0, loose: false, done: 0, blocked: 0, optIn: false, warn: "", before: "" })), targets: [], changes: [] };
      renderPatch();
      renderStatus(`오류: ${error.message}`, "error");
      return;
    }
    renderPatch();
    const plan = state.patchPlan;
    const total = plan.changes.reduce((sum, change) => sum + change.edits, 0);
    if (!state.patchInput.trim()) renderStatus("'한글 원문 / 한글 수정' 또는 '🇰🇷 원문 / 🇰🇷 수정문' 식으로 적힌 수정 목록을 붙여넣으세요.");
    else if (!state.patchPairs.length) renderStatus("원문→수정 짝을 읽지 못했습니다. '원문' 줄 다음에 '수정' 줄이 오는 형식인지 확인하세요.", "error");
    else if (!plan.targets.length) {
      renderStatus(state.patchAmbiguous
        ? "어느 메시지의 상태창인지 분명하지 않아 자동으로 고르지 않았습니다. '찾을 곳'을 직접 정해 주세요."
        : "채팅에서 원문을 하나도 찾지 못했습니다. 찾을 곳을 바꿔 보세요.", "error");
    } else {
      const where = plan.targets.length === 1 ? `#${plan.targets[0] + 1} 메시지` : `메시지 ${plan.targets.length}개`;
      const waiting = plan.info.filter((entry, index) => entry.optIn && entry.count && !patchOn(state.patchPairs[index], entry)).length;
      renderStatus(`${where}에서 ${total}곳이 바뀝니다.${waiting ? ` 확인이 필요한 ${waiting}개는 체크해야 적용돼요.` : ""} 아래 목록을 확인하고 '체크한 것 적용'을 누르세요.`);
    }
  }

  function renderPatch() {
    const list = document.getElementById("matchList");
    const count = document.getElementById("matchCount");
    document.getElementById("resultTitle").textContent = "붙여넣은 수정 목록";
    const pairs = state.patchPairs;
    const plan = state.patchPlan;
    if (!pairs.length) {
      count.textContent = "";
      list.innerHTML = '<div class="empty">읽은 수정이 없습니다.</div>';
      return;
    }
    let missing = 0;
    let done = 0;
    const cards = pairs.map((pair, index) => {
      const info = plan.info[index];
      const on = patchOn(pair, info);
      let badge;
      let cls = "";
      if (info.count) {
        const extra = info.warn || (info.loose ? "비슷하게 찾음" : "");
        badge = `<span class="badge ${info.optIn ? "miss" : "hit"}">${pair.status ? "상태창 교체" : `${info.count}곳`}${extra ? ` · ${escapeHtml(extra)}` : ""}</span>`;
      } else if (info.done) {
        done += 1;
        cls = " done";
        badge = '<span class="badge ok">이미 바뀜 ✓</span>';
      } else if (info.overlap) {
        cls = " miss";
        badge = '<span class="badge miss">앞 수정과 겹침</span>';
      } else if (info.blocked) {
        cls = " miss";
        badge = '<span class="badge miss">태그가 걸려 건너뜀</span>';
      } else {
        missing += 1;
        cls = " miss";
        badge = `<span class="badge miss">${escapeHtml(info.warn || "못 찾음")}</span>`;
      }
      const lang = pair.lang === "en" ? "영어" : pair.lang === "ko" ? "한글" : "";
      const label = pair.status ? `${lang} 상태창`.trim() : [lang, pair.title].filter(Boolean).join(" · ") || `수정 ${index + 1}`;
      const before = pair.status ? info.before || pair.find : pair.find;
      const body = `${before ? `<span class="del">${escapeHtml(before)}</span>\n` : ""}<span class="add">${escapeHtml(pair.replace)}</span>`;
      const wide = pair.rest && pair.rest.length
        ? `<button class="fullTextToggle" type="button" data-wide="${index}">＋ 뒤 문단 ${pair.rest.length}개도 수정문에 넣기</button>`
        : !pair.status && state.patchWide.has(pair.find)
          ? `<button class="fullTextToggle" type="button" data-wide="${index}">－ 뒤 문단 다시 빼기</button>`
          : "";
      return `<div class="match patch${cls}${on ? "" : " off"}">
        <label class="check patchHead"><input type="checkbox" data-patch="${index}"${on && info.count ? " checked" : ""}${info.count ? "" : " disabled"} /><span>${escapeHtml(label)}</span>${badge}</label>
        ${renderSnippet(body, before + pair.replace)}${wide}
      </div>`;
    });
    const total = plan.changes.reduce((sum, change) => sum + change.edits, 0);
    count.textContent = `${pairs.length}세트 · ${total}곳 바뀜${done ? ` · ${done}개 이미 바뀜` : ""}${missing ? ` · ${missing}개 못 찾음` : ""}`;
    list.innerHTML = cards.join("");
    list.querySelectorAll("[data-patch]").forEach((box) => {
      box.addEventListener("change", () => {
        const index = Number(box.dataset.patch);
        const key = patchKey(pairs[index]);
        if (plan.info[index].optIn) {
          if (box.checked) state.patchOn.add(key);
          else state.patchOn.delete(key);
        } else if (box.checked) state.patchOff.delete(key);
        else state.patchOff.add(key);
        runPatch();
      });
    });
    list.querySelectorAll("[data-wide]").forEach((button) => {
      button.addEventListener("click", () => {
        const find = pairs[Number(button.dataset.wide)].find;
        if (state.patchWide.has(find)) state.patchWide.delete(find);
        else state.patchWide.add(find);
        runPatch();
      });
    });
    bindFoldToggles(list);
  }

  async function applyPatch() {
    state.patchPairs = parsePatch(state.patchInput);
    const plan = planPatch();
    state.patchPlan = plan;
    if (!plan.changes.length) {
      renderPatch();
      renderStatus("바꿀 곳이 없습니다.", "error");
      return;
    }
    const nextChat = clone(state.chat);
    const nextMessages = getByPath(nextChat, state.messagePath);
    let total = 0;
    plan.changes.forEach((change) => {
      const message = nextMessages[change.messageIndex];
      const textRef = getMessageTextRef(message);
      if (!textRef) return;
      if (textRef.key === null) nextMessages[change.messageIndex] = change.after;
      else message[textRef.key] = change.after;
      total += change.edits;
    });
    await saveChat(nextChat, `patch: ${total}`);
    runPatch();
    const left = state.patchPlan.info.filter((info) => !info.count && !info.done).length;
    renderStatus(`메시지 ${plan.changes.length}개에서 ${total}곳을 바꿨습니다.${left ? ` 못 바꾼 수정 ${left}개는 그대로예요.` : ""}`, "success");
  }

  function updateVisibility() {
    const tokens = [state.mode];
    if (state.mode === "tidy") tokens.push(`tidy-${state.tidyTarget}`);
    if (state.mode === "patch") tokens.push(`patch-${state.patchScope}`);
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
    return setLoreState(char && char.globalLore, chat && chat.localLore);
  }

  function setLoreState(charLore, chatLore) {
    const list = [];
    const push = (source, lore) => {
      (Array.isArray(lore) ? lore : []).forEach((entry, index) => {
        if (!entry || typeof entry !== "object" || entry.mode === "folder") return;
        list.push({ uid: `${source}:${index}`, source, index, entry });
      });
    };
    push("char", charLore);
    push("chat", chatLore);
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
      chat.localLore = chatLore;
      await api.setChatToIndex(state.charIndex, state.chatIndex, chat);
      const found = findMessageArray(chat);
      if (found) {
        state.chat = chat;
        state.messagePath = found.path;
        state.messages = found.messages;
      }
    }
    // 방금 쓴 내용을 그대로 화면 상태로 쓴다. (캐릭터 전체를 다시 읽어 오지 않는다)
    setLoreState(charChanged ? charLore : char && char.globalLore, chatChanged ? chatLore : chat && chat.localLore);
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
          } else if (action === "save") withBusy(() => saveLoreEdit(uid));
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

    runLoreSearch();
    renderStatus(`로어북 ${changedEntries}개 항목에서 ${replacements}개를 바꿨습니다.`, "success");
  }

  function setMode(mode) {
    if (state.mode === "lore" && mode !== "lore" && loreBusy()) return;
    const from = state.mode;
    state.mode = mode;
    document.body.dataset.mode = mode;
    document.querySelectorAll("[data-tab]").forEach((tab) => {
      tab.classList.toggle("on", tab.dataset.tab === mode);
    });
    document.getElementById("frMain").hidden = mode === "cross";
    document.getElementById("crossHost").hidden = mode !== "cross";
    if (mode === "cross") {
      // 대조 탭은 들어올 때마다 채팅을 새로 읽는다
      cross.open();
      return;
    }
    updateVisibility();
    if (mode === "tidy") renderTidyOptions();
    if (from === "cross") {
      // 대조 탭에서 메시지를 고쳤을 수 있으니 다시 불러온다
      cross.stop();
      refreshAll().then(runSearch, (error) => renderStatus(`오류: ${error.message}`, "error"));
      return;
    }
    runSearch();
  }


  // ───────────── 입출력 대조 검수 (GigaTrans 호환) ─────────────
  // 번역된 출력을 유저가 실제로 쓴 입력과 대조해 어긋난 대사·문자·속말을 찾아 고친다.
  // host: 화면을 그려 넣을 shadow root. 스타일이 찾기/바꾸기 쪽과 섞이지 않게 따로 둔다.
  function createCross(Risuai, host, startTheme) {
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

  let settings = { ...DEFAULTS, theme: startTheme };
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
      return;
    }
    selectMessage(msgs, st.charMsgs[st.charMsgs.length - 1]);
    render();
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
    return ':host{' + Object.entries(t.vars).map(([k, v]) => k + ':' + v + ';').join('') + '}';
  }

  const CSS = `
  :host { display: block; color-scheme: var(--scheme); font-family: var(--font); background: var(--bg); color: var(--text); }
  * { box-sizing: border-box; }
  .app { display: grid; grid-template-rows: auto 1fr; grid-template-columns: minmax(0, 1fr); }
  .app.noNav { grid-template-rows: auto 1fr; }
  nav { display: flex; align-items: center; gap: 8px; padding: 8px 18px; border-bottom: 1px solid var(--border); background: var(--panel); }
  nav select { flex: 1; min-width: 0; font-weight: 650; }
  .navTitle { flex: 1; min-width: 0; font-size: 14px; font-weight: 700; }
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
        h('button', { class: 'primary', onclick: () => { st.showSettings = false; render(); } },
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

    const label = (idx) => {
      const info = st.msgInfo[idx] || {};
      return '#' + (idx + 1) + (info.title ? '  ' + info.title : '') + (info.diff ? '  · 다른 곳 ' + info.diff : '');
    };
    const gear = h('button', { class: 'navBtn', title: st.showSettings ? '설정 닫기' : '대조 검수 설정', onclick: () => { st.showSettings = !st.showSettings; render(); } }, '⚙️');
    const nav = st.showSettings || st.msgIdx < 0 ? h('nav', null, h('span', { class: 'navTitle' }, st.showSettings ? '대조 검수 설정' : '입출력 대조 검수'), gear) : h('nav', null,
      h('button', { class: 'navBtn', title: '이전 캐릭터 메시지', disabled: pos <= 0 || busy, onclick: () => moveMessage(-1) }, '‹'),
      h('select', { title: '검수할 메시지 고르기', disabled: busy, onchange: (e) => gotoMessage(Number(e.target.value)) },
        st.charMsgs.map(idx => h('option', { value: String(idx), selected: idx === st.msgIdx }, label(idx)))),
      h('button', { class: 'navBtn', title: '다음 캐릭터 메시지', disabled: pos >= st.charMsgs.length - 1 || busy, onclick: () => moveMessage(1) }, '›'), gear);

    const keep = ['.panel', '.results'].map(q => { const el = host.querySelector(q); return el ? el.scrollTop : 0; });
    host.replaceChildren(
      h('style', null, themeCss() + CSS),
      h('div', { class: 'app' }, nav,
        h('main', null, st.showSettings ? viewSettingsPanel() : viewPanel(plan), viewResults(plan))));
    ['.panel', '.results'].forEach((q, i) => { const el = host.querySelector(q); if (el) el.scrollTop = keep[i]; });
  }


    async function initCross() {
      try {
        const saved = await Risuai.pluginStorage.getItem(STORE_KEY);
        if (saved) settings = { ...DEFAULTS, ...(typeof saved === 'string' ? JSON.parse(saved) : saved) };
      } catch (e) {
        console.log('[대조검수] 설정 불러오기 실패: ' + e.message);
      }
    }
    return {
      init: initCross,
      open: openPanel,
      stop: () => { st.runId++; },
      setTheme: (id) => { settings.theme = id; if (host.firstChild) render(); },
    };

  }

  // 저장이 끝날 때까지 "처리 중"을 보여 주고, 그 사이 또 누른 것은 무시한다. 오래 걸렸으면 걸린 시간을 붙인다.
  let busy = false;
  async function withBusy(fn) {
    if (busy) return;
    busy = true;
    const started = Date.now();
    document.body.classList.add("busy");
    renderStatus(BUSY_TEXT);
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 30)));
    try {
      await fn();
    } catch (error) {
      renderStatus(`오류: ${error.message}`, "error");
    } finally {
      busy = false;
      document.body.classList.remove("busy");
      const status = document.getElementById("status");
      const seconds = (Date.now() - started) / 1000;
      const toast = document.getElementById("toast");
      if (status && status.textContent === BUSY_TEXT) {
        status.textContent = "";
        hideToast();
      } else if (status && seconds >= 1.5) {
        const took = ` (${seconds.toFixed(1)}초 걸림)`;
        status.textContent += took;
        if (toast && toast.classList.contains("show")) toast.textContent += took;
      }
    }
  }
  const guard = (fn) => () => withBusy(fn);

  let cross = null;

  function renderUI() {
    document.body.innerHTML = `
      <style>
        :root {
          font-family: "Suit", "Pretendard", "Noto Sans KR", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }
        body {
          color-scheme: light;
          --glow: 255, 179, 217;
          --glow2: 212, 197, 249;
          --onPink: #ffffff;
          --onLav: #ffffff;
          --headText: #ffffff;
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
          --grid: rgba(var(--glow), 0.15);
          --mark: rgba(255, 153, 204, 0.5);
          --markFg: #c0408a;
          --danger: #e56b96;
          --ok: #5fae84;
          --sunken: 0 2px 8px rgba(var(--glow), 0.15), inset 0 2px 15px rgba(255, 255, 255, 0.7);
          --sunkenFocus: 0 4px 16px rgba(var(--glow2), 0.3), inset 0 2px 25px rgba(255, 255, 255, 0.8);
          --raisedPink: 0 4px 12px rgba(var(--glow), 0.35), inset 0 -2px 10px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.55);
          --raisedLav: 0 4px 12px rgba(var(--glow2), 0.35), inset 0 -2px 10px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.55);
          --pressed: 0 1px 4px rgba(var(--glow), 0.3), inset 0 2px 8px rgba(160, 110, 170, 0.18);
          --card: 0 4px 14px rgba(var(--glow), 0.18), inset 0 2px 15px rgba(255, 255, 255, 0.7);
          --btnText: 0 1px 3px rgba(150, 90, 150, 0.35);
        }
        body[data-theme="pasteldark"] {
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
        body[data-theme="mint"] {
          --glow: 143, 220, 197;
          --glow2: 150, 205, 235;
          --bgc: #fafffc;
          --bg: linear-gradient(180deg, #fafffc 0%, #eef9fb 100%);
          --head: linear-gradient(135deg, #b5ecd9 0%, #bfe9ee 50%, #fdf0b8 100%);
          --surface: linear-gradient(135deg, #f2fcf8 0%, #fafffc 100%);
          --surfaceFocus: linear-gradient(135deg, #f2fcf8 0%, #eaf6fc 100%);
          --soft: linear-gradient(135deg, #f2fcf8 0%, #eaf6fc 100%);
          --pink: linear-gradient(135deg, #7fdcc0 0%, #4fc1a0 100%);
          --lav: linear-gradient(135deg, #9fd6ee 0%, #6bb8dc 100%);
          --text: #46695f;
          --text2: #6f9488;
          --text3: #9ab8ae;
          --border: #c9efe2;
          --border2: #bfe1f0;
          --pinkSolid: #5fcfae;
          --grid: rgba(150, 220, 200, 0.18);
          --mark: rgba(110, 210, 180, 0.5);
          --markFg: #1f8a6c;
          --danger: #d9667a;
          --ok: #3e9a78;
          --btnText: 0 1px 3px rgba(60, 140, 120, 0.4);
        }
        body[data-theme="light"], body[data-theme="dark"], body[data-theme="midnight"] {
          --gloss: rgba(255, 255, 255, 0.12);
          --sunken: inset 0 1px 2px rgba(0, 0, 0, 0.06);
          --raisedPink: 0 2px 6px rgba(0, 0, 0, 0.18);
          --raisedLav: 0 2px 6px rgba(0, 0, 0, 0.14);
          --pressed: inset 0 2px 6px rgba(0, 0, 0, 0.25);
          --card: 0 1px 3px rgba(0, 0, 0, 0.08);
          --btnText: none;
          --glow: 0, 0, 0;
          --glow2: 0, 0, 0;
        }
        body[data-theme="light"] {
          --bgc: #f7f7f4;
          --bg: linear-gradient(180deg, #f7f7f4 0%, #f7f7f4 100%);
          --head: linear-gradient(135deg, #315f72 0%, #3f7488 100%);
          --surface: #ffffff;
          --surfaceFocus: #ffffff;
          --soft: #f1f1ec;
          --pink: linear-gradient(135deg, #3f7488 0%, #315f72 100%);
          --lav: linear-gradient(135deg, #7d8f97 0%, #62757e 100%);
          --text: #242424;
          --text2: #62625b;
          --text3: #8a8a82;
          --border: #d7d7d0;
          --border2: #b9b9b0;
          --pinkSolid: #315f72;
          --grid: rgba(0, 0, 0, 0.04);
          --mark: rgba(49, 95, 114, 0.28);
          --markFg: #1f4654;
          --danger: #a8463a;
          --ok: #356a2f;
          --sunkenFocus: 0 0 0 2px rgba(49, 95, 114, 0.18);
        }
        body[data-theme="dark"] {
          color-scheme: dark;
          --bgc: #1c1d1d;
          --bg: linear-gradient(180deg, #1c1d1d 0%, #1c1d1d 100%);
          --head: linear-gradient(135deg, #2c4f5c 0%, #3f7488 100%);
          --surface: #252626;
          --surfaceFocus: #2b2c2c;
          --soft: #2a2b2b;
          --pink: linear-gradient(135deg, #4a8499 0%, #3f7488 100%);
          --lav: linear-gradient(135deg, #5a6468 0%, #474f52 100%);
          --text: #f1f1ed;
          --text2: #b7b7ae;
          --text3: #8b8b84;
          --border: #464743;
          --border2: #5a5b56;
          --pinkSolid: #5a9bb3;
          --grid: rgba(255, 255, 255, 0.04);
          --mark: rgba(90, 155, 179, 0.4);
          --markFg: #d9f1fa;
          --danger: #ffb4a8;
          --ok: #bde6ad;
          --sunkenFocus: 0 0 0 2px rgba(63, 116, 136, 0.35);
        }
        body[data-theme="midnight"] {
          color-scheme: dark;
          --onPink: #1a1408;
          --onLav: #e9ecf4;
          --headText: #e6cf9a;
          --bgc: #0e1422;
          --bg: linear-gradient(180deg, #0e1422 0%, #111a2c 100%);
          --head: linear-gradient(135deg, #0b1020 0%, #1c2a4a 100%);
          --surface: #182238;
          --surfaceFocus: #1c2942;
          --soft: #131b2d;
          --pink: linear-gradient(135deg, #d9bb7a 0%, #b8944c 100%);
          --lav: linear-gradient(135deg, #2f4270 0%, #24345a 100%);
          --text: #e9ecf4;
          --text2: #9eabc6;
          --text3: #7482a0;
          --border: #2a3754;
          --border2: #3a4a6c;
          --pinkSolid: #c8a45c;
          --grid: rgba(200, 164, 92, 0.05);
          --mark: rgba(200, 164, 92, 0.45);
          --markFg: #f3e2b8;
          --danger: #f2b3b8;
          --ok: #b5e3cf;
          --sunkenFocus: 0 0 0 2px rgba(200, 164, 92, 0.3);
        }
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 8px; height: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb {
          background: linear-gradient(135deg, var(--border) 0%, var(--border2) 100%); border-radius: 6px;
          box-shadow: inset 1px 1px var(--gloss);
        }
        body { margin: 0; min-height: 100vh; background: var(--bgc) var(--bg); color: var(--text); }
        .app { min-height: 100vh; display: grid; grid-template-rows: auto auto 1fr; grid-template-columns: minmax(0, 1fr); }
        .tabBar { padding: 12px 16px 0; }
        .tabBar .tabs { margin-bottom: 12px; }
        #crossHost { display: block; min-width: 0; border-top: 2px solid var(--border); }
        header {
          display: flex; align-items: center; justify-content: space-between; gap: 16px;
          padding: 14px 18px; background: var(--head); border-bottom: 2px solid var(--gloss);
          box-shadow: 0 4px 16px rgba(var(--glow), 0.3), inset 0 -3px 12px rgba(255, 255, 255, 0.35);
        }
        h1 { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: 0; color: var(--headText); text-shadow: 0 2px 4px rgba(107, 91, 127, 0.3); }
        .headerActions { display: flex; align-items: center; gap: 8px; }
        button {
          min-height: 42px; padding: 0 12px; border: 2px solid var(--gloss); border-radius: 16px; background: var(--lav);
          color: var(--onLav); font-family: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
          box-shadow: var(--raisedLav); text-shadow: var(--btnText);
          transition: transform 0.2s ease, box-shadow 0.2s ease, filter 0.2s ease;
        }
        button:hover { transform: translateY(-2px); filter: saturate(1.12); }
        button:active { transform: translateY(1px); box-shadow: var(--pressed); filter: none; }
        button.primary { background: var(--pink); color: var(--onPink); box-shadow: var(--raisedPink); }
        button.danger, .foldToggle, .fullTextToggle {
          border-color: var(--border); background: var(--soft); color: var(--text2); text-shadow: none;
          box-shadow: 0 2px 8px rgba(var(--glow), 0.15), inset 0 2px 12px var(--gloss);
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
          font-size: 14px; box-shadow: none; text-shadow: none; min-width: 0; padding: 0 4px; white-space: nowrap;
        }
        @media (max-width: 480px) { .tabs button { font-size: 12.5px; } }
        .tabs button:hover { transform: none; }
        .tabs button.on { background: var(--pink); color: var(--onPink); text-shadow: var(--btnText); box-shadow: inset 0 -2px 8px rgba(255, 255, 255, 0.5), inset 0 2px 3px rgba(255, 255, 255, 0.5); }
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
          box-shadow: 0 2px 6px rgba(var(--glow), 0.15), inset 0 2px 8px var(--gloss); transition: all 0.2s ease;
        }
        input[type="checkbox"]:checked {
          border-color: var(--pinkSolid);
          background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-7' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 12px no-repeat, var(--pink);
          box-shadow: 0 2px 8px rgba(var(--glow), 0.3), inset 0 -1px 6px rgba(255, 255, 255, 0.5);
        }
        .hint { margin: 6px 0 0 4px; color: var(--text3); font-size: 12px; font-style: italic; }
        .field { margin-bottom: 14px; }
        .labelRow { display: flex; align-items: center; justify-content: space-between; margin: 0 4px 6px 4px; }
        .labelRow label { margin: 0; }
        button.clearBtn {
          display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; min-width: 0; min-height: 0; padding: 0;
          border: 1.5px solid var(--border); border-radius: 10px; background: var(--surface); color: var(--text3);
          box-shadow: 0 2px 6px rgba(var(--glow), 0.15), inset 0 2px 6px var(--gloss); text-shadow: none; cursor: pointer;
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
        .toast {
          position: fixed; left: 50%; bottom: calc(18px + env(safe-area-inset-bottom, 0px)); z-index: 50;
          width: max-content; max-width: min(92vw, 520px); padding: 11px 18px; border: 1.5px solid var(--border); border-radius: 999px;
          background: var(--surface); color: var(--text); font-size: 14px; font-weight: 700; line-height: 1.4; text-align: center;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18), 0 2px 8px rgba(var(--glow), 0.3);
          opacity: 0; transform: translate(-50%, 12px); pointer-events: none; transition: opacity 0.18s ease, transform 0.18s ease;
        }
        .toast.show { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
        .toast.success { border-color: var(--ok); color: var(--ok); }
        .toast.error { border-color: var(--danger); color: var(--danger); border-radius: 18px; }
        @media (prefers-reduced-motion: reduce) { .toast { transition: none; } }
        body.busy button:not(#closeBtn) { pointer-events: none; opacity: 0.6; }
        .status.success { border-color: var(--ok); color: var(--ok); }
        .resultHead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 2px 4px 12px; }
        .resultHead h2 { margin: 0; font-size: 16px; font-weight: 800; text-shadow: 0 2px 4px rgba(var(--glow), 0.2); }
        .resultHead h2::before { content: "✧ "; color: var(--pinkSolid); }
        #matchCount { color: var(--text3); font-size: 12px; font-style: italic; text-align: right; }
        #matchList { display: grid; gap: 12px; }
        .match {
          width: 100%; min-height: 64px; padding: 14px 16px; text-align: left;
          background: var(--surface); border: 2px solid var(--border); border-radius: 18px;
          box-shadow: var(--card); cursor: text; user-select: text;
        }
        .match.active { border-color: var(--pinkSolid); box-shadow: 0 0 0 3px rgba(var(--glow), 0.35), var(--card); }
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
          background: var(--lav); color: var(--onLav); font-size: 11px; font-weight: 700; text-shadow: var(--btnText);
          box-shadow: 0 2px 6px rgba(var(--glow2), 0.3), inset 0 -1px 5px rgba(255, 255, 255, 0.5);
        }
        .badge.chat, .badge.hit { background: var(--pink); color: var(--onPink); box-shadow: 0 2px 6px rgba(var(--glow), 0.3), inset 0 -1px 5px rgba(255, 255, 255, 0.5); }
        .loreName { color: var(--text); font-size: 13px; }
        .loreKeys { display: block; margin-bottom: 6px; color: var(--text2); font-size: 12px; font-weight: 600; overflow-wrap: anywhere; }
        .editor label { margin-top: 10px; font-size: 12px; color: var(--text2); }
        .editor textarea { height: 280px; max-height: 70vh; line-height: 1.6; }
        .editorActions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 14px; }
        [hidden] { display: none !important; }
        .tabs { grid-template-columns: repeat(5, minmax(0, 1fr)); }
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
        .patchHead { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-weight: 700; }
        .patchHead > span:first-of-type { flex: 1; min-width: 0; overflow-wrap: anywhere; }
        .badge.miss { background: transparent; color: var(--danger); border: 1.5px solid var(--danger); }
        .badge.ok { background: transparent; color: var(--ok); border: 1.5px solid var(--ok); }
        .match.patch.miss .snippet, .match.patch.off .snippet, .match.patch.done .snippet { opacity: 0.6; }
        #patchScope { width: 100%; min-width: 0; max-width: 100%; height: 44px; border-radius: 18px; padding: 0 12px; font-size: 14px; }
        #patchInput { height: 220px; }
        #frMain > section { min-width: 0; }
        .match.patch { box-sizing: border-box; max-width: 100%; min-width: 0; }
        .match.patch .snippet { overflow-wrap: anywhere; }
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
          <h1>🔍 찾기 · 정리 · 대조</h1>
          <div class="headerActions">
            <button class="themeToggle" id="themeBtn" title="테마 바꾸기">🎨</button>
            <button class="close" id="closeBtn" title="닫기">✕</button>
          </div>
        </header>
        <div class="tabBar">
          <div class="tabs">
            <button type="button" data-tab="chat" class="on">💬 채팅</button>
            <button type="button" data-tab="lore">📖 로어북</button>
            <button type="button" data-tab="tidy">🧹 정리</button>
            <button type="button" data-tab="patch" title="수정 목록을 붙여넣어 한꺼번에 바꾸기">📋 일괄</button>
            <button type="button" data-tab="cross">🔎 대조</button>
          </div>
        </div>
        <main id="frMain">
          <section class="panel">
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
            <div data-show="patch">
              <div class="field">
                <div class="labelRow"><label for="patchInput">수정 목록 붙여넣기 (일괄 바꾸기)</label><button type="button" class="clearBtn" id="patchClearBtn" title="붙여넣은 내용 지우기" aria-label="붙여넣은 내용 지우기"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12"/><path d="M10 11v5.5"/><path d="M14 11v5.5"/></svg></button></div>
                <textarea id="patchInput" class="big" spellcheck="false" placeholder="한글 원문&#10;(고칠 문장)&#10;&#10;한글 수정&#10;(고친 문장)&#10;&#10;영어 원문&#10;…&#10;&#10;영어 수정&#10;…"></textarea>
                <p class="hint">'원문' 다음에 '수정'이 오는 짝을 읽어요(🇰🇷/🇺🇸 라벨, 코드블록도 돼요). 설명 글이 섞여 있어도 괜찮아요.</p>
              </div>
              <div class="field">
                <label for="patchScope">찾을 곳</label>
                <select id="patchScope">
                  <option value="auto">✨ 자동 (원문이 가장 많은 메시지)</option>
                  <option value="last">마지막 캐릭터 메시지</option>
                  <option value="range">채팅 범위 지정 (비우면 전체)</option>
                </select>
              </div>
              <div class="actions">
                <button id="patchApplyBtn" class="primary">체크한 것 적용</button>
              </div>
            </div>
            <div class="undoRow" data-show="chat lore tidy-chat tidy-lore patch">
              <button id="undoBtn" class="danger">↩ 되돌리기</button>
            </div>
            <div class="field rangeField" data-show="chat tidy-chat patch-range">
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
        <div id="crossHost" hidden></div>
      </div>
    `;

    cross = createCross(api, document.getElementById("crossHost").attachShadow({ mode: "open" }), state.theme);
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
        if (state.mode === "tidy" || state.mode === "patch" || document.getElementById("findText").value) scheduleSearch();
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
    const patchInput = document.getElementById("patchInput");
    patchInput.value = state.patchInput;
    patchInput.addEventListener("input", () => {
      state.patchInput = patchInput.value;
      scheduleSearch();
    });
    document.getElementById("patchClearBtn").addEventListener("click", () => {
      state.patchInput = "";
      state.patchOff = new Set();
      state.patchOn = new Set();
      state.patchWide = new Set();
      patchInput.value = "";
      patchInput.focus();
      runSearch();
    });
    document.getElementById("patchScope").value = state.patchScope;
    document.getElementById("patchScope").addEventListener("change", (event) => {
      state.patchScope = event.target.value;
      updateVisibility();
      runSearch();
    });
    document.getElementById("patchApplyBtn").addEventListener("click", guard(applyPatch));
    document.getElementById("tidyResetBtn").addEventListener("click", resetTidy);

    ["caseSensitive", "includeUser", "includeAssistant", "loreChar", "loreChat", "loreName", "loreKey", "loreContent"].forEach(
      (id) => {
        document.getElementById(id).addEventListener("change", scheduleSearch);
      }
    );
  }

  async function openUI(startMode) {
    try {
      const granted = await api.requestPluginPermission("db");
      if (!granted) {
        console.log("Database permission was denied.");
        return;
      }

      state.tidy = mergeTidy(await api.pluginStorage.getItem("tidyOptions"));
      // 예전 버전의 "light"/"dark"는 솜사탕/솜사탕 다크였다
      const savedTheme = await api.pluginStorage.getItem("theme2");
      if (THEME_LIST.some(([key]) => key === savedTheme)) state.theme = savedTheme;
      else state.theme = (await api.pluginStorage.getItem("theme")) === "dark" ? "pasteldark" : "pastel";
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
      await cross.init();
      cross.setTheme(state.theme);
      if (startMode === "cross") setMode("cross");
      else document.getElementById("findText").focus();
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
    () => openUI()
  );

  await api.registerButton(
    {
      name: "입출력 대조",
      icon: "🔎",
      iconType: "html",
      location: "chat",
    },
    () => openUI("cross")
  );

  console.log("Chat Find & Replace loaded.");
})();
