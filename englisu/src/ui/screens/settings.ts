import { CAST_ART, SPRITES } from '../mascotAssets';
import { PLAN, mixOrder, planSetting } from '../../core/plan';
import { SHOP } from '../mascotAssets';
import { namedFriend } from '../../core/shop';
import { RP_LEXICON, WORD_LEXICON } from '../../core/lexiconData';
import { unmute } from '../../core/lexUser';
import { buildRequest } from '../../core/analysis';
import { CONFIG } from '../../core/config';
import { firstWeekReport } from '../../core/srs';
import { exportBackup, inspectBackup, mergeBackup, previewRestore } from '../../core/store';
import type { StorageChoice } from '../../core/types';
import { metersOf, shown, statusOf, type CareStatus } from '../../core/care';
import type { App } from '../app';
import { btn, h } from '../dom';
import { loadRecent, setSourceMode } from '../flows';
import { clearSourceNames, sourceMode } from '../../core/source';

import { DICT_NOTE } from '../dictNote';
import { methodCards } from '../methodCards';
declare const __VERSION__: string;

const WHERE: Record<StorageChoice, string> = { temp: '임시 (화면을 새로 열면 사라져요)', device: '이 기기에만', save: '리수 세이브와 함께' };

/** 돌봄 상태 한 줄(계산한 값만. 시간을 바꾸는 기능은 배포판에 없다) */
function careLine(app: App): string {
  const c = app.store.data.care;
  if (!c) return '돌봄: 아직 시작 전이에요. 홈을 열면 시작해요.';
  const now = app.store.clock().getTime();
  const st = statusOf(c, now);
  const m = metersOf(c, now);
  return `돌봄 상태 · 포만감 ${shown(m.full)} · 청결함 ${shown(m.clean)} · 즐거움 ${shown(m.fun)} · 활력 ${shown(m.energy)}${st.asleep ? (st.alone ? ' · 혼자 자는 중' : ' · 재우는 중') : ''} · 친밀도 ${c.bond?.pts || 0}점`;
}

/** 설정의 여섯 메뉴. 순서와 이름은 UI 전달본(THEMES.md)을 따른다. */
const MENUS = [
  ['learn', '학습과 난도', '내 실력 · 표현 찾기 · 최근 기록'],
  ['ai', 'AI 분석과 번역', '분석 방식 · 모델 · 사용량'],
  ['chat', '채팅과 개인정보', '출처 이름 · AI에 보낼 내용'],
  ['ingsu', '잉수와 친구들', '호칭 · 친구 이름 · 채팅의 작은 잉수'],
  ['theme', '화면 테마', ''],
  ['data', '저장과 백업', '저장 위치 · 복원 · 자료 관리'],
] as const;
type MenuId = (typeof MENUS)[number][0];
/** 기존 묶음 제목 → 메뉴, 그리고 검색에서 함께 찾을 말 */
const SECTION: Record<string, [MenuId, string]> = {
  '': ['learn', '내 실력 난도 진단 점검'],
  학습: ['learn', '하루 학습량 목표 복습 새 표현 총량'],
  '찾기 방식': ['ai', '분석 방식 내장 사전 AI 보완 폭넓게'],
  'AI 모델과 해설': ['ai', '모델 보조 메인 해설 예문 생략 절약'],
  '개인정보 보호': ['ai', '가릴 이름 무엇을 보내나요 전송'],
  'AI 사용량 · 비용': ['ai', '사용량 토큰 비용 예산'],
  '표현 찾기': ['learn', '사전 후보 낱말 단어'],
  '출처 이름': ['chat', '캐릭터 이름 별칭 개인정보'],
  잉수: ['ingsu', '별명 호칭 친구 이름 선물 알림 돌봄'],
  '채팅에 잉수 띄우기': ['ingsu', '작은 잉수 플로팅 권한 채팅 화면'],
  가져오기: ['chat', '현재 채팅 읽기 전송 범위'],
  '저장 위치': ['data', '기기 리수 저장 동기화'],
  화면: ['theme', '다크모드 다크 모드 어둡게 밝게 자동 밝기 색 테마 숲 달빛 딸기'],
  '최근 7일': ['learn', '기록 통계'],
  자료: ['data', '백업 복원 삭제 초기화 내보내기'],
};
/** 메뉴의 단색 선 그림(화면 색을 따른다) */
const MENU_ICON: Record<MenuId, string> = {
  learn: '<path d="M12 6.5C10 5 7 4.6 3.5 5v13c3.5-.4 6.500 0 8.500 1.500 2-1.500 5-1.900 8.500-1.500V5C17 4.600 14 5 12 6.500zM12 6.500v13"/><path d="M6.500 9h2.500M6.500 12h2.500"/>',
  ai: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L20 20M10.500 8v5M8 10.500h5"/>',
  chat: '<path d="M4 5.500h16v11H9l-4 3.500v-3.500H4z"/><path d="M8 9.500h8M8 12.500h5"/>',
  ingsu: '<circle cx="7" cy="9" r="1.700"/><circle cx="12" cy="6.500" r="1.700"/><circle cx="17" cy="9" r="1.700"/><path d="M12 11.500c-3 0-5.500 2.500-5.500 5 0 1.700 1.400 2.500 2.800 2.200 1-.2 1.700-.7 2.700-.7s1.700.5 2.700.7c1.400.3 2.800-.5 2.800-2.200 0-2.500-2.500-5-5.500-5z"/>',
  theme: '<path d="M6 3.500h12v17H6z"/><path d="M9 3.500v7l3-2 3 2v-7M6 17.500h12"/>',
  data: '<path d="M3.500 5h17v4h-17zM5 9v10.500h14V9M10 13h4"/>',
};
/** 설정 삽화의 배경(이미 들어 있는 서재 그림을 다시 쓴다) */
const HERO_BG: Record<string, string> = { moon: 'theme.astral', forest: 'theme.spring', berry: 'theme.picnic' };
const PALETTES = [['moon', '달빛', '#6945DA', '달빛 서재'], ['forest', '숲', '#245948', '숲의 서가'], ['berry', '딸기', '#A32C4D', '딸기 문구점']] as const;
/** 테마 카드와 미리보기의 배경(서재 그림을 다시 쓴다. 숲은 설정 전용 삽화) */
const THEME_BG: Record<string, string> = { moon: 'theme.astral', forest: 'theme.spring', berry: 'theme.picnic' };

