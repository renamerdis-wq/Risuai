import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { answersOf, type Bundle } from '../run';
import { buildIndex,scanAll } from '../../src/core/lexicon';
import { extra } from './entries';

const index = buildIndex(extra);
const rows: Bundle[] = JSON.parse(readFileSync('eval/corpus14/bundles.json','utf8'));
const seen = new Set(rows.flatMap(b => scanAll(answersOf(b),index,
  {level:'B1',maxCandidates:Infinity}).confirm.map(p=>p.match.exprId)));
const selected = extra.filter(e=>seen.has(e.id));
assert.equal(selected.length,53);
console.log(JSON.stringify(selected,null,2));
