//@name lorebook_toggle
//@display-name Lorebook Toggle
//@api 3.0
//@version 2.8.2
//@arg keep_blue int {{name::진입 버튼 파란색 그대로 두기}} {{checkbox::리수 기본 파란 버튼 유지}} 끄면(기본) 채팅 화면의 📕 버튼을 패널 테마(다크/라이트/솜사탕)에 맞춰 바꿉니다. 이를 위해 시작할 때 메인 화면 접근 권한을 한 번 묻습니다.
//@link https://github.com/kwaroran/RisuAI RisuAI

/*
 * Lorebook Toggle
 *
 * 로어북 항목을 삭제하거나 키를 지우지 않고 켜고 끄는 플러그인.
 *
 * 동작 원리:
 *   RisuAI 로어북 엔진은 항목 내용 맨 위의 `@@dont_activate` 데코레이터를 읽으면
 *   키 매칭/상시활성 여부와 상관없이 그 항목을 비활성 처리한다.
 *   이 플러그인은 항목 내용의 데코레이터 블록 끝에
 *     `@@dont_activate lbtoggle`        (고정: 다시 켤 때까지 꺼짐)
 *     `@@dont_activate lbtoggle once`   (이번 턴만: 다음 요청 하나가 빠진 채 나간 뒤 자동 복구)
 *     `@@lbtoggle sub_off`              (보조모델 제외: 메인 채팅엔 포함, 보조모델 요청에서만 제거)
 *   메인 축(ON / 고정 OFF / 이번 턴만 OFF)과 보조 축(포함 / 제외)은 서로 독립이라 함께 걸릴 수 있다.
 *   한 줄을 끼워넣거나 빼는 것만으로 토글한다.
 *   키, 보조키, 삽입 순서, 상시활성, 폴더 등 원래 설정은 전혀 건드리지 않는다.
 *   상태가 항목 내용 자체에 들어있으므로 별도 저장소 없이 세이브 파일과 함께 동기화된다.
 *
 * 대상:
 *   - 캐릭터 로어북 (globalLore)
 *   - 현재 채팅의 로컬 로어북 (localLore)
 *   - 로어북이 있는 모듈 (modules[].lorebook)
 */

