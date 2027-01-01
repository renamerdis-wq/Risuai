const fs=require('fs'),read=f=>fs.readFileSync(f,'utf8').trim().split('\n').map(x=>JSON.parse(x)),b=read('before'),a=read('after')
const ok=x=>!x.auto&&(x.expected==='P'?(!x.found&&x.phrases.some(p=>p.toLowerCase().startsWith(x.word+' '))):x.expected==='X'?!x.found:x.found&&(x.expected==='?'?!x.lead.length:x.choices.includes(x.target)&&(x.word==='possibly'?x.lead[0]===x.target:!x.lead.length||x.lead.includes(x.target))))
if(a.length!==66||a.some((x,i)=>b[i]?.en!==x.en))throw Error()
for(let ar of [b,a]){let p=ar.filter(x=>x.word==='possibly'); console.log(ar.length,p.length,p.filter(ok).length,ar.filter(x=>x.auto).length,ar.filter(x=>x.expected==='?').length);if(ar===a)for(let x of ar.filter(x=>!ok(x)))console.log(x.en,x.lead,x.target)}
let cell=x=>x.found?x.lead.join(' / ')||'우선 없음':x.phrases.filter(p=>p.toLowerCase().startsWith(x.word+' ')).join(', ')||'미검출'
fs.writeFileSync('review.tsv',['단어\t예문\t기대 뜻 또는 동작\t현행 우선 또는 표현\t후보 우선 또는 표현\t후보 선택지\t후보 판정',...a.map((x,i)=>[x.word,x.en,({'?':'우선 보류',P:'기존 표현 유지',X:'미검출'})[x.expected]||x.target,cell(b[i]),cell(x),x.choices.join(' | '),ok(x)?'통과':'검토'].join('\t'))].join('\n'))
