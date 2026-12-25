// 시험 전용. 배포 앱은 기존 JSON을 계속 읽는다.
import base from '../../src/data/lexicon/lexicon-300.json';
import old from '../../src/data/lexicon/words-1500.json';
import extra from './words.json';
import add from './phrases.json';
import type { LexEntry, WordEntry } from '../../src/core/lexicon';

// 검수를 통과해 앱 사전에 들어간 항목은 겹치지 않게 한 번만 넣는다.
const has = new Set([...(base as { id: string }[]), ...(old as { id: string }[])].map((e) => e.id));
export const rp306 = [...base, ...(add as { id: string }[]).filter((e) => !has.has(e.id))] as LexEntry[];
export const words1560 = [...old, ...(extra as { id: string }[]).filter((e) => !has.has(e.id))] as WordEntry[];
