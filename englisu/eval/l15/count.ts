import {readFileSync} from 'node:fs';
import {answersOf,type Bundle} from '../run';
import {scanAll} from '../../src/core/lexicon';
import {rpIndex,rpEntry} from '../../src/core/lexiconData';
const counts = new Map<string,number>();
for(let n=1;n<=16;n++){
 const rows:Bundle[]=JSON.parse(readFileSync('eval/corpus'+(n===1?'':n)+'/bundles.json','utf8'));
 for(const b of rows) for(const {match:m} of scanAll(answersOf(b),rpIndex(),{level:'B1'}).confirm)
 counts.set(m.exprId,(counts.get(m.exprId)||0)+1);
}
for(const [id,n] of [...counts].sort((a,b)=>b[1]-a[1])){
 const s=rpEntry(id)!.senses.filter(x=>!x.id.endsWith('unsure'));
 if(s.length>1)console.log(id,n,s.map(x=>x.id+'='+x.ko).join(', '));
}
