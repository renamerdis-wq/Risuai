import { tryout } from './screens/tryout';
import { examples } from './screens/examples';
import type { Rng } from '../core/dates';
import type { BankItem } from '../core/types';
import vocabBank from '../data/bank/vocab.json';
import grammarBank from '../data/bank/grammar.json';
import expressionBank from '../data/bank/expression.json';
import readingBank from '../data/bank/reading.json';
import type { Host } from '../risu/host';
import { App } from './app';
import { bilingual } from './screens/bilingual';
import { find } from './screens/find';
import { checkup, diag, diagResult, myLevel, setupMethod, welcome } from './screens/level';
import { library, workStats } from './screens/library';
import { quiz } from './screens/quiz';
import { reading } from './screens/reading';
import { settings } from './screens/settings';
import { shop } from './screens/shop';
import { today } from './screens/today';
import { book } from './screens/book';
import { card } from './screens/card';
import { mydict } from './screens/mydict';
import { closet } from './screens/closet';
import { detective } from './screens/detective';
import { usage } from './screens/usage';
import { vocab } from './screens/vocab';

export const PUBLIC_BANK = [...vocabBank, ...grammarBank, ...expressionBank, ...readingBank] as BankItem[];

export function createApp(host: Host, opts: { rng?: Rng; clock?: () => Date; bank?: BankItem[] } = {}): App {
  const app = new App(host, opts.bank || PUBLIC_BANK, opts);
  app.screens = {
    welcome: { render: welcome },
    setupMethod: { render: setupMethod },
    today: { render: today, tabs: true, tab: 'today' },
    // 잉수의 방: 오늘 화면과 같은 상태·연출을 쓰는 돌봄 전용 화면(하단 탭과 학습 버튼이 없다)
    care: { render: (app) => today(app, { room: true }) },
    library: { render: library, tabs: true, tab: 'library' },
    vocab: { render: vocab, tabs: true, tab: 'vocab' },
    settings: { render: settings, tabs: true, tab: 'settings' },
    diag: { render: diag },
    diagResult: { render: diagResult },
    myLevel: { render: myLevel },
    checkup: { render: checkup },
    find: { render: find },
    bilingual: { render: bilingual, wide: true },
    reading: { render: reading },
    quiz: { render: quiz },
    // 채팅 없이 예문 한 문제로 해 보는 연습(저장 · 보상 · 요청 없음)
    tryout: { render: tryout },
    examples: { render: examples },
    workStats: { render: workStats },
    shop: { render: shop },
    usage: { render: usage },
    // 잉수 탐정단: 리수서재에서 들어가는 독립 놀이
    detective: { render: detective },
    // 잉수의 옷장: 잉수의 방과 상점에서 들어간다
    closet: { render: closet },
    // 내 사전(L6): 설정 → 표현 찾기에서 들어간다
    mydict: { render: mydict },
    book: { render: book },
    card: { render: card },
  };
  // 계절 기간·오늘 날짜는 앱 복귀와 현지 자정에 다시 계산한다(화면을 다시 그리면 그때 판정한다).
  // 입력 중인 화면(문제 풀이 등)은 건드리지 않고, 오늘·상점 화면만 다시 그린다.
  let seenDay = app.store.today();
  const recheck = () => {
    const now = app.store.today();
    if (now === seenDay) return;
    seenDay = now;
    const top = app.stack[app.stack.length - 1]?.name;
    if (top === 'today' || top === 'shop') void app.render();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => !document.hidden && recheck());
    setInterval(recheck, 30000);
  }
  return app;
}
