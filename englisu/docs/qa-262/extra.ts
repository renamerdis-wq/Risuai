import {validateResponse} from './src/core/analysis'
import {lemmaOfForm} from './src/core/lexiconData'
const s=[{n:'1',en:'He gave up and walked away.'}]
const known=[{answer:'give up',meaningKo:'포기하다'}]
const run=(x,k)=>validateResponse('recommend',JSON.stringify(x),s,{known:k,lemmaOf:lemmaOfForm})
const raw=[{sentenceId:'1',quote:'gave up',meaningKo:'포기하다'},{sentenceId:'1',quote:'walked away',meaningKo:'떠나다'}]
for(let x of [raw,raw.slice().reverse(),raw.slice(1)]){
const keep=run(x,[])
console.log(JSON.stringify([x.map(t=>t.quote),run(x,known).map(t=>t.quote),keep.map(t=>t.quote),run(keep.map(t=>({...t,sentenceId:t.sentenceN})),known).map(t=>t.quote)]))
}
