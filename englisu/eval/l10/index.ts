// 시험 전용. 배포 앱은 기존 JSON을 계속 읽는다.
import base from '../../src/data/lexicon/lexicon-300.json';
import old from '../../src/data/lexicon/words-1500.json';
import extra from './words.json';
import add from './phrases.json';
import type { LexEntry, WordEntry } from '../../src/core/lexicon';

export const rp306 = [...base, ...add] as LexEntry[];
export const words1560 = [...old, ...extra] as WordEntry[];
