import {recentAnswers} from './src/core/extract'
import {buildIndex,scanAll} from './src/core/lexicon'
import {rpIndex,commonIndex,commonBaseIndex} from './src/core/lexiconData'
import {fillPhrases,blockedPhrase} from './src/core/lexContext'
import fs from 'fs'
const data=f=>JSON.parse(fs.readFileSync('src/data/lexicon/phrases-'+f+'.json'))
let c=data('common'),a=data('advanced'),o=c.filter(e=>!e.late),n=c.filter(e=>e.late).map(({late,...e})=>e)
const idx=[o,[...o,...a],[...o,...a,...n],[...o,...n,...a]].map(buildIndex)
idx.push(commonIndex(),commonBaseIndex(),buildIndex([...o,...n]))
let stats={},rows=[]
for(let i=1;i<=9;i++)for(let b of JSON.parse(fs.readFileSync('eval/corpus'+(i==1?'':i)+'/bundles.json'))){
let q=recentAnswers({messages:b.replies.map((data,k)=>({data,id:String(k),role:'char'}))}).answers
for(let level of ['A1','A2','B1','B2','C1','C2'])for(let maxPicks of [3,5]){
let s=scanAll(q,rpIndex(),{level,maxPicks,block:blockedPhrase})
let opt={level,have:s.candidates.length,taken:new Set(s.candidates.map(x=>x.en))}
let r=[[0],[1],[2],[3],[4,0],[4,5],[6]].map(([j,k])=>fillPhrases(q,idx[j],{...opt,base:idx[k]}))
let ids=r.map(v=>v.map(x=>x.match.exprId))
for(let [u,v] of [[0,1],[0,3],[1,2],[1,3],[0,4],[1,5]]){
let x=ids[u],y=ids[v],st=stats[maxPicks+'-'+u+v]??=[0,0,0,0,0]
let f=x.some(t=>!y.includes(t))?0:x.join()!=y.slice(0,x.length).join()?1:y.length>x.length?2:3;st[f]++
if(x.filter(t=>y.includes(t)).join()!=y.filter(t=>x.includes(t)).join())st[4]++
if(maxPicks===5&&f<2&&!(u===0&&v===3)&&!(u===1&&v===2))rows.push([u+"-"+v,i,b.id,level,f,x.join(),y.join()].join('\t'))
}}
}
console.log('0 common54, 1 old132, 2 appended394, 3 merged394, 4 fixed with 54 base, 5 fixed with 132 base')
console.log('cap-pair: dropped, inserted ahead, appended only, unchanged, relative reversal')
console.log(stats);console.log('pair\tcorpus\tbundle\tlevel\tcategory(0=drop,1=insert)\tbefore\tafter');console.log(rows.join('\n'))
const q=recentAnswers({messages:[{data:'Please sit down by the window. Please turn off the light. Rain tapped on the glass.',id:'0',role:'char'}]}).answers
const scan=scanAll(q,rpIndex(),{level:'A2'})
console.log('A2',[[1],[3],[4,5]].map(([j,k])=>fillPhrases(q,idx[j],{level:'A2',have:scan.candidates.length,taken:new Set(scan.candidates.map(x=>x.en)),base:idx[k]}).map(x=>x.match.exprId)))