export async function settings(app: App, params: Record<string, any> = {}): Promise<HTMLElement> {
  const data = app.store.data;
  const s = data.settings;
  const mode: 'local' | 'saver' | 'deep' = s.provider === 'off' ? 'local' : s.aiMode === 'saver' ? 'saver' : 'deep';
  const rerender = () => void app.render();
  const info = await app.host.describe();
  const week = firstWeekReport(data.sentences, data.reviews, app.store.today());
  const set = async (fn: () => void) => {
    fn();
    await app.save('settings');
    rerender();
  };

  const friends = (SHOP?.items || []).filter(i => i.category === 'friend' && i.enabled && i.id !== 'friend.none').map(item => {
    const current = namedFriend(item, s.friendNames);
    const field = h('input.field', { id: 'nick-' + item.id.replace('.', '-'), maxlength: 12, placeholder: item.name, value: current === item ? '' : current.name }) as HTMLInputElement;
    return { item, field };
  });
  /** 꼬마 친구 이름 짓기: 따로 열리는 창에서 여섯 이름을 적고 저장한다. 초기화하면 모두 기본 별명으로 돌아간다 */
  const openFriendNames = () =>
    app.sheet((close) => [
      h('div', { id: 'friend-names' }, h('h3', '꼬마 친구 이름 짓기'), h('p.muted', '각각 12자까지 적을 수 있어요. 비워 두면 기본 별명을 써요.')),
      friends.map(({ item, field }) => h('label.lab', `${item.species || item.name} · 기본 별명 ${item.name}`, field)),
      h(
        'div.row',
        { style: 'margin-top:14px' },
        btn('취소', close, 'grow'),
        btn(
          '저장',
          () => {
            const names: Record<string, string> = {};
            for (const { item, field } of friends) if (field.value.trim()) names[item.id] = Array.from(field.value.trim()).slice(0, 12).join('');
            close();
            set(() => (s.friendNames = Object.keys(names).length ? names : undefined));
          },
          'pri grow',
          { id: 'friend-names-save' },
        ),
      ),
      btn(
        '모두 기본 별명으로 초기화',
        async () => {
          if (!(await app.confirm('친구 이름을 초기화할까요?', '여섯 친구가 모두 기본 별명으로 돌아가요. 친구와 꾸미기, 학습 기록은 그대로예요.', '초기화', true))) return;
          close();
          set(() => (s.friendNames = undefined));
        },
        'block ghost danger',
        { id: 'friend-names-reset', style: 'margin-top:8px', disabled: Object.keys(s.friendNames || {}).length ? undefined : true },
      ),
    ]);
  const nick = h('input.field', { id: 'nickname', value: s.nickname || '', maxlength: 12, placeholder: '예: 도토리' }) as HTMLInputElement;
  // 하루 학습량: 총량(5 · 10 · 20 또는 1~30)과 그 안의 새 표현 몫. 복습은 나머지다.
  const plan = planSetting(s);
  const setPlan = (total: number, fresh: number) =>
    set(() => {
      const t = Math.max(PLAN.min, Math.min(PLAN.max, total));
      const f = Math.max(0, Math.min(t, fresh));
      if (f !== fresh && fresh === plan.fresh) app.toast(`하루 ${t}장에 맞춰 새 표현 몫도 ${f}장으로 줄였어요.`);
      s.dailyTotal = t;
      s.dailyNew = f;
    });
  const stepper = h(
    'div',
    { id: 'plan-set' },
    h('div.plan-row', PLAN.presets.map((n) => btn(`${n}장`, () => setPlan(n, plan.fresh), 'sm' + (plan.total === n ? ' pri' : ''), { id: `plan-${n}`, 'aria-pressed': String(plan.total === n) }))),
    h('div.plan-row', h('span.grow', '하루 총량'), btn('−', () => setPlan(plan.total - 1, plan.fresh), 'sm', { id: 'plan-total-dec', 'aria-label': '하루 총량 줄이기', disabled: plan.total <= PLAN.min ? true : undefined }), h('b', { id: 'plan-total', style: 'min-width:54px;text-align:center' }, `${plan.total}장`), btn('+', () => setPlan(plan.total + 1, plan.fresh), 'sm', { id: 'plan-total-inc', 'aria-label': '하루 총량 늘리기', disabled: plan.total >= PLAN.max ? true : undefined })),
    h('div.plan-row', h('span.grow', '그중 새 표현'), btn('−', () => setPlan(plan.total, plan.fresh - 1), 'sm', { id: 'plan-new-dec', 'aria-label': '새 표현 몫 줄이기', disabled: plan.fresh <= 0 ? true : undefined }), h('b', { id: 'plan-new', style: 'min-width:54px;text-align:center' }, `${plan.fresh}장`), btn('+', () => setPlan(plan.total, plan.fresh + 1), 'sm', { id: 'plan-new-inc', 'aria-label': '새 표현 몫 늘리기', disabled: plan.fresh >= plan.total ? true : undefined })),
    h('div.plan-sum', { id: 'plan-sum' }, plan.fresh === 0 ? `복습만 ${plan.review}장` : plan.review === 0 ? `새 표현만 ${plan.fresh}장` : `새 표현 ${plan.fresh}장 + 복습 ${plan.review}장`),
    h('div.tiny', { id: 'plan-order', 'aria-label': '나오는 순서' }, mixOrder(plan.review, plan.fresh).map((k) => (k === 'fresh' ? '새' : '복')).join(' ')),
  );

  const split = (v: string) => [...new Set(v.split(',').map((x) => x.trim()).filter(Boolean))];
  // 가릴 이름: 적는 중인 글자는 다른 설정을 바꿔 화면이 다시 그려져도 남는다. 전용 버튼을 눌러야 저장된다.
  const names = h('input.field', { id: 'mask-names', value: app.scratch.maskDraft ?? s.maskNames.join(', '), placeholder: '예: Alex, Mina', oninput: () => { app.scratch.maskDraft = names.value; delete app.scratch.maskSaved; delete app.scratch.maskFail; const el = document.querySelector('#mask-state'); if (el) el.textContent = nameDirty() ? '저장하지 않은 입력이 있어요' : ''; armGuard(); } }) as HTMLInputElement;
  const nameDirty = () => app.scratch.maskDraft !== undefined && split(app.scratch.maskDraft).join(',') !== s.maskNames.join(',');
  const saveNames = async (): Promise<boolean> => {
    const before = s.maskNames.slice();
    s.maskNames = split(names.value);
    if (!(await app.store.commit('settings'))) {
      // 저장 실패: 값은 되돌리고, 적던 글자와 이탈 보호는 그대로 둔다.
      s.maskNames = before;
      app.scratch.maskDraft = names.value;
      app.scratch.maskFail = true;
      delete app.scratch.saveMark; // 다른 묶음의 '저장했어요'가 실패와 함께 보이지 않게
      armGuard();
      await app.render();
      // 이름 입력란 · 오류 · 다시 저장할 단추가 함께 보이게 그 자리로 옮긴다.
      document.querySelector('#sec-privacy .lab')?.scrollIntoView({ block: 'start' });
      return false;
    }
    delete app.scratch.maskDraft;
    delete app.scratch.maskFail;
    app.scratch.maskSaved = true;
    app.guard = undefined;
    rerender();
    return true;
  };
  /** 저장하지 않은 이름이 있으면 화면을 떠나기 전에 묻는다 */
  const armGuard = () => {
    app.guard = !nameDirty()
      ? undefined
      : (go) => {
          app.sheet((close) => [
            h('h3', { id: 'mask-leave' }, '가릴 이름을 저장하지 않았어요'),
            h('p.muted', '저장하지 않고 나가면 방금 적은 이름은 사라져요.'),
            h('div.stack', btn('저장하고 나가기', async () => { close(); if (await saveNames()) go(); /* 실패하면 머문다(아래에 실패 안내) */ }, 'pri', { id: 'mask-leave-save' }), btn('저장하지 않고 나가기', () => (close(), delete app.scratch.maskDraft, go()), '', { id: 'mask-leave-drop' }), btn('계속 입력하기', close, 'ghost', { id: 'mask-leave-stay' })),
          ]);
          return false;
        };
  };
  /** 바꾸면 바로 저장되는 묶음: 저장 결과(저장했어요 / 저장하지 못했어요)를 그 묶음 아래에 알린다 */
  const saved = async (key: string, fn: () => void) => {
    const before = JSON.stringify(s);
    fn();
    const ok = await app.store.commit('settings');
    if (!ok) Object.assign(s, JSON.parse(before));
    app.scratch.saveMark = { key, ok, at: Date.now() };
    rerender();
  };
  const saveMark = (key: string) => {
    const m = app.scratch.saveMark;
    const recent = m && m.key === key && Date.now() - m.at < 6000;
    return h('p.tiny.save-mark' + (recent && !m.ok ? '.bad' : ''), { id: 'save-' + key, role: 'status' }, recent ? (m.ok ? '✓ 저장했어요' : '저장하지 못했어요. 이전 값으로 되돌렸어요.') : '바꾸면 바로 저장돼요');
  };
  const tags = h('input.field', { value: s.transTags.join(', '), placeholder: 'GigaTrans' }) as HTMLInputElement;

  /* ----- 백업·복원 ----- */
  const doExport = () => {
    const text = exportBackup(data, app.store.now());
    const name = `englisu-backup-${app.store.today()}.json`;
    app.sheet((close) => {
      const ta = h('textarea.field.sel-user', { readOnly: true, value: text, style: 'min-height:140px;font-size:12px' }) as HTMLTextAreaElement;
      return [
        h('h3', '백업'),
        h('p.muted', { id: 'backup-note' }, `백업에는 담은 원문과 번역이 그대로 들어가요(문장 ${data.sentences.length}개 · 카드 ${data.cards.length}장). 가릴 이름 목록, 호칭과 친구 이름, 잉수와 주고받은 편지도 글자 그대로 들어가요. 인증 정보와 분석 캐시는 넣지 않아요. 다른 사람과 공유할 때 주의해 주세요.`),
        h(
          'div.stack',
          btn(
            '파일로 내려받기',
            () => {
              try {
                const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
                const a = h('a', { href: url, download: name }) as HTMLAnchorElement;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 4000);
              } catch {
                app.toast('내려받기가 막혀 있어요. 아래 내용을 복사해 주세요.');
              }
            },
            'pri block',
          ),
          btn(
            '내용 전체 선택',
            () => {
              ta.focus();
              ta.select();
              try {
                document.execCommand('copy');
                app.toast('복사했어요.');
              } catch {
                /* 선택만 해 둔다 */
              }
            },
            'block',
          ),
          ta,
          btn('닫기', close, 'block ghost'),
        ),
      ];
    });
  };

  const doImport = () =>
    app.sheet((close) => {
      const ta = h('textarea.field', { placeholder: '백업 JSON 을 붙여넣거나 파일을 골라 주세요', style: 'font-size:12px' }) as HTMLTextAreaElement;
      const out = h('div');
      const file = h('input', {
        type: 'file',
        accept: '.json,application/json',
        style: 'margin:8px 0',
        onchange: async (e: Event) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (f) ta.value = await f.text();
          check();
        },
      });
      const check = () => {
        if (!ta.value.trim()) return;
        const r = inspectBackup(ta.value, data);
        if (!r.ok || !r.file) {
          out.replaceChildren(h('div.banner.bad', r.error || '읽을 수 없는 파일이에요.', h('div', '기존 자료는 바꾸지 않았어요.')));
          return;
        }
        // (1.81.2) 미리보기: 실제로 합쳤을 때 달라지는 수를 사본에 합쳐 보고 적는다(지금 자료는 아직 그대로다).
        const pv = previewRestore(data, r.file);
        const arrow = ([a, b]: [number, number], unit: string) => (a === b ? `${a}${unit} (그대로)` : `${a}${unit} → ${b}${unit}`);
        out.replaceChildren(
          h(
            'div.card.flat',
            { id: 'restore-preview', 'data-mode': pv.mode },
            h('div.kv', h('span', '복원 방식'), h('b', { id: 'rp-mode' }, pv.mode === 'move' ? '새 기기로 옮기기' : '지금 자료에 합치기')),
            h('div.kv', h('span', '형식 버전'), h('b', `v${r.formatVersion}${r.formatVersion! < CONFIG.formatVersion ? ' (이전 형식)' : ''}`)),
            h('div.kv', h('span', '문장'), h('b', { id: 'rp-sentences' }, `${pv.sentences}개 추가 · 겹침 ${r.counts!.sentences - pv.sentences}개`)),
            h('div.kv', h('span', '카드'), h('b', { id: 'rp-cards' }, `${pv.cards}장 추가 · 겹침 ${pv.cardsSame}장`)),
            h('div.kv', h('span', '복습 기록'), h('b', { id: 'rp-reviews' }, `${pv.reviews}건 추가 · 건너뜀 ${pv.reviewsSkipped}건`)),
            pv.cardsSame ? h('div.kv', h('span', '겹치는 카드의 일정'), h('b', { id: 'rp-sched' }, pv.schedules ? `${pv.schedules}장은 백업의 일정으로` : '지금 기기의 일정 그대로')) : null,
            h('div.kv', h('span', '도토리'), h('b', { id: 'rp-acorns' }, arrow(pv.acorns, '알'))),
            h('div.kv', h('span', '옷'), h('b', { id: 'rp-outfits' }, arrow(pv.outfits, '벌'))),
            h('div.kv', h('span', '친구'), h('b', { id: 'rp-friends' }, arrow(pv.friends, '명'))),
            h('div.kv', h('span', '간식'), h('b', { id: 'rp-snacks' }, arrow(pv.snacks, '개'))),
            h('div.kv', h('span', '추억'), h('b', { id: 'rp-memories' }, arrow(pv.memories, '개'))),
            h('div.kv', h('span', '친밀도'), h('b', { id: 'rp-bond' }, arrow(pv.bond, '점'))),
            h('div.kv', h('span', '가릴 이름'), h('b', { id: 'rp-mask' }, pv.maskNames ? `${pv.maskNames}개 추가` : '추가 없음')),
            h('div.kv', h('span', '진단 결과'), h('b', r.hasLevel ? '있음' : '없음 (만들지 않아요)')),
            h(
              'div.tiny',
              { id: 'rp-rule', style: 'margin-top:6px' },
              pv.mode === 'move'
                ? '이 기기에는 아직 학습 기록이 없어요. 백업의 카드 · 기록 · 잉수의 상태와 간식을 그대로 옮겨요.'
                : '겹치는 문장과 카드의 내용은 지금 기기의 것을 남겨요. 복습 기록은 빠진 것만 더하고, 겹치는 카드의 복습 일정은 더 최근에 푼 쪽을 남겨요. 도토리와 친밀도는 더하지 않고 큰 쪽을 남겨요.',
            ),
          ),
          btn(
            '복원하기',
            async () => {
              await app.ensureStorage();
              const n = mergeBackup(data, r.file!);
              // 설정도 저장한다(비어 있던 호칭 · 친구 이름, 가릴 이름을 백업에서 채웠을 수 있다).
              await app.save('core', 'reviews', 'level', 'settings');
              close();
              app.toast(`문장 ${n.sentences}개 · 카드 ${n.cards}장 · 복습 기록 ${n.reviews}건을 더했어요.${n.maskNames ? ` 가릴 이름 ${n.maskNames}개도 더했어요. 설정에서 확인해 주세요.` : ''}`, 4200);
              rerender();
            },
            'pri block',
            { id: 'restore-go' },
          ),
        );
      };
      return [h('h3', '복원'), h('p.muted', '복원 전에 형식과 버전을 검사해요. 손상된 파일은 기존 자료를 바꾸지 않고 거절해요.'), file, ta, btn('검사하기', check, 'block', { style: 'margin:10px 0' }), out];
    });

  /* ----- 연동 시험표 ----- */
  const probe = async () => {
    const r = await loadRecent(app);
    app.sheet((close) => {
      if ('error' in r) return [h('h3', '현재 채팅 읽기'), h('p.muted', r.error), btn('닫기', close, 'block')];
      const roles = r.chat.messages.map((m) => m.role);
      return [
        h('h3', '현재 채팅 읽기 (읽기 전용)'),
        h(
          'div.card.flat',
          h('div.kv', h('span', '메시지'), h('b', `${roles.length}개 (캐릭터 ${roles.filter((x) => x === 'char').length})`)),
          h('div.kv', h('span', '마지막 발화'), h('b', roles.length ? (roles[roles.length - 1] === 'char' ? '캐릭터' : '사용자') : '-')),
          h('div.kv', h('span', '생성 중'), h('b', r.chat.streaming ? '예' : '아니오')),
          h('div.kv', h('span', '번역 캐시 일치'), h('b', `${Object.keys(r.chat.translations || {}).length}건`)),
        ),
        r.recent.answers.map((a, i) =>
          h('div.card.flat', h('div.tiny', `최근 ${i + 1}번째 답변`), h('div.kv', h('span', '영어 문장'), h('b', `${a.enSentences.length}개`)), h('div.kv', h('span', '한국어 문장'), h('b', `${a.koSentences.length}개`)), h('div.kv', h('span', '묶음'), h('b', [...new Set(a.groups.map((g) => g.kind))].join(', ') || '-')), h('div.kv', h('span', '경계 불명 / 제외 구역'), h('b', `${a.ambiguous ? '예' : '아니오'} / ${a.excluded}`))),
        ),
        h('p.tiny', '본문은 여기 표시하지 않고 개수만 보여줘요. 채팅은 읽기만 하고 바꾸지 않아요.'),
        btn('닫기', close, 'block'),
      ];
    });
  };

  const menu: MenuId | 'all' | undefined = params.menu;
  const page = h(
    'div',
    { style: 'display:flex;flex-direction:column;height:100%;min-height:0' },
    menu && menu !== 'all' ? app.header(MENUS.find((m) => m[0] === menu)![1], { back: true }) : app.header('설정'),
    h(
      'main.fade',
      h('div.list', h('button.item', { type: 'button', onclick: () => app.go('myLevel') }, h('div.grow', h('div.t', '내 실력'), h('div.s', '영역별 추천 난도 · 진단 · 짧은 점검 · 난도 고정')), '›')),

      h('div.sec', '학습'),
      h('div.card', h('div.ko.lead', '하루 학습량'), h('div.muted', '복습과 새 표현을 합친 장수예요. 복습이 밀려도 새 표현 몫은 꼭 나와요. 카드가 모자란 날은 가능한 만큼만 풀어도 목표 달성이에요.'), stepper),

      // AI 분석과 번역(L23): 찾기 방식 / AI 모델과 해설 / 개인정보 보호 / AI 사용량 · 비용. 방식 · 모델 · 해설은 바꾸면 바로 저장된다.
      h('div.sec', '찾기 방식'),
      h(
        'div.card',
        { id: 'sec-method' },
        methodCards(mode, !!app.host.provider, (m) => saved('method', () => (m === 'local' ? (s.provider = 'off') : ((s.provider = 'risu'), (s.aiMode = m), (s.saverAsked = true))))),
        h('p.tiny', { id: 'ai-mode-note', style: 'margin:8px 0 0' }, mode === 'local' ? '한영 보기, 직접 담기, 뜻 확인, 복습은 그대로 쓸 수 있어요.' : '보내기 전에 항상 내용을 확인해요. 켜 둔 것만으로는 아무것도 보내지 않아요.'),
        saveMark('method'),
      ),
      // 사전만 쓸 때는 AI 전용 옵션(모델 · 해설)을 숨긴다.
      mode === 'local' ? null : h('div.sec', 'AI 모델과 해설'),
      mode === 'local'
        ? null
        : h(
            'div.card',
            { id: 'sec-model' },
            h(
              'div.seg',
              { id: 'ai-model' },
              h('button' + (s.modelMode === 'sub' ? '.on' : ''), { type: 'button', onclick: () => saved('model', () => (s.modelMode = 'sub')) }, '리수 보조 모델'),
              h('button' + (s.modelMode === 'main' ? '.on' : ''), { type: 'button', onclick: () => saved('model', () => (s.modelMode = 'main')) }, '리수 메인 모델'),
            ),
            h('p.muted', { style: 'margin:10px 0 0' }, `리수 설정 → 채팅 봇 → 모델에서 고른 ${s.modelMode === 'main' ? '‘모델’' : '‘보조 모델’'}을 그대로 써요. 따로 연결할 것은 없어요. 모델에 따라 비용이 들 수 있어요. 표현 고르기는 가벼운 작업이라 보조 모델을 권해요.`),
            h(
              'button.row',
              { type: 'button', id: 'ai-lean', class: s.aiLean ? 'on' : '', style: 'padding:10px 0 0;width:100%;text-align:left', onclick: () => saved('model', () => (s.aiLean = !s.aiLean)) },
              h('span.check', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' }),
              h('span', '해설·추가 예문 생략'),
            ),
            h('p.tiny', { id: 'ai-lean-note', style: 'margin:4px 0 0' }, '켜면 예상 오답 설명과 추가 예문을 요청하지 않아요. 답이 짧아져 요청이 가벼워지고, 대신 풀이 화면의 해설이 줄어요.'),
            h('div.tiny', { style: 'margin-top:6px' }, '문제 풀이, 힌트, 틀린 곳 고치기는 AI 없이 기기에서 해요. 분석을 한 번 받은 뒤에는 추가 요청이 없어요.'),
            saveMark('model'),
          ),
      h('div.sec', '개인정보 보호'),
      h(
        'div.card',
        { id: 'sec-privacy' },
        h(
          'details.fold',
          h('summary', '무엇을 보내나요?'),
          h('p.muted', '‘AI로 고르기’나 ‘분석하기’를 누른 때에만, 승인한 문장만 한 번에 보내요. 채팅을 열거나 답변이 생성됐다고 보내지 않아요. 캐릭터 카드·다른 메시지·로어북·프로필은 넣지 않고, 사용량 추적이나 본문 로그도 남기지 않아요.'),
          h('div.tiny', '가상 예문으로 만든 요청 본문 예시'),
          h('div.pre', buildRequest('recommend', [{ n: 'c1', en: 'He let out a sigh and put the phone down.' }], 'A2', false).map((m) => `[${m.role}]\n${m.content}`).join('\n\n')),
        ),
        h('label.lab', { for: 'mask-names' }, '항상 가릴 이름 (쉼표로 구분)'),
        names,
        // 오류와 상태는 입력란 바로 아래, 저장 단추 위에 둔다(실패했을 때 입력 · 오류 · 단추가 한 화면에 들어오게).
        h('div.tiny.mask-state' + (app.scratch.maskFail ? '.bad' : ''), { id: 'mask-state', role: 'status' }, app.scratch.maskFail ? '저장하지 못했어요. 적은 이름은 그대로 두었어요. 다시 시도해 주세요.' : nameDirty() ? '저장하지 않은 입력이 있어요' : app.scratch.maskSaved ? '저장했어요' : ''),
        h('div.row', { style: 'margin-top:8px;align-items:center' }, btn(app.scratch.maskFail ? '다시 저장' : '가릴 이름 저장', () => void saveNames(), 'sm' + (app.scratch.maskFail ? ' pri' : ''), { id: 'mask-save' })),
        h('p.tiny', { style: 'margin:6px 0 0' }, '이름은 이 버튼을 눌러야 저장돼요. AI에 보내는 문장에서 이 이름들을 가려요.'),
      ),
      h('div.sec', 'AI 사용량 · 비용'),
      h('div.list', h('button.item', { type: 'button', id: 'open-usage', onclick: () => app.go('usage') }, h('div.grow', h('div.t', 'AI 사용량'), h('div.s', '요청 기록 · 단가와 예산 · 오류 진단')), '›')),
      // L24: 내장 사전을 어떻게 만들었는지 알린다(AI 분석과 번역 설정의 맨 아래. 문제마다 되풀이하지 않는다).
      h('p.dict-note', { id: 'dict-ai-note' }, DICT_NOTE),

      h('div.sec', '표현 찾기'),
      h(
        'div.card',
        { id: 'lex-card' },
        h('div.tiny', { id: 'lex-info' }, `표현 ${RP_LEXICON.entries}개와 낱말 ${WORD_LEXICON.entries}개로 기기에서 찾아요. 찾을 때 외부로 보내는 것은 없어요. 내가 적은 뜻 ${data.lexUser?.senses.length || 0}개 · 다시 묻지 않기로 한 표현 ${data.lexUser?.muted.length || 0}개(방마다 따로 둬요).`),
        // 내 사전: 방마다 남긴 뜻을 보고 고치고 지운다.
        btn(`내 사전 열기 · 뜻 ${data.lexUser?.senses.length || 0}개`, () => app.go('mydict'), 'block', { id: 'mydict-open', style: 'margin-top:10px' }),
        data.lexUser?.muted.length
          ? h('div.row', { style: 'margin-top:8px' }, btn('다시 묻지 않기 모두 되돌리기', () => set(() => void unmute(data)), 'sm', { id: 'lex-unmute' }))
          : null,
      ),
      h('div.sec', '출처 이름'),
      h(
        'div.card',
        { id: 'src-card' },
        h(
          'div.seg',
          { id: 'src-mode' },
          (['read', 'alias', 'hide'] as const).map((m) =>
            h('button' + (sourceMode(s) === m ? '.on' : ''), { type: 'button', 'data-mode': m, onclick: async () => (await setSourceMode(app, m), void app.render()) }, { read: '읽어서 적기', alias: '직접 붙이기', hide: '숨기기' }[m]),
          ),
        ),
        h(
          'p.tiny',
          { id: 'src-info', style: 'margin-top:8px' },
          {
            read: '채팅에서 문장을 담을 때 그 채팅의 캐릭터 이름과 채팅방 이름을 함께 적어요. 이때 리수가 캐릭터 정보를 통째로 건네주는데, 잉글리수는 이름 한 줄만 적고 나머지는 두지 않아요.',
            alias: '리수에서 이름을 읽지 않아요. 단어장에서 표현을 눌러 별칭을 직접 붙일 수 있어요.',
            hide: '출처 이름을 보여 주지도, 읽지도 않아요. 이미 적어 둔 이름은 지워지지 않고 숨겨져요.',
          }[sourceMode(s)],
        ),
        h('p.tiny', '출처 이름은 이 기기의 학습 자료와 백업 파일에만 들어가요. 자랑 카드와 AI 요청에는 넣지 않아요.'),
        data.sentences.filter((x) => x.srcName || x.srcRoom).length
          ? h(
              'div.row',
              { style: 'margin-top:8px' },
              btn(`적어 둔 출처 이름 지우기 (문장 ${data.sentences.filter((x) => x.srcName || x.srcRoom).length}개)`, async () => {
                if (!(await app.confirm('출처 이름을 모두 지울까요?', '문장과 카드, 학습 기록은 그대로 있어요. 지운 이름은 되돌릴 수 없어요.', '지우기', true))) return;
                clearSourceNames(data);
                await app.save('core');
                void app.render();
              }, 'sm', { id: 'src-clear' }),
            )
          : null,
      ),
      h('div.sec', '잉수'),
      h(
        'div.card',
        { id: 'care-card' },
        // 방의 첫 만남 안내를 다시 본다(안내만 다시 보여 준다. 기록 · 친밀도는 바뀌지 않는다).
        h('div.row', { style: 'margin-bottom:12px' }, h('div.grow', h('div.ko.lead', { style: 'margin:0' }, '잉수 사용법 다시 보기'), h('div.tiny', '방에서 "머리를 톡 눌러 줄래?" 안내를 다시 보여 줘요.')), btn('보기', async () => ((app.scratch.meetReplay = true), s.meetGuideOff && (await set(() => (s.meetGuideOff = false))), app.go('care')), 'sm', { id: 'meet-replay' })),
        h('label.lab', { style: 'margin-top:0' }, '잉수가 부를 이름 (선택)'),
        nick,
        h('div.tiny', '직접 적은 이름만 써요. 비워 두면 호칭 없이 말해요.'),
        btn('호칭 저장', () => set(() => {
          // 화면의 글자 수 제한과 별개로, 저장할 때도 12자로 자른다.
          s.nickname = Array.from(nick.value.trim()).slice(0, 12).join('') || undefined;
        }), 'sm', { id: 'nick-save', style: 'margin-top:8px' }),
        h('label.row', { style: 'margin-top:12px;gap:8px;align-items:center' }, h('input', { type: 'checkbox', id: 'gift-popup', checked: (s.giftPopup ?? CONFIG.features.giftPopupDefault) ? true : undefined, onchange: (e: Event) => set(() => (s.giftPopup = (e.target as HTMLInputElement).checked)) }), h('span', '선물이 도착하면 알림 창 자동으로 보기')),
        h('p.tiny', { style: 'margin:4px 0 0' }, '꺼 두면 잉수의 방에서 선물 상자를 눌러 열어요.'),
        h('div.tiny', '꺼도 잉수의 방 방석 옆 상자를 눌러 열 수 있어요.'),
        friends.length ? btn(`꼬마 친구 이름 짓기${Object.keys(s.friendNames || {}).length ? ` · ${Object.keys(s.friendNames || {}).length}마리 지음` : ''}`, openFriendNames, 'block', { id: 'friend-names-open', style: 'margin-top:12px' }) : null,
        h('div.tiny', { id: 'care-debug', style: 'margin-top:8px' }, careLine(app)),
        // 시간이 지나야 보이는 모습을 바로 본다. 저장된 돌봄 시각은 건드리지 않고 홈 화면에서 1분 동안만 그렇게 그린다.
        h('div.ko', { style: 'margin-top:12px;font-weight:700' }, '모습 미리 보기'),
        h('div.tiny', '시간이 지나야 나오는 모습을 홈에서 1분 동안 보여 줘요. 돌봄 기록은 바뀌지 않아요.'),
        h(
          'div.row',
          { id: 'care-preview-btns', style: 'flex-wrap:wrap;gap:6px;margin-top:8px' },
          CARE_PREVIEWS.map(([label, status]) =>
            btn(label, () => {
              app.scratch.carePreview = { status, label, until: Date.now() + 60000 };
              delete app.scratch.care; // 진행 중이던 동작·대사를 비우고 새로 그린다
              app.tab('today');
            }, 'sm'),
          ),
        ),
      ),

      h('div.sec', '채팅에 잉수 띄우기'),
      floatCard(app),

      h('div.sec', '가져오기'),
      h('div.card', h('label.lab', { style: 'margin-top:0' }, '번역 플러그인 태그 이름 (쉼표로 구분)'), tags, h('div.tiny', { style: 'margin-top:6px' }, '태그 이름으로 원문을 정하지 않고 안팎의 실제 언어를 확인해요.'), h('div.row', { style: 'margin-top:8px' }, btn('저장', () => set(() => (s.transTags = split(tags.value).map((t) => t.replace(/[^\w-]/g, '')).filter(Boolean))), 'sm'), btn('현재 채팅 읽기 시험', probe, 'sm ghost'))),

      h('div.sec', '저장 위치'),
      h(
        'div.card',
        h('div.kv', h('span', '지금'), h('b', WHERE[app.store.choice])),
        h('div.kv', h('span', '실행 환경'), h('b', `${info.platform} · ${info.saveMethod}`)),
        info.syncNote ? h('div.tiny', info.syncNote) : null,
        h(
          'div.row.wrap',
          { style: 'margin-top:10px' },
          (['device', 'save'] as const).map((c) =>
            btn(
              WHERE[c],
              async () => {
                if (app.store.choice === c) return;
                s.savedNoticeShown = true;
                const ok = await app.store.chooseStorage(c);
                app.toast(ok ? `${WHERE[c]} 보관해요.` : '아직 저장되지 않았어요. 백업 후 정리해 주세요.');
                rerender();
              },
              'sm' + (app.store.choice === c ? ' pri' : ''),
            ),
          ),
        ),
        h('div.tiny', { style: 'margin-top:8px' }, '전체 채팅은 저장하지 않고, 고른 문장 사본만 보관해요. 채팅을 지워도 학습 사본은 남아요.'),
      ),

      h('div.sec', { id: 'sec-screen' }, '화면'),
      h(
        'div.card',
        { id: 'theme-card' },
        // 테마 B: 큰 미리보기 → 삽화 카드 세 장 → 밝기. 고르면 바로 입히고 저장한다(방 · 옷 · 친구 · 학습 기록은 그대로).
        (() => {
          const cur = s.palette || 'moon';
          const bg = (id: string) => (id === 'forest' && SHOP?.ui?.setForest ? SHOP.ui.setForest : SHOP?.items.find((i) => i.id === THEME_BG[id])?.uri || '');
          const su = SPRITES.idle?.uri || '';
          const pal = SHOP?.items.find((i) => i.id === 'friend.hedge')?.uri || '';
          const pick = async (id: 'moon' | 'forest' | 'berry') => {
            if ((s.palette || 'moon') === id) return;
            await set(() => (s.palette = id));
            app.applyPalette();
          };
          const ICON_MODE: Record<string, string> = { auto: '◐', light: '☀', dark: '☾' };
          return [
            // 큰 미리보기: 설정 전용 예시다. 누를 수 없고, 학습을 시작하거나 기록을 바꾸지 않는다.
            h(
              'div.tb-preview',
              { id: 'theme-preview', role: 'img', 'aria-label': `${PALETTES.find((x) => x[0] === cur)![3]} 테마 미리보기. 예시 화면이에요.` },
              h('span.tb-tag', { 'aria-hidden': 'true' }, '미리보기'),
              h('div.tb-art', { 'aria-hidden': 'true', style: `background-image:url("${bg(cur)}")` }, h('i.tb-su', { style: `background-image:url("${su}")` }), h('i.tb-pal', { style: `background-image:url("${pal}")` })),
              h(
                'div.tb-body',
                { 'aria-hidden': 'true' },
                h('div.row', h('b.grow', '오늘의 학습'), h('b', { style: 'color:var(--pri)' }, '2 / 5장')),
                h('div.bar', { style: 'margin-top:6px' }, h('i', { style: 'width:40%' })),
                h('div.btn.pri.big.tb-btn', '이어 풀기 · 3장 남음'),
              ),
            ),
            h('div.ko.lead', { id: 'theme-pal-title', style: 'margin-top:16px' }, '테마 선택'),
            h(
              'div.tb-cards',
              { id: 'palette', role: 'radiogroup', 'aria-label': '테마 선택' },
              PALETTES.map(([id, , , full]) =>
                h(
                  'button.tb-card' + (cur === id ? '.on' : ''),
                  { type: 'button', id: `pal-${id}`, role: 'radio', 'aria-checked': String(cur === id), 'aria-label': `${full}${cur === id ? ', 선택됨' : ''}`, onclick: () => void pick(id) },
                  h('span.tb-thumb', { 'aria-hidden': 'true', style: `background-image:url("${bg(id)}")` }, h('i.tb-su', { style: `background-image:url("${su}")` })),
                  h('span.tb-name', full),
                  cur === id ? h('span.tb-check', { 'aria-hidden': 'true' }, '✓') : null,
                ),
              ),
            ),
            h('p.tiny', { id: 'theme-keep', style: 'margin:8px 0 0' }, '잉수의 방과 입고 있는 옷은 그대로예요.'),
            h('div.ko.lead', { id: 'theme-mode-title', style: 'margin-top:16px' }, '밝기'),
            h(
              'div.tb-mode',
              { id: 'theme-mode', role: 'radiogroup', 'aria-label': '밝기' },
              (['auto', 'light', 'dark'] as const).map((t) =>
                h('button' + (s.theme === t ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(s.theme === t), onclick: async () => (await set(() => (s.theme = t)), void app.applyTheme()) }, h('span', { 'aria-hidden': 'true' }, ICON_MODE[t] + ' '), { auto: '자동', light: '밝게', dark: '어둡게' }[t]),
              ),
            ),
            // 자동일 때만 무엇을 따르는지 알려 준다(판정과 저장값은 그대로다).
            s.theme === 'auto' ? h('p.tiny', { id: 'theme-auto-note', style: 'margin:8px 0 0' }, '자동을 선택하면 리수의 밝기 설정을 따라가요.') : null,
          ];
        })(),
      ),

      h('div.sec', '최근 7일'),
      h('div.card', h('div.kv', h('span', '문장을 담은 날'), h('b', `${week.savedDays}일`)), h('div.kv', h('span', '다시 열어 푼 날'), h('b', `${week.solvedDays}일`)), h('div.kv', h('span', '복습에서 힌트 없이 맞힌 수'), h('b', `${week.recallCorrect} / ${week.recallTotal}`)), h('div.tiny', '이 기록은 기기 안에서만 계산해요.')),

      h('div.sec', '자료'),
      h(
        'div.stack',
        btn('백업 만들기', doExport, 'block'),
        btn('복원하기', doImport, 'block'),
        btn(
          '전체 삭제',
          async () => {
            if (!(await app.confirm('잉글리수 자료를 모두 지울까요?', `문장 ${data.sentences.length}개, 카드 ${data.cards.length}장, 복습 기록 ${data.reviews.length}건, 진단·통계·설정이 지워져요. 원본 채팅은 그대로예요. 되돌릴 수 없어요.`, '모두 삭제', true))) return;
            await app.store.wipe();
            await app.float?.wipe(); // 배너 설정까지 지운다
            app.scratch = {};
            app.stack = [{ name: 'welcome' }];
            app.toast('모두 지웠어요.');
            rerender();
          },
          'block danger',
        ),
      ),
      h('p.dict-note.center', { id: 'about-dict-note', style: 'margin-top:20px' }, DICT_NOTE),
      h('p.tiny.center', { style: 'margin-top:8px' }, `EngliSu v${typeof __VERSION__ === 'string' ? __VERSION__ : 'dev'} · 자료 형식 v${CONFIG.formatVersion} · ${CONFIG.promptVersion} · MIT`),
    ),
  );

  /* ----- 여섯 메뉴와 검색: 만들어 둔 묶음들을 메뉴별로 나눠 보여 준다(묶음의 내용과 동작은 그대로다) ----- */
  const main = page.querySelector('main')!;
  const groups: { title: string; menu: MenuId; words: string; nodes: Node[] }[] = [{ title: '', menu: 'learn', words: SECTION[''][1], nodes: [] }];
  for (const n of [...main.childNodes]) {
    if (n instanceof HTMLElement && n.classList.contains('sec')) {
      const title = n.textContent || '';
      const [m, words] = SECTION[title] || ['data', ''];
      groups.push({ title, menu: m, words, nodes: [] });
    }
    groups[groups.length - 1].nodes.push(n);
  }
  const show = (list: typeof groups) => list.flatMap((g) => g.nodes);
  if (menu === 'all') return page;
  if (menu) {
    main.replaceChildren(...show(groups.filter((g) => g.menu === menu)));
    return page;
  }
  const themeNow = `${PALETTES.find((x) => x[0] === (s.palette || 'moon'))![1]} · ${{ auto: '자동', light: '밝게', dark: '어둡게' }[s.theme]}`;
  const index = h(
    'div.set-list',
    { id: 'set-menus' },
    MENUS.map(([id, name, sub]) => h('button.set-menu', { type: 'button', id: `menu-${id}`, onclick: () => app.go('settings', { menu: id }) }, h('span', { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${MENU_ICON[id]}</svg>` }), h('div.grow', h('div.t', name), h('div.s', id === 'theme' ? themeNow : sub)), h('span.go', { 'aria-hidden': 'true' }, '›'))),
  );
  const ps = planSetting(s);
  const shortcut = h(
    'div',
    h('div.set-sec', '학습 계획'),
    h('button.set-plan', { type: 'button', id: 'set-plan', onclick: () => app.go('settings', { menu: 'learn' }) }, h('i.ring', { 'aria-hidden': 'true', style: `--p:${Math.round((ps.fresh / Math.max(1, ps.total)) * 100)}%` }), h('div.grow', h('div.t', '하루 학습량'), h('div.s', ps.fresh === 0 ? `복습만 ${ps.review}장` : ps.review === 0 ? `새 표현만 ${ps.fresh}장` : `새 표현 ${ps.fresh}장 · 복습 ${ps.review}장`)), h('b', `총 ${ps.total}장`), h('span.go', { 'aria-hidden': 'true', style: 'color:var(--ink2);font-weight:900' }, '›')),
    h('div.set-sec', '모든 설정'),
  );
  // 삽화: 화면 색에 맞는 서재 그림 위에 고슴도치 · 잉수 · 양이 앉는다. 실제 보유 · 착용 · 친구 선택과 무관한 그림이다.
  const pal = s.palette || 'moon';
  const art = (id: string) => SHOP?.items.find((i) => i.id === id)?.uri || '';
  const hero = h(
    'div.set-hero',
    // 숲은 설정 전용 삽화(창이 보이게 왼쪽을 살린다)를 쓴다. 달빛과 딸기는 서재 그림을 다시 쓴다.
    { id: 'set-hero', 'data-palette': pal, style: `background-image:url("${pal === 'forest' && SHOP?.ui?.setForest ? SHOP.ui.setForest : art(HERO_BG[pal])}")` },
    h('h1', '설정'),
    h('div.set-cast', { 'aria-hidden': 'true' }, h('i.pal', { style: `background-image:url("${art('friend.hedge')}")` }), h('i.su', { 'data-su': pal === 'berry' ? 'strawberry' : 'reading', style: `background-image:url("${pal === 'berry' ? CAST_ART.strawberry || '' : SPRITES.reading?.uri || SPRITES.idle?.uri || ''}")` }), h('i.pal', { style: `background-image:url("${art('friend.lamb')}")` })),
  );
  const results = h('div', { id: 'set-results' });
  const search = h('input.set-search', {
    id: 'set-search',
    type: 'search',
    placeholder: '설정 검색',
    'aria-label': '설정 검색',
    value: app.scratch.setQuery || '',
    oninput: () => {
      app.scratch.setQuery = search.value;
      filter();
    },
  }) as HTMLInputElement;
  // 입력란은 다시 만들지 않는다(입력 중인 글자와 커서를 지킨다). 아래 결과만 바꾼다.
  const filter = () => {
    const q = search.value.trim().toLowerCase().replace(/\s+/g, '');
    // 검색하는 동안에는 삽화를 접는다. 삽화가 보일 때는 삽화의 큰 '설정'이 제목이고 위쪽 줄에는 앱 이름을 적는다.
    hero.style.display = q ? 'none' : '';
    const top = page.querySelector('header.top h1') as HTMLElement | null;
    const label = top?.querySelector('span:not(.logo)');
    if (top && label) {
      label.textContent = q ? '설정' : '잉글리수';
      // 화면의 제목(h1)은 하나만: 삽화가 보이는 동안 위쪽 줄은 제목 구실을 하지 않는다.
      if (q) top.removeAttribute('role');
      else top.setAttribute('role', 'presentation');
    }
    if (!q) return results.replaceChildren(shortcut, index);
    const hit = groups.filter((g) => (g.title + g.words + g.nodes.map((n) => n.textContent).join('')).toLowerCase().replace(/\s+/g, '').includes(q));
    results.replaceChildren(...(hit.length ? show(hit) : [h('p.muted', { id: 'set-none', style: 'margin-top:14px' }, '찾는 설정이 없어요. 다른 말로 찾아 보세요.')]));
  };
  main.replaceChildren(hero, search, results);
  // 첫 화면의 머리줄은 삽화와 바로 맞닿는다(숲: 연둣빛 머리줄). 하위 메뉴와 다른 탭에는 쓰지 않는다.
  page.classList.add('set-index');
  page.setAttribute('data-set-palette', pal);
  filter();
  return page;
}


const FLOAT_STATUS: Record<string, string> = {
  off: '꺼져 있어요.',
  on: '켜져 있어요. 채팅 화면에서 잉수를 끌어 옮기거나, 길게 눌러 접기·오늘 그만 보기·끄기를 고를 수 있어요.',
  unsupported: '이 리수에서는 쓸 수 없어요. 메뉴의 잉글리수 버튼으로 여는 방법은 그대로예요.',
  denied: '권한을 받지 못해서 꺼 두었어요. 잉글리수의 다른 기능은 그대로 쓸 수 있어요.',
  reapprove: '잉글리수가 업데이트돼서 멈췄어요. 다시 켜면 리수가 권한을 한 번 더 물어볼 수 있어요.',
  error: '리수 화면에 잉수를 놓지 못했어요. 리수가 바뀌었을 수 있어요. 메뉴의 잉글리수 버튼은 그대로 쓸 수 있어요.',
};

/** 채팅 화면에서 잉수가 보였는지, 안 보였다면 왜인지 */
/** 모습 미리 보기 목록: 이름과 그때의 돌봄 상태 */
const CARE_PREVIEWS: [string, CareStatus][] = [
  ['배고픔 (12시간)', { hunger: 1, dirt: 0, tired: 0, asleep: false }],
  ['많이 배고픔 (24시간)', { hunger: 2, dirt: 0, tired: 0, asleep: false }],
  ['꼬질 (24시간)', { hunger: 0, dirt: 1, tired: 0, asleep: false }],
  ['많이 꼬질 (48시간)', { hunger: 0, dirt: 2, tired: 0, asleep: false }],
  ['꼬질하고 배고픔', { hunger: 1, dirt: 2, tired: 0, asleep: false }],
  ['졸림 (24시간)', { hunger: 0, dirt: 0, tired: 1, asleep: false }],
  ['지침 (48시간)', { hunger: 0, dirt: 0, tired: 2, asleep: false }],
  ['깊은 잠 (72시간)', { hunger: 0, dirt: 0, tired: 3, asleep: false }],
];

const FLOAT_WHY: Record<string, string> = {
  OK: '보였어요',
  STOPPED: '아직 채팅 화면을 확인하지 못했어요. 잉글리수를 닫고 채팅방에 들어가 보세요',
  HIDDEN_TODAY: '오늘 그만 보기 중이에요',
  NO_INPUT: '채팅 입력창을 찾지 못했어요. 채팅방 밖이었거나, 리수가 업데이트돼 화면 구조가 바뀌었을 수 있어요',
  TYPING: '글을 입력하는 중이라 숨었어요',
  GENERATING: '답변이 만들어지는 중이라 숨었어요',
  MODAL: '다른 창이 떠 있어서 숨었어요',
  NO_ROOM: '입력창 위에 놓을 자리가 모자랐어요',
  CHECK_FAILED: '리수 화면을 확인하지 못했어요. 리수가 업데이트돼 바뀌었을 수 있어요',
};

/** 플로팅 잉수 설정. 기본은 꺼짐이고, 안내를 읽고 '계속하기'를 눌렀을 때만 리수에 권한을 요청한다. */
function floatCard(app: App): HTMLElement {
  const f = app.float;
  const rerender = () => void app.render();
  if (!f) return h('div.card', { id: 'float-card' }, h('p.muted', { style: 'margin:0' }, FLOAT_STATUS.unsupported));
  const on = f.status === 'on';
  const ask = () =>
    app.sheet((close) => [
      h('h3', '채팅 화면에 잉수를 띄울까요?'),
      h('p.muted', { id: 'float-consent' }, '리수가 요청하는 권한은 채팅 본문까지 볼 수 있는 넓은 권한이에요. 잉수는 위치를 잡는 데 필요한 화면 요소와 상태만 확인해요. 이 기능은 대화 내용이나 입력 중인 글을 수집하거나 전송하지 않아요. 업데이트 후 다시 승인이 필요할 수 있어요.'),
      h('p.tiny', '계속하기를 누르면 잉글리수 화면이 잠깐 내려가고 리수의 확인 창이 떠요. 답하면 이 화면으로 돌아와요.'),
      h('p.tiny', '화면을 누른 위치는 잉수를 눌렀는지 가리는 데만 쓰고, 잉수 밖을 누른 것은 바로 버려요. 입력 중·답변 생성 중·설정 화면에서는 숨어요.'),
      h(
        'div.row',
        { style: 'margin-top:12px' },
        btn('나중에', close, 'grow'),
        btn(
          '계속하기',
          async () => {
            close();
            const st = await f.enable();
            if (st !== 'on') app.toast(FLOAT_STATUS[st] || FLOAT_STATUS.error, 4200);
            rerender();
          },
          'grow pri',
        ),
      ),
    ]);
  return h(
    'div.card',
    { id: 'float-card', 'data-status': f.status },
    h(
      'div.row',
      h('div.grow', h('div.ko.lead', '채팅 화면의 작은 잉수'), h('div.muted', FLOAT_STATUS[f.status] || '')),
      f.supported
        ? btn(
            on ? '끄기' : '켜기',
            async () => {
              if (on) {
                await f.disable();
                rerender();
              } else ask();
            },
            on ? 'sm' : 'sm pri',
            { id: 'float-toggle' },
          )
        : null,
    ),
    // 켜져 있는데 안 보일 때: 채팅 화면에서의 마지막 판정을 알려 준다(잉글리수를 열어 둔 동안에는 늘 숨는다).
    on
      ? h(
          'div',
          { id: 'float-diag', style: 'margin-top:10px' },
          h('div.tiny', { 'data-code': f.outside.code }, `채팅 화면에서의 마지막 상태: ${FLOAT_WHY[f.outside.code] || f.outside.code} (${f.outside.code})`),
          f.outside.collapsed ? h('div.tiny', '지금 접혀 있어요. 화면 가장자리의 작은 손잡이를 누르면 펴져요.') : null,
          f.outside.hiddenToday ? h('div.tiny', '‘오늘 그만 보기’를 눌러서 오늘은 숨어 있어요.') : null,
          h('div.row', { style: 'margin-top:8px' }, btn('잉수 자리 되돌리기', async () => (await f.resetView(), app.toast('접기·오늘 그만 보기·자리를 되돌렸어요. 채팅 화면으로 가 보세요.'), rerender()), 'sm', { id: 'float-reset' })),
        )
      : null,
    on
      ? [
          h(
            'button.row',
            { type: 'button', id: 'float-playful', class: f.playful ? 'on' : '', style: 'padding:10px 0 0;width:100%;text-align:left', onclick: async () => (await f.setPlayful(!f.playful), rerender()) },
            h('span.check', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' }),
            h('span', '장난 대사도 듣기'),
          ),
          h('div.tiny', `진단 코드: ${f.code}`),
        ]
      : null,
    h('div.tiny', { style: 'margin-top:6px' }, '기본은 켜짐이에요: 잉글리수를 처음 열 때 안내를 한 번 보여 드리고, ‘띄우기’를 누르면 리수의 확인 창이 떠요. ‘나중에’를 고르거나 거절하면 꺼 둔 채로 두고 다시 묻지 않아요. 상점·수첩·학습은 이 권한 없이 쓸 수 있어요. 잉수는 위치를 잡는 데 필요한 화면 요소만 보고, 대화 내용과 입력은 읽지 않아요. 이 설정은 이 기기에만 저장하고 백업으로 옮기지 않아요.'),
  );
}