(async () => {
    // 요청 훅은 가장 먼저 등록한다. 같은 훅을 쓰는 다른 플러그인(로어 모니터 등)보다 앞서 돌아야
    // 그쪽이 "걷어낸 뒤" 메시지를 보게 된다. 실제 처리 함수는 아래에서 나중에 연결한다.
    let beforeRequestImpl = null;
    let afterRequestImpl = null;
    const afterRequestEntry = async (content, type) =>
        afterRequestImpl ? afterRequestImpl(content, type) : content;
    const beforeRequestEntry = async (messages, type) =>
        beforeRequestImpl ? beforeRequestImpl(messages, type) : messages;
    await Risuai.addRisuReplacer('beforeRequest', beforeRequestEntry);
    await Risuai.addRisuReplacer('afterRequest', afterRequestEntry);

    const MARK_BASE = '@@dont_activate lbtoggle';
    const MARK_HOLD = MARK_BASE;
    const MARK_ONCE = MARK_BASE + ' once';
    // 보조OFF 항목에 once를 건 경우: 복구하면 ON이 아니라 보조OFF로 돌아간다
    const MARK_ONCE_SUB = MARK_BASE + ' once sub';
    // 메인 채팅엔 그대로 들어가고, 보조모델 요청에서만 걷어내는 항목 표시.
    // 엔진이 모르는 데코레이터라 프롬프트에서는 그냥 제거된다.
    const MARK_SUB = '@@lbtoggle sub_off';
    const BUTTON_ID = 'lbtoggle-open';
    const CACHE_BUST_PREFIX = 'lbtoggle-cache-';

    // ---------------------------------------------------------------
    // 마커 처리
    // ---------------------------------------------------------------

    /** 내용 맨 위의 연속된 데코레이터 줄 수 */
    function decoratorBlockLength(lines) {
        let n = 0;
        while (n < lines.length && lines[n].trimStart().startsWith('@@')) {
            n++;
        }
        return n;
    }

    function isMarkLine(line) {
        const t = line.trim();
        return t === MARK_HOLD || t === MARK_ONCE || t === MARK_ONCE_SUB || t === MARK_SUB;
    }

    function markLines(entry) {
        const lines = String(entry?.content ?? '').trimStart().split('\n');
        const n = decoratorBlockLength(lines);
        return lines.slice(0, n).map((l) => l.trim());
    }

    /** 메인 축: 'on' | 'hold' | 'once' (로어북 엔진에 작용) */
    function getEntryState(entry) {
        for (const t of markLines(entry)) {
            if (t === MARK_ONCE || t === MARK_ONCE_SUB) return 'once';
            if (t === MARK_HOLD) return 'hold';
        }
        return 'on';
    }

    /** 보조 축: 보조모델 요청에서 제외되는 항목인지 (메인 축과 독립) */
    function isSubOff(entry) {
        return markLines(entry).some((t) => t === MARK_SUB || t === MARK_ONCE_SUB);
    }

    /**
     * 두 축의 상태로 마커 줄을 다시 쓴 content 반환. 변화 없으면 null
     *   main: 'on' | 'hold' | 'once'   sub: boolean
     */
    function withEntryMarkers(content, main, sub) {
        // 엔진이 내용을 trim한 뒤 파싱하므로, 앞쪽 빈 줄은 걷어내고 데코레이터 블록을 찾는다
        const lines = String(content ?? '').split('\n');
        while (lines.length > 0 && lines[0].trim() === '') lines.shift();
        const n = decoratorBlockLength(lines);
        const head = lines.slice(0, n).filter((l) => !isMarkLine(l));
        const tail = lines.slice(n);
        if (main === 'hold') head.push(MARK_HOLD);
        if (main === 'once') head.push(MARK_ONCE);
        if (sub) head.push(MARK_SUB);
        const next = head.concat(tail).join('\n');
        return next === content ? null : next;
    }

    function isToggleable(entry) {
        return entry && entry.mode !== 'folder';
    }

    // ---------------------------------------------------------------
    // 데이터 소스 (캐릭터 / 채팅 / 모듈)
    // ---------------------------------------------------------------

    async function loadSources() {
        const charIndex = await Risuai.getCurrentCharacterIndex();
        const chatIndex = await Risuai.getCurrentChatIndex();
        const char = await Risuai.getCharacter();
        const chat = await Risuai.getChatFromIndex(charIndex, chatIndex);
        if (char && typeof char === 'object') lastLoreSettings = char.loreSettings ?? {};
        const db = await Risuai.getDatabase(['modules', 'enabledModules']);

        const sources = [];

        sources.push({
            id: 'char',
            enabled: true,
            label: `캐릭터 로어북 · ${char?.name ?? ''}`,
            entries: Array.isArray(char?.globalLore) ? char.globalLore : [],
            write: async (entries) => {
                const fresh = await Risuai.getCharacter();
                fresh.globalLore = entries;
                await Risuai.setCharacter(fresh);
            },
        });

        if (chat) {
            sources.push({
                id: 'chat',
                enabled: true,
                label: `채팅 로어북 · ${chat.name ?? '현재 채팅'}`,
                entries: Array.isArray(chat.localLore) ? chat.localLore : [],
                write: async (entries) => {
                    const fresh = await Risuai.getChatFromIndex(charIndex, chatIndex);
                    if (!fresh) return;
                    fresh.localLore = entries;
                    await Risuai.setChatToIndex(charIndex, chatIndex, fresh);
                },
            });
        }

        if (db && Array.isArray(db.modules)) {
            const enabledIds = new Set(
                [].concat(db.enabledModules ?? [], char?.modules ?? [], chat?.modules ?? [])
            );
            db.modules.forEach((mod, modIndex) => {
                if (!mod || !Array.isArray(mod.lorebook) || mod.lorebook.length === 0) return;
                const enabled = enabledIds.has(mod.id);
                sources.push({
                    id: 'module:' + mod.id,
                    enabled,
                    label: `모듈 · ${mod.name}${enabled ? '' : ' (비활성 모듈)'}`,
                    entries: mod.lorebook,
                    write: async (entries) => {
                        const freshDb = await Risuai.getDatabase(['modules', 'enabledModules']);
                        if (!freshDb || !Array.isArray(freshDb.modules)) return;
                        const target =
                            freshDb.modules.find((m) => m && m.id === mod.id) ?? freshDb.modules[modIndex];
                        if (!target) return;
                        target.lorebook = entries;
                        // 리수는 "켜진 모듈 id 목록"을 키로 모듈 객체를 캐시한다(getModules). 여기서 db.modules를
                        // 새 객체로 바꿔도 캐시는 옛 객체를 보므로, 엔진은 바뀐 마커를 앱 재시작 전까지 못 본다.
                        // 존재하지 않는 더미 id 하나를 바꿔 끼워 키를 달리하면 다음 요청 때 새로 읽는다.
                        // (없는 id는 어떤 모듈에도 매칭되지 않아 동작엔 영향 없음. 늘 하나만 남는다.)
                        const enabled = (freshDb.enabledModules ?? []).filter(
                            (id) => !String(id).startsWith(CACHE_BUST_PREFIX)
                        );
                        enabled.push(CACHE_BUST_PREFIX + Date.now().toString(36));
                        await Risuai.setDatabaseLite({ modules: freshDb.modules, enabledModules: enabled });
                    },
                });
            });
        }

        return sources;
    }

    /**
     * 각 소스를 최신 상태로 다시 읽은 뒤 decide(entry, sourceId, index) 가 돌려주는
     * 상태('on'|'hold'|'once'|undefined)를 적용한다. undefined면 건드리지 않음.
     */
    async function applyStates(decide) {
        const sources = await loadSources();
        let changed = 0;
        for (const source of sources) {
            let dirty = false;
            const entries = source.entries.map((entry, index) => {
                if (!isToggleable(entry)) return entry;
                const want = decide(entry, source.id, index);
                if (!want) return entry;
                const main = want.main ?? getEntryState(entry);
                const sub = want.sub ?? isSubOff(entry);
                const next = withEntryMarkers(entry.content, main, sub);
                if (next === null) return entry;
                dirty = true;
                changed++;
                return { ...entry, content: next };
            });
            if (dirty) {
                await source.write(entries);
            }
        }
        return changed;
    }

    /** 데코레이터 블록을 뺀 본문 (엔진이 프롬프트로 쓰는 부분) */
    function entryBody(entry) {
        const lines = String(entry?.content ?? '').trimStart().split('\n');
        const n = decoratorBlockLength(lines);
        return lines.slice(n).join('\n').replace(/\r\n/g, '\n').trim();
    }

    // ---------------------------------------------------------------
    // 활성화 예측 (엔진 흉내). "꺼두지 않았다면 이 요청에 들어갔을 항목"을 추리는 용도.
    // 리수 lorebook.svelte.ts 의 searchMatch / 데코레이터 처리를 따라가되, 토큰 예산·확률·인사말 조건은 뺀다.
    // 재귀 스캔은 최대 3바퀴. 그래서 "추정"이다.
    // ---------------------------------------------------------------
    function parseLoreDecorators(entry) {
        const lines = String(entry?.content ?? '').trimStart().split('\n');
        const n = decoratorBlockLength(lines);
        const decos = [];
        for (let i = 0; i < n; i++) {
            const t = lines[i].trim();
            if (isMarkLine(t)) continue; // 우리 마커는 "안 걸었다면"을 보는 거니까 무시
            const m = t.match(/^@@@?([a-z_]+)\s*(.*)$/i);
            if (!m) continue;
            const args = m[2]
                .split(',')
                .map((a) => a.trim())
                .filter(Boolean);
            decos.push({ name: m[1], args });
        }
        return { decos, body: lines.slice(n).join('\n') };
    }

    function loreSearchMatch(texts, keys, opts) {
        const cleanKeys = keys.map((k) => k.trim()).filter(Boolean);
        if (cleanKeys.length === 0) return false;
        if (opts.regex) {
            for (const text of texts) {
                for (const rs of cleanKeys) {
                    if (!rs.startsWith('/')) return false;
                    const flag = rs.split('/').pop();
                    if (!flag) return false;
                    try {
                        if (new RegExp(rs.replace('/' + flag, '').slice(1), flag).test(text)) return true;
                    } catch (e) {
                        return false;
                    }
                }
            }
            return false;
        }
        const norm = (t) => t.toLocaleLowerCase().replace(/\{\{\/\/(.+?)\}\}/g, '').replace(/\{\{comment:(.+?)\}\}/g, '');
        let allMatched = true;
        for (const raw of texts) {
            const text = norm(raw);
            if (opts.fullWord) {
                const words = text.split(' ');
                for (const k of cleanKeys) {
                    if (words.includes(k.toLocaleLowerCase())) {
                        if (!opts.all) return true;
                    } else if (opts.all) allMatched = false;
                }
            } else {
                const squashed = text.replace(/ /g, '');
                for (const k of cleanKeys) {
                    if (squashed.includes(k.toLocaleLowerCase().replace(/ /g, ''))) {
                        if (!opts.all) return true;
                    } else if (opts.all) allMatched = false;
                }
            }
        }
        return !!(opts.all && allMatched);
    }

    /** entries 중 "활성화됐을" 항목의 인덱스 Set. messages: 채팅 메시지 배열(data 필드) */
    function predictActiveEntries(entries, messages, settings) {
        const scanDepthDefault = settings?.scanDepth ?? 5;
        const fullWordDefault = settings?.fullWordMatching ?? false;
        const recursive = settings?.recursiveScanning ?? true;
        const chatLength = (messages?.length ?? 0) + 1;
        const msgTexts = (messages ?? []).map((m) => String(m?.data ?? ''));
        const active = new Set();
        const recursiveTexts = [];
        for (let round = 0; round < 3; round++) {
            let added = false;
            entries.forEach((entry, i) => {
                if (active.has(i) || !isToggleable(entry)) return;
                if (!entry.alwaysActive && !entry.key) return;
                const { decos, body } = parseLoreDecorators(entry);
                let on = true;
                let force = 'none';
                let scanDepth = scanDepthDefault;
                let fullWord = fullWordDefault;
                let noRecursiveSearch = false;
                const queries = [];
                for (const d of decos) {
                    switch (d.name) {
                        case 'activate': force = 'activate'; break;
                        case 'dont_activate': force = 'deactivate'; break;
                        case 'activate_only_after': { const n = parseInt(d.args[0]); if (!Number.isNaN(n) && chatLength < n) on = false; break; }
                        case 'activate_only_every': { const n = parseInt(d.args[0]); if (!Number.isNaN(n) && chatLength % n !== 0) on = false; break; }
                        case 'scan_depth': { const n = parseInt(d.args[0]); if (!Number.isNaN(n)) scanDepth = n; break; }
                        case 'match_full_word': fullWord = true; break;
                        case 'match_partial_word': fullWord = false; break;
                        case 'additional_keys': queries.push({ keys: d.args, negative: false }); break;
                        case 'exclude_keys': queries.push({ keys: d.args, negative: true }); break;
                        case 'exclude_keys_all': queries.push({ keys: d.args, negative: true, all: true }); break;
                        case 'no_recursive_search': noRecursiveSearch = true; break;
                        default: break;
                    }
                }
                if (on && force === 'none' && !entry.alwaysActive) {
                    queries.push({ keys: String(entry.key ?? '').split(','), negative: false });
                    if (entry.selective && entry.secondkey) queries.push({ keys: String(entry.secondkey).split(','), negative: false });
                    const texts = msgTexts.slice(Math.max(0, msgTexts.length - scanDepth)).concat(noRecursiveSearch ? [] : recursiveTexts);
                    for (const q of queries) {
                        const hit = loreSearchMatch(texts, q.keys, { regex: !!entry.useRegex, fullWord, all: q.all });
                        if (q.negative ? hit : !hit) { on = false; break; }
                    }
                }
                if (force === 'activate') on = true;
                else if (force === 'deactivate') on = false;
                if (on) {
                    active.add(i);
                    added = true;
                    if (recursive) recursiveTexts.push(body);
                }
            });
            if (!added || !recursive) break;
        }
        return active;
    }

    function escapeRegex(s) {
        return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    /**
     * 보조모델 요청 메시지에서 항목 본문을 찾아내는 정규식.
     * CBS({{char}} 등)는 치환된 뒤라 정확히 알 수 없으므로, CBS 사이의 리터럴 조각들을
     * 순서대로 잇되 사이에 최대 400자까지 허용한다. 리터럴이 너무 짧으면 오탐 위험이 커서 포기.
     */
    function bodyMatcher(body) {
        const normalized = body.replace(/\s+/g, ' ').trim();
        const literals = normalized
            .split(/\{\{[^{}]*(?:\{\{[^{}]*\}\}[^{}]*)*\}\}/g)
            .map((l) => l.trim())
            .filter((l) => l.length > 0);
        const literalLength = literals.reduce((a, l) => a + l.length, 0);
        if (literalLength < 12) return null;
        // 너무 긴 항목은 정규식이 거대해져 엔진이 거부할 수 있으니 줄 단위 매칭으로 넘긴다
        if (literalLength > 1500 || literals.length > 60) return null;
        const parts = literals.map((l) => escapeRegex(l).replace(/ /g, '\\s+'));
        try {
            return new RegExp(parts.join('[\\s\\S]{0,400}?'), 'g');
        } catch (e) {
            return null;
        }
    }

    function normalizeLine(line) {
        return line.replace(/\s+/g, ' ').trim();
    }

    /** CBS가 없는 리터럴 줄들 (줄 단위 보조 매칭용) */
    function literalLines(body) {
        return body
            .split('\n')
            .map(normalizeLine)
            .filter((l) => l.length >= 10 && !l.includes('{{'));
    }

    /**
     * 보조모델 요청 메시지 배열에서 sub 항목들을 걷어낸다.
     * 1차: 항목 전체를 정규식으로 찾아 통째로 제거 (full)
     * 2차: 1차가 실패한 항목은 CBS 없는 줄들을 줄 단위로 제거 (partial) — {{#if}} 분기처럼
     *      치환 결과를 예측할 수 없는 항목도 최소한 리터럴 부분은 빠지게 한다.
     * 반환: { messages, removed, results: [{ entry, result: 'full'|'partial'|'none' }] }
     */
    function stripSubEntries(messages, entries) {
        const plans = entries.map((entry) => {
            const body = entryBody(entry);
            return { entry, re: bodyMatcher(body), lines: literalLines(body), result: 'none' };
        });
        let removed = 0;
        let out = messages.map((m) => m);

        // 1차: 정규식 통째 제거
        for (const plan of plans) {
            if (!plan.re) continue;
            out = out.map((msg) => {
                if (typeof msg?.content !== 'string' || msg.content.length === 0) return msg;
                plan.re.lastIndex = 0;
                let hit = false;
                const content = msg.content.replace(plan.re, () => {
                    hit = true;
                    return '';
                });
                if (!hit) return msg;
                plan.result = 'full';
                removed++;
                return { ...msg, content };
            });
        }

        // 2차: 줄 단위 제거 (태그로 감싸져 같은 줄에 붙어 있어도 잡히도록 부분 문자열로 지운다)
        for (const plan of plans) {
            if (plan.result === 'full' || plan.lines.length === 0) continue;
            const lineRes = plan.lines.map(
                (l) => new RegExp(escapeRegex(l).replace(/ /g, '\\s+'), 'g')
            );
            // 한 메시지 안에 이 항목의 리터럴 줄이 "충분히" 들어있을 때만 지운다.
            // 한두 줄이 우연히 겹치는 메시지(모듈 지시문 등)를 깎아 먹지 않기 위한 보호.
            const needed = plan.lines.length === 1 ? 1 : Math.max(2, Math.ceil(plan.lines.length * 0.3));
            const singleLineOk = plan.lines.length !== 1 || plan.lines[0].length >= 30;
            if (!singleLineOk) continue;
            out = out.map((msg) => {
                if (typeof msg?.content !== 'string' || msg.content.length === 0) return msg;
                let matchedLines = 0;
                for (const re of lineRes) {
                    re.lastIndex = 0;
                    if (re.test(msg.content)) matchedLines++;
                }
                if (matchedLines < needed) return msg;
                let content = msg.content;
                for (const re of lineRes) {
                    re.lastIndex = 0;
                    content = content.replace(re, '');
                }
                plan.result = 'partial';
                removed++;
                return { ...msg, content };
            });
        }

        // 비워진 메시지는 통째로 제거, 빈 줄 정리. 원래 몇 번째 메시지였는지(origIndex)도 같이 남긴다.
        const origIndexes = [];
        const kept = [];
        out.forEach((msg, i) => {
            const original = messages[i] === msg; // 손대지 않은 메시지
            if (typeof msg?.content !== 'string' || original) {
                kept.push(msg);
                origIndexes.push(i);
                return;
            }
            if (msg.content.trim().length > 0 || !!msg.multimodals) {
                kept.push({ ...msg, content: msg.content.replace(/\n{3,}/g, '\n\n').trim() });
                origIndexes.push(i);
            }
        });
        out = kept;

        // 'none'을 둘로 나눈다:
        //   absent       — 비교할 리터럴은 있었는데 요청 메시지 어디에도 없음 (엔진이 애초에 안 넣은 항목. 정상)
        //   unverifiable — 본문이 CBS뿐이라 비교할 리터럴 자체가 없음 (들어갔는지 알 수 없음)
        const results = plans.map((p) => ({
            entry: p.entry,
            result:
                p.result !== 'none' ? p.result : p.re || p.lines.length > 0 ? 'absent' : 'unverifiable',
        }));
        const removedEntries = results.filter((r) => r.result === 'full' || r.result === 'partial').length;
        return {
            messages: out,
            origIndexes,
            removed: removedEntries,
            hits: removed,
            results,
        };
    }

    // ---------------------------------------------------------------
    // 원샷(이번 턴만) 자동 복구 + 보조모델 제외
    // ---------------------------------------------------------------

    // 로어북은 전송 파이프라인 앞부분에서 한 번 계산되고, 그 뒤에 'process' 훅이
    // 메시지마다 호출된다. 그 시점에 once 마커를 걷어내면 이번 턴에는 빠지고
    // 다음 턴부터 정상 복구된다. 응답 뒤에는 타이머로 재확인한다(아래 scheduleRechecks 참고).
    let hasSub = false;
    let restoring = null;

    /** 가벼운 스캔: 로어북 배열만 스냅샷해서 once/sub 마커 유무를 본다 (전체 DB 스냅샷 아님) */
    async function scanMarkers() {
        const result = { once: false, sub: false };
        try {
            const entries = await Risuai.getCurrentLorebookEntries();
            for (const e of entries ?? []) {
                if (!isToggleable(e)) continue;
                if (getEntryState(e) === 'once') result.once = true;
                if (isSubOff(e)) result.sub = true;
            }
        } catch (e) {
            console.log(`마커 스캔 실패: ${e?.message ?? e}`);
        }
        hasSub = result.sub;
        return result;
    }

    async function scanFlags() {
        await scanMarkers();
    }

    /**
     * once 항목을 켠다. 매번 실제 마커를 다시 확인하므로(플래그에 의존하지 않음),
     * 다른 트리거가 옛 캐릭터 객체를 되써서 마커가 되살아난 경우에도 다음 기회에 다시 복구된다.
     */
    // "복구할 빚"이 생긴 시각. once가 걸린 채로 요청이 실제로 나갔을 때 기록된다.
    //   - 메인 채팅: 응답을 받은 시점('output' 훅)
    //   - 보조 호출(삽화 등): 그 요청이 once 마커를 본 시점
    // 사용자가 패널에서 뭔가 끈 시각이 이보다 뒤면, 그 토글은 아직 소비되지 않은 것이므로 복구하지 않는다.
    let restoreOwedAt = 0;
    let lastMainRequestAt = 0; // 메인 요청이 실제로 나간 시각
    let lastUserToggleAt = 0;
    let onceConsumedByAux = false;
    // 요청이 나갈 때 once 상태였던 항목들 (기록용). 복구는 복구 시점의 once 전부를 켠다.
    let consumedOnceKeys = null;

    function entryKeyOf(entry) {
        if (entry?.id) return 'id:' + entry.id;
        return 'ck:' + String(entry?.comment ?? '') + '|' + String(entry?.key ?? '') + '|' + entryBody(entry).slice(0, 80);
    }

    function rememberConsumedOnce(entries) {
        consumedOnceKeys = new Set();
        for (const e of entries ?? []) {
            if (isToggleable(e) && getEntryState(e) === 'once') consumedOnceKeys.add(entryKeyOf(e));
        }
    }

    function restoreIsDue() {
        return restoreOwedAt > 0;
    }

    async function restoreOnce(reason) {
        if (restoring) return restoring;
        restoring = (async () => {
            try {
                if (!restoreIsDue()) return false;
                const { once } = await scanMarkers();
                if (!once) {
                    onceConsumedByAux = false;
                    return false;
                }
                // 복구 시점에 once인 항목은 전부 켠다 (응답 기다리는 동안 끈 것도 포함). 사용자 선호.
                const n = await applyStates((entry) => (getEntryState(entry) === 'once' ? { main: 'on' } : undefined));
                if (n > 0) pushLog({ time: Date.now(), type: 'restore', reason, restored: n });
                // restoreOwedAt·consumedOnceKeys는 여기서 지우지 않는다: 트리거가 옛 캐릭터를 되써 마커가 되살아나면
                // 타이머 재확인이 같은 목록으로 다시 복구해야 한다. 다음 요청이 나가면 목록이 새로 잡힌다.
                if (n > 0) onceConsumedByAux = false;
                return n > 0;
            } catch (e) {
                console.log(`once 복구 실패: ${e?.message ?? e}`);
                return false;
            } finally {
                restoring = null;
            }
        })();
        return restoring;
    }

    // 턴이 끝난 뒤의 재확인.
    // 메인 파이프라인 안('process')에서 복구해도, 그 뒤에 도는 출력 트리거가 파이프라인 시작 때 복제해 둔
    // 옛 캐릭터 객체를 DB에 되쓰면 마커가 되살아난다(v2 로어북 효과 등). 그래서 응답이 끝난 뒤
    // 몇 초 간격으로 다시 확인해서 남아 있으면 복구한다. 보조모델 요청(삽화 등)이 방금 있었으면
    // 버튼 스크립트가 아직 도는 중일 수 있으니 그 동안은 건드리지 않고 미룬다.
    // 메인 채팅 파이프라인 안인지 표시. 'process' 훅은 메인 전송 직전에만 울리고(첫 메시지에도),
    // 'output' 훅은 응답을 받은 뒤 울린다. 그 사이의 type==='model' 요청만 진짜 메인 채팅이고,
    // 그 밖의 'model' 요청은 루아 LLM() 같은 스크립트 호출이므로 보조로 취급한다.
    // 실패/중단으로 'output'이 안 울리면 15분 뒤 자동 해제 (해제 쪽이 "걷어내지 않음"이라 안전).
    let mainChatArmed = false;
    let mainChatArmedAt = 0;
    const MAIN_ARM_TTL = 15 * 60 * 1000;

    // 타이머 복구는 "응답 뒤 트리거가 옛 캐릭터를 되써서 마커가 되살아난" 경우만을 위한 것이다.
    // 보조 호출(삽화 등)이 그 뒤에 한 번이라도 있었으면 타이머는 절대 복구하지 않는다:
    // 삽화 생성은 몇 분씩 걸릴 수 있고, 그 도중에 캐릭터 객체를 바꾸면 스크립트가 쓴 채팅 변수가 사라져
    // 이미지 생성이 깨진다. 그 경우 복구는 사용자가 다음 메시지를 보낼 때(입력 직전)만 한다.
    let lastAuxAt = 0;
    const RECHECK_DELAYS = [3000, 8000, 20000, 45000, 90000];
    let recheckTimers = [];
    let rechecksScheduledAt = 0;

    function cancelRechecks() {
        for (const t of recheckTimers) clearTimeout(t);
        recheckTimers = [];
    }

    function scheduleRechecks() {
        cancelRechecks();
        rechecksScheduledAt = Date.now();
        recheckTimers = RECHECK_DELAYS.map((d) =>
            setTimeout(async () => {
                if (mainChatArmed) return;
                if (lastAuxAt >= rechecksScheduledAt) return; // 그 사이 보조 호출이 있었음 → 건드리지 않음
                if (lastUserToggleAt >= rechecksScheduledAt) return; // 응답 뒤 사용자가 새로 토글함 → 다음 턴 몫
                await restoreOnce('턴 종료 후 재확인');
            }, d)
        );
    }

    let processRestoredThisTurn = false;

    //   'output'  — 응답 수신 뒤 (백업)
    // "이번 턴만"의 뜻: 다음 요청 하나(채팅이든 삽화 같은 보조 호출이든)가 빠진 채 나간 *뒤에* 켠다.
    //   input   — 보조 호출이 먼저 once를 소비한 경우에만, 이번 전송 전에 복구 (그래야 이 전송엔 들어감)
    //   process — 위와 같은 경우의 백업 (입력창을 거치지 않는 재생성 등). 그 외엔 절대 복구하지 않음:
    //             '생각의 사슬'처럼 첫 파이프라인을 멈추고 다시 보내는 모듈이 있으면 진짜 요청은 나중에 나간다.
    //   output  — 메인 요청이 once 빠진 채 나갔으니 응답을 받은 뒤 복구. 트리거 되쓰기에 대비해 타이머로 재확인.
    const inputHandler = async (content) => {
        if (onceConsumedByAux) await restoreOnce('입력 전송 직전 (보조 호출이 먼저 사용함)');
        return content;
    };
    const processHandler = async (content) => {
        const wasArmed = mainChatArmed;
        mainChatArmed = true;
        mainChatArmedAt = Date.now();
        if (!wasArmed) processRestoredThisTurn = false;
        if (!processRestoredThisTurn) {
            processRestoredThisTurn = true;
            if (onceConsumedByAux) await restoreOnce('전송 파이프라인 안 (보조 호출이 먼저 사용함)');
        }
        return content;
    };
    const outputHandler = async (content) => {
        mainChatArmed = false;
        processRestoredThisTurn = false;
        restoreOwedAt = Date.now();
        await restoreOnce('응답 수신 뒤');
        scheduleRechecks();
        return content;
    };

    // 최근 요청 기록 (패널에서 확인용)
    const requestLog = [];
    let lastLoreSettings = null; // 캐릭터 로어북 설정(scanDepth 등). 패널을 열 때 갱신된다
    // 편집 전/후 요청 본문 (디버그). 메모리에만 최근 2개 보관 — 새로고침하면 사라진다.
    const debugBodies = [];
    const DEBUG_BODIES_MAX = 2;
    let debugSeq = 0;
    function keepDebugBody(before, after, origIndexes) {
        const id = ++debugSeq;
        const snap = (arr) => arr.map((m) => ({ role: m?.role, content: typeof m?.content === 'string' ? m.content : '' }));
        debugBodies.unshift({ id, before: snap(before), after: snap(after), origIndexes });
        if (debugBodies.length > DEBUG_BODIES_MAX) debugBodies.length = DEBUG_BODIES_MAX;
        return id;
    }

    /**
     * 편집 전 문자열에서 편집 후 문자열로 가며 지워진 구간을 표시한다.
     * 걷어내기는 삭제만 하므로 '후'는 '전'의 부분수열이다. 왼쪽부터 탐욕적으로 맞춰 가며
     * 못 맞춘 글자는 '삭제됨'으로 표시한다.
     * 반환: [{ text, removed }] 조각 배열
     */
    function diffRemoved(before, after) {
        const parts = [];
        let j = 0;
        let buf = '';
        let bufRemoved = null;
        const push = (ch, removed) => {
            if (bufRemoved !== removed && buf) {
                parts.push({ text: buf, removed: bufRemoved });
                buf = '';
            }
            bufRemoved = removed;
            buf += ch;
        };
        for (let i = 0; i < before.length; i++) {
            const ch = before[i];
            if (j < after.length && after[j] === ch) {
                push(ch, false);
                j++;
            } else {
                push(ch, true);
            }
        }
        if (buf) parts.push({ text: buf, removed: bufRemoved });
        return parts;
    }

    /** 디버그 보기 HTML: mode = 'before' | 'removed' | 'after' */
    function renderDebugView(body, mode) {
        const afterByOrig = new Map();
        body.origIndexes.forEach((orig, j) => afterByOrig.set(orig, body.after[j]));
        const blocks = [];
        if (mode === 'after') {
            body.after.forEach((m, j) => {
                blocks.push(`<div class="dbg-msg"><div class="dbg-role">#${body.origIndexes[j] + 1} ${esc(m.role)}</div><div class="dbg-body">${esc(m.content)}</div></div>`);
            });
            return blocks.join('') || '<div class="dim">비어 있음</div>';
        }
        body.before.forEach((m, i) => {
            const after = afterByOrig.get(i);
            const parts = after ? diffRemoved(m.content, after.content) : [{ text: m.content, removed: true }];
            const hasRemoved = parts.some((p) => p.removed && p.text.trim().length > 0);
            if (mode === 'removed' && !hasRemoved) return;
            const inner = parts
                .filter((p) => mode !== 'removed' || p.removed)
                .map((p) => (p.removed ? `<span class="del">${esc(p.text)}</span>` : esc(p.text)))
                .join(mode === 'removed' ? '<span class="dim"> ⋯ </span>' : '');
            const label = !after ? ' · 메시지 통째로 삭제' : hasRemoved ? ' · 일부 삭제' : '';
            blocks.push(`<div class="dbg-msg"><div class="dbg-role">#${i + 1} ${esc(m.role)}${label}</div><div class="dbg-body">${inner}</div></div>`);
        });
        return blocks.join('') || '<div class="dim">삭제된 부분이 없어요</div>';
    }
    const REQUEST_LOG_MAX = 20;
    function pushLog(item) {
        requestLog.unshift(item);
        if (requestLog.length > REQUEST_LOG_MAX) requestLog.length = REQUEST_LOG_MAX;
    }

    // 요청 종류: 'model'(메인 채팅) | 'submodel' | 'otherAx'(루아 axLLM 등) | 'memory' | 'emotion' | 'translate'
    // 여기서는 DB에 아무것도 쓰지 않는다. sub 제외는 메시지 배열만 바꾸는 순수 처리.
    const beforeRequestHandler = async (messages, type) => {
        const log = {
            time: Date.now(),
            type,
            isMain: false,
            msgCount: Array.isArray(messages) ? messages.length : 0,
            removed: 0,
            results: [],
            charsBefore: 0,
            charsAfter: 0,
            debugId: null,
            onceCount: 0,
            holdCount: 0,
            onceNames: [],
            holdNames: [],
            onceSkipped: [],
            holdSkipped: [],
            predicted: false,
            totalEntries: 0,
            predictedActive: 0,
            error: null,
        };
        try {
            const armed = mainChatArmed && Date.now() - mainChatArmedAt < MAIN_ARM_TTL;
            log.isMain = type === 'model' && armed;
            if (log.isMain) {
                lastMainRequestAt = Date.now();
                // 메인 요청은 엔진이 이미 뺀 뒤라 편집할 게 없다. 대신 그 시점에 꺼져 있던 항목 수를 남겨
                // "진짜 빠졌는지"를 기록만으로 알 수 있게 한다.
                try {
                    const entries = (await Risuai.getCurrentLorebookEntries()) ?? [];
                    rememberConsumedOnce(entries);
                    log.totalEntries = entries.filter(isToggleable).length;
                    const anyOff = entries.some((e) => isToggleable(e) && getEntryState(e) !== 'on');
                    let predicted = null;
                    if (anyOff) {
                        // 꺼둔 게 있을 때만 (비용) 채팅을 읽어 "안 껐다면 들어갔을" 항목을 추정한다
                        try {
                            const ci = await Risuai.getCurrentCharacterIndex();
                            const chi = await Risuai.getCurrentChatIndex();
                            const chat = await Risuai.getChatFromIndex(ci, chi);
                            const settings = lastLoreSettings ?? {};
                            predicted = predictActiveEntries(entries, chat?.message ?? [], settings);
                            log.predicted = true;
                            log.predictedActive = predicted.size;
                        } catch (e) {
                            predicted = null;
                        }
                    }
                    entries.forEach((e, i) => {
                        if (!isToggleable(e)) return;
                        const st = getEntryState(e);
                        if (st !== 'once' && st !== 'hold') return;
                        const name = entryTitle(e);
                        const wouldBeIn = predicted ? predicted.has(i) : true;
                        if (st === 'once') {
                            log.onceCount++;
                            (wouldBeIn ? log.onceNames : log.onceSkipped).push(name);
                        } else {
                            log.holdCount++;
                            (wouldBeIn ? log.holdNames : log.holdSkipped).push(name);
                        }
                    });
                } catch (e) {
                    /* ignore */
                }
            }
            if (!log.isMain) {
                lastAuxAt = Date.now();
                cancelRechecks(); // 보조 호출 중엔 타이머 복구 금지
                // 보조 호출이 once 마커가 걸린 채로 나가면 그 호출이 once를 소비한 것. 여기서는 DB에 쓰지 않고
                // 빚만 기록해 둔다 (버튼 스크립트가 아직 도는 중일 수 있어서). 복구는 다음 입력/파이프라인에서.
                if (type === 'submodel' || type === 'otherAx' || type === 'model') {
                    const { once } = await scanMarkers();
                    if (once) {
                        onceConsumedByAux = true;
                        restoreOwedAt = Date.now();
                        try {
                            rememberConsumedOnce((await Risuai.getCurrentLorebookEntries()) ?? []);
                        } catch (e) {
                            consumedOnceKeys = null;
                        }
                    }
                }
            }
            if (!log.isMain && hasSub && Array.isArray(messages)) {
                const sources = await loadSources();
                const subEntries = [];
                for (const s of sources) {
                    for (const e of s.entries) {
                        if (isToggleable(e) && isSubOff(e)) subEntries.push(e);
                    }
                }
                const result = stripSubEntries(messages, subEntries);
                if (result.removed > 0) log.debugId = keepDebugBody(messages, result.messages, result.origIndexes);
                const countChars = (arr) => arr.reduce((a, m) => a + (typeof m?.content === 'string' ? m.content.length : 0), 0);
                log.charsBefore = countChars(messages);
                log.charsAfter = countChars(result.messages);
                log.removed = result.removed;
                log.results = result.results.map((r) => ({ name: entryTitle(r.entry), result: r.result }));
                if (result.removed > 0) {
                    console.log(`보조모델 요청(${type})에서 로어북 ${result.removed}개 항목 제거`);
                }
                pushLog(log);
                return result.messages;
            }
        } catch (e) {
            log.error = String(e?.message ?? e);
            console.log(`beforeRequest 처리 실패: ${log.error}`);
        }
        pushLog(log);
        return messages;
    };

    await Risuai.addRisuScriptHandler('input', inputHandler);
    await Risuai.addRisuScriptHandler('process', processHandler);
    await Risuai.addRisuScriptHandler('output', outputHandler);
    beforeRequestImpl = beforeRequestHandler;
    // 비스트리밍 응답(루아 axLLM 기본)이면 응답 길이와 앞부분을 해당 요청 기록에 붙인다.
    // 걷어낸 뒤에도 LLM이 모듈이 기대하는 형식으로 답했는지 볼 수 있다.
    afterRequestImpl = async (content, type) => {
        try {
            const item = requestLog.find((it) => it.type === type && it.responseChars === undefined);
            if (item && typeof content === 'string') {
                item.responseChars = content.length;
                item.responsePreview = content.replace(/\s+/g, ' ').slice(0, 120);
            }
        } catch (e) {
            /* ignore */
        }
        return content;
    };

    // ---------------------------------------------------------------
    // UI
    // ---------------------------------------------------------------

    let offMode = 'hold'; // 'hold' | 'once' | 'sub'  (끄기 버튼이 적용할 상태)
    let filterText = '';
    let expanded = new Set(); // 기본은 모두 접힘. 펼친 그룹만 기록
    let showAllRows = new Set(); // "더 보기"를 누른 그룹
    const ROWS_FOLD_AT = 25;
    let hideDisabledModules = true; // 비활성 모듈 안 보기 (기본 켬)
    let logOpen = false;
    let logBig = false; // 기록 영역 크게 보기
    const PREF_KEY = 'lbtoggle_prefs';

    async function loadPrefs() {
        try {
            const raw = await Risuai.pluginStorage.getItem(PREF_KEY);
            const prefs = typeof raw === 'string' ? JSON.parse(raw) : raw;
            if (prefs && typeof prefs.hideDisabledModules === 'boolean') {
                hideDisabledModules = prefs.hideDisabledModules;
            }
            if (prefs && (prefs.offMode === 'hold' || prefs.offMode === 'once' || prefs.offMode === 'sub')) {
                offMode = prefs.offMode;
                if (offMode !== 'sub') lastMainMode = offMode;
            }
            if (prefs && THEMES[prefs.theme]) theme = prefs.theme;
        } catch (e) {
            /* 기본값 사용 */
        }
    }

    async function savePrefs() {
        try {
            await Risuai.pluginStorage.setItem(PREF_KEY, JSON.stringify({ hideDisabledModules, offMode, theme }));
        } catch (e) {
            /* 저장 실패는 무시 */
        }
    }

    /** 화면에 보일 소스인지 (비활성 모듈 숨김 옵션 반영) */
    function isVisibleSource(source) {
        return !(hideDisabledModules && source.enabled === false);
    }

    // ---------------------------------------------------------------
    // 테마. 색은 전부 CSS 변수로 두고, 테마는 변수 묶음만 바꾼다.
    // ---------------------------------------------------------------
    const THEMES = {
        dark: {
            label: '다크',
            vars: {
                '--overlay': 'transparent',
                '--panel': '#16161c', '--panel2': '#1b1b22', '--panel3': '#131318', '--input': '#101015', '--code': '#0f0f14',
                '--border': '#2c2c36', '--border2': '#33333f', '--line': '#1f1f27',
                '--text': '#e8e8ec', '--text2': '#b0b0bd', '--text3': '#8a8a99', '--text4': '#4e5566', '--code-text': '#d0d0d8', '--log-text': '#c8c8d2',
                '--btn': '#22222b', '--btn-hover': '#2b2b36', '--btn-text': '#e8e8ec', '--btn-border': '#33333f',
                '--accent': '#4b4bd8', '--accent-text': '#fff',
                '--danger': '#3a1b22', '--danger-hover': '#4a2029', '--danger-border': '#6a2b35', '--danger-text': '#e8e8ec',
                '--good': '#1b3a2a', '--good-hover': '#22482f', '--good-border': '#2b5a3f', '--good-text': '#e8e8ec',
                '--on-bg': '#1f4d33', '--on-fg': '#8fe2b0', '--hold-bg': '#4d1f2a', '--hold-fg': '#f08ea3',
                '--once-bg': '#4d3b1f', '--once-fg': '#f0c98e', '--sub-bg': '#1f2f4d', '--sub-fg': '#8ec0f0',
                '--skip-bg': '#2a2a33', '--skip-fg': '#9a9aa8', '--del-bg': 'rgba(240, 142, 163, .18)',
                '--radius': '8px', '--radius-lg': '14px', '--panel-border': '1px solid #2c2c36',
                '--shadow': '0 20px 60px rgba(0,0,0,.5)', '--font': 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif',
                '--grid': 'none', '--grid-size': '20px 20px',
                '--sw-main-bg': 'linear-gradient(135deg, #2c6e48 0%, #1f4d33 100%)', '--sw-main-fg': '#d2f7e0',
                '--sw-sub-bg': 'linear-gradient(135deg, #2c4f82 0%, #1f2f4d 100%)', '--sw-sub-fg': '#d6e8ff',
                '--sw-edge': 'rgba(255,255,255,.14)', '--sw-glow': '0 3px 10px rgba(0,0,0,.45)',
                '--sw-raise': 'inset 0 -2px 8px rgba(255,255,255,.07), inset 0 1px 0 rgba(255,255,255,.14)',
                '--sw-off-border': '#3a3a48',
                '--tab-bg': '#4b4bd8', '--tab-fg': '#ffffff', '--tab-glow': '0 3px 10px rgba(75,75,216,.35)',
            },
            entryButton:
                'background:rgba(127,127,127,.16);color:var(--risu-theme-textcolor,#d1d5db);border:1px solid rgba(127,127,127,.38);box-shadow:none;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:.8',
        },
        light: {
            label: '라이트',
            vars: {
                '--overlay': 'transparent',
                '--panel': '#ffffff', '--panel2': '#f7f7f4', '--panel3': '#f3f3ef', '--input': '#ffffff', '--code': '#f7f7f4',
                '--border': '#d7d7d0', '--border2': '#c8c8bf', '--line': '#e8e8e2',
                '--text': '#242424', '--text2': '#5d5d56', '--text3': '#7a7a72', '--text4': '#b5b5ad', '--code-text': '#2a2a2a', '--log-text': '#3a3a36',
                '--btn': '#ffffff', '--btn-hover': '#f0f0eb', '--btn-text': '#242424', '--btn-border': '#b9b9b0',
                '--accent': '#315f72', '--accent-text': '#fff',
                '--danger': '#fff1ee', '--danger-hover': '#ffe4de', '--danger-border': '#d0a19a', '--danger-text': '#8d3f33',
                '--good': '#eef7ea', '--good-hover': '#e0efd9', '--good-border': '#9ab78d', '--good-text': '#356a2f',
                '--on-bg': '#dff3e3', '--on-fg': '#2f6b3f', '--hold-bg': '#ffe0e6', '--hold-fg': '#a6324f',
                '--once-bg': '#fff1c9', '--once-fg': '#8a5d00', '--sub-bg': '#dcebff', '--sub-fg': '#2f5f8f',
                '--skip-bg': '#ecece8', '--skip-fg': '#6c6c66', '--del-bg': 'rgba(166, 50, 79, .14)',
                '--radius': '8px', '--radius-lg': '14px', '--panel-border': '1px solid #d7d7d0',
                '--shadow': '0 20px 60px rgba(0,0,0,.18)', '--font': 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans KR", sans-serif',
                '--grid': 'none', '--grid-size': '20px 20px',
                '--sw-main-bg': 'linear-gradient(135deg, #c9ecd2 0%, #a6dcb6 100%)', '--sw-main-fg': '#1f5a30',
                '--sw-sub-bg': 'linear-gradient(135deg, #d6e6ff 0%, #b3d1ff 100%)', '--sw-sub-fg': '#1f4b80',
                '--sw-edge': 'rgba(255,255,255,.85)', '--sw-glow': '0 3px 10px rgba(0,0,0,.10)',
                '--sw-raise': 'inset 0 -2px 8px rgba(255,255,255,.6)',
                '--sw-off-border': '#cfcfc6',
                '--tab-bg': '#315f72', '--tab-fg': '#ffffff', '--tab-glow': '0 3px 10px rgba(49,95,114,.28)',
            },
            entryButton: 'background:rgba(255,255,255,.75);color:#333;border:1px solid rgba(0,0,0,.15);box-shadow:0 2px 8px rgba(0,0,0,.08);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)',
        },
        pastel: {
            label: '솜사탕',
            vars: {
                '--overlay': 'transparent',
                '--panel': '#fffef9', '--panel2': 'linear-gradient(135deg, #fff9f5 0%, #f5f0ff 100%)', '--panel3': '#fff9f5', '--input': '#fffef9', '--code': '#fff9f5',
                '--border': '#ffd4e5', '--border2': '#e5dbff', '--line': '#ffe9f1',
                '--text': '#6b5b7f', '--text2': '#8f7ba3', '--text3': '#b09bc4', '--text4': '#d3c6e0', '--code-text': '#6b5b7f', '--log-text': '#6b5b7f',
                '--btn': '#ffffff', '--btn-hover': '#f5f0ff', '--btn-text': '#6b5b7f', '--btn-border': '#e5dbff',
                '--accent': 'linear-gradient(135deg, #d4c5f9 0%, #c5b3f0 100%)', '--accent-text': '#ffffff',
                '--danger': 'linear-gradient(135deg, #ffd4e5 0%, #ffb3d9 100%)', '--danger-hover': 'linear-gradient(135deg, #ffb3d9 0%, #ff99cc 100%)', '--danger-border': '#ffd4e5', '--danger-text': '#ffffff',
                '--good': 'linear-gradient(135deg, #d4f4dd 0%, #c8e6ff 100%)', '--good-hover': 'linear-gradient(135deg, #c3eccf 0%, #b7dcff 100%)', '--good-border': '#d4f4dd', '--good-text': '#356a2f',
                '--on-bg': '#d4f4dd', '--on-fg': '#356a2f', '--hold-bg': '#ffd4e5', '--hold-fg': '#b8336a',
                '--once-bg': '#fff5c2', '--once-fg': '#8a6d00', '--sub-bg': '#c8e6ff', '--sub-fg': '#2f5f8f',
                '--skip-bg': '#f5f0ff', '--skip-fg': '#8f7ba3', '--del-bg': 'rgba(255, 153, 204, .25)',
                '--radius': '14px', '--radius-lg': '24px', '--panel-border': '3px solid #ffd4e5',
                '--shadow': '0 8px 40px rgba(255, 179, 217, 0.3), 0 0 80px rgba(212, 197, 249, 0.2)',
                '--font': '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Noto Sans KR", "Helvetica Neue", Arial, sans-serif',
                // 쮠 CSS의 .text-content 격자 (20px, 연분홍 선)
                '--grid': 'linear-gradient(rgba(255, 179, 217, 0.15) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 179, 217, 0.15) 1px, transparent 1px)',
                '--grid-size': '20px 20px',
                // 찾기/바꾸기 솜사탕처럼: 켜짐은 그라데이션 + 안쪽 흰 빛 + 연한 분홍 그림자로 볼록, 꺼짐은 은은한 점선
                '--sw-main-bg': 'linear-gradient(135deg, #cdf3d8 0%, #a5e3ba 100%)', '--sw-main-fg': '#2f7a45',
                '--sw-sub-bg': 'linear-gradient(135deg, #cfe8ff 0%, #a9d2ff 100%)', '--sw-sub-fg': '#2f5f8f',
                '--sw-edge': 'rgba(255,255,255,.75)', '--sw-glow': '0 4px 12px rgba(255,179,217,.30)',
                '--sw-raise': 'inset 0 -2px 8px rgba(255,255,255,.55)',
                '--sw-off-border': '#e5dbff',
                '--tab-bg': 'linear-gradient(135deg, #ffd4e5 0%, #ffb3d9 100%)', '--tab-fg': '#ffffff', '--tab-glow': '0 4px 12px rgba(255,179,217,.35)',
            },
            entryButton:
                'background:linear-gradient(135deg,#ffd4e5 0%,#ffb3d9 100%);color:#fff;border:2px solid rgba(255,255,255,.6);box-shadow:0 4px 12px rgba(255,179,217,.3);opacity:1',
        },
        pasteldark: {
            label: '솜사탕 다크',
            vars: {
                '--overlay': 'transparent',
                '--panel': '#1e1a26', '--panel2': 'linear-gradient(135deg, #272034 0%, #221c2e 100%)', '--panel3': '#241e30', '--input': '#171320', '--code': '#171320',
                '--border': '#5a3a55', '--border2': '#4a3a5e', '--line': '#2f2740',
                '--text': '#f3eaf8', '--text2': '#cdb9dc', '--text3': '#a08cb8', '--text4': '#5e5072', '--code-text': '#e6dcf0', '--log-text': '#d9cbe6',
                '--btn': '#2a2338', '--btn-hover': '#352c46', '--btn-text': '#f3eaf8', '--btn-border': '#4a3a5e',
                '--accent': 'linear-gradient(135deg, #b8a5e8 0%, #8f7ad8 100%)', '--accent-text': '#ffffff',
                '--danger': 'linear-gradient(135deg, #ff99cc 0%, #e06aa8 100%)', '--danger-hover': 'linear-gradient(135deg, #ffb3d9 0%, #ff99cc 100%)', '--danger-border': '#ff99cc', '--danger-text': '#ffffff',
                '--good': 'linear-gradient(135deg, #7ed7a0 0%, #6fb6e8 100%)', '--good-hover': 'linear-gradient(135deg, #9ae6b8 0%, #8ac6f0 100%)', '--good-border': '#7ed7a0', '--good-text': '#10251a',
                '--on-bg': '#2f5a3f', '--on-fg': '#a8f0c0', '--hold-bg': '#5a2a40', '--hold-fg': '#ffb3d9',
                '--once-bg': '#5a4a20', '--once-fg': '#ffe08a', '--sub-bg': '#2a3f5a', '--sub-fg': '#c8e6ff',
                '--skip-bg': '#352c46', '--skip-fg': '#cdb9dc', '--del-bg': 'rgba(255, 153, 204, .22)',
                '--radius': '14px', '--radius-lg': '24px', '--panel-border': '3px solid #5a3a55',
                '--shadow': '0 8px 40px rgba(255, 153, 204, 0.18), 0 0 80px rgba(184, 165, 232, 0.15)',
                '--font': '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto, "Noto Sans KR", "Helvetica Neue", Arial, sans-serif',
                '--grid': 'linear-gradient(rgba(255, 179, 217, 0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 179, 217, 0.10) 1px, transparent 1px)',
                '--grid-size': '20px 20px',
                '--sw-main-bg': 'linear-gradient(135deg, #52a676 0%, #2f7a50 100%)', '--sw-main-fg': '#eafff0',
                '--sw-sub-bg': 'linear-gradient(135deg, #5a88c8 0%, #3a5f9a 100%)', '--sw-sub-fg': '#eaf3ff',
                '--sw-edge': 'rgba(255,255,255,.25)', '--sw-glow': '0 4px 12px rgba(0,0,0,.35)',
                '--sw-raise': 'inset 0 -2px 8px rgba(255,255,255,.22)',
                '--sw-off-border': '#4a3a5e',
                '--tab-bg': 'linear-gradient(135deg, #ff99cc 0%, #e06aa8 100%)', '--tab-fg': '#ffffff', '--tab-glow': '0 4px 12px rgba(255,153,204,.35)',
            },
            entryButton:
                'background:linear-gradient(135deg,#ff99cc 0%,#b8a5e8 100%);color:#fff;border:2px solid rgba(255,255,255,.35);box-shadow:0 4px 12px rgba(255,153,204,.3);opacity:1',
        },
    };
    const THEME_ORDER = ['dark', 'light', 'pastel', 'pasteldark'];
    let theme = 'dark';

    function themeCss() {
        const t = THEMES[theme] ?? THEMES.dark;
        return ':root{' + Object.entries(t.vars).map(([k, v]) => `${k}:${v};`).join('') + '}';
    }

    const STYLE = `
        * { box-sizing: border-box; }
        html, body { margin: 0; height: 100%; }
        body {
            font-family: var(--font);
            background: var(--overlay);
            color: var(--text);
            display: flex; align-items: center; justify-content: center;
            padding: 16px;
        }
        .panel {
            width: min(720px, 100%); height: 100%;
            background: var(--panel); border: var(--panel-border); border-radius: var(--radius-lg);
            display: flex; flex-direction: column; overflow: hidden;
            box-shadow: var(--shadow);
        }
        header {
            display: flex; align-items: center; gap: 10px;
            padding: 14px 16px; border-bottom: 1px solid var(--border);
        }
        header h1 { font-size: 16px; margin: 0; flex: 1; }
        header h1 .sub { font-weight: 400; color: var(--text3); font-size: 13px; }
        .toolbar {
            display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
            padding: 10px 16px; border-bottom: 1px solid var(--border); background: var(--panel2);
        }
        .toolbar .pair { display: inline-flex; gap: 8px; flex-shrink: 0; }
        .toolbar input[type=text] {
            flex: 1; min-width: 100px; padding: 7px 10px; border-radius: var(--radius);
            border: 1px solid var(--border2); background: var(--input); color: inherit; font-size: 13px;
        }
        button {
            font: inherit; font-size: 13px; cursor: pointer; border-radius: var(--radius);
            border: 1px solid var(--btn-border); background: var(--btn); color: var(--btn-text); padding: 6px 10px;
        }
        button:hover { background: var(--btn-hover); }
        /* 모두 끄기/켜기도 채우기 없이 점선 테두리 + 글자색만 (솜사탕 다크에서 너무 튀지 않게) */
        button.danger { border: 1px dashed var(--hold-fg); background: transparent; color: var(--hold-fg); }
        button.danger:hover { background: var(--hold-bg); border-style: solid; }
        button.good { border: 1px dashed var(--on-fg); background: transparent; color: var(--on-fg); }
        button.good:hover { background: var(--on-bg); border-style: solid; }
        button.ghost { background: transparent; border-color: transparent; color: var(--text); }
        /* 모드 탭: 찾기/바꾸기처럼 흰 트랙 위에 선택된 탭만 볼록하게 */
        .seg { display: inline-flex; border: 2px solid var(--border); border-radius: 999px; background: var(--btn); padding: 3px; gap: 2px; }
        .seg button { border: 0; border-radius: 999px; background: transparent; color: var(--text3); font-weight: 600; padding: 4px 10px; font-size: 12.5px; box-shadow: none; }
        .seg button:hover { background: var(--panel3); color: var(--text2); }
        .seg button.active, .seg button.active:hover {
            background: var(--tab-bg); color: var(--tab-fg); box-shadow: var(--tab-glow), var(--sw-raise);
        }
        .theme-btn { font-size: 12px; padding: 4px 9px; border-style: dashed; }
        /* 행·그룹·카테고리 버튼은 조용하게: 점선 테두리 + 글자색만. 채우기는 모두 끄기/켜기와 모드 선택에만 */
        .quick button, .group-head button {
            background: transparent; border: 1px dashed var(--border2); color: var(--text2); box-shadow: none;
        }
        .quick button.danger, .group-head button.danger { color: var(--hold-fg); border-color: var(--border2); }
        .quick button.good, .group-head button.good { color: var(--on-fg); border-color: var(--border2); }
        .quick button.danger:hover, .group-head button.danger:hover { background: var(--hold-bg); border-style: solid; border-color: var(--hold-fg); }
        .quick button.good:hover, .group-head button.good:hover { background: var(--on-bg); border-style: solid; border-color: var(--on-fg); }
        .fold-btn, .more-btn {
            background: transparent; border: 1px dashed var(--border2); color: var(--text2);
            font-size: 11.5px; padding: 3px 9px; margin: 6px 0 2px 0;
        }
        .fold-btn:hover, .more-btn:hover { background: var(--panel3); border-style: solid; }
        .fold { max-height: 84px; overflow: hidden; position: relative; }
        .fold.open { max-height: none; }
        .fold.closed::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 28px; background: linear-gradient(transparent, var(--panel3)); }
        .more-row { padding: 8px 16px; border-top: 1px dashed var(--line); }
        .quickbar { padding-top: 8px; padding-bottom: 8px; gap: 12px; }
        .opt { display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; color: var(--text2); cursor: pointer; user-select: none; margin-left: auto; }
        .opt input { accent-color: var(--sub-fg); }
        .quick { display: inline-flex; align-items: center; gap: 6px; }
        .quick-label { font-size: 12.5px; color: var(--text2); }
        .quick button { padding: 4px 9px; font-size: 12.5px; }
        .list { overflow: auto; flex: 1 1 auto; min-height: 0; background-image: var(--grid); background-size: var(--grid-size); background-position: -1px -1px; }
        .group { border-bottom: 1px solid var(--line); }
        .group-head {
            position: sticky; top: 0; z-index: 1;
            display: flex; align-items: center; gap: 8px;
            padding: 8px 16px; background: var(--panel2); font-size: 13px; font-weight: 600;
        }
        .group-head .name { flex: 1; cursor: pointer; user-select: none; }
        .group-head .count { color: var(--text3); font-weight: 400; }
        .row {
            display: flex; align-items: center; gap: 10px;
            padding: 8px 16px; border-top: 1px solid var(--line);
        }
        .row:hover { background: var(--panel3); }
        .row .info { flex: 1; min-width: 0; }
        .row .title { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .row .meta { font-size: 11.5px; color: var(--text3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px; }
        .row.off .title { color: var(--text3); text-decoration: line-through; }
        /* 스위치: 켜짐 = 볼록(그라데이션 + 안쪽 흰 빛 + 은은한 그림자), 꺼짐 = 은은한 점선 테두리 */
        .sw {
            font-size: 11.5px; padding: 4px 10px; border-radius: 999px; font-weight: 700; min-width: 68px; text-align: center;
            border: 2px dashed var(--sw-off-border); background: transparent; color: var(--text3);
            cursor: pointer; transition: box-shadow .12s ease, transform .12s ease, background .12s ease, border-color .12s ease;
            white-space: nowrap; line-height: 1.3; box-shadow: none;
        }
        .sw.up { border: 2px solid var(--sw-edge); box-shadow: var(--sw-glow), var(--sw-raise); }
        .sw.main.up { background: var(--sw-main-bg); color: var(--sw-main-fg); }
        .sw.sub.up { background: var(--sw-sub-bg); color: var(--sw-sub-fg); }
        .sw.main.down.hold { color: var(--hold-fg); }
        .sw.main.down.once { color: var(--once-fg); }
        .sw.sub.down.hot { color: var(--hold-fg); }
        .sw.up:hover { filter: brightness(1.04); transform: translateY(-1px); }
        .sw.down:hover { border-style: solid; background: var(--panel3); }
        .switches { display: flex; gap: 6px; align-items: center; flex-shrink: 0; }
        @media (max-width: 520px) { .switches { flex-direction: column; gap: 4px; align-items: stretch; } }
        .empty { margin: 16px; padding: 24px 16px; text-align: center; color: var(--text3); font-size: 13px; border: 1px dashed var(--border2); border-radius: var(--radius); }
        .log { border-top: 1px solid var(--border); background: var(--panel3); max-height: 50%; min-height: 0; display: flex; flex-direction: column; flex: 0 1 auto; }
        .log.big { max-height: none; flex: 1 1 auto; }
        .panel.log-big .list, .panel.log-big .quickbar { display: none; }
        .log-head { flex: 0 0 auto; }
        .log-head .size { font-weight: 400; font-size: 12px; padding: 3px 8px; }
        .log-head { display: flex; align-items: center; gap: 8px; padding: 8px 16px; font-size: 13px; font-weight: 600; cursor: pointer; user-select: none; }
        .log-head .hint { font-weight: 400; color: var(--text3); font-size: 12px; flex: 1; }
        .log-body { overflow: auto; min-height: 0; flex: 1 1 auto; padding: 0 16px 10px; font-size: 12px; -webkit-overflow-scrolling: touch; }
        .log-item { padding: 6px 0; border-top: 1px solid var(--line); color: var(--log-text); }
        .log-item .l1 { display: flex; gap: 8px; flex-wrap: wrap; }
        .log-item .tag { padding: 1px 6px; border-radius: 999px; font-size: 11px; font-weight: 600; }
        .tag.main { background: var(--on-bg); color: var(--on-fg); }
        .tag.aux { background: var(--sub-bg); color: var(--sub-fg); }
        .tag.skip { background: var(--skip-bg); color: var(--skip-fg); }
        .tag.part { background: var(--once-bg); color: var(--once-fg); }
        .offlist { margin-top: 4px; }
        .offlist summary { cursor: pointer; user-select: none; font-size: 12px; }
        .offlist-body { margin: 4px 0 0 12px; color: var(--log-text); line-height: 1.6; }
        .log-item .l2 { color: var(--text3); margin-top: 2px; }
        .log-item .ok { color: var(--on-fg); }
        .log-item .part { color: var(--once-fg); }
        .log-item .miss { color: var(--hold-fg); }
        .log-item .dim { color: var(--text3); }
        .dbg-bar { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 6px; }
        .dbg-btn { padding: 3px 8px; font-size: 11.5px; }
        .dbg-text { width: 100%; height: 220px; margin-top: 6px; background: var(--code); color: var(--code-text); border: 1px solid var(--border); border-radius: var(--radius); padding: 8px; font: 11.5px/1.45 ui-monospace, Consolas, monospace; white-space: pre; resize: vertical; }
        .dbg-view { margin-top: 6px; max-height: 60vh; overflow: auto; background: var(--code); border: 1px solid var(--border); border-radius: var(--radius); padding: 8px; font-size: 12px; line-height: 1.5; }
        .dbg-msg { border-top: 1px solid var(--line); padding: 6px 0; }
        .dbg-msg:first-child { border-top: 0; }
        .dbg-role { color: var(--sub-fg); font-weight: 600; font-size: 11.5px; margin-bottom: 3px; }
        .dbg-body { white-space: pre-wrap; word-break: break-word; color: var(--code-text); }
        .dbg-body .del { background: var(--del-bg); color: var(--hold-fg); text-decoration: line-through; border-radius: 2px; }
        .log-empty { color: var(--text3); padding: 10px 12px; margin: 4px 0 6px; line-height: 1.5; border: 1px dashed var(--border2); border-radius: var(--radius); }
        footer {
            padding: 10px 16px; border-top: 1px solid var(--border); font-size: 12px; color: var(--text3);
            display: flex; gap: 8px; align-items: center;
        }
        footer .status { flex: 0 0 auto; white-space: nowrap; }
        footer > span:last-child { flex: 1; min-width: 0; }
        @media (max-width: 600px) {
            footer { flex-direction: column; align-items: flex-start; gap: 2px; }
            footer .status:empty { display: none; }
        }
    `;

    function esc(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function entryTitle(entry) {
        if (entry.comment && entry.comment.trim()) return entry.comment;
        if (entry.key && entry.key.trim()) return entry.key;
        const body = String(entry.content ?? '').split('\n').find((l) => l.trim() && !l.trimStart().startsWith('@@'));
        return (body ?? '(이름 없음)').slice(0, 40);
    }

    function entryMeta(entry, folderNames) {
        const parts = [];
        if (entry.folder && folderNames.has(entry.folder)) parts.push('📁 ' + folderNames.get(entry.folder));
        if (entry.alwaysActive) parts.push('상시');
        else if (entry.key) parts.push('키: ' + entry.key);
        if (entry.selective && entry.secondkey) parts.push('보조: ' + entry.secondkey);
        return parts.join(' · ');
    }

    function typeLabel(item) {
        if (item.type === 'restore') return `이번 턴만 복구 (${item.reason})`;
        const names = {
            model: '메인 모델',
            submodel: '보조 모델',
            otherAx: '보조 (루아 axLLM 등)',
            memory: '메모리 요약',
            emotion: '감정',
            translate: '번역',
        };
        return names[item.type] ?? item.type;
    }

    function renderLog() {
        if (requestLog.length === 0) {
            return `<div class="log-empty">아직 요청이 지나가지 않았어요.<br>
                채팅을 보냈거나 삽화를 뽑았는데도 계속 비어 있으면, 플러그인 시작 때 뜨는
                <b>요청 수정(replacer) 권한</b>을 거부한 상태일 수 있어요. 리수를 새로고침한 뒤 허용해주세요.</div>`;
        }
        return requestLog
            .map((item) => {
                const t = new Date(item.time);
                const hh = String(t.getHours()).padStart(2, '0');
                const mm = String(t.getMinutes()).padStart(2, '0');
                const ss = String(t.getSeconds()).padStart(2, '0');
                if (item.type === 'restore') {
                    return `<div class="log-item"><div class="l1"><span>${hh}:${mm}:${ss}</span><span class="tag main">이번 턴만 → 켜짐</span><span>${esc(item.reason)}</span><span>${item.restored}개</span></div></div>`;
                }
                const tag = item.isMain
                    ? `<span class="tag main">메인 채팅 · 손대지 않음</span>${
                          item.onceCount
                              ? `<span class="tag part">1턴 OFF ${item.onceCount}개${item.predicted ? ` · 원래 들어갔을 ${item.onceNames.length}개 빠짐` : ' 빠진 채 전송'}</span>`
                              : ''
                      }${
                          item.totalEntries
                              ? `<span class="dim">항목 ${item.totalEntries}개 보임${item.predicted ? ` · 활성 추정 ${item.predictedActive}개` : ''}</span>`
                              : ''
                      }${item.holdCount ? `<span class="tag skip">고정 OFF ${item.holdCount}개</span>` : ''}`
                    : item.results.length === 0
                      ? '<span class="tag skip">보조 · 보조OFF 항목 없음</span>'
                      : '<span class="tag aux">보조 · 제외 적용</span>';
                const removedList = item.results.filter((r) => r.result === 'full' || r.result === 'partial');
                const unverifiable = item.results.filter((r) => r.result === 'unverifiable');
                const absent = item.results.filter((r) => r.result === 'absent' || r.result === 'none');
                const detailParts = [];
                if (removedList.length) {
                    detailParts.push(
                        removedList
                            .map((r) =>
                                r.result === 'full'
                                    ? `<span class="ok">✂️ ${esc(r.name)}</span>`
                                    : `<span class="part">✂️△ ${esc(r.name)} (일부)</span>`
                            )
                            .join(' · ')
                    );
                }
                if (unverifiable.length) {
                    detailParts.push(
                        `<span class="miss">? 판별 불가(본문이 CBS뿐): ${unverifiable.map((r) => esc(r.name)).join(', ')}</span>`
                    );
                }
                if (absent.length) {
                    detailParts.push(
                        `<span class="dim">－ 요청에 없던 항목 ${absent.length}개 (키워드 미매칭 등, 정상)</span>`
                    );
                }
                if (item.isMain && (item.onceCount || item.holdCount)) {
                    const list = (label, cls, names) =>
                        `<details class="offlist"><summary class="${cls}">${label} ${names.length}개 — 보기</summary><div class="offlist-body">${names
                            .map((n) => esc(n))
                            .join(' · ')}</div></details>`;
                    const pred = item.predicted;
                    if (item.onceNames?.length) detailParts.push(list(pred ? '1턴 OFF 중 원래 들어갔을 항목(추정)' : '1턴 OFF', 'part', item.onceNames));
                    if (item.onceSkipped?.length) detailParts.push(list('1턴 OFF 중 어차피 안 들어갈 항목(키워드 미매칭 등)', 'dim', item.onceSkipped));
                    if (item.holdNames?.length) detailParts.push(list(pred ? '고정 OFF 중 원래 들어갔을 항목(추정)' : '고정 OFF', 'miss', item.holdNames));
                    if (item.holdSkipped?.length) detailParts.push(list('고정 OFF 중 어차피 안 들어갈 항목', 'dim', item.holdSkipped));
                }
                const detailRaw = detailParts.join('<br>');
                const longDetail = detailRaw.replace(/<[^>]+>/g, '').length > 300;
                const detail = longDetail
                    ? `<div class="fold closed" data-fold>${detailRaw}</div><button class="fold-btn" data-fold-btn>더 보기</button>`
                    : detailRaw;
                return `<div class="log-item">
                    <div class="l1"><span>${hh}:${mm}:${ss}</span><span>${esc(typeLabel(item))}</span>${tag}<span>메시지 ${item.msgCount}개</span>${
                        item.results.length
                            ? `<span>제거 ${removedList.length}개 · 요청에 없음 ${absent.length}개${unverifiable.length ? ` · 판별 불가 ${unverifiable.length}개` : ''}${
                                  item.charsBefore ? ` · ${item.charsBefore.toLocaleString()}자 → ${item.charsAfter.toLocaleString()}자` : ''
                              }</span>`
                            : ''
                    }${item.error ? `<span class="miss">오류: ${esc(item.error)}</span>` : ''}${
                        item.responseChars !== undefined
                            ? `<span class="dim">응답 ${item.responseChars.toLocaleString()}자</span>`
                            : ''
                    }</div>${
                        item.responsePreview
                            ? `<div class="l2">응답 앞부분: ${esc(item.responsePreview)}${item.responseChars > 120 ? '…' : ''}</div>`
                            : ''
                    }
                    ${detail ? `<div class="l2">${detail}</div>` : ''}${
                        item.debugId && debugBodies.some((d) => d.id === item.debugId)
                            ? `<div class="l2 dbg-bar" data-dbg="${item.debugId}">
                                <span class="dim">요청 본문:</span>
                                <button class="dbg-btn" data-dbg-view="before">편집 전 (삭제 표시)</button>
                                <button class="dbg-btn" data-dbg-view="removed">삭제된 부분만</button>
                                <button class="dbg-btn" data-dbg-view="after">편집 후</button>
                                <button class="dbg-btn" data-dbg-copy="before">JSON 복사 (전)</button>
                                <button class="dbg-btn" data-dbg-copy="after">JSON 복사 (후)</button>
                                <span class="dbg-note dim"></span>
                            </div>
                            <div class="dbg-view" data-dbg-view-box="${item.debugId}" style="display:none"></div>
                            <textarea class="dbg-text" data-dbg-text="${item.debugId}" readonly spellcheck="false" style="display:none"></textarea>`
                            : ''
                    }
                </div>`;
            })
            .join('');
    }

    // 모드에 따라 "끄기/켜기" 버튼이 건드리는 축이 달라진다.
    //   hold / once → 메인 축만 (보조 축 그대로)
    //   sub         → 보조 축만 (메인 축 그대로)
    function offDecide(entry) {
        if (offMode === 'sub') return isSubOff(entry) ? undefined : { sub: true };
        return getEntryState(entry) === 'on' ? { main: offMode } : undefined;
    }
    function onDecide(entry) {
        if (offMode === 'sub') return isSubOff(entry) ? { sub: false } : undefined;
        return getEntryState(entry) !== 'on' ? { main: 'on' } : undefined;
    }
    // 행 스위치는 모드와 상관없이 메인/보조 둘 다 직접 누를 수 있다.
    // 메인 스위치로 끌 때 고정/1턴 중 무엇이 될지는 마지막으로 고른 메인 모드를 따른다.
    let lastMainMode = 'hold';
    function mainOffMode() {
        return offMode === 'sub' ? lastMainMode : offMode;
    }
    function offWord() {
        return offMode === 'sub' ? '보조 제외' : '끄기';
    }
    function onWord() {
        return offMode === 'sub' ? '보조 포함' : '켜기';
    }

    function badgeLabel(state) {
        return state === 'on' ? 'ON' : state === 'hold' ? 'OFF' : '1턴 OFF';
    }

    let statusText = '';
    function setStatus(text) {
        statusText = text;
        const el = document.getElementById('lbt-status');
        if (el) el.textContent = text;
    }

    async function act(label, fn) {
        setStatus(label + '…');
        try {
            const n = await fn();
            lastUserToggleAt = Date.now();
            await scanFlags();
            setStatus(typeof n === 'number' ? `${label} 완료 (${n}개 변경)` : `${label} 완료`);
        } catch (e) {
            setStatus(`${label} 실패: ${e?.message ?? e}`);
        }
        await render();
    }

    function matchesFilter(entry) {
        if (!filterText) return true;
        const q = filterText.toLowerCase();
        return (
            String(entry.comment ?? '').toLowerCase().includes(q) ||
            String(entry.key ?? '').toLowerCase().includes(q) ||
            String(entry.secondkey ?? '').toLowerCase().includes(q)
        );
    }

    const CATEGORIES = [
        { id: 'char', label: '캐릭터', test: (sid) => sid === 'char' },
        { id: 'chat', label: '채팅', test: (sid) => sid === 'chat' },
        { id: 'module', label: '모듈 전체', test: (sid) => sid.startsWith('module:') },
    ];

    async function render() {
        const prevList = document.querySelector('.list');
        const prevScroll = prevList ? prevList.scrollTop : 0;
        let sources;
        try {
            sources = await loadSources();
        } catch (e) {
            document.body.innerHTML = `<style>${themeCss()}${STYLE}</style>
                <div class="panel"><header><h1>로어북 토글</h1>
                <button class="ghost" id="lbt-close">✕</button></header>
                <div class="empty">로어북을 불러오지 못했어요.<br>${esc(e?.message ?? e)}<br><br>
                플러그인에 데이터베이스/캐릭터 접근 권한을 허용했는지 확인해주세요.</div></div>`;
            document.getElementById('lbt-close').onclick = () => Risuai.hideContainer();
            return;
        }

        const hiddenCount = sources.filter((src) => !isVisibleSource(src)).length;
        sources = sources.filter(isVisibleSource);
        const visibleSourceIds = new Set(sources.map((src) => src.id));

        const total = { all: 0, off: 0, sub: 0 };
        const groupsHtml = sources
            .map((source) => {
                const folderNames = new Map();
                source.entries.forEach((e) => {
                    if (e && e.mode === 'folder') folderNames.set(e.key, e.comment || '폴더');
                });
                const items = source.entries
                    .map((entry, index) => ({ entry, index }))
                    .filter(({ entry }) => isToggleable(entry) && matchesFilter(entry));
                if (items.length === 0) return '';

                const offCount = items.filter(({ entry }) => getEntryState(entry) !== 'on').length;
                const subCount = items.filter(({ entry }) => isSubOff(entry)).length;
                total.all += items.length;
                total.off += offCount;
                total.sub += subCount;
                const isCollapsed = !expanded.has(source.id);

                const foldRows = !showAllRows.has(source.id) && items.length > ROWS_FOLD_AT;
                const shownItems = foldRows ? items.slice(0, ROWS_FOLD_AT) : items;
                const rows = isCollapsed
                    ? ''
                    : shownItems
                          .map(({ entry, index }) => {
                              const state = getEntryState(entry);
                              const sub = isSubOff(entry);
                              const subHot = offMode === 'sub';
                              return `
                    <div class="row ${state === 'on' ? '' : 'off'}" data-source="${esc(source.id)}" data-index="${index}">
                        <div class="info">
                            <div class="title">${esc(entryTitle(entry))}</div>
                            <div class="meta">${esc(entryMeta(entry, folderNames))}</div>
                        </div>
                        <span class="switches">
                            <button class="sw main ${state === 'on' ? 'up' : 'down'} ${state}" data-act="sw-main"
                                title="${state === 'on' ? `끄기 (${mainOffMode() === 'once' ? '이번 턴만' : '고정'})` : '켜기'}">${badgeLabel(state)}</button>
                            <button class="sw sub ${sub ? 'down' : 'up'} ${subHot && sub ? 'hot' : ''}" data-act="sw-sub"
                                title="${sub ? '보조모델 요청에 다시 포함' : '보조모델 요청에서만 제외'}">${sub ? '보조 제외' : '보조 포함'}</button>
                        </span>
                    </div>`;
                          })
                          .join('') +
                      (foldRows
                          ? `<div class="more-row"><button class="more-btn" data-act="more">더 보기 (${items.length - ROWS_FOLD_AT}개 더)</button></div>`
                          : '');

                return `
                <div class="group" data-source="${esc(source.id)}">
                    <div class="group-head">
                        <span class="name" data-act="collapse">${isCollapsed ? '▸' : '▾'} ${esc(source.label)}
                            <span class="count">(${items.length}개 · OFF ${offCount} · 보조 제외 ${subCount})</span></span>
                        <button class="danger" data-act="group-off">전체 ${offWord()}</button>
                        <button class="good" data-act="group-on">전체 ${onWord()}</button>
                    </div>
                    ${rows}
                </div>`;
            })
            .join('');

        const presentCategories = CATEGORIES.filter((cat) =>
            sources.some((src) => cat.test(src.id) && src.entries.some(isToggleable))
        );
        const quickHtml = presentCategories
            .map(
                (cat) => `
                <span class="quick">
                    <span class="quick-label">${esc(cat.label)}</span>
                    <button class="danger" data-cat-off="${cat.id}">${offWord()}</button>
                    <button class="good" data-cat-on="${cat.id}">${onWord()}</button>
                </span>`
            )
            .join('') +
            `<label class="opt" title="꺼져 있는 모듈의 로어북은 어차피 프롬프트에 안 들어가요">
                <input type="checkbox" id="lbt-hide-disabled" ${hideDisabledModules ? 'checked' : ''}>
                비활성 모듈 안 보기${hiddenCount > 0 && hideDisabledModules ? ` (${hiddenCount}개 숨김)` : ''}
            </label>`;

        document.body.innerHTML = `<style>${themeCss()}${STYLE}</style>
        <div class="panel ${logOpen && logBig ? 'log-big' : ''}">
            <header>
                <h1>📕 로어북 토글 <span class="sub">총 ${total.all}개 · OFF ${total.off} · 보조 제외 ${total.sub}</span></h1>
                <button class="theme-btn" id="lbt-theme" title="테마 바꾸기 (다크 → 라이트 → 솜사탕 → 솜사탕 다크)">🎨 ${esc(THEMES[theme]?.label ?? theme)}</button>
                <button class="ghost" id="lbt-close" title="닫기">✕</button>
            </header>
            <div class="toolbar">
                <span class="seg" title="아래 버튼들이 어느 축을 건드릴지">
                    <button data-mode="hold" class="${offMode === 'hold' ? 'active' : ''}">고정 끄기</button>
                    <button data-mode="once" class="${offMode === 'once' ? 'active' : ''}">이번 턴만 끄기</button>
                    <button data-mode="sub" class="${offMode === 'sub' ? 'active' : ''}">보조모델 제외</button>
                </span>
                <input type="text" id="lbt-filter" placeholder="이름 / 키 검색" value="${esc(filterText)}">
                <span class="pair">
                    <button class="danger" data-act="all-off">모두 ${offWord()}</button>
                    <button class="good" data-act="all-on">모두 ${onWord()}</button>
                </span>
            </div>
            <div class="toolbar quickbar">${quickHtml}</div>
            <div class="list">
                ${groupsHtml || '<div class="empty">표시할 로어북 항목이 없어요.</div>'}
            </div>
            <div class="log ${logOpen && logBig ? 'big' : ''}">
                <div class="log-head" id="lbt-log-toggle">${logOpen ? '▾' : '▸'} 최근 요청 기록
                    <span class="hint">${
                        requestLog.length === 0
                            ? '아직 기록 없음'
                            : `${requestLog.length}건 · 마지막: ${typeLabel(requestLog[0])}${requestLog[0].removed > 0 ? ` · 제거 ${requestLog[0].removed}개` : ''}`
                    }</span>
                    ${logOpen ? `<button class="size" id="lbt-log-size">${logBig ? '작게 보기' : '크게 보기'}</button>` : ''}
                </div>
                ${logOpen ? `<div class="log-body">${renderLog()}</div>` : ''}
            </div>
            <footer>
                <span class="status" id="lbt-status">${esc(statusText)}</span>
                <span>${
                    offMode === 'once'
                        ? '이번 턴만: 다음 요청 하나(채팅 또는 삽화 같은 보조 호출)가 빠진 채 나간 뒤 자동으로 켜져요. 보조 축은 안 건드려요'
                        : offMode === 'sub'
                          ? '보조모델 제외: 메인 상태와 별개예요. 제외된 항목은 메인 채팅엔 들어가고 보조모델(삽화·요약 등) 요청에서만 빠져요'
                          : '고정: 다시 켤 때까지 꺼져 있어요. 보조 축은 안 건드려요'
                }</span>
            </footer>
        </div>`;

        document.getElementById('lbt-close').onclick = () => Risuai.hideContainer();
        document.getElementById('lbt-theme').onclick = () => {
            theme = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
            savePrefs();
            render();
        };

        const listEl = document.querySelector('.list');
        if (listEl) listEl.scrollTop = prevScroll;

        document.querySelectorAll('[data-mode]').forEach((btn) => {
            btn.onclick = () => {
                offMode = btn.getAttribute('data-mode');
                if (offMode !== 'sub') lastMainMode = offMode;
                savePrefs();
                render();
            };
        });

        const logToggle = document.getElementById('lbt-log-toggle');
        if (logToggle) {
            logToggle.onclick = () => {
                logOpen = !logOpen;
                render();
            };
        }
        document.querySelectorAll('.dbg-bar').forEach((bar) => {
            const id = Number(bar.getAttribute('data-dbg'));
            const body = debugBodies.find((d) => d.id === id);
            const ta = document.querySelector(`.dbg-text[data-dbg-text="${id}"]`);
            const box = document.querySelector(`.dbg-view[data-dbg-view-box="${id}"]`);
            const note = bar.querySelector('.dbg-note');
            if (!body || !ta || !box) return;
            bar.querySelectorAll('[data-dbg-view]').forEach((btn) => {
                btn.onclick = () => {
                    const which = btn.getAttribute('data-dbg-view');
                    ta.style.display = 'none';
                    if (box.style.display !== 'none' && box.dataset.which === which) {
                        box.style.display = 'none';
                        return;
                    }
                    box.innerHTML = renderDebugView(body, which);
                    box.dataset.which = which;
                    box.style.display = 'block';
                };
            });
            bar.querySelectorAll('[data-dbg-copy]').forEach((btn) => {
                btn.onclick = async () => {
                    const text = JSON.stringify(body[btn.getAttribute('data-dbg-copy')], null, 2);
                    try {
                        await navigator.clipboard.writeText(text);
                        note.textContent = '복사됨';
                    } catch (e) {
                        // 샌드박스에서 클립보드가 막히면 텍스트를 펼쳐서 선택해 둔다
                        ta.value = text;
                        ta.style.display = 'block';
                        ta.focus();
                        ta.select();
                        note.textContent = '클립보드 사용 불가: 전체 선택해 뒀으니 복사해 주세요';
                    }
                    setTimeout(() => { note.textContent = ''; }, 2500);
                };
            });
        });

        document.querySelectorAll('[data-fold-btn]').forEach((btn) => {
            btn.onclick = () => {
                const box = btn.previousElementSibling;
                const open = box.classList.toggle('open');
                box.classList.toggle('closed', !open);
                btn.textContent = open ? '접기' : '더 보기';
            };
        });

        const logSize = document.getElementById('lbt-log-size');
        if (logSize) {
            logSize.onclick = (ev) => {
                ev.stopPropagation(); // 제목 클릭(접기)과 분리
                logBig = !logBig;
                render();
            };
        }

        const hideEl = document.getElementById('lbt-hide-disabled');
        if (hideEl) {
            hideEl.onchange = () => {
                hideDisabledModules = hideEl.checked;
                savePrefs();
                render();
            };
        }

        const filterEl = document.getElementById('lbt-filter');
        let filterTimer = null;
        filterEl.oninput = () => {
            filterText = filterEl.value.trim();
            clearTimeout(filterTimer);
            filterTimer = setTimeout(async () => {
                const pos = filterEl.selectionStart;
                await render();
                const again = document.getElementById('lbt-filter');
                if (again) {
                    again.focus();
                    again.setSelectionRange(pos, pos);
                }
            }, 150);
        };

        const visible = (sid) => visibleSourceIds.has(sid);
        document.querySelector('[data-act="all-off"]').onclick = () =>
            act(`모두 ${offWord()}`, () =>
                applyStates((entry, sid) => (visible(sid) && matchesFilter(entry) ? offDecide(entry) : undefined))
            );
        document.querySelector('[data-act="all-on"]').onclick = () =>
            act(`모두 ${onWord()}`, () =>
                applyStates((entry, sid) => (visible(sid) && matchesFilter(entry) ? onDecide(entry) : undefined))
            );

        presentCategories.forEach((cat) => {
            document.querySelector(`[data-cat-off="${cat.id}"]`).onclick = () =>
                act(`${cat.label} ${offWord()}`, () =>
                    applyStates((entry, sid) =>
                        visible(sid) && cat.test(sid) && matchesFilter(entry) ? offDecide(entry) : undefined
                    )
                );
            document.querySelector(`[data-cat-on="${cat.id}"]`).onclick = () =>
                act(`${cat.label} ${onWord()}`, () =>
                    applyStates((entry, sid) =>
                        visible(sid) && cat.test(sid) && matchesFilter(entry) ? onDecide(entry) : undefined
                    )
                );
        });

        document.querySelectorAll('.group').forEach((groupEl) => {
            const sourceId = groupEl.getAttribute('data-source');
            const moreBtn = groupEl.querySelector('[data-act="more"]');
            if (moreBtn) {
                moreBtn.onclick = () => {
                    showAllRows.add(sourceId);
                    render();
                };
            }
            groupEl.querySelector('[data-act="collapse"]').onclick = () => {
                if (expanded.has(sourceId)) expanded.delete(sourceId);
                else expanded.add(sourceId);
                render();
            };
            groupEl.querySelector('[data-act="group-off"]').onclick = () =>
                act(`그룹 ${offWord()}`, () =>
                    applyStates((entry, sid) => (sid === sourceId && matchesFilter(entry) ? offDecide(entry) : undefined))
                );
            groupEl.querySelector('[data-act="group-on"]').onclick = () =>
                act(`그룹 ${onWord()}`, () =>
                    applyStates((entry, sid) => (sid === sourceId && matchesFilter(entry) ? onDecide(entry) : undefined))
                );
        });

        document.querySelectorAll('.row').forEach((rowEl) => {
            const sourceId = rowEl.getAttribute('data-source');
            const index = Number(rowEl.getAttribute('data-index'));
            rowEl.querySelector('[data-act="sw-main"]').onclick = () =>
                act('변경', () =>
                    applyStates((entry, sid, i) => {
                        if (sid !== sourceId || i !== index) return undefined;
                        return getEntryState(entry) === 'on' ? { main: mainOffMode() } : { main: 'on' };
                    })
                );
            rowEl.querySelector('[data-act="sw-sub"]').onclick = () =>
                act('변경', () =>
                    applyStates((entry, sid, i) => {
                        if (sid !== sourceId || i !== index) return undefined;
                        return { sub: !isSubOff(entry) };
                    })
                );
        });
    }

    async function open() {
        statusText = '';
        await render();
        // 패널 바깥(비치는 리스 화면)을 누르거나 Esc를 누르면 닫기
        document.body.onclick = (e) => {
            if (e.target === document.body) Risuai.hideContainer();
        };
        document.onkeydown = (e) => {
            if (e.key === 'Escape') Risuai.hideContainer();
        };
        await Risuai.showContainer('fullscreen');
    }

    const button = await Risuai.registerButton(
        {
            name: '로어북 토글',
            icon: '<span data-lbtoggle-btn="1">📕</span>',
            iconType: 'html',
            location: 'action',
            id: BUTTON_ID,
        },
        open
    );

    // ---------------------------------------------------------------
    // 진입 버튼 스타일: 리수 기본 파란색(bg-blue-500) → 반투명 회색
    // 메인 화면 접근 권한이 필요해서 시작 1.5초 뒤 한 번 묻고, 채팅 화면이 다시 그려질 때마다 재적용
    // ---------------------------------------------------------------
    // 📕 진입 버튼은 테마와 무관하게 원래의 반투명 회색을 유지한다 (사용자 요청)
    function entryButtonStyle() {
        return THEMES.dark.entryButton;
    }
    let rootDoc = null;
    let styleTimer = null;

    async function styleEntryButton(force = false) {
        if (!rootDoc) return;
        try {
            const all = await Risuai.unwarpSafeArray(
                await rootDoc.querySelectorAll('div.fixed.top-4.right-4 > button')
            );
            for (const el of all) {
                const html = String(await el.getInnerHTML());
                if (!html.includes('data-lbtoggle-btn')) continue;
                if (!force && (await el.getAttribute('x-lbtoggle-styled')) === '1') continue;
                for (const c of ['bg-blue-500', 'hover:bg-blue-600', 'text-white', 'shadow-lg']) {
                    await el.removeClass(c);
                }
                await el.setStyleAttribute(entryButtonStyle());
                await el.setAttribute('x-lbtoggle-styled', '1');
            }
        } catch (e) {
            /* 화면이 바뀌는 중이면 조용히 다음 틱에 재시도 */
        }
    }

    (async () => {
        try {
            if (await Risuai.getArgument('keep_blue')) return;
            await new Promise((r) => setTimeout(r, 1500));
            rootDoc = await Risuai.getRootDocument();
            if (!rootDoc) return;
            await styleEntryButton();
            styleTimer = setInterval(styleEntryButton, 2500);
        } catch (e) {
            console.log(`진입 버튼 스타일 적용 실패: ${e?.message ?? e}`);
        }
    })();

    await Risuai.onUnload(async () => {
        if (styleTimer) clearInterval(styleTimer);
        cancelRechecks();
        try {
            await Risuai.removeRisuScriptHandler('input', inputHandler);
            await Risuai.removeRisuScriptHandler('process', processHandler);
            await Risuai.removeRisuScriptHandler('output', outputHandler);
            await Risuai.removeRisuReplacer('beforeRequest', beforeRequestEntry);
            await Risuai.removeRisuReplacer('afterRequest', afterRequestEntry);
            if (button && button.id) await Risuai.unregisterUIPart(button.id);
        } catch (e) {
            /* ignore */
        }
    });

    await loadPrefs();
    await scanFlags();
    console.log('Lorebook Toggle 로드 완료');
})();
